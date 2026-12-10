// Package admin is the Pilot Server's own side: it starts and stops game ports, and serves the
// admin web UI (and /metrics) on an address of its own, behind a password.
package admin

import (
	"crypto/rand"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"html/template"
	"io/fs"
	"log"
	"net"
	"net/http"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"pilotserver/internal/biplanes"
	"pilotserver/internal/metrics"
	"pilotserver/internal/pilots"
	"pilotserver/internal/store"
)

//go:embed admin.html
var page []byte

//go:embed games.html
var gamesHTML string

var gamesPage = template.Must(template.New("games").Parse(gamesHTML))

// game is one card on the games page.
type game struct {
	Title, Kind, Version, Message, Href, Icon string
	Online, Playing                           int
}

// serveGames is the front door: the running ports listed, each linking to its game.
func (m *Manager) serveGames(w http.ResponseWriter, r *http.Request) {
	ports, _ := m.st.Ports()
	var games []game
	for _, sp := range ports {
		p := m.Port(sp.ID)
		if p == nil || !p.Settings().Listed {
			continue
		}
		st := p.Status()
		g := game{Title: sp.Title, Kind: "Biplanes 2026", Version: st.Version, Message: p.Settings().Message,
			Href: "play/" + sp.ID + "/", Online: st.Online, Playing: len(st.Matches)}
		if p.HasGame() {
			g.Icon = g.Href + "icons/icon-192.png"
		}
		games = append(games, g)
	}
	data := struct {
		Games []game
		Icon  string
	}{Games: games}
	if len(games) > 0 {
		data.Icon = games[0].Icon
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache")
	_ = gamesPage.Execute(w, data)
}

// Manager runs the game ports.
type Manager struct {
	st  *store.Store
	ids *pilots.Service
	web fs.FS

	mu      sync.Mutex
	running map[string]*biplanes.Port

	// DefaultPort answers on the shared address what no domain or /play/ path claims.
	DefaultPort string

	sessMu   sync.Mutex
	sessions map[string]time.Time
}

// NewManager makes one; Start starts the enabled ports.
func NewManager(st *store.Store, ids *pilots.Service, web fs.FS) *Manager {
	return &Manager{st: st, ids: ids, web: web, running: map[string]*biplanes.Port{}, sessions: map[string]time.Time{}, DefaultPort: "biplanes"}
}

// EnsureDefaultPort adds the Biplanes 2026 port the first time the server runs, letting the
// pages in `origins` connect (none: any page).
func (m *Manager) EnsureDefaultPort(addr string, origins ...string) error {
	ports, err := m.st.Ports()
	if err != nil || len(ports) > 0 {
		return err
	}
	d := biplanes.DefaultSettings()
	d.AllowedOrigins = origins
	s, _ := json.Marshal(d)
	return m.st.SavePort(store.Port{ID: "biplanes", Game: biplanes.Game, Title: "Biplanes 2026", Addr: addr, Enabled: true, Settings: s})
}

// Start starts every enabled port.
func (m *Manager) Start() error {
	ports, err := m.st.Ports()
	if err != nil {
		return err
	}
	for _, p := range ports {
		if p.Enabled {
			if err := m.start(p); err != nil {
				log.Printf("port %s: %v", p.ID, err)
			}
		}
	}
	return nil
}

func (m *Manager) start(sp store.Port) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.running[sp.ID] != nil {
		return nil
	}
	s := biplanes.DefaultSettings()
	_ = json.Unmarshal(sp.Settings, &s)
	p, err := biplanes.New(sp.ID, m.st, m.ids, m.web, s)
	if err != nil {
		return err
	}
	if err := p.Listen(sp.Addr); err != nil {
		return err
	}
	m.running[sp.ID] = p
	return nil
}

func (m *Manager) stop(id string) {
	m.mu.Lock()
	p := m.running[id]
	delete(m.running, id)
	m.mu.Unlock()
	if p != nil {
		p.Close()
		log.Printf("port %s: stopped", id)
	}
}

// Port is a running port (nil if it isn't running).
func (m *Manager) Port(id string) *biplanes.Port {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.running[id]
}

// Close stops every port.
func (m *Manager) Close() {
	m.mu.Lock()
	var ids []string
	for id := range m.running {
		ids = append(ids, id)
	}
	m.mu.Unlock()
	for _, id := range ids {
		m.stop(id)
	}
}

// Front is the shared address every port can be reached on, so a reverse proxy in front needs
// one rule however many ports there are. A request goes to the port whose Hosts setting has its
// domain, else to /play/<port id>/..., else the front page lists the games (at /), else it goes
// to the default port (its WebSocket and scoreboards, for a copy of the game elsewhere that
// points at the shared address).
func (m *Manager) Front() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/healthz" {
			writeJSON(w, 200, map[string]any{"ok": true})
			return
		}
		host := r.Host
		if h, _, err := net.SplitHostPort(host); err == nil {
			host = h
		}
		host = strings.ToLower(strings.TrimSuffix(host, "."))
		m.mu.Lock()
		var byHost *biplanes.Port
		for _, p := range m.running {
			for _, h := range p.Settings().Hosts {
				if strings.EqualFold(strings.TrimSpace(h), host) {
					byHost = p
				}
			}
		}
		def := m.running[m.DefaultPort]
		m.mu.Unlock()
		if byHost != nil {
			byHost.Handler().ServeHTTP(w, r)
			return
		}
		if r.URL.Path == "/" || r.URL.Path == "/index.html" {
			m.serveGames(w, r)
			return
		}
		if rest, ok := strings.CutPrefix(r.URL.Path, "/play/"); ok {
			id, sub, _ := strings.Cut(rest, "/")
			p := m.Port(id)
			if p == nil {
				http.NotFound(w, r)
				return
			}
			if !strings.Contains(rest, "/") {
				// relative, so it holds behind a proxy's path too
				w.Header().Set("Location", id+"/")
				w.WriteHeader(http.StatusMovedPermanently)
				return
			}
			r2 := r.Clone(r.Context())
			r2.URL.Path = "/" + sub
			r2.URL.RawPath = ""
			p.Handler().ServeHTTP(w, r2)
			return
		}
		if def == nil {
			http.Error(w, "no game here", http.StatusNotFound)
			return
		}
		def.Handler().ServeHTTP(w, r)
	})
}

// ---- the admin password ----

const passwordKey = "admin_password"

// SetPassword sets the admin password.
func (m *Manager) SetPassword(pw string) error {
	return m.st.SetSetting(passwordKey, pilots.HashCode(pw))
}

// EnsurePassword makes one up the first time, and returns it ("" if there already was one).
func (m *Manager) EnsurePassword() (string, error) {
	if m.st.Setting(passwordKey) != "" {
		return "", nil
	}
	b := make([]byte, 9)
	_, _ = rand.Read(b)
	pw := hex.EncodeToString(b)
	return pw, m.SetPassword(pw)
}

// ---- HTTP ----

const cookie = "pilot_admin"

func (m *Manager) authed(r *http.Request) bool {
	c, err := r.Cookie(cookie)
	if err != nil {
		return false
	}
	m.sessMu.Lock()
	defer m.sessMu.Unlock()
	exp, ok := m.sessions[c.Value]
	if !ok || time.Now().After(exp) {
		delete(m.sessions, c.Value)
		return false
	}
	m.sessions[c.Value] = time.Now().Add(12 * time.Hour)
	return true
}

func local(r *http.Request) bool {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	ip := net.ParseIP(host)
	return ip != nil && (ip.IsLoopback() || ip.IsPrivate()) && r.Header.Get("X-Forwarded-For") == ""
}

func addrOf(r *http.Request) string {
	host, _, _ := net.SplitHostPort(r.RemoteAddr)
	if f := r.Header.Get("X-Forwarded-For"); f != "" && local(&http.Request{RemoteAddr: r.RemoteAddr}) {
		return strings.TrimSpace(strings.Split(f, ",")[0])
	}
	return host
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

var idRe = regexp.MustCompile(`^[a-z0-9-]{1,32}$`)

// Handler is the admin UI and its API. Everything but the page itself and login needs a session.
func (m *Manager) Handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Frame-Options", "DENY")
		_, _ = w.Write(page)
	})
	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) { writeJSON(w, 200, map[string]any{"ok": true}) })
	mux.HandleFunc("POST /api/login", m.login)
	mux.HandleFunc("POST /api/logout", func(w http.ResponseWriter, r *http.Request) {
		if c, err := r.Cookie(cookie); err == nil {
			m.sessMu.Lock()
			delete(m.sessions, c.Value)
			m.sessMu.Unlock()
		}
		http.SetCookie(w, &http.Cookie{Name: cookie, Value: "", Path: "/", MaxAge: -1})
		writeJSON(w, 200, map[string]any{"ok": true})
	})
	// Prometheus: open to this machine and private networks, else it needs a session
	mux.HandleFunc("/metrics", func(w http.ResponseWriter, r *http.Request) {
		if !local(r) && !m.authed(r) {
			http.Error(w, "log in first", 401)
			return
		}
		w.Header().Set("Content-Type", "text/plain; version=0.0.4")
		samples := metrics.ProcessSamples(metrics.ReadProcess())
		samples = append(samples, metrics.Counters("pilot_identity_", "Identity: ", m.ids.Stats(), nil)...)
		samples = append(samples, metrics.Sample{Name: "pilot_reserved_names", Help: "Reserved pilot names.", Value: float64(m.st.CountPilots())})
		m.mu.Lock()
		var ps []*biplanes.Port
		for _, p := range m.running {
			ps = append(ps, p)
		}
		m.mu.Unlock()
		for _, p := range ps {
			samples = append(samples, p.Samples()...)
		}
		metrics.WritePrometheus(w, samples)
	})
	api := func(pattern string, h http.HandlerFunc) {
		mux.HandleFunc(pattern, func(w http.ResponseWriter, r *http.Request) {
			if !m.authed(r) {
				writeJSON(w, 401, map[string]any{"error": "log in first"})
				return
			}
			if r.Method == "POST" && r.Header.Get("X-Pilot-Admin") != "1" {
				// a header a cross-site form can't send
				writeJSON(w, 400, map[string]any{"error": "missing header"})
				return
			}
			h(w, r)
		})
	}
	api("GET /api/overview", m.overview)
	api("POST /api/ports", m.savePort)
	api("POST /api/broadcast", func(w http.ResponseWriter, r *http.Request) {
		var b struct{ Port, Text string }
		if json.NewDecoder(r.Body).Decode(&b) != nil || strings.TrimSpace(b.Text) == "" {
			writeJSON(w, 400, map[string]any{"error": "port and text"})
			return
		}
		p := m.Port(b.Port)
		if p == nil {
			writeJSON(w, 404, map[string]any{"error": "that port isn't running"})
			return
		}
		writeJSON(w, 200, map[string]any{"sent": p.Broadcast(strings.TrimSpace(b.Text))})
	})
	api("POST /api/lockouts/clear", func(w http.ResponseWriter, r *http.Request) {
		var b struct{ Key string }
		_ = json.NewDecoder(r.Body).Decode(&b)
		_ = m.st.ClearLockout(b.Key)
		writeJSON(w, 200, map[string]any{"ok": true})
	})
	api("POST /api/password", func(w http.ResponseWriter, r *http.Request) {
		var b struct{ Password string }
		if json.NewDecoder(r.Body).Decode(&b) != nil || len(b.Password) < 10 {
			writeJSON(w, 400, map[string]any{"error": "at least 10 characters"})
			return
		}
		if err := m.SetPassword(b.Password); err != nil {
			writeJSON(w, 500, map[string]any{"error": err.Error()})
			return
		}
		writeJSON(w, 200, map[string]any{"ok": true})
	})
	return mux
}

func (m *Manager) login(w http.ResponseWriter, r *http.Request) {
	var b struct{ Password string }
	_ = json.NewDecoder(r.Body).Decode(&b)
	key := "admin:" + addrOf(r)
	now := time.Now()
	if l, _ := m.st.GetLockout(key); l.Until > now.UnixMilli() {
		writeJSON(w, 429, map[string]any{"error": "too many tries: wait a while", "until": l.Until})
		return
	}
	hash := m.st.Setting(passwordKey)
	if hash == "" || !pilots.CheckCode(b.Password, hash) {
		l, _ := m.st.GetLockout(key)
		l.Key = key
		l.Fails++
		if l.Fails >= 5 {
			l.Until = now.Add(15 * time.Minute << min(l.Rounds, 6)).UnixMilli()
			l.Rounds++
			l.Fails = 0
		}
		_ = m.st.PutLockout(l, now)
		time.Sleep(500 * time.Millisecond)
		writeJSON(w, 401, map[string]any{"error": "wrong password"})
		return
	}
	_ = m.st.ClearLockout(key)
	tb := make([]byte, 24)
	_, _ = rand.Read(tb)
	tok := hex.EncodeToString(tb)
	m.sessMu.Lock()
	m.sessions[tok] = now.Add(12 * time.Hour)
	m.sessMu.Unlock()
	http.SetCookie(w, &http.Cookie{Name: cookie, Value: tok, Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, Secure: r.TLS != nil || r.Header.Get("X-Forwarded-Proto") == "https", MaxAge: 12 * 3600})
	writeJSON(w, 200, map[string]any{"ok": true})
}

// PortView is a port as the admin UI sees it.
type PortView struct {
	store.Port
	HasPassword bool             `json:"hasPassword"`
	Running     bool             `json:"running"`
	Status      *biplanes.Status `json:"status,omitempty"`
}

func (m *Manager) overview(w http.ResponseWriter, r *http.Request) {
	ports, err := m.st.Ports()
	if err != nil {
		writeJSON(w, 500, map[string]any{"error": err.Error()})
		return
	}
	var views []PortView
	for _, sp := range ports {
		v := PortView{Port: sp, HasPassword: sp.PasswordHash != ""}
		if p := m.Port(sp.ID); p != nil {
			st := p.Status()
			v.Running, v.Status = true, &st
			// the settings in force (with defaults filled in)
			s, _ := json.Marshal(p.Settings())
			v.Settings = s
		}
		views = append(views, v)
	}
	sort.Slice(views, func(i, j int) bool { return views[i].ID < views[j].ID })
	locks, _ := m.st.Lockouts(20)
	if locks == nil {
		locks = []store.Lockout{}
	}
	writeJSON(w, 200, map[string]any{
		"process": metrics.ReadProcess(), "ports": views, "identity": m.ids.Stats(),
		"reservedNames": m.st.CountPilots(), "lockouts": locks, "now": time.Now().UnixMilli(),
		"defaultPort": m.DefaultPort,
	})
}

func (m *Manager) savePort(w http.ResponseWriter, r *http.Request) {
	var b struct {
		ID       string          `json:"id"`
		Title    *string         `json:"title"`
		Addr     *string         `json:"addr"`
		Enabled  *bool           `json:"enabled"`
		Password *string         `json:"password"`
		Settings json.RawMessage `json:"settings"`
	}
	if json.NewDecoder(r.Body).Decode(&b) != nil || !idRe.MatchString(b.ID) {
		writeJSON(w, 400, map[string]any{"error": "a port needs an id: lower case letters, numbers and dashes"})
		return
	}
	ports, _ := m.st.Ports()
	var sp *store.Port
	for i := range ports {
		if ports[i].ID == b.ID {
			sp = &ports[i]
		}
	}
	isNew := sp == nil
	if isNew {
		s, _ := json.Marshal(biplanes.DefaultSettings())
		sp = &store.Port{ID: b.ID, Game: biplanes.Game, Title: "Biplanes 2026 (" + b.ID + ")", Settings: s}
	}
	restart := false
	if b.Title != nil {
		sp.Title = strings.TrimSpace(*b.Title)
	}
	if b.Addr != nil && (isNew || *b.Addr != sp.Addr) {
		sp.Addr, restart = strings.TrimSpace(*b.Addr), true
	}
	if b.Password != nil {
		if *b.Password == "" {
			sp.PasswordHash = ""
		} else {
			sp.PasswordHash = pilots.HashCode(*b.Password)
		}
	}
	if len(b.Settings) > 0 {
		s := biplanes.DefaultSettings()
		_ = json.Unmarshal(sp.Settings, &s)
		if err := json.Unmarshal(b.Settings, &s); err != nil {
			writeJSON(w, 400, map[string]any{"error": "settings: " + err.Error()})
			return
		}
		sp.Settings, _ = json.Marshal(s)
		if p := m.Port(sp.ID); p != nil {
			p.SetSettings(s) // at once, no restart
		}
	}
	if b.Enabled != nil {
		sp.Enabled = *b.Enabled
	}
	if err := m.st.SavePort(*sp); err != nil {
		writeJSON(w, 500, map[string]any{"error": err.Error()})
		return
	}
	if !sp.Enabled || restart {
		m.stop(sp.ID)
	}
	if sp.Enabled {
		if err := m.start(*sp); err != nil {
			sp.Enabled = false
			_ = m.st.SavePort(*sp)
			writeJSON(w, 400, map[string]any{"error": fmt.Sprintf("couldn't start it: %v", err)})
			return
		}
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}
