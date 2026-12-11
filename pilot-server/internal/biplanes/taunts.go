package biplanes

import (
	"encoding/base64"
	"encoding/json"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

// Mid-Air Taunts: a reserved pilot keeps up to three in their Biplanes 2026 data, as "taunts"
// (their words) and "sound1".."sound3" (each a recording: base64, 8 kHz mono mu-law, at most
// two seconds). In a match, a taunt key sends {t:'taunt', n}; the server says it to both pilots.
const (
	TauntCount    = 3
	TauntMaxChars = 20
	SoundMaxBytes = 8000 * 2 // two seconds
	tauntEvery    = 2 * time.Second
)

// cleanTaunt keeps a taunt to one short line of printable characters.
func cleanTaunt(s string) string {
	s = strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || r == ' ' || r == ' ' {
			return ' '
		}
		return r
	}, s)
	s = strings.Join(strings.Fields(s), " ")
	if utf8.RuneCountInString(s) > TauntMaxChars {
		s = string([]rune(s)[:TauntMaxChars])
	}
	return s
}

// checkGameData says whether a value is fit to keep under a key of this game's pilot data, and
// returns it tidied (taunts cleaned). Keys it doesn't know only need to be JSON.
func checkGameData(key string, value json.RawMessage) (json.RawMessage, bool) {
	if len(value) == 0 || string(value) == "null" {
		return value, true
	}
	switch key {
	case "taunts":
		var t []string
		if json.Unmarshal(value, &t) != nil || len(t) > TauntCount {
			return nil, false
		}
		for i := range t {
			t[i] = cleanTaunt(t[i])
		}
		b, _ := json.Marshal(t)
		return b, true
	case "sound1", "sound2", "sound3":
		var s string
		if json.Unmarshal(value, &s) != nil {
			return nil, false
		}
		b, err := base64.StdEncoding.DecodeString(s)
		return value, err == nil && len(b) > 0 && len(b) <= SoundMaxBytes
	case "controls":
		return value, len(value) <= 4096
	}
	return value, true
}

// tauntsOf reads a pilot's taunts (their words only).
func (p *Port) tauntsOf(pilot int64) []string {
	if pilot == 0 {
		return nil
	}
	v, err := p.st.GetData(pilot, Game, "taunts")
	if err != nil || v == "" {
		return nil
	}
	var t []string
	_ = json.Unmarshal([]byte(v), &t)
	for i := range t {
		t[i] = cleanTaunt(t[i])
	}
	return t
}

// taunt: a pilot in a match says taunt n.
func (p *Port) taunt(c *conn, n int) {
	p.mu.Lock()
	r, slot, pl := c.room, c.slot, c.pilot
	var m *match
	if r != nil {
		m = r.match
	}
	ok := m != nil && !m.isDone() && pl != nil && time.Since(c.lastTaunt) >= tauntEvery
	if ok {
		c.lastTaunt = time.Now()
	}
	p.mu.Unlock()
	if !ok || n < 0 || n >= TauntCount {
		return
	}
	text := ""
	if t := p.tauntsOf(pl.ID); n < len(t) {
		text = t[n]
	}
	msg := map[string]any{"t": "taunt", "slot": slot, "n": n, "text": text}
	if p.Settings().TauntSounds {
		if v, err := p.st.GetData(pl.ID, Game, "sound"+string(rune('1'+n))); err == nil && v != "" {
			var s string
			if json.Unmarshal([]byte(v), &s) == nil {
				msg["sound"] = s
			}
		}
	}
	if text == "" && msg["sound"] == nil {
		return
	}
	p.taunts.Add(1)
	m.broadcast(msg)
}
