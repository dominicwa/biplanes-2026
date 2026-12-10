package pilots

import (
	"testing"
	"time"

	"pilotserver/internal/store"
)

func TestReserveLoginAndLockouts(t *testing.T) {
	st, _ := store.Open(":memory:")
	s := New(st)
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC)
	s.Now = func() time.Time { return now }
	if r, _ := s.Login("Ace", "123", "1.2.3.4"); r.State != "short" {
		t.Fatalf("short code: %v", r.State)
	}
	r, err := s.Login("Ace", "1234", "1.2.3.4")
	if err != nil || r.State != "new" || r.Token == "" {
		t.Fatalf("new: %+v %v", r, err)
	}
	if p, err := s.Resume(r.Token); err != nil || p.Name != "Ace" {
		t.Fatalf("resume: %v %v", p, err)
	}
	if r, _ := s.Login("ace", "1234", "5.6.7.8"); r.State != "ok" || r.Name != "Ace" {
		t.Fatalf("ok: %+v", r)
	}
	for i := 0; i < 4; i++ {
		if r, _ := s.Login("Ace", "9999", "5.6.7.8"); r.State != "wrong" {
			t.Fatalf("wrong %d: %+v", i, r)
		}
	}
	r, _ = s.Login("Ace", "9999", "5.6.7.8")
	if r.State != "locked" || r.Until != now.Add(15*time.Minute).UnixMilli() {
		t.Fatalf("locked: %+v", r)
	}
	// even the right code waits out the lock
	if r, _ := s.Login("Ace", "1234", "9.9.9.9"); r.State != "locked" {
		t.Fatalf("right code while locked: %+v", r)
	}
	now = now.Add(16 * time.Minute)
	if r, _ := s.Login("Ace", "1234", "9.9.9.9"); r.State != "ok" {
		t.Fatalf("after the lock: %+v", r)
	}
	// the second round is longer
	for i := 0; i < 5; i++ {
		r, _ = s.Login("Ace", "0000", "9.9.9.8")
	}
	if r.State != "locked" || r.Until != now.Add(30*time.Minute).UnixMilli() {
		t.Fatalf("second lock: %+v", r)
	}
	// an address guessing at lots of names is stopped too
	for i := 0; i < 25; i++ {
		_, _ = s.Login("Ace", "1111", "6.6.6.6")
	}
	if l, _ := st.GetLockout("ip:6.6.6.6"); l.Until <= now.UnixMilli() {
		t.Fatalf("address not locked: %+v", l)
	}
	if !CheckCode("hello", HashCode("hello")) || CheckCode("hellO", HashCode("hello")) {
		t.Fatal("CheckCode")
	}
}
