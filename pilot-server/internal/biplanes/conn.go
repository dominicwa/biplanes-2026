package biplanes

import (
	"context"
	"encoding/json"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"

	"pilotserver/internal/store"
)

// conn is one pilot's connection.
type conn struct {
	p     *Port
	ws    *websocket.Conn
	addr  string
	since time.Time
	out   chan []byte
	once  sync.Once
	done  chan struct{}

	closeCode websocket.StatusCode // set once, before done closes
	closeWhy  string
	rtt       atomic.Int64

	// guarded by p.mu
	helloed   bool
	name      string       // "" until they pick one nobody has reserved
	pilot     *store.Pilot // logged in to a reserved name
	token     string
	room      *room
	slot      int
	queued    bool
	mode      string
	lastSnap  time.Time
	lastTaunt time.Time
	rtcSent   int // peer-to-peer handshake messages passed on this match

	// the reader goroutine's own: a few name checks and logins a second at most
	bucket float64
	filled time.Time
}

func newConn(p *Port, ws *websocket.Conn, addr string) *conn {
	return &conn{p: p, ws: ws, addr: addr, since: time.Now(), out: make(chan []byte, 512), done: make(chan struct{}), bucket: 10, filled: time.Now()}
}

func (c *conn) send(v any) {
	b, err := json.Marshal(v)
	if err != nil {
		return
	}
	c.sendRaw(b)
}

func (c *conn) sendRaw(b []byte) {
	select {
	case <-c.done:
	case c.out <- b:
		c.p.msgsOut.Add(1)
	default:
		// too slow to keep up with the match: let them go
		c.p.dropped.Add(1)
		c.close(websocket.StatusPolicyViolation, "too slow")
	}
}

// close ends the connection: the writer says what's still queued (for a normal close: a
// version error, say), then closes it.
func (c *conn) close(code websocket.StatusCode, why string) {
	c.once.Do(func() {
		c.closeCode, c.closeWhy = code, why
		close(c.done)
	})
}

// allow is a small token bucket: 10 at once, then 2 a second.
func (c *conn) allow() bool {
	now := time.Now()
	c.bucket = min(10, c.bucket+now.Sub(c.filled).Seconds()*2)
	c.filled = now
	if c.bucket < 1 {
		return false
	}
	c.bucket--
	return true
}

func (c *conn) run(ctx context.Context) {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	write := func(b []byte) error {
		wctx, wcancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer wcancel()
		return c.ws.Write(wctx, websocket.MessageText, b)
	}
	// the writer: everything sent goes out in order, and it closes the connection at the end
	go func() {
		for {
			select {
			case b := <-c.out:
				if write(b) != nil {
					c.close(websocket.StatusInternalError, "write failed")
				}
				continue
			case <-c.done:
			}
			if c.closeCode == websocket.StatusNormalClosure {
				for drained := false; !drained; {
					select {
					case b := <-c.out:
						if write(b) != nil {
							drained = true
						}
					default:
						drained = true
					}
				}
			}
			_ = c.ws.Close(c.closeCode, c.closeWhy)
			cancel()
			return
		}
	}()
	defer func() {
		c.close(websocket.StatusNormalClosure, "")
		c.p.gone(c)
	}()
	for {
		// the game pings every couple of seconds: a pilot gone quiet has gone
		rctx, rcancel := context.WithTimeout(ctx, 20*time.Second)
		_, data, err := c.ws.Read(rctx)
		rcancel()
		if err != nil {
			return
		}
		select {
		case <-c.done:
			return
		default:
		}
		c.p.msgsIn.Add(1)
		var msg map[string]json.RawMessage
		if json.Unmarshal(data, &msg) != nil {
			continue
		}
		var t string
		_ = json.Unmarshal(msg["t"], &t)
		c.p.handle(c, t, msg)
	}
}

func str(msg map[string]json.RawMessage, k string) string {
	var s string
	_ = json.Unmarshal(msg[k], &s)
	return s
}

func num(msg map[string]json.RawMessage, k string) int {
	var n float64
	_ = json.Unmarshal(msg[k], &n)
	return int(n)
}

var keyRe = regexp.MustCompile(`^[A-Za-z0-9_.-]{1,40}$`)

const dataMax = 24 << 10 // room for a two-second taunt sound

// handle one message from a pilot.
func (p *Port) handle(c *conn, t string, msg map[string]json.RawMessage) {
	if t != "hello" && t != "ping" {
		p.mu.Lock()
		ok := c.helloed
		p.mu.Unlock()
		if !ok {
			c.send(map[string]any{"t": "error", "code": "hello"})
			return
		}
	}
	switch t {
	case "hello":
		p.hello(c, msg)
	case "ping":
		if r := num(msg, "r"); r > 0 && r < 10000 {
			c.rtt.Store(int64(r))
			p.rtt.Add(float64(r))
		}
		c.send(map[string]any{"t": "pong", "c": json.RawMessage(orNull(msg["c"]))})
	case "checkName":
		if !c.allow() {
			return
		}
		name := p.eng.CleanName(str(msg, "name"))
		state := "free"
		if pl, err := p.st.PilotByName(name); err == nil {
			state = "reserved"
			p.mu.Lock()
			if c.pilot != nil && c.pilot.ID == pl.ID {
				state = "yours"
			}
			p.mu.Unlock()
		}
		c.send(map[string]any{"t": "name", "name": name, "state": state})
	case "login":
		if !c.allow() {
			c.send(map[string]any{"t": "login", "state": "slow"})
			return
		}
		name := p.eng.CleanName(str(msg, "name"))
		res, err := p.ids.Login(name, str(msg, "code"), c.addr)
		if err != nil {
			p.errs.Add(1)
			c.send(map[string]any{"t": "error", "code": "server"})
			return
		}
		if res.State == "new" || res.State == "ok" {
			pl, _ := p.st.PilotByID(res.Pilot)
			p.mu.Lock()
			if c.token != "" {
				p.ids.Logout(c.token)
			}
			c.pilot, c.token, c.name = pl, res.Token, res.Name
			p.mu.Unlock()
		}
		c.send(map[string]any{"t": "login", "state": res.State, "name": res.Name, "token": res.Token, "until": res.Until})
	case "logout":
		p.mu.Lock()
		if c.token != "" {
			p.ids.Logout(c.token)
		}
		c.pilot, c.token = nil, ""
		if p.ids.Taken(c.name) {
			c.name = ""
		}
		p.mu.Unlock()
		c.send(map[string]any{"t": "login", "state": "out"})
	case "getData", "setData":
		p.data(c, t, msg)
	case "quick":
		p.quick(c, str(msg, "mode"))
	case "host":
		p.host(c, str(msg, "mode"), num(msg, "target"))
	case "join":
		p.join(c, str(msg, "code"))
	case "cancel":
		p.mu.Lock()
		p.leaveWaiting(c)
		p.mu.Unlock()
		c.send(map[string]any{"t": "idle"})
	case "in":
		p.mu.Lock()
		r := c.room
		slot := c.slot
		p.mu.Unlock()
		if r != nil && r.match != nil {
			var raw any
			_ = json.Unmarshal(msg["i"], &raw)
			r.match.input(slot, int64(num(msg, "k")), p.eng.NormaliseInput(raw))
		}
	case "desync":
		p.mu.Lock()
		r := c.room
		ok := r != nil && r.match != nil && time.Since(c.lastSnap) > 2*time.Second
		if ok {
			c.lastSnap = time.Now()
		}
		p.mu.Unlock()
		if ok {
			p.drifts.Add(1)
			r.match.snapshotFor(c)
		}
	case "taunt":
		p.taunt(c, num(msg, "n"))
	case "rtc":
		p.rtc(c, msg["d"])
	case "again":
		p.again(c)
	case "leave":
		p.mu.Lock()
		p.leaveWaiting(c)
		p.leaveRoom(c)
		p.mu.Unlock()
		c.send(map[string]any{"t": "idle"})
	}
}

func orNull(b json.RawMessage) json.RawMessage {
	if len(b) == 0 {
		return json.RawMessage("null")
	}
	return b
}

func (p *Port) hello(c *conn, msg map[string]json.RawMessage) {
	if str(msg, "v") != p.info.Version || num(msg, "p") != p.info.Protocol {
		c.send(map[string]any{"t": "error", "code": "version", "server": p.info.Version})
		c.close(websocket.StatusNormalClosure, "version")
		return
	}
	var pl *store.Pilot
	token := str(msg, "token")
	if token != "" {
		if x, err := p.ids.Resume(token); err == nil {
			pl = x
		} else {
			token = ""
		}
	}
	name := p.eng.CleanName(str(msg, "name"))
	reservedByOther := false
	if pl != nil {
		name = pl.Name
	} else if p.ids.Taken(name) {
		reservedByOther = true
	}
	p.mu.Lock()
	c.helloed = true
	c.pilot, c.token = pl, token
	if reservedByOther {
		c.name = ""
	} else {
		c.name = name
	}
	online := len(p.conns)
	p.mu.Unlock()
	c.send(map[string]any{"t": "welcome", "name": name, "reserved": pl != nil, "taken": reservedByOther, "online": online, "message": p.Settings().Message})
}

func (p *Port) data(c *conn, t string, msg map[string]json.RawMessage) {
	p.mu.Lock()
	pl := c.pilot
	p.mu.Unlock()
	scope := str(msg, "scope")
	if scope != "pilot" && scope != Game {
		c.send(map[string]any{"t": "error", "code": "scope"})
		return
	}
	if pl == nil {
		c.send(map[string]any{"t": "error", "code": "login"})
		return
	}
	if t == "getData" {
		d, err := p.st.AllData(pl.ID, scope)
		if err != nil {
			p.errs.Add(1)
			return
		}
		c.send(map[string]any{"t": "data", "scope": scope, "data": d})
		return
	}
	key, value := str(msg, "key"), msg["value"]
	ok := keyRe.MatchString(key) && len(value) <= dataMax && (len(value) == 0 || json.Valid(value))
	if ok && scope == Game {
		value, ok = checkGameData(key, value)
	}
	if !ok {
		c.send(map[string]any{"t": "error", "code": "data"})
		return
	}
	if err := p.st.SetData(pl.ID, scope, key, string(value), p.Now()); err != nil {
		p.errs.Add(1)
		return
	}
	c.send(map[string]any{"t": "saved", "scope": scope, "key": key})
}

// a pilot needs a name nobody else has reserved before they can play
func (p *Port) named(c *conn) bool {
	if c.name == "" || strings.EqualFold(c.name, "") {
		c.send(map[string]any{"t": "error", "code": "reserved"})
		return false
	}
	return true
}

func (p *Port) quick(c *conn, mode string) {
	if !p.hasMode(mode) {
		c.send(map[string]any{"t": "error", "code": "mode"})
		return
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if !p.named(c) {
		return
	}
	p.leaveWaiting(c)
	p.leaveRoom(c)
	for i, o := range p.queue {
		if o.mode == mode && o != c && !(o.pilot != nil && c.pilot != nil && o.pilot.ID == c.pilot.ID) {
			if !p.roomForMatch(c) {
				return
			}
			p.queue = append(p.queue[:i], p.queue[i+1:]...)
			o.queued = false
			r := &room{mode: mode, target: p.Settings().QuickTarget, conns: []*conn{o, c}, again: map[*conn]bool{}}
			o.room, c.room = r, r
			p.startMatch(r)
			return
		}
	}
	c.mode, c.queued = mode, true
	p.queue = append(p.queue, c)
	c.send(map[string]any{"t": "wait", "kind": "quick", "mode": mode})
}

func (p *Port) host(c *conn, mode string, target int) {
	if !p.hasMode(mode) {
		c.send(map[string]any{"t": "error", "code": "mode"})
		return
	}
	ok := false
	for _, t := range p.info.Targets {
		ok = ok || t == target
	}
	if !ok {
		target = p.info.DefaultTarget
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if !p.named(c) {
		return
	}
	p.leaveWaiting(c)
	p.leaveRoom(c)
	code := p.newCode()
	r := &room{code: code, mode: mode, target: target, conns: []*conn{c}, again: map[*conn]bool{}}
	p.rooms[code] = r
	c.room = r
	c.send(map[string]any{"t": "wait", "kind": "host", "mode": mode, "code": code, "target": target})
}

func (p *Port) join(c *conn, code string) {
	code = strings.Map(func(r rune) rune {
		if r >= 'a' && r <= 'z' {
			r -= 'a' - 'A'
		}
		if r < 'A' || r > 'Z' {
			return -1
		}
		return r
	}, code)
	p.mu.Lock()
	defer p.mu.Unlock()
	if !p.named(c) {
		return
	}
	r := p.rooms[code]
	if r == nil || r.match != nil || len(r.conns) != 1 || r.conns[0] == c {
		c.send(map[string]any{"t": "error", "code": "nocode"})
		return
	}
	if !p.roomForMatch(c) {
		return
	}
	p.leaveWaiting(c)
	p.leaveRoom(c)
	delete(p.rooms, code)
	r.conns = append(r.conns, c)
	c.room = r
	p.startMatch(r)
}

func (p *Port) roomForMatch(c *conn) bool {
	if len(p.matches) >= p.Settings().MaxMatches {
		c.send(map[string]any{"t": "error", "code": "full"})
		return false
	}
	return true
}

func (p *Port) again(c *conn) {
	p.mu.Lock()
	defer p.mu.Unlock()
	r := c.room
	if r == nil || r.match == nil || !r.match.isDone() {
		return
	}
	r.again[c] = true
	for _, o := range r.conns {
		if o != c {
			o.send(map[string]any{"t": "again"})
		}
	}
	if len(r.again) == len(r.conns) && p.roomForMatch(c) {
		p.startMatch(r)
	}
}

// leaveWaiting takes a pilot out of the queue, or closes the room they're hosting. Holds p.mu.
func (p *Port) leaveWaiting(c *conn) {
	for i, o := range p.queue {
		if o == c {
			p.queue = append(p.queue[:i], p.queue[i+1:]...)
			break
		}
	}
	c.queued = false
	if c.room != nil && c.room.match == nil {
		delete(p.rooms, c.room.code)
		c.room = nil
	}
}

// leaveRoom: mid-match that's a walkover, and the other pilot is told. Holds p.mu.
func (p *Port) leaveRoom(c *conn) {
	r := c.room
	if r == nil {
		return
	}
	c.room = nil
	if r.match == nil {
		delete(p.rooms, r.code)
		return
	}
	for i, o := range r.conns {
		if o == c {
			r.match.leave(i)
		}
	}
	for _, o := range r.conns {
		if o != c && o.room == r {
			o.send(map[string]any{"t": "gone"})
			o.room = nil
		}
	}
}

// gone: the connection closed.
func (p *Port) gone(c *conn) {
	p.mu.Lock()
	defer p.mu.Unlock()
	delete(p.conns, c)
	p.leaveWaiting(c)
	p.leaveRoom(c)
}
