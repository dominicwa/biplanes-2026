// Package biplanes is a Biplanes 2026 game port: one running copy of the game's online side,
// on an address of its own. It does matchmaking (Quick Match by mode, private matches with a
// four-letter code), runs every match with the game's own simulation (package sim), logs
// results to the scoreboard and serves the built game.
//
// The protocol is JSON over a WebSocket at /ws; docs/server.md describes it.
package biplanes

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"math/big"
	"net"
	"net/http"
	"path"
	"regexp"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/coder/websocket"

	"pilotserver/internal/metrics"
	"pilotserver/internal/pilots"
	"pilotserver/internal/sim"
	"pilotserver/internal/store"
)

// Game is the id this game's pilot data is kept under.
const Game = "biplanes-2026"

// Settings are a port's own, changeable from the admin UI while it runs.
type Settings struct {
	QuickTarget    int      `json:"quickTarget"`    // Quick Match game length
	MaxMatches     int      `json:"maxMatches"`     // matches at once (more wait)
	MaxPilots      int      `json:"maxPilots"`      // connections at once
	BoardTop       int      `json:"boardTop"`       // pilots on a scoreboard
	BoardMinPeriod int      `json:"boardMinPeriod"` // matches to appear on This Week and This Month
	BoardMinAll    int      `json:"boardMinAll"`    // matches to appear on All Time
	AllowedOrigins []string `json:"allowedOrigins"` // pages allowed to connect (none: any)
	ServeGame      bool     `json:"serveGame"`      // serve the built game at /
	TauntSounds    bool     `json:"tauntSounds"`    // let pilots' taunts carry a sound (coming)
	Message        string   `json:"message"`        // shown to everyone on the Online screen
	Hosts          []string `json:"hosts"`          // domains that reach this port on the shared address
	Listed         bool     `json:"listed"`         // on the games page at the shared address's front door
	PeerToPeer     bool     `json:"peerToPeer"`     // players also send each other their controls directly (WebRTC)
	ICEServers     []string `json:"iceServers"`     // STUN (or TURN) servers that help them find each other (optional)
	ConfirmPops    bool     `json:"confirmPops"`    // balloon pops and scores shown only once the server confirms them
}

// DefaultICE is a public STUN server, so that players behind home routers can find each other.
// It's optional: with none, players on the same network still link directly, and the rest play
// through the server as before.
var DefaultICE = []string{"stun:stun.l.google.com:19302"}

// DefaultSettings for a new port.
func DefaultSettings() Settings {
	return Settings{QuickTarget: 10, MaxMatches: 200, MaxPilots: 1000, BoardTop: 10, BoardMinPeriod: 3, BoardMinAll: 5, ServeGame: true, TauntSounds: true, Listed: true, PeerToPeer: true, ICEServers: DefaultICE, ConfirmPops: true}
}

// Port is one running copy of the game.
type Port struct {
	ID    string
	info  sim.Info
	st    *store.Store
	ids   *pilots.Service
	eng   *sim.Engine
	web   fs.FS // the built game (may be empty)
	Now   func() time.Time
	Clock func() time.Time // for match timing; tests make it go faster

	settings atomic.Pointer[Settings]

	mu      sync.Mutex
	conns   map[*conn]bool
	queue   []*conn
	rooms   map[string]*room // private rooms waiting, by code
	matches map[*match]bool

	srv *http.Server
	ln  net.Listener

	// monitoring
	stepMS   *metrics.Window // ms per simulation tick
	hashMS   *metrics.Window // ms per hash
	behind   atomic.Int64    // worst ticks behind, lately
	snaps    atomic.Int64    // worlds sent to players who drifted
	drifts   atomic.Int64
	msgsIn   atomic.Int64
	msgsOut  atomic.Int64
	dropped  atomic.Int64 // players too slow to keep up
	finished atomic.Int64
	errs     atomic.Int64
	taunts   atomic.Int64
	rtt      *metrics.Window
}

// New makes a port (not yet listening).
func New(id string, st *store.Store, ids *pilots.Service, web fs.FS, s Settings) (*Port, error) {
	info, err := sim.About()
	if err != nil {
		return nil, err
	}
	eng, err := sim.NewEngine()
	if err != nil {
		return nil, err
	}
	p := &Port{
		ID: id, info: info, st: st, ids: ids, eng: eng, web: web, Now: time.Now, Clock: time.Now,
		conns: map[*conn]bool{}, rooms: map[string]*room{}, matches: map[*match]bool{},
		stepMS: metrics.NewWindow(6000), hashMS: metrics.NewWindow(200), rtt: metrics.NewWindow(500),
	}
	p.SetSettings(s)
	return p, nil
}

// Settings in force.
func (p *Port) Settings() Settings { return *p.settings.Load() }

// SetSettings changes them, at once.
func (p *Port) SetSettings(s Settings) {
	d := DefaultSettings()
	if s.QuickTarget <= 0 {
		s.QuickTarget = d.QuickTarget
	}
	if s.MaxMatches <= 0 {
		s.MaxMatches = d.MaxMatches
	}
	if s.MaxPilots <= 0 {
		s.MaxPilots = d.MaxPilots
	}
	if s.BoardTop <= 0 {
		s.BoardTop = d.BoardTop
	}
	p.settings.Store(&s)
}

// Card is what the games page shows for a port. Each kind of game fills in its own: the page
// itself knows nothing about any one game.
type Card struct {
	Kind    string // the game, like "Biplanes 2026"
	Version string
	Icon    string // relative to the port's own path; "" for none
	Stats   []Stat // a few numbers worth seeing before joining, in the game's own words
}

// Stat is one of them: Value then Label ("3 pilots online").
type Stat struct {
	Value int
	Label string
}

// Card for Biplanes 2026.
func (p *Port) Card() Card {
	st := p.Status()
	plural := func(n int, one, many string) Stat {
		if n == 1 {
			return Stat{n, one}
		}
		return Stat{n, many}
	}
	c := Card{Kind: "Biplanes 2026", Version: st.Version, Stats: []Stat{
		plural(st.Online, "pilot online", "pilots online"),
		plural(len(st.Matches), "match in the air", "matches in the air"),
	}}
	if p.HasGame() {
		c.Icon = "icons/icon-192.png"
	}
	return c
}

// HasGame says whether the port serves the built game (and so its icons).
func (p *Port) HasGame() bool { return p.web != nil && p.Settings().ServeGame }

// Info is the game's version and modes.
func (p *Port) Info() sim.Info { return p.info }

// Listen starts serving on an address of its own (":8788"). Without one ("") the port is
// reached only through the shared address (see admin.Manager.Front).
func (p *Port) Listen(addr string) error {
	if addr == "" {
		log.Printf("port %s: Biplanes 2026 %s on the shared address", p.ID, p.info.Version)
		return nil
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		return err
	}
	p.ln = ln
	p.srv = &http.Server{Handler: p.Handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := p.srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("port %s: %v", p.ID, err)
		}
	}()
	log.Printf("port %s: Biplanes 2026 %s on %s", p.ID, p.info.Version, ln.Addr())
	return nil
}

// Addr is where it's listening.
func (p *Port) Addr() string {
	if p.ln == nil {
		return ""
	}
	return p.ln.Addr().String()
}

// Close stops it: players are told, matches end as they are (and aren't recorded).
func (p *Port) Close() {
	p.mu.Lock()
	for m := range p.matches {
		m.stop()
	}
	for c := range p.conns {
		c.close(websocket.StatusGoingAway, "the server is stopping")
	}
	p.mu.Unlock()
	if p.srv != nil {
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_ = p.srv.Shutdown(ctx)
	}
}

// ---- HTTP ----

var metaRe = regexp.MustCompile(`<meta name="biplanes-server"[^>]*>`)

// Handler serves the port: /ws, /api/*, and the game.
func (p *Port) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/ws", p.serveWS)
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, map[string]any{"ok": true}) })
	mux.HandleFunc("/api/status", func(w http.ResponseWriter, r *http.Request) {
		st := p.Status()
		writeJSON(w, 200, map[string]any{"version": p.info.Version, "online": st.Online, "waiting": st.Waiting, "playing": len(st.Matches), "message": p.Settings().Message})
	})
	mux.HandleFunc("/api/scoreboard", p.serveScoreboard)
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if p.web == nil || !p.Settings().ServeGame {
			http.Error(w, "Biplanes 2026 Pilot Server "+p.info.Version, 404)
			return
		}
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if name == "" || strings.HasSuffix(r.URL.Path, "/") {
			name = path.Join(name, "index.html")
		}
		b, err := fs.ReadFile(p.web, name)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		if strings.HasSuffix(name, "index.html") {
			// the game served from here plays online here
			html := metaRe.ReplaceAllString(string(b), "")
			// empty: the game finds its server at its own folder, wherever a proxy put it
			b = []byte(strings.Replace(html, "</head>", `<meta name="biplanes-server" content="">`+"\n</head>", 1))
		}
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeContent(w, r, name, time.Time{}, strings.NewReader(string(b)))
	})
	return mux
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Access-Control-Allow-Origin", "*")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func (p *Port) serveScoreboard(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	period := q.Get("period")
	if period == "" {
		period = "week"
	}
	if period != "week" && period != "month" && period != "all" {
		writeJSON(w, 400, map[string]any{"error": "period is week, month or all"})
		return
	}
	mode := q.Get("mode")
	if mode != "" && !p.hasMode(mode) {
		writeJSON(w, 400, map[string]any{"error": "unknown mode"})
		return
	}
	var me int64
	if name := q.Get("me"); name != "" {
		if pl, err := p.st.PilotByName(name); err == nil {
			me = pl.ID
		}
	}
	s := p.Settings()
	b, err := p.st.Scoreboard(p.ID, period, mode, me, s.BoardTop, s.BoardMinPeriod, s.BoardMinAll, p.Now())
	if err != nil {
		p.errs.Add(1)
		log.Printf("port %s: scoreboard: %v", p.ID, err)
		writeJSON(w, 500, map[string]any{"error": "scoreboard unavailable"})
		return
	}
	writeJSON(w, 200, b)
}

func (p *Port) hasMode(m string) bool {
	for _, x := range p.info.Modes {
		if x == m {
			return true
		}
	}
	return false
}

func (p *Port) originOK(origin string) bool {
	allowed := p.Settings().AllowedOrigins
	if len(allowed) == 0 || origin == "" {
		return true
	}
	for _, o := range allowed {
		if strings.EqualFold(strings.TrimRight(o, "/"), origin) {
			return true
		}
	}
	return false
}

func clientAddr(r *http.Request) string {
	// behind Caddy (or another proxy on this machine), the player's address is forwarded
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	if ip := net.ParseIP(host); ip != nil && (ip.IsLoopback() || ip.IsPrivate()) {
		if f := r.Header.Get("X-Forwarded-For"); f != "" {
			return strings.TrimSpace(strings.Split(f, ",")[0])
		}
	}
	return host
}

func (p *Port) serveWS(w http.ResponseWriter, r *http.Request) {
	if !p.originOK(r.Header.Get("Origin")) {
		http.Error(w, "not from here", 403)
		return
	}
	p.mu.Lock()
	full := len(p.conns) >= p.Settings().MaxPilots
	p.mu.Unlock()
	if full {
		http.Error(w, "the server is full", 503)
		return
	}
	ws, err := websocket.Accept(w, r, &websocket.AcceptOptions{InsecureSkipVerify: true}) // origins are checked above
	if err != nil {
		return
	}
	ws.SetReadLimit(dataMax + 1024) // the biggest message: a taunt sound being saved
	c := newConn(p, ws, clientAddr(r))
	p.mu.Lock()
	p.conns[c] = true
	p.mu.Unlock()
	c.run(r.Context())
}

// ---- codes ----

const codeLetters = "ABCDEFGHJKLMNPQRSTUVWXYZ"

func randInt(n int64) int64 {
	v, _ := rand.Int(rand.Reader, big.NewInt(n))
	return v.Int64()
}

func (p *Port) newCode() string {
	for {
		b := make([]byte, 4)
		for i := range b {
			b[i] = codeLetters[randInt(int64(len(codeLetters)))]
		}
		if _, ok := p.rooms[string(b)]; !ok {
			return string(b)
		}
	}
}

// ---- status, for the admin UI ----

// PilotStatus is one connected pilot.
type PilotStatus struct {
	Name     string `json:"name"`
	Reserved bool   `json:"reserved"`
	Addr     string `json:"addr"`
	State    string `json:"state"` // "lobby", "waiting", "playing"
	RTT      int    `json:"rttMs"`
	Since    int64  `json:"since"`
}

// MatchStatus is one match being played.
type MatchStatus struct {
	Mode   string   `json:"mode"`
	Names  []string `json:"names"`
	Scores []int    `json:"scores"`
	Target int      `json:"target"`
	Tick   int64    `json:"tick"`
	Behind int64    `json:"behind"`
	Code   string   `json:"code,omitempty"`
	Since  int64    `json:"since"`
}

// Status is everything going on.
type Status struct {
	ID       string           `json:"id"`
	Version  string           `json:"version"`
	Addr     string           `json:"addr"`
	Online   int              `json:"online"`
	Waiting  int              `json:"waiting"`
	Pilots   []PilotStatus    `json:"pilots"`
	Matches  []MatchStatus    `json:"matches"`
	StepMS   metrics.Summary  `json:"stepMs"`
	HashMS   metrics.Summary  `json:"hashMs"`
	RTTMS    metrics.Summary  `json:"rttMs"`
	Behind   int64            `json:"behindTicks"`
	Counters map[string]int64 `json:"counters"`
	Capacity float64          `json:"capacity"` // matches one core could run at the recent tick cost
}

// Status of the port now.
func (p *Port) Status() Status {
	p.mu.Lock()
	st := Status{ID: p.ID, Version: p.info.Version, Addr: p.Addr(), Online: len(p.conns), Pilots: []PilotStatus{}, Matches: []MatchStatus{}}
	st.Waiting = len(p.queue) + len(p.rooms)
	for c := range p.conns {
		state := "lobby"
		if c.room != nil && c.room.match != nil {
			state = "playing"
		} else if c.room != nil || c.queued {
			state = "waiting"
		}
		st.Pilots = append(st.Pilots, PilotStatus{Name: c.name, Reserved: c.pilot != nil, Addr: c.addr, State: state, RTT: int(c.rtt.Load()), Since: c.since.UnixMilli()})
	}
	var ms []*match
	for m := range p.matches {
		ms = append(ms, m)
	}
	p.mu.Unlock()
	for _, m := range ms {
		st.Matches = append(st.Matches, m.status())
	}
	st.StepMS, st.HashMS, st.RTTMS = p.stepMS.Summary(), p.hashMS.Summary(), p.rtt.Summary()
	st.Behind = p.behind.Load()
	st.Counters = map[string]int64{
		"messagesIn": p.msgsIn.Load(), "messagesOut": p.msgsOut.Load(), "snapshots": p.snaps.Load(), "drifts": p.drifts.Load(),
		"dropped": p.dropped.Load(), "finished": p.finished.Load(), "errors": p.errs.Load(), "taunts": p.taunts.Load(), "logged": p.st.MatchCount(p.ID),
	}
	if st.StepMS.Avg > 0 {
		// a match takes 120 ticks a second: how many fit in one core's second
		st.Capacity = 1000 / (st.StepMS.Avg * 120)
	}
	return st
}

// Samples for Prometheus.
func (p *Port) Samples() []metrics.Sample {
	st := p.Status()
	l := map[string]string{"port": p.ID}
	s := []metrics.Sample{
		{Name: "pilot_port_pilots", Help: "Pilots connected.", Labels: l, Value: float64(st.Online)},
		{Name: "pilot_port_waiting", Help: "Pilots waiting for a match.", Labels: l, Value: float64(st.Waiting)},
		{Name: "pilot_port_matches", Help: "Matches being played.", Labels: l, Value: float64(len(st.Matches))},
		{Name: "pilot_port_step_ms_avg", Help: "Average milliseconds per simulation tick, lately.", Labels: l, Value: st.StepMS.Avg},
		{Name: "pilot_port_step_ms_p95", Help: "95th percentile milliseconds per simulation tick, lately.", Labels: l, Value: st.StepMS.P95},
		{Name: "pilot_port_step_ms_max", Help: "Slowest simulation tick, lately (ms).", Labels: l, Value: st.StepMS.Max},
		{Name: "pilot_port_behind_ticks", Help: "Most ticks any match was behind real time, lately.", Labels: l, Value: float64(st.Behind)},
		{Name: "pilot_port_rtt_ms_avg", Help: "Average round trip to players (ms).", Labels: l, Value: st.RTTMS.Avg},
		{Name: "pilot_port_capacity_matches_per_core", Help: "Matches one core could run at the recent tick cost.", Labels: l, Value: st.Capacity},
	}
	return append(s, metrics.Counters("pilot_port_", "Count of ", st.Counters, l)...)
}

// Broadcast sends a notice to every connected pilot.
func (p *Port) Broadcast(text string) int {
	p.mu.Lock()
	defer p.mu.Unlock()
	for c := range p.conns {
		c.send(map[string]any{"t": "notice", "text": text})
	}
	return len(p.conns)
}

func (p *Port) String() string { return fmt.Sprintf("port %s", p.ID) }
