// Package sim runs Biplanes 2026's own simulation (src/, bundled into sim.js by
// scripts/build-sim.js) in goja, a JavaScript engine written in Go. Each match gets its own
// runtime, so matches run in parallel; a runtime is not safe to share between goroutines.
package sim

import (
	_ "embed"
	"fmt"
	"sync"

	"github.com/dop251/goja"
)

//go:embed sim.js
var source string

var (
	compileOnce sync.Once
	program     *goja.Program
	compileErr  error
	info        Info
)

// Info is what the bundled game says about itself.
type Info struct {
	Version       string
	Protocol      int
	Targets       []int
	DefaultTarget int
	NameMax       int
	Modes         []string
}

func load() error {
	compileOnce.Do(func() {
		program, compileErr = goja.Compile("sim.js", source, true)
		if compileErr != nil {
			return
		}
		vm, err := newVM()
		if err != nil {
			compileErr = err
			return
		}
		ps := vm.Get("PilotSim").ToObject(vm)
		info.Version = ps.Get("version").String()
		info.Protocol = int(ps.Get("protocol").ToInteger())
		info.DefaultTarget = int(ps.Get("defaultTarget").ToInteger())
		info.NameMax = int(ps.Get("nameMax").ToInteger())
		_ = vm.ExportTo(ps.Get("targets"), &info.Targets)
		_ = vm.ExportTo(ps.Get("modes"), &info.Modes)
	})
	return compileErr
}

func newVM() (*goja.Runtime, error) {
	vm := goja.New()
	vm.SetFieldNameMapper(goja.TagFieldNameMapper("json", true))
	if _, err := vm.RunProgram(program); err != nil {
		return nil, fmt.Errorf("sim.js: %w", err)
	}
	return vm, nil
}

// About returns what the bundled game says about itself (its version, modes and so on).
func About() (Info, error) {
	if err := load(); err != nil {
		return Info{}, err
	}
	return info, nil
}

// Input is one plane's controls as the stream carries them: [turn, throttle, fire, alt, cycle].
type Input []any

// State is where a match is.
type State struct {
	Tick   int64 `json:"tick"`
	Over   bool  `json:"over"`
	Winner int   `json:"winner"`
	Scores []int `json:"scores"`
	Target int   `json:"target"`
}

// Match is one match's world, in a runtime of its own.
type Match struct {
	vm                                                   *goja.Runtime
	ps                                                   *goja.Object
	world                                                goja.Value
	step, state, hash, snapshot, stats, input, cleanName goja.Callable
}

func fn(vm *goja.Runtime, o *goja.Object, name string) goja.Callable {
	f, ok := goja.AssertFunction(o.Get(name))
	if !ok {
		panic("sim.js: no PilotSim." + name)
	}
	return f
}

// Engine is a runtime for the helpers that don't need a world (names and inputs).
type Engine struct {
	mu sync.Mutex
	m  *Match
}

// NewEngine makes a runtime for CleanName and NormaliseInput, safe to share.
func NewEngine() (*Engine, error) {
	m, err := newMatch()
	if err != nil {
		return nil, err
	}
	return &Engine{m: m}, nil
}

// CleanName tidies a pilot's name the way the game does.
func (e *Engine) CleanName(s string) string {
	e.mu.Lock()
	defer e.mu.Unlock()
	v, err := e.m.cleanName(goja.Undefined(), e.m.vm.ToValue(s))
	if err != nil {
		return "Pilot"
	}
	return v.String()
}

// NormaliseInput turns anything a player sent into a proper input.
func (e *Engine) NormaliseInput(a any) Input {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.m.Input(a)
}

func newMatch() (*Match, error) {
	if err := load(); err != nil {
		return nil, err
	}
	vm, err := newVM()
	if err != nil {
		return nil, err
	}
	ps := vm.Get("PilotSim").ToObject(vm)
	return &Match{
		vm: vm, ps: ps,
		step: fn(vm, ps, "step"), state: fn(vm, ps, "state"), hash: fn(vm, ps, "hash"),
		snapshot: fn(vm, ps, "snapshot"), stats: fn(vm, ps, "stats"), input: fn(vm, ps, "input"),
		cleanName: fn(vm, ps, "cleanName"),
	}, nil
}

// NewMatch starts a match: `mode` played to `target`, from `seed`.
func NewMatch(mode string, target int, seed int64) (*Match, error) {
	m, err := newMatch()
	if err != nil {
		return nil, err
	}
	create := fn(m.vm, m.ps, "create")
	m.world, err = create(goja.Undefined(), m.vm.ToValue(mode), m.vm.ToValue(target), m.vm.ToValue(seed))
	if err != nil {
		return nil, err
	}
	return m, nil
}

// js turns a Go value into a plain JavaScript one (a real array, not a wrapped Go slice).
func (m *Match) js(a any) goja.Value {
	switch v := a.(type) {
	case []any:
		items := make([]any, len(v))
		for i, x := range v {
			items[i] = m.js(x)
		}
		return m.vm.NewArray(items...)
	case Input:
		return m.js([]any(v))
	default:
		return m.vm.ToValue(v)
	}
}

// Input normalises an input in this match's runtime.
func (m *Match) Input(a any) Input {
	v, err := m.input(goja.Undefined(), m.js(a))
	if err != nil {
		return Input{0, 0, 0, 0, 0}
	}
	var out []any
	_ = m.vm.ExportTo(v, &out)
	return Input(out)
}

// Step runs one tick with both planes' inputs, and returns the new tick and whether the match
// is over (the simulation stops counting once it is).
func (m *Match) Step(a, b Input) (int64, bool, error) {
	v, err := m.step(goja.Undefined(), m.world, m.js([]any(a)), m.js([]any(b)))
	if err != nil {
		return 0, false, err
	}
	t := v.ToInteger()
	if t < 0 {
		return -t, true, nil
	}
	return t, false, nil
}

// State says where the match is.
func (m *Match) State() State {
	v, err := m.state(goja.Undefined(), m.world)
	var s State
	if err == nil {
		_ = m.vm.ExportTo(v, &s)
	}
	return s
}

// Hash is a 32-bit hash of the world, the same one the game computes.
func (m *Match) Hash() uint32 {
	v, err := m.hash(goja.Undefined(), m.world)
	if err != nil {
		return 0
	}
	return uint32(v.ToInteger())
}

// Snapshot is the whole world as the game's restore() reads it.
func (m *Match) Snapshot() string {
	v, err := m.snapshot(goja.Undefined(), m.world)
	if err != nil {
		return ""
	}
	return v.String()
}

// Stats is what each pilot did (kills, eagle hits and so on), as JSON-ready values.
func (m *Match) Stats() []map[string]any {
	v, err := m.stats(goja.Undefined(), m.world)
	var out []map[string]any
	if err == nil {
		_ = m.vm.ExportTo(v, &out)
	}
	return out
}
