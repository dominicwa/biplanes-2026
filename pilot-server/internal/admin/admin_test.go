package admin

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"

	"pilotserver/internal/pilots"
	"pilotserver/internal/store"
)

func TestAdmin(t *testing.T) {
	st, err := store.Open(filepath.Join(t.TempDir(), "pilot.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer st.Close()
	m := NewManager(st, pilots.New(st), nil)
	defer m.Close()
	if err := m.EnsureDefaultPort("127.0.0.1:0"); err != nil {
		t.Fatal(err)
	}
	pw, err := m.EnsurePassword()
	if err != nil || len(pw) < 10 {
		t.Fatalf("first password %q: %v", pw, err)
	}
	if again, _ := m.EnsurePassword(); again != "" {
		t.Fatal("made up a second password")
	}
	if err := m.Start(); err != nil || m.Port("biplanes") == nil {
		t.Fatalf("the default port didn't start: %v", err)
	}
	srv := httptest.NewServer(m.Handler())
	defer srv.Close()
	jar, _ := cookiejar.New(nil)
	cl := &http.Client{Jar: jar}
	call := func(method, path, body string) (int, map[string]any) {
		req, _ := http.NewRequest(method, srv.URL+path, strings.NewReader(body))
		req.Header.Set("X-Pilot-Admin", "1")
		res, err := cl.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		var out map[string]any
		_ = json.Unmarshal(b, &out)
		return res.StatusCode, out
	}

	if code, _ := call("GET", "/api/overview", ""); code != 401 {
		t.Fatalf("overview without a login: %d", code)
	}
	if code, _ := call("POST", "/api/login", `{"password":"nope"}`); code != 401 {
		t.Fatalf("wrong password: %d", code)
	}
	if code, _ := call("POST", "/api/login", `{"password":"`+pw+`"}`); code != 200 {
		t.Fatalf("login: %d", code)
	}
	code, ov := call("GET", "/api/overview", "")
	if code != 200 || len(ov["ports"].([]any)) != 1 {
		t.Fatalf("overview: %d %v", code, ov)
	}

	// settings change at once, without a restart
	before := m.Port("biplanes")
	if code, out := call("POST", "/api/ports", `{"id":"biplanes","settings":{"quickTarget":5,"message":"Hello pilots"}}`); code != 200 {
		t.Fatalf("settings: %d %v", code, out)
	}
	if p := m.Port("biplanes"); p != before || p.Settings().QuickTarget != 5 || p.Settings().Message != "Hello pilots" || p.Settings().BoardTop != 10 {
		t.Fatalf("settings not applied: %+v", p.Settings())
	}
	// a POST without the header is refused (a cross-site form can't send it)
	req, _ := http.NewRequest("POST", srv.URL+"/api/ports", strings.NewReader(`{"id":"biplanes","enabled":false}`))
	if res, _ := cl.Do(req); res.StatusCode != 400 {
		t.Fatalf("no header: %d", res.StatusCode)
	}
	// a second port, then off and on again
	if code, out := call("POST", "/api/ports", `{"id":"test-2","addr":"127.0.0.1:0","enabled":true}`); code != 200 || m.Port("test-2") == nil {
		t.Fatalf("second port: %d %v", code, out)
	}
	call("POST", "/api/ports", `{"id":"test-2","enabled":false}`)
	if m.Port("test-2") != nil {
		t.Fatal("port still running")
	}
	if code, _ := call("POST", "/api/ports", `{"id":"Bad Id","addr":":1"}`); code != 400 {
		t.Fatal("bad id accepted")
	}
	if code, out := call("POST", "/api/broadcast", `{"port":"biplanes","text":"Server restarting soon"}`); code != 200 || out["sent"].(float64) != 0 {
		t.Fatalf("broadcast: %d %v", code, out)
	}

	// the shared address: by /play/<id>/, by domain, else the default port
	call("POST", "/api/ports", `{"id":"test-3","enabled":true,"settings":{"message":"three","hosts":["three.example"]}}`)
	call("POST", "/api/ports", `{"id":"biplanes","settings":{"message":"one"}}`)
	front := httptest.NewServer(m.Front())
	defer front.Close()
	msg := func(host, path string) (int, string) {
		req, _ := http.NewRequest("GET", front.URL+path, nil)
		if host != "" {
			req.Host = host
		}
		res, err := http.DefaultTransport.RoundTrip(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		var st struct{ Message string }
		_ = json.NewDecoder(res.Body).Decode(&st)
		return res.StatusCode, st.Message
	}
	for _, c := range []struct{ host, path, want string }{
		{"", "/api/status", "one"},
		{"", "/play/test-3/api/status", "three"},
		{"three.example:443", "/api/status", "three"},
		{"", "/play/biplanes/api/status", "one"},
	} {
		if code, got := msg(c.host, c.path); code != 200 || got != c.want {
			t.Errorf("%s%s: %d %q, want %q", c.host, c.path, code, got, c.want)
		}
	}
	if code, _ := msg("", "/play/nope/api/status"); code != 404 {
		t.Errorf("an unknown port: %d", code)
	}
	if code, _ := msg("", "/play/test-3"); code != 301 {
		t.Errorf("no slash: %d", code)
	}
	// the front door lists the games, apart from those hidden from it
	call("POST", "/api/ports", `{"id":"test-3","title":"Friday Club","settings":{"listed":true}}`)
	call("POST", "/api/ports", `{"id":"biplanes","settings":{"listed":false}}`)
	home, err := http.Get(front.URL + "/")
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(home.Body)
	home.Body.Close()
	if !strings.Contains(string(b), `href="play/test-3/"`) || !strings.Contains(string(b), "Friday Club") || strings.Contains(string(b), "play/biplanes/") {
		t.Errorf("games page: %s", b)
	}
	call("POST", "/api/ports", `{"id":"biplanes","settings":{"listed":true}}`)

	res, err := http.Get(srv.URL + "/metrics")
	if err != nil {
		t.Fatal(err)
	}
	b, _ = io.ReadAll(res.Body)
	res.Body.Close()
	for _, want := range []string{"pilot_port_pilots{port=\"biplanes\"}", "# TYPE pilot_identity_logins_total counter", "pilot_reserved_names 0"} {
		if !strings.Contains(string(b), want) {
			t.Errorf("metrics lack %q", want)
		}
	}

	if code, _ := call("POST", "/api/password", `{"password":"short"}`); code != 400 {
		t.Fatal("short password accepted")
	}
	if code, _ := call("POST", "/api/password", `{"password":"a-much-longer-one"}`); code != 200 {
		t.Fatal("password change")
	}
	call("POST", "/api/logout", "")
	if code, _ := call("POST", "/api/login", `{"password":"`+pw+`"}`); code != 401 {
		t.Fatal("old password still works")
	}
}
