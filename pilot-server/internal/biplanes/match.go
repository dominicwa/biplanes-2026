package biplanes

import (
	"encoding/json"
	"log"
	"sync"
	"time"

	"pilotserver/internal/sim"
	"pilotserver/internal/store"
)

// HashEvery is how often (in ticks) the server sends a hash of its world.
const HashEvery = 120

// Inputs come stamped with the tick the player meant them for, since the player's game plays a
// little ahead of the server (so its own plane answers at once). One meant for a tick already
// played lands on the next one. These bound how far ahead one may be, and how many may wait.
const (
	MaxAhead  = 600 // ticks: 5 seconds
	MaxQueued = 256
)

// queued is an input waiting for its tick.
type queued struct {
	k  int64
	in sim.Input
}

// room is two pilots playing (or one waiting with a code), across rematches.
type room struct {
	code   string
	mode   string
	target int
	conns  []*conn
	match  *match
	again  map[*conn]bool
}

// match is one match, run by a goroutine of its own (its runtime isn't shared).
type match struct {
	p       *Port
	room    *room
	sim     *sim.Match
	seed    int64
	conns   []*conn
	names   []string
	pilots  []int64
	started time.Time
	t0      time.Time

	mu      sync.Mutex
	queue   [2][]queued
	pending [2]sim.Input
	inputs  [2]sim.Input
	early   [2]int64 // how many ticks early each pilot's last input came (below 0: late)
	heard   [2]bool  // an input came since the last frame
	done    bool
	tick    int64
	scores  []int
	behind  int64

	snapReq chan *conn
	quit    chan int // the slot that left, or -1 to just stop
}

var idle = sim.Input{int64(0), int64(0), int64(0), int64(0), int64(0)}

// startMatch begins a match in a room. Holds p.mu.
func (p *Port) startMatch(r *room) {
	seed := randInt(0x7fffffff-1) + 1
	sm, err := sim.NewMatch(r.mode, r.target, seed)
	if err != nil {
		p.errs.Add(1)
		log.Printf("port %s: new match: %v", p.ID, err)
		for _, c := range r.conns {
			c.send(map[string]any{"t": "error", "code": "server"})
		}
		return
	}
	m := &match{
		p: p, room: r, sim: sm, seed: seed, conns: append([]*conn(nil), r.conns...),
		started: p.Now(), t0: p.Clock(), snapReq: make(chan *conn, 4), quit: make(chan int, 2),
		pending: [2]sim.Input{idle, idle}, inputs: [2]sim.Input{idle, idle}, scores: []int{0, 0},
	}
	for _, c := range r.conns {
		m.names = append(m.names, c.name)
		var id int64
		if c.pilot != nil {
			id = c.pilot.ID
		}
		m.pilots = append(m.pilots, id)
	}
	r.match = m
	r.again = map[*conn]bool{}
	p.matches[m] = true
	target := sm.State().Target
	// each pilot's taunt words, for their buttons (the sounds come when a taunt is said)
	taunts := [][]string{p.tauntsOf(m.pilots[0]), p.tauntsOf(m.pilots[1])}
	// peer to peer: the ICE servers to find each other with (the first player makes the offer)
	var p2p any
	s := p.Settings()
	if s.PeerToPeer {
		p2p = append([]string{}, s.ICEServers...)
	}
	for i, c := range r.conns {
		c.slot = i
		c.rtcSent = 0
		c.send(map[string]any{"t": "start", "mode": r.mode, "target": target, "seed": seed, "me": i, "names": m.names, "reserved": []bool{m.pilots[0] != 0, m.pilots[1] != 0}, "code": r.code, "taunts": taunts, "p2p": p2p, "confirm": s.ConfirmPops})
	}
	go m.run()
}

// input: a pilot's controls, meant for tick k (0: as soon as it can).
func (m *match) input(slot int, k int64, in sim.Input) {
	if slot < 0 || slot > 1 {
		return
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	next := m.tick + 1
	if k <= 0 {
		k = next
	}
	m.early[slot], m.heard[slot] = k-next, true
	q := m.queue[slot]
	// never before the tick played next, nor before one already waiting (they stay in order)
	k = max(k, next)
	if n := len(q); n > 0 {
		k = max(k, q[n-1].k)
	}
	k = min(k, m.tick+MaxAhead)
	if len(q) >= MaxQueued {
		q = q[1:]
	}
	m.queue[slot] = append(q, queued{k, in})
}

// due: the inputs a pilot meant for tick k (or before) take effect. Holds m.mu.
func (m *match) due(s int, k int64) {
	q := m.queue[s]
	for len(q) > 0 && q[0].k <= k {
		m.pending[s], q = q[0].in, q[1:]
	}
	m.queue[s] = q
}

func (m *match) isDone() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.done
}

// leave: a pilot left mid-match (a walkover). Doesn't block.
func (m *match) leave(slot int) {
	select {
	case m.quit <- slot:
	default:
	}
}

// stop: the server is stopping. The match isn't recorded.
func (m *match) stop() {
	select {
	case m.quit <- -1:
	default:
	}
}

func (m *match) snapshotFor(c *conn) {
	select {
	case m.snapReq <- c:
	default:
	}
}

func (m *match) status() MatchStatus {
	m.mu.Lock()
	defer m.mu.Unlock()
	return MatchStatus{Mode: m.room.mode, Names: m.names, Scores: append([]int(nil), m.scores...), Target: m.room.target, Tick: m.tick, Behind: m.behind, Code: m.room.code, Since: m.started.UnixMilli()}
}

func sameInput(a, b sim.Input) bool {
	if len(a) != len(b) {
		return false
	}
	for i := range a {
		if toF(a[i]) != toF(b[i]) {
			return false
		}
	}
	return true
}

func toF(v any) float64 {
	switch x := v.(type) {
	case int64:
		return float64(x)
	case float64:
		return x
	case int:
		return float64(x)
	}
	return 0
}

func (m *match) broadcast(v any) {
	b, err := json.Marshal(v)
	if err != nil {
		return
	}
	for _, c := range m.conns {
		c.sendRaw(b)
	}
}

func (m *match) run() {
	tick := time.Second / 120
	ticker := time.NewTicker(time.Second / 60)
	defer ticker.Stop()
	for {
		select {
		case slot := <-m.quit:
			if slot >= 0 {
				m.finish("left", slot)
			} else {
				m.mu.Lock()
				m.done = true
				m.mu.Unlock()
			}
			return
		case c := <-m.snapReq:
			m.mu.Lock()
			in := m.inputs
			t := m.tick
			m.mu.Unlock()
			m.p.snaps.Add(1)
			c.send(map[string]any{"t": "snap", "k": t, "s": m.sim.Snapshot(), "in": in})
		case <-ticker.C:
			due := int64(m.p.Clock().Sub(m.t0) / tick)
			var changes [][]any
			var hash []any
			over := false
			n := 0
			m.mu.Lock()
			t := m.tick
			m.mu.Unlock()
			for t < due && !over {
				n++
				if n > 240 {
					// far behind (the machine was busy): skip ahead rather than spin
					m.t0 = m.p.Clock().Add(-time.Duration(t) * tick)
					break
				}
				k := t + 1
				m.mu.Lock()
				for s := 0; s < 2; s++ {
					m.due(s, k)
					if !sameInput(m.pending[s], m.inputs[s]) {
						m.inputs[s] = m.pending[s]
						changes = append(changes, []any{k, s, m.inputs[s]})
					}
				}
				a, b := m.inputs[0], m.inputs[1]
				m.mu.Unlock()
				start := time.Now()
				nt, isOver, err := m.sim.Step(a, b)
				m.p.stepMS.Add(float64(time.Since(start).Microseconds()) / 1000)
				if err != nil {
					m.p.errs.Add(1)
					log.Printf("port %s: step: %v", m.p.ID, err)
					m.stopWithError()
					return
				}
				t, over = nt, isOver
				if t%HashEvery == 0 && !over {
					hs := time.Now()
					hash = []any{t, m.sim.Hash()}
					m.p.hashMS.Add(float64(time.Since(hs).Microseconds()) / 1000)
				}
			}
			behind := due - t
			if behind < 0 || over {
				behind = 0
			}
			if behind > m.p.behind.Load() {
				m.p.behind.Store(behind)
			}
			if n == 0 && !over {
				continue
			}
			st := m.sim.State()
			m.mu.Lock()
			m.tick, m.scores, m.behind = t, st.Scores, behind
			// how early each pilot's inputs came, for those we heard from: their game plays
			// further ahead when they come late, and nearer when they come very early
			var early []any
			if m.heard[0] || m.heard[1] {
				early = []any{nil, nil}
				for s := 0; s < 2; s++ {
					if m.heard[s] {
						early[s], m.heard[s] = m.early[s], false
					}
				}
			}
			m.mu.Unlock()
			if changes == nil {
				changes = [][]any{}
			}
			frame := map[string]any{"t": "f", "k": t, "c": changes}
			if early != nil {
				frame["e"] = early
			}
			if hash != nil {
				frame["h"] = hash
			}
			m.broadcast(frame)
			if over {
				m.finish("score", -1)
				return
			}
		}
	}
}

func (m *match) stopWithError() {
	m.mu.Lock()
	m.done = true
	m.mu.Unlock()
	m.p.mu.Lock()
	delete(m.p.matches, m)
	m.p.mu.Unlock()
	m.broadcast(map[string]any{"t": "error", "code": "server"})
}

// finish records the match and tells both pilots. leaver is the slot that left, or -1.
func (m *match) finish(ending string, leaver int) {
	st := m.sim.State()
	m.mu.Lock()
	m.done = true
	m.mu.Unlock()
	winner := st.Winner
	if leaver >= 0 {
		winner = 1 - leaver
	}
	m.p.mu.Lock()
	delete(m.p.matches, m)
	m.p.mu.Unlock()
	m.p.finished.Add(1)
	stats := m.sim.Stats()
	rec := store.Match{Port: m.p.ID, Mode: m.room.mode, Target: st.Target, Started: m.started, Ended: m.p.Now(), Winner: winner, Ending: ending}
	for i := 0; i < 2; i++ {
		rec.Sides[i] = store.Side{Pilot: m.pilots[i], Name: m.names[i], Score: st.Scores[i]}
		if i < len(stats) {
			rec.Sides[i].Stats = stats[i]
		}
	}
	if err := m.p.st.Record(rec); err != nil {
		m.p.errs.Add(1)
		log.Printf("port %s: could not record a match: %v", m.p.ID, err)
	}
	m.broadcast(map[string]any{"t": "over", "k": st.Tick, "scores": st.Scores, "winner": winner, "ending": ending})
}
