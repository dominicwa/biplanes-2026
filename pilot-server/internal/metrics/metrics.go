// Package metrics keeps the numbers worth watching: how long a match tick takes, how far a
// match falls behind, CPU and memory, players and matches. The admin UI shows them, and
// /metrics gives them in Prometheus's text format for anyone who wants graphs.
package metrics

import (
	"fmt"
	"io"
	"runtime"
	"sort"
	"strings"
	"sync"
	"syscall"
	"time"
)

// Window keeps the last n samples of something (a tick's duration in ms, say).
type Window struct {
	mu   sync.Mutex
	vals []float64
	next int
	full bool
}

// NewWindow keeps n samples.
func NewWindow(n int) *Window { return &Window{vals: make([]float64, n)} }

// Add one sample.
func (w *Window) Add(v float64) {
	w.mu.Lock()
	w.vals[w.next] = v
	w.next = (w.next + 1) % len(w.vals)
	if w.next == 0 {
		w.full = true
	}
	w.mu.Unlock()
}

// Summary of a window.
type Summary struct {
	Count int     `json:"count"`
	Avg   float64 `json:"avg"`
	P95   float64 `json:"p95"`
	Max   float64 `json:"max"`
}

// Summary of the samples so far.
func (w *Window) Summary() Summary {
	w.mu.Lock()
	n := w.next
	if w.full {
		n = len(w.vals)
	}
	vs := append([]float64(nil), w.vals[:n]...)
	w.mu.Unlock()
	if n == 0 {
		return Summary{}
	}
	sort.Float64s(vs)
	sum := 0.0
	for _, v := range vs {
		sum += v
	}
	return Summary{Count: n, Avg: sum / float64(n), P95: vs[(n*95)/100], Max: vs[n-1]}
}

var started = time.Now()

// Process is the server's own numbers.
type Process struct {
	UptimeS    float64 `json:"uptimeS"`
	CPUSeconds float64 `json:"cpuSeconds"`
	CPUPercent float64 `json:"cpuPercent"` // over the last minute or so, of one core
	HeapMB     float64 `json:"heapMB"`
	SysMB      float64 `json:"sysMB"`
	Goroutines int     `json:"goroutines"`
	Cores      int     `json:"cores"`
}

var cpuMu sync.Mutex
var cpuLast struct {
	at  time.Time
	cpu float64
	pct float64
}

func cpuSeconds() float64 {
	var ru syscall.Rusage
	if err := syscall.Getrusage(syscall.RUSAGE_SELF, &ru); err != nil {
		return 0
	}
	tv := func(t syscall.Timeval) float64 { return float64(t.Sec) + float64(t.Usec)/1e6 }
	return tv(ru.Utime) + tv(ru.Stime)
}

// ReadProcess reads the process numbers now.
func ReadProcess() Process {
	var m runtime.MemStats
	runtime.ReadMemStats(&m)
	cpu := cpuSeconds()
	cpuMu.Lock()
	now := time.Now()
	if cpuLast.at.IsZero() {
		cpuLast.at, cpuLast.cpu = started, 0
	}
	if dt := now.Sub(cpuLast.at).Seconds(); dt >= 5 {
		cpuLast.pct = 100 * (cpu - cpuLast.cpu) / dt
		cpuLast.at, cpuLast.cpu = now, cpu
	}
	pct := cpuLast.pct
	cpuMu.Unlock()
	return Process{
		UptimeS: time.Since(started).Seconds(), CPUSeconds: cpu, CPUPercent: pct,
		HeapMB: float64(m.HeapAlloc) / (1 << 20), SysMB: float64(m.Sys) / (1 << 20),
		Goroutines: runtime.NumGoroutine(), Cores: runtime.NumCPU(),
	}
}

// Sample is one number for Prometheus.
type Sample struct {
	Name   string
	Help   string
	Labels map[string]string
	Value  float64
}

// WritePrometheus writes samples in Prometheus's text format.
func WritePrometheus(w io.Writer, samples []Sample) {
	// every sample of a metric together, in the order the metrics first appear
	first := map[string]int{}
	for i, s := range samples {
		if _, ok := first[s.Name]; !ok {
			first[s.Name] = i
		}
	}
	samples = append([]Sample(nil), samples...)
	sort.SliceStable(samples, func(i, j int) bool { return first[samples[i].Name] < first[samples[j].Name] })
	helped := map[string]bool{}
	for _, s := range samples {
		if !helped[s.Name] {
			helped[s.Name] = true
			kind := "gauge"
			if strings.HasSuffix(s.Name, "_total") {
				kind = "counter"
			}
			fmt.Fprintf(w, "# HELP %s %s\n# TYPE %s %s\n", s.Name, s.Help, s.Name, kind)
		}
		var ls []string
		for k, v := range s.Labels {
			ls = append(ls, fmt.Sprintf(`%s=%q`, k, v))
		}
		sort.Strings(ls)
		label := ""
		if len(ls) > 0 {
			label = "{" + strings.Join(ls, ",") + "}"
		}
		fmt.Fprintf(w, "%s%s %g\n", s.Name, label, s.Value)
	}
}

// ProcessSamples is the process numbers for Prometheus.
func ProcessSamples(p Process) []Sample {
	return []Sample{
		{"pilot_uptime_seconds", "Seconds since the server started.", nil, p.UptimeS},
		{"pilot_cpu_seconds", "CPU time used.", nil, p.CPUSeconds},
		{"pilot_cpu_percent", "CPU use lately, as a percentage of one core.", nil, p.CPUPercent},
		{"pilot_heap_megabytes", "Go heap in use.", nil, p.HeapMB},
		{"pilot_sys_megabytes", "Memory taken from the system.", nil, p.SysMB},
		{"pilot_goroutines", "Goroutines running.", nil, float64(p.Goroutines)},
		{"pilot_cores", "CPU cores.", nil, float64(p.Cores)},
	}
}

// Counters turns a map of counts into samples named prefix_<snake_case key>_total, in key order.
func Counters(prefix, help string, counts map[string]int64, labels map[string]string) []Sample {
	keys := make([]string, 0, len(counts))
	for k := range counts {
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var out []Sample
	for _, k := range keys {
		var b strings.Builder
		for _, r := range k {
			if r >= 'A' && r <= 'Z' {
				b.WriteByte('_')
				r += 'a' - 'A'
			}
			b.WriteRune(r)
		}
		out = append(out, Sample{Name: prefix + b.String() + "_total", Help: help + k + ".", Labels: labels, Value: float64(counts[k])})
	}
	return out
}
