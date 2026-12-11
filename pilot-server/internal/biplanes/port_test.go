package biplanes

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"

	"pilotserver/internal/pilots"
	"pilotserver/internal/sim"
	"pilotserver/internal/store"
)

// fast is a clock running `x` times faster than the real one, so matches go by quickly.
func fast(x int) func() time.Time {
	start := time.Now()
	return func() time.Time { return start.Add(time.Since(start) * time.Duration(x)) }
}

func setup(t *testing.T) (*Port, *store.Store, string) {
	t.Helper()
	st, err := store.Open(filepath.Join(t.TempDir(), "pilots.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	p, err := New("biplanes", st, pilots.New(st), nil, DefaultSettings())
	if err != nil {
		t.Fatal(err)
	}
	p.Clock = fast(8)
	srv := httptest.NewServer(p.Handler())
	t.Cleanup(func() { p.Close(); srv.Close() })
	return p, st, "ws" + strings.TrimPrefix(srv.URL, "http") + "/ws"
}

// client is a pretend game: it keeps everything the server sends and plays the match back
// with its own copy of the simulation, as the browser does.
type client struct {
	t      *testing.T
	ws     *websocket.Conn
	mu     sync.Mutex
	got    []map[string]any
	m      *sim.Match
	inputs [2]sim.Input
	hashes int
	drift  int
	tick   int64
}

func dial(t *testing.T, url string) *client {
	t.Helper()
	ws, _, err := websocket.Dial(context.Background(), url, nil)
	if err != nil {
		t.Fatal(err)
	}
	ws.SetReadLimit(1 << 22)
	c := &client{t: t, ws: ws}
	t.Cleanup(func() { ws.CloseNow() })
	go c.read()
	return c
}

func (c *client) read() {
	for {
		_, b, err := c.ws.Read(context.Background())
		if err != nil {
			return
		}
		var m map[string]any
		if json.Unmarshal(b, &m) != nil {
			continue
		}
		c.mu.Lock()
		c.on(m)
		c.got = append(c.got, m)
		c.mu.Unlock()
	}
}

func (c *client) on(m map[string]any) {
	switch m["t"] {
	case "start":
		var err error
		c.m, err = sim.NewMatch(m["mode"].(string), int(m["target"].(float64)), int64(m["seed"].(float64)))
		if err != nil {
			c.t.Error(err)
		}
		c.inputs = [2]sim.Input{idle, idle}
		c.tick = 0
	case "f":
		if c.m == nil {
			return
		}
		k := int64(m["k"].(float64))
		changes, _ := m["c"].([]any)
		var h []any
		if x, ok := m["h"].([]any); ok {
			h = x
		}
		for c.tick < k {
			next := c.tick + 1
			for len(changes) > 0 {
				ch := changes[0].([]any)
				if int64(ch[0].(float64)) != next {
					break
				}
				c.inputs[int(ch[1].(float64))] = c.m.Input(ch[2])
				changes = changes[1:]
			}
			t, _, err := c.m.Step(c.inputs[0], c.inputs[1])
			if err != nil {
				c.t.Error(err)
				return
			}
			c.tick = t
			if h != nil && int64(h[0].(float64)) == t {
				c.hashes++
				if uint32(h[1].(float64)) != c.m.Hash() {
					c.drift++
				}
			}
		}
	}
}

func (c *client) say(v map[string]any) {
	b, _ := json.Marshal(v)
	if err := c.ws.Write(context.Background(), websocket.MessageText, b); err != nil {
		c.t.Fatal(err)
	}
}

// wait for the latest message of a type (after `after` of them have come).
func (c *client) wait(typ string, after int) map[string]any {
	c.t.Helper()
	deadline := time.Now().Add(20 * time.Second)
	for time.Now().Before(deadline) {
		c.mu.Lock()
		n := 0
		var last map[string]any
		for _, m := range c.got {
			if m["t"] == typ {
				n++
				last = m
			}
		}
		c.mu.Unlock()
		if n > after {
			return last
		}
		time.Sleep(5 * time.Millisecond)
	}
	c.t.Fatalf("no %q message", typ)
	return nil
}

func (c *client) count(typ string) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	n := 0
	for _, m := range c.got {
		if m["t"] == typ {
			n++
		}
	}
	return n
}

func hello(t *testing.T, p *Port, url, name, token string) *client {
	c := dial(t, url)
	c.say(map[string]any{"t": "hello", "v": p.Info().Version, "p": p.Info().Protocol, "name": name, "token": token})
	c.wait("welcome", 0)
	return c
}

func TestReservedNames(t *testing.T) {
	p, _, url := setup(t)
	a := hello(t, p, url, "Ace", "")
	a.say(map[string]any{"t": "checkName", "name": "Ace"})
	if s := a.wait("name", 0)["state"]; s != "free" {
		t.Fatalf("free name: %v", s)
	}
	a.say(map[string]any{"t": "login", "name": "Ace", "code": "1234"})
	l := a.wait("login", 0)
	if l["state"] != "new" || l["token"] == "" {
		t.Fatalf("reserve: %v", l)
	}
	a.say(map[string]any{"t": "checkName", "name": "ace"})
	if s := a.wait("name", 1)["state"]; s != "yours" {
		t.Fatalf("own name: %v", s)
	}
	// someone else using the name is turned away until they log in
	b := hello(t, p, url, "ACE", "")
	if w := b.wait("welcome", 0); w["taken"] != true || w["reserved"] != false {
		t.Fatalf("taken: %v", w)
	}
	b.say(map[string]any{"t": "quick", "mode": "classic"})
	if e := b.wait("error", 0); e["code"] != "reserved" {
		t.Fatalf("playing a reserved name: %v", e)
	}
	b.say(map[string]any{"t": "login", "name": "Ace", "code": "4321"})
	if s := b.wait("login", 0)["state"]; s != "wrong" {
		t.Fatalf("wrong code: %v", s)
	}
	// the token brings the name back next time
	c := hello(t, p, url, "whatever", l["token"].(string))
	if w := c.wait("welcome", 0); w["reserved"] != true || w["name"] != "Ace" {
		t.Fatalf("resume: %v", w)
	}
	c.say(map[string]any{"t": "setData", "scope": "pilot", "key": "taunts", "value": []string{"Tally ho!"}})
	c.wait("saved", 0)
	c.say(map[string]any{"t": "getData", "scope": "pilot"})
	if d := c.wait("data", 0)["data"].(map[string]any); d["taunts"].([]any)[0] != "Tally ho!" {
		t.Fatalf("data: %v", d)
	}
	b.say(map[string]any{"t": "getData", "scope": "pilot"})
	if e := b.wait("error", 1); e["code"] != "login" {
		t.Fatalf("data without a login: %v", e)
	}
}

func TestMatchPlaysBackAndRecords(t *testing.T) {
	p, st, url := setup(t)
	a := hello(t, p, url, "Ace", "")
	a.say(map[string]any{"t": "login", "name": "Ace", "code": "1234"})
	a.wait("login", 0)
	b := hello(t, p, url, "Biggles", "")
	a.say(map[string]any{"t": "host", "mode": "club", "target": 5})
	code := a.wait("wait", 0)["code"].(string)
	b.say(map[string]any{"t": "join", "code": "zz" + strings.ToLower(code)[2:] + "!"})
	if code[:2] != "ZZ" {
		if e := b.wait("error", 0); e["code"] != "nocode" {
			t.Fatalf("wrong code: %v", e)
		}
	}
	b.say(map[string]any{"t": "join", "code": strings.ToLower(code)})
	s := b.wait("start", 0)
	if s["me"].(float64) != 1 || s["target"].(float64) != 5 {
		t.Fatalf("start: %v", s)
	}
	if r := s["reserved"].([]any); r[0] != true || r[1] != false {
		t.Fatalf("reserved flags: %v", r)
	}
	// fly about, both of them, for a few seconds of game time
	for i := 0; i < 150; i++ {
		a.say(map[string]any{"t": "in", "i": []int{(i / 40 % 3) - 1, 1, i % 7 / 6, 0, 0}})
		b.say(map[string]any{"t": "in", "i": []int{1 - (i / 30 % 3), 1, i % 5 / 4, 0, 0}})
		time.Sleep(4 * time.Millisecond)
	}
	deadline := time.Now().Add(10 * time.Second)
	for time.Now().Before(deadline) {
		a.mu.Lock()
		n := a.hashes
		a.mu.Unlock()
		if n >= 5 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	b.say(map[string]any{"t": "leave"})
	o := a.wait("over", 0)
	if o["ending"] != "left" || o["winner"].(float64) != 0 {
		t.Fatalf("walkover: %v", o)
	}
	a.wait("gone", 0)
	for _, c := range []*client{a, b} {
		c.mu.Lock()
		if c.hashes < 5 || c.drift != 0 {
			t.Errorf("playback: %d hashes, %d drifted", c.hashes, c.drift)
		}
		c.mu.Unlock()
	}
	if n := st.MatchCount("biplanes"); n != 1 {
		t.Fatalf("recorded %d matches", n)
	}
	board, err := st.Scoreboard("biplanes", "all", "", 0, 10, 3, 1, time.Now())
	if err != nil || len(board.Top) != 1 || board.Top[0].Name != "Ace" {
		t.Fatalf("board: %+v %v", board, err)
	}
	// two anonymous pilots: logged, but on no board
	c := hello(t, p, url, "Cobber", "")
	d := hello(t, p, url, "Dodger", "")
	c.say(map[string]any{"t": "quick", "mode": "se"})
	c.wait("wait", 0)
	d.say(map[string]any{"t": "quick", "mode": "se"})
	c.wait("start", 0)
	time.Sleep(50 * time.Millisecond)
	d.ws.Close(websocket.StatusNormalClosure, "")
	c.wait("over", 0)
	if n := st.MatchCount("biplanes"); n != 2 {
		t.Fatalf("recorded %d matches", n)
	}
	board, _ = st.Scoreboard("biplanes", "week", "", 0, 10, 0, 0, time.Now())
	for _, r := range board.Recent {
		if r.Name1 == "Cobber" {
			t.Fatalf("an anonymous match on the board: %+v", board.Recent)
		}
	}
	if st := p.Status(); len(st.Matches) != 0 {
		t.Fatalf("matches left running: %+v", st)
	}
}

func TestWrongVersion(t *testing.T) {
	p, _, url := setup(t)
	c := dial(t, url)
	c.say(map[string]any{"t": "hello", "v": "0.0.1", "p": p.Info().Protocol})
	if e := c.wait("error", 0); e["code"] != "version" || e["server"] != p.Info().Version {
		t.Fatalf("version: %v", e)
	}
}

func TestTaunts(t *testing.T) {
	p, _, url := setup(t)
	a := hello(t, p, url, "Ace", "")
	a.say(map[string]any{"t": "login", "name": "Ace", "code": "1234"})
	a.wait("login", 0)
	sound := base64.StdEncoding.EncodeToString(make([]byte, 4000))
	a.say(map[string]any{"t": "setData", "scope": Game, "key": "taunts", "value": []string{"Tally\nho, you   rotter!!!!!!!!!!", "", "Chocks away"}})
	a.say(map[string]any{"t": "setData", "scope": Game, "key": "sound1", "value": sound})
	a.say(map[string]any{"t": "setData", "scope": Game, "key": "sound2", "value": base64.StdEncoding.EncodeToString(make([]byte, SoundMaxBytes+1))})
	a.wait("saved", 1)
	if e := a.wait("error", 0); e["code"] != "data" {
		t.Fatalf("a sound too long: %v", e)
	}
	b := hello(t, p, url, "Biggles", "")
	a.say(map[string]any{"t": "quick", "mode": "classic"})
	a.wait("wait", 0)
	b.say(map[string]any{"t": "quick", "mode": "classic"})
	s := b.wait("start", 0)
	if ts := s["taunts"].([]any); ts[0].([]any)[0] != "Tally ho, you rotter" || ts[1] != nil {
		t.Fatalf("taunts at the start: %v", ts)
	}
	a.say(map[string]any{"t": "taunt", "n": 0})
	a.say(map[string]any{"t": "taunt", "n": 2}) // too soon: dropped
	got := b.wait("taunt", 0)
	if got["text"] != "Tally ho, you rotter" || got["sound"] != sound || got["slot"].(float64) != 0 {
		t.Fatalf("taunt: %v", got)
	}
	a.wait("taunt", 0)
	// Biggles has no reserved name, so no taunts
	b.say(map[string]any{"t": "taunt", "n": 0})
	p.SetSettings(Settings{TauntSounds: false, Listed: true})
	time.Sleep(tauntEvery + 100*time.Millisecond)
	a.say(map[string]any{"t": "taunt", "n": 0})
	got = b.wait("taunt", 1)
	if got["sound"] != nil || got["slot"].(float64) != 0 {
		t.Fatalf("sounds switched off: %v", got)
	}
	if n := b.count("taunt"); n != 2 {
		t.Fatalf("%d taunts", n)
	}
}

func TestInputsLandOnTheirTick(t *testing.T) {
	m := &match{pending: [2]sim.Input{idle, idle}}
	m.tick = 100
	in := func(v int64) sim.Input { return sim.Input{v, int64(1), int64(0), int64(0), int64(0)} }
	m.input(0, 105, in(1)) // 4 ticks early
	if m.early[0] != 4 || !m.heard[0] {
		t.Fatalf("early: %d", m.early[0])
	}
	m.input(0, 90, in(-1)) // late: after the one waiting, never before it
	if m.early[0] != -11 || m.queue[0][1].k != 105 {
		t.Fatalf("late: %d %+v", m.early[0], m.queue[0])
	}
	m.input(1, 0, in(1)) // no tick: the next one
	m.input(1, 99999, in(0))
	if m.queue[1][0].k != 101 || m.queue[1][1].k != 100+MaxAhead {
		t.Fatalf("slot 1: %+v", m.queue[1])
	}
	m.due(0, 104)
	if !sameInput(m.pending[0], idle) {
		t.Fatalf("too soon: %v", m.pending[0])
	}
	m.due(0, 105)
	if !sameInput(m.pending[0], in(-1)) || len(m.queue[0]) != 0 {
		t.Fatalf("on 105: %v %+v", m.pending[0], m.queue[0])
	}
	for i := 0; i < MaxQueued+10; i++ {
		m.input(0, 200, in(0))
	}
	if len(m.queue[0]) != MaxQueued {
		t.Fatalf("queue: %d", len(m.queue[0]))
	}
}

func TestPeerToPeerHandshake(t *testing.T) {
	p, _, url := setup(t)
	a := hello(t, p, url, "Ace", "")
	b := hello(t, p, url, "Biggles", "")
	a.say(map[string]any{"t": "rtc", "d": map[string]any{"sdp": "early"}}) // no match yet: dropped
	a.say(map[string]any{"t": "quick", "mode": "classic"})
	a.wait("wait", 0)
	b.say(map[string]any{"t": "quick", "mode": "classic"})
	s := a.wait("start", 0)
	if ice, ok := s["p2p"].([]any); !ok || len(ice) != 1 || ice[0] != DefaultICE[0] || s["confirm"] != true {
		t.Fatalf("p2p: %v, confirm: %v", s["p2p"], s["confirm"])
	}
	b.wait("start", 0)
	a.say(map[string]any{"t": "rtc", "d": map[string]any{"sdp": map[string]any{"type": "offer", "sdp": "v=0"}}})
	if d := b.wait("rtc", 0)["d"].(map[string]any); d["sdp"].(map[string]any)["type"] != "offer" {
		t.Fatalf("rtc: %v", d)
	}
	b.say(map[string]any{"t": "rtc", "d": map[string]any{"ice": map[string]any{"candidate": "x"}}})
	if d := a.wait("rtc", 0)["d"].(map[string]any); d["ice"] == nil {
		t.Fatalf("rtc back: %v", d)
	}
	if n := a.count("rtc"); n != 1 {
		t.Fatalf("a heard %d rtc messages", n)
	}
	// switched off: no ICE servers in the start message, and nothing passed on
	s2 := p.Settings()
	s2.PeerToPeer, s2.ConfirmPops = false, false
	p.SetSettings(s2)
	b.say(map[string]any{"t": "leave"})
	a.wait("over", 0)
	c := hello(t, p, url, "Cobber", "")
	d := hello(t, p, url, "Dodger", "")
	c.say(map[string]any{"t": "quick", "mode": "classic"})
	c.wait("wait", 0)
	d.say(map[string]any{"t": "quick", "mode": "classic"})
	if s := c.wait("start", 0); s["p2p"] != nil || s["confirm"] != false {
		t.Fatalf("p2p off: %v, confirm: %v", s["p2p"], s["confirm"])
	}
	// peer to peer with no STUN at all: an empty list, still on
	s2.PeerToPeer, s2.ICEServers = true, []string{}
	p.SetSettings(s2)
	d.say(map[string]any{"t": "leave"})
	c.wait("over", 0)
	e := hello(t, p, url, "Emu", "")
	e.say(map[string]any{"t": "quick", "mode": "classic"})
	f := hello(t, p, url, "Fox", "")
	f.say(map[string]any{"t": "quick", "mode": "classic"})
	if s := e.wait("start", 0); s["p2p"] == nil || len(s["p2p"].([]any)) != 0 {
		t.Fatalf("p2p without STUN: %v", s["p2p"])
	}
}
