// Pilot Server: one binary for Biplanes 2026's online play (and, later, other games).
//
//	PILOT_DATA             folder for the database (default ./data)
//	PILOT_ADMIN_ADDR       where the admin UI listens (default :8700)
//	PILOT_ADMIN_PASSWORD   sets the admin password (otherwise one is made up on the first run
//	                       and printed in the log)
//	PILOT_ADDR             the shared address every game port is reached on (default :8787):
//	                       by domain (a port's Hosts setting), by /play/<port id>/, or else
//	                       the default port
//	PILOT_DEFAULT_PORT     the port the shared address falls back to (default biplanes)
//
// See docs/server.md.
package main

import (
	"embed"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"pilotserver/internal/admin"
	"pilotserver/internal/pilots"
	"pilotserver/internal/sim"
	"pilotserver/internal/store"
)

//go:embed all:web
var webFiles embed.FS

func env(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}

func main() {
	log.SetFlags(log.LstdFlags | log.LUTC)
	info, err := sim.About()
	if err != nil {
		log.Fatalf("the game's simulation: %v", err)
	}
	st, err := store.Open(filepath.Join(env("PILOT_DATA", "data"), "pilot.db"))
	if err != nil {
		log.Fatalf("database: %v", err)
	}
	defer st.Close()
	ids := pilots.New(st)

	var web fs.FS
	if sub, err := fs.Sub(webFiles, "web/game"); err == nil {
		if _, err := fs.Stat(sub, "index.html"); err == nil {
			web = sub
		}
	}
	m := admin.NewManager(st, ids, web)
	if pw := os.Getenv("PILOT_ADMIN_PASSWORD"); pw != "" {
		if err := m.SetPassword(pw); err != nil {
			log.Fatalf("admin password: %v", err)
		}
	} else if pw, err := m.EnsurePassword(); err != nil {
		log.Fatalf("admin password: %v", err)
	} else if pw != "" {
		log.Printf("first run: the admin password is %s (change it in the admin UI, or set PILOT_ADMIN_PASSWORD)", pw)
	}
	var origins []string
	for _, o := range strings.Split(os.Getenv("PILOT_ALLOWED_ORIGINS"), ",") {
		if o = strings.TrimSpace(o); o != "" {
			origins = append(origins, o)
		}
	}
	m.DefaultPort = env("PILOT_DEFAULT_PORT", "biplanes")
	// the first port is reached on the shared address; others can have addresses of their own too
	if err := m.EnsureDefaultPort("", origins...); err != nil {
		log.Fatalf("ports: %v", err)
	}
	if err := m.Start(); err != nil {
		log.Fatalf("ports: %v", err)
	}
	adminAddr, frontAddr := env("PILOT_ADMIN_ADDR", ":8700"), env("PILOT_ADDR", ":8787")
	srv := &http.Server{Addr: adminAddr, Handler: m.Handler(), ReadHeaderTimeout: 10 * time.Second}
	front := &http.Server{Addr: frontAddr, Handler: m.Front(), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		log.Printf("Pilot Server (Biplanes 2026 %s): admin on %s", info.Version, adminAddr)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("admin: %v", err)
		}
	}()
	go func() {
		log.Printf("the game ports' shared address: %s (default port %s)", frontAddr, m.DefaultPort)
		if err := front.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("shared address: %v", err)
		}
	}()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	log.Printf("stopping")
	_ = front.Close()
	m.Close()
	_ = srv.Close()
}
