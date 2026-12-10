// Package pilots is identity: reserved pilot names, their Pilot Codes and the tokens that log
// a pilot straight back in. One identity works in every game on the server.
//
// A Pilot Code is never stored, only an argon2id hash of it (slow on purpose). Wrong codes are
// counted per name and per address: five wrong for a name locks it for 15 minutes, then 30, 60
// and so on (up to a day); an address gets twenty wrong codes an hour across all names.
package pilots

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/argon2"

	"pilotserver/internal/store"
)

const (
	CodeMin        = 4
	CodeMax        = 64
	nameFails      = 5
	nameLock       = 15 * time.Minute
	addrFails      = 20
	addrLock       = time.Hour
	maxLock        = 24 * time.Hour
	argonTime      = 2
	argonMemory    = 19 * 1024 // KiB: OWASP's suggestion for argon2id
	argonThreads   = 1
	argonKeyLength = 32
)

// Result of trying a name and a code.
type Result struct {
	State string `json:"state"`           // "new" (just reserved), "ok", "wrong", "locked", "short", "noname"
	Name  string `json:"name,omitempty"`  // as reserved
	Token string `json:"token,omitempty"` // keep this to log straight back in
	Until int64  `json:"until,omitempty"` // locked until (ms)
	Pilot int64  `json:"-"`
}

// Service checks names and codes.
type Service struct {
	st  *store.Store
	sem chan struct{} // hashing is slow on purpose: only a few at a time
	mu  sync.Mutex    // one login per name at a time (so two can't reserve it at once)
	Now func() time.Time
	// counters, for monitoring
	statMu                         sync.Mutex
	Logins, Wrong, Locked, Created int64
}

// New makes the service.
func New(st *store.Store) *Service {
	return &Service{st: st, sem: make(chan struct{}, 4), Now: time.Now}
}

// Stats is a copy of the counters.
func (s *Service) Stats() map[string]int64 {
	s.statMu.Lock()
	defer s.statMu.Unlock()
	return map[string]int64{"logins": s.Logins, "wrongCodes": s.Wrong, "lockedOut": s.Locked, "reserved": s.Created}
}

func (s *Service) count(p *int64) { s.statMu.Lock(); *p++; s.statMu.Unlock() }

// Taken says whether a name is reserved.
func (s *Service) Taken(name string) bool {
	_, err := s.st.PilotByName(name)
	return err == nil
}

// HashCode makes the stored form of a code (also used for game ports' passwords).
func HashCode(code string) string {
	salt := make([]byte, 16)
	_, _ = rand.Read(salt)
	key := argon2.IDKey([]byte(code), salt, argonTime, argonMemory, argonThreads, argonKeyLength)
	b64 := base64.RawStdEncoding
	return fmt.Sprintf("$argon2id$v=19$m=%d,t=%d,p=%d$%s$%s", argonMemory, argonTime, argonThreads, b64.EncodeToString(salt), b64.EncodeToString(key))
}

// CheckCode says whether a code matches its stored hash.
func CheckCode(code, hash string) bool {
	parts := strings.Split(hash, "$")
	if len(parts) != 6 || parts[1] != "argon2id" {
		return false
	}
	var m, t uint32
	var p uint8
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &m, &t, &p); err != nil {
		return false
	}
	b64 := base64.RawStdEncoding
	salt, err1 := b64.DecodeString(parts[4])
	want, err2 := b64.DecodeString(parts[5])
	if err1 != nil || err2 != nil {
		return false
	}
	got := argon2.IDKey([]byte(code), salt, t, m, p, uint32(len(want)))
	return subtle.ConstantTimeCompare(got, want) == 1
}

func newToken() string {
	b := make([]byte, 24)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// TokenHash is how a token is kept.
func TokenHash(token string) string {
	h := sha256.Sum256([]byte(token))
	return hex.EncodeToString(h[:])
}

func (s *Service) locked(key string, now time.Time) (store.Lockout, bool) {
	l, _ := s.st.GetLockout(key)
	return l, l.Until > now.UnixMilli()
}

// fail counts a wrong code against a key; past `limit` it locks it (longer each round).
func (s *Service) fail(key string, limit int, base time.Duration, now time.Time) store.Lockout {
	l, _ := s.st.GetLockout(key)
	if l.Until > 0 && l.Until <= now.UnixMilli() && l.Fails >= limit {
		l.Fails = 0 // the last lock has run out
	}
	if l.Until > 0 && now.UnixMilli()-l.Until > maxLock.Milliseconds() {
		l.Rounds = 0 // a day clean, and the rounds start again
	}
	l.Fails++
	if l.Fails >= limit {
		d := base << l.Rounds
		if d > maxLock || d <= 0 {
			d = maxLock
		}
		l.Until = now.Add(d).UnixMilli()
		l.Rounds++
	}
	_ = s.st.PutLockout(l, now)
	return l
}

// Login tries a name and a code from `addr`. A name nobody has is reserved there and then.
func (s *Service) Login(name, code, addr string) (Result, error) {
	now := s.Now()
	name = strings.TrimSpace(name)
	if name == "" || strings.EqualFold(name, "Pilot") {
		return Result{State: "noname"}, nil
	}
	if n := utf8.RuneCountInString(code); n < CodeMin || n > CodeMax {
		return Result{State: "short"}, nil
	}
	nameKey, addrKey := "name:"+store.NameKey(name), "ip:"+addr
	if l, ok := s.locked(nameKey, now); ok {
		s.count(&s.Locked)
		s.mu.Lock()
		s.fail(addrKey, addrFails, addrLock, now) // hammering a locked name counts against the address
		s.mu.Unlock()
		return Result{State: "locked", Until: l.Until}, nil
	}
	if l, ok := s.locked(addrKey, now); ok {
		s.count(&s.Locked)
		return Result{State: "locked", Until: l.Until}, nil
	}
	s.sem <- struct{}{}
	defer func() { <-s.sem }()
	s.mu.Lock()
	defer s.mu.Unlock()
	p, err := s.st.PilotByName(name)
	if errors.Is(err, store.ErrNotFound) {
		p, err = s.st.CreatePilot(name, HashCode(code), now)
		if err != nil {
			return Result{}, err
		}
		s.count(&s.Created)
		return s.session(p, "new", now)
	}
	if err != nil {
		return Result{}, err
	}
	if !CheckCode(code, p.CodeHash) {
		s.count(&s.Wrong)
		l := s.fail(nameKey, nameFails, nameLock, now)
		s.fail(addrKey, addrFails, addrLock, now)
		if l.Until > now.UnixMilli() {
			return Result{State: "locked", Until: l.Until}, nil
		}
		return Result{State: "wrong"}, nil
	}
	if l, _ := s.st.GetLockout(nameKey); l.Fails > 0 {
		l.Fails = 0 // the right code forgives the wrong ones, but not the rounds
		_ = s.st.PutLockout(l, now)
	}
	_ = s.st.SeenPilot(p.ID, name, now)
	return s.session(p, "ok", now)
}

func (s *Service) session(p *store.Pilot, state string, now time.Time) (Result, error) {
	tok := newToken()
	if err := s.st.AddSession(TokenHash(tok), p.ID, now); err != nil {
		return Result{}, err
	}
	s.count(&s.Logins)
	return Result{State: state, Name: p.Name, Token: tok, Pilot: p.ID}, nil
}

// Resume logs a pilot back in with the token they kept.
func (s *Service) Resume(token string) (*store.Pilot, error) {
	if len(token) < 16 || len(token) > 128 {
		return nil, store.ErrNotFound
	}
	p, err := s.st.Session(TokenHash(token), s.Now())
	if err == nil {
		_ = s.st.SeenPilot(p.ID, p.Name, s.Now())
	}
	return p, err
}

// Logout forgets a token.
func (s *Service) Logout(token string) { _ = s.st.DropSession(TokenHash(token)) }
