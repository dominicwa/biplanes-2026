package store

import (
	"testing"
	"time"
)

func TestScoreboards(t *testing.T) {
	s, err := Open(":memory:")
	if err != nil {
		t.Fatal(err)
	}
	now := time.Date(2026, 12, 10, 12, 0, 0, 0, time.UTC) // a Thursday
	ace, _ := s.CreatePilot("Ace", "x", now)
	big, _ := s.CreatePilot("Biggles", "x", now)
	rec := func(a, b int64, an, bn string, winner int, at time.Time) {
		t.Helper()
		sc := [2]int{2, 2}
		if winner >= 0 {
			sc[winner] = 5
		}
		if err := s.Record(Match{Port: "biplanes", Mode: "classic", Target: 5, Started: at.Add(-time.Minute), Ended: at, Winner: winner, Ending: "score",
			Sides: [2]Side{{Pilot: a, Name: an, Score: sc[0]}, {Pilot: b, Name: bn, Score: sc[1]}}}); err != nil {
			t.Fatal(err)
		}
	}
	lastMonth := now.AddDate(0, -1, 0)
	monday := PeriodStart("week", now)
	if monday.Weekday() != time.Monday || monday.Day() != 7 {
		t.Fatalf("week starts %v", monday)
	}
	// Biggles won a lot last month; Ace wins this week; an anonymous match is never listed
	for i := 0; i < 6; i++ {
		rec(big.ID, ace.ID, "Biggles", "Ace", 0, lastMonth)
	}
	for i := 0; i < 3; i++ {
		rec(ace.ID, big.ID, "Ace", "Biggles", 0, now.Add(-time.Hour))
	}
	rec(0, 0, "Nobody", "Someone", 1, now)
	week, err := s.Scoreboard("biplanes", "week", "", 0, 10, 3, 5, now)
	if err != nil {
		t.Fatal(err)
	}
	if len(week.Top) != 2 || week.Top[0].Name != "Ace" || week.Top[0].Won != 3 || week.Top[1].Lost != 3 {
		t.Fatalf("week: %+v", week.Top)
	}
	for _, r := range week.Recent {
		if r.Name1 == "Nobody" {
			t.Fatal("an anonymous match was listed")
		}
	}
	all, _ := s.Scoreboard("biplanes", "all", "", ace.ID, 1, 3, 5, now)
	if len(all.Top) != 1 || all.Top[0].Name != "Biggles" || all.Top[0].Rating <= 1000 || all.Top[0].Played != 9 || all.Top[0].Won != 6 {
		t.Fatalf("all: %+v", all.Top)
	}
	if all.Me == nil || all.Me.Name != "Ace" || all.Me.Rank != 2 {
		t.Fatalf("me: %+v", all.Me)
	}
	cl, _ := s.Scoreboard("biplanes", "all", "classic", 0, 10, 3, 5, now)
	if len(cl.Top) != 2 {
		t.Fatalf("classic: %+v", cl.Top)
	}
	se, _ := s.Scoreboard("biplanes", "all", "se", 0, 10, 3, 5, now)
	if len(se.Top) != 0 {
		t.Fatalf("se: %+v", se.Top)
	}
	other, _ := s.Scoreboard("biplanes-2", "week", "", 0, 10, 1, 1, now)
	if len(other.Top) != 0 || len(other.Recent) != 0 {
		t.Fatal("another port shares the board")
	}
}

func TestPilotData(t *testing.T) {
	s, _ := Open(":memory:")
	now := time.Now()
	p, _ := s.CreatePilot("Ace", "x", now)
	if _, err := s.CreatePilot("ACE", "y", now); err == nil {
		t.Fatal("a name was reserved twice")
	}
	_ = s.SetData(p.ID, "biplanes-2026", "taunts", `["Tally ho!"]`, now)
	_ = s.SetData(p.ID, "pilot", "colour", `"red"`, now)
	d, _ := s.AllData(p.ID, "biplanes-2026")
	if string(d["taunts"]) != `["Tally ho!"]` || len(d) != 1 {
		t.Fatalf("%v", d)
	}
	_ = s.SetData(p.ID, "pilot", "colour", "null", now)
	if v, _ := s.GetData(p.ID, "pilot", "colour"); v != "" {
		t.Fatal("not deleted")
	}
}
