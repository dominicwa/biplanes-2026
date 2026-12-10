// Package store is the Pilot Server's one SQLite file (WAL mode): pilots and their data, the
// game ports and their settings, every match, the ratings and the server's own settings.
// Pure Go SQLite (modernc.org/sqlite), so the server is one binary with nothing to install.
package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"os"
	"path/filepath"
	"strings"
	"time"

	_ "modernc.org/sqlite"
)

// Store is the database.
type Store struct{ db *sql.DB }

const schema = `
CREATE TABLE IF NOT EXISTS pilots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,                 -- as they spell it
  name_key TEXT NOT NULL UNIQUE,      -- lower case, for "is it taken?"
  code_hash TEXT NOT NULL,            -- argon2id of their Pilot Code, never the code
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,        -- sha256 of the token the game keeps, never the token
  pilot_id INTEGER NOT NULL REFERENCES pilots(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  seen INTEGER NOT NULL
);
-- anything a pilot keeps: scope 'pilot' follows them into every game, a game's id is that game's
CREATE TABLE IF NOT EXISTS pilot_data (
  pilot_id INTEGER NOT NULL REFERENCES pilots(id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,                -- JSON
  updated INTEGER NOT NULL,
  PRIMARY KEY (pilot_id, scope, key)
);
CREATE TABLE IF NOT EXISTS lockouts (
  key TEXT PRIMARY KEY,               -- 'name:<name_key>' or 'ip:<address>'
  fails INTEGER NOT NULL,
  rounds INTEGER NOT NULL,
  until INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ports (
  id TEXT PRIMARY KEY,                -- 'biplanes', 'biplanes-2', ...
  game TEXT NOT NULL,                 -- 'biplanes-2026'
  title TEXT NOT NULL,
  addr TEXT NOT NULL,                 -- where it listens, ':8787'
  enabled INTEGER NOT NULL,
  password_hash TEXT NOT NULL,        -- for the game's ?admin console ('' = no console)
  settings TEXT NOT NULL              -- JSON
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  port TEXT NOT NULL,
  mode TEXT NOT NULL,
  target INTEGER NOT NULL,
  started INTEGER NOT NULL,
  ended INTEGER NOT NULL,
  pilot1 INTEGER REFERENCES pilots(id) ON DELETE SET NULL,  -- NULL: not a reserved name
  pilot2 INTEGER REFERENCES pilots(id) ON DELETE SET NULL,
  name1 TEXT NOT NULL,
  name2 TEXT NOT NULL,
  score1 INTEGER NOT NULL,
  score2 INTEGER NOT NULL,
  winner INTEGER NOT NULL,            -- 0, 1, or -1 for a draw
  ending TEXT NOT NULL,               -- 'score', or 'left' when a pilot left early
  stats TEXT NOT NULL                 -- JSON: what each pilot did
);
CREATE INDEX IF NOT EXISTS matches_port_ended ON matches (port, ended);
CREATE INDEX IF NOT EXISTS matches_pilot1 ON matches (pilot1);
CREATE INDEX IF NOT EXISTS matches_pilot2 ON matches (pilot2);
-- skill ratings (Elo), per port; mode '' is every mode together
CREATE TABLE IF NOT EXISTS ratings (
  port TEXT NOT NULL,
  mode TEXT NOT NULL,
  pilot_id INTEGER NOT NULL REFERENCES pilots(id) ON DELETE CASCADE,
  rating REAL NOT NULL,
  games INTEGER NOT NULL,
  PRIMARY KEY (port, mode, pilot_id)
);
`

// Open opens (or makes) the database at path.
func Open(path string) (*Store, error) {
	if path != ":memory:" {
		if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
			return nil, err
		}
	}
	dsn := "file:" + path + "?_pragma=journal_mode(WAL)&_pragma=synchronous(NORMAL)&_pragma=busy_timeout(5000)&_pragma=foreign_keys(ON)"
	if path == ":memory:" {
		dsn = "file::memory:?_pragma=foreign_keys(ON)"
	}
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		return nil, err
	}
	// one connection: SQLite takes one writer at a time anyway, and :memory: needs it
	db.SetMaxOpenConns(1)
	if _, err := db.Exec(schema); err != nil {
		db.Close()
		return nil, fmt.Errorf("schema: %w", err)
	}
	return &Store{db: db}, nil
}

// Close closes the database.
func (s *Store) Close() error { return s.db.Close() }

// ms is now in milliseconds, the time unit everywhere in the database.
func ms(t time.Time) int64 { return t.UnixMilli() }

// NameKey is how names are compared: case and spacing don't count.
func NameKey(name string) string { return strings.Join(strings.Fields(strings.ToLower(name)), " ") }

// ---- pilots ----

// Pilot is a reserved name.
type Pilot struct {
	ID       int64
	Name     string
	CodeHash string
}

var ErrNotFound = errors.New("not found")

// PilotByName finds a reserved name.
func (s *Store) PilotByName(name string) (*Pilot, error) {
	p := &Pilot{}
	err := s.db.QueryRow(`SELECT id, name, code_hash FROM pilots WHERE name_key = ?`, NameKey(name)).Scan(&p.ID, &p.Name, &p.CodeHash)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return p, err
}

// PilotByID finds a pilot.
func (s *Store) PilotByID(id int64) (*Pilot, error) {
	p := &Pilot{}
	err := s.db.QueryRow(`SELECT id, name, code_hash FROM pilots WHERE id = ?`, id).Scan(&p.ID, &p.Name, &p.CodeHash)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return p, err
}

// CreatePilot reserves a name. It fails if someone got there first.
func (s *Store) CreatePilot(name, codeHash string, now time.Time) (*Pilot, error) {
	res, err := s.db.Exec(`INSERT INTO pilots (name, name_key, code_hash, created, seen) VALUES (?, ?, ?, ?, ?)`, name, NameKey(name), codeHash, ms(now), ms(now))
	if err != nil {
		return nil, err
	}
	id, _ := res.LastInsertId()
	return &Pilot{ID: id, Name: name, CodeHash: codeHash}, nil
}

// SeenPilot notes a pilot was about (and how they spell their name now).
func (s *Store) SeenPilot(id int64, name string, now time.Time) error {
	_, err := s.db.Exec(`UPDATE pilots SET seen = ?, name = CASE WHEN name_key = ? THEN ? ELSE name END WHERE id = ?`, ms(now), NameKey(name), name, id)
	return err
}

// CountPilots is how many names are reserved.
func (s *Store) CountPilots() (n int64) {
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM pilots`).Scan(&n)
	return
}

// AddSession keeps (the hash of) a token that logs a pilot straight in next time.
func (s *Store) AddSession(tokenHash string, pilot int64, now time.Time) error {
	_, err := s.db.Exec(`INSERT INTO sessions (token_hash, pilot_id, created, seen) VALUES (?, ?, ?, ?)`, tokenHash, pilot, ms(now), ms(now))
	return err
}

// Session finds the pilot a token belongs to.
func (s *Store) Session(tokenHash string, now time.Time) (*Pilot, error) {
	var id int64
	err := s.db.QueryRow(`SELECT pilot_id FROM sessions WHERE token_hash = ?`, tokenHash).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	_, _ = s.db.Exec(`UPDATE sessions SET seen = ? WHERE token_hash = ?`, ms(now), tokenHash)
	return s.PilotByID(id)
}

// DropSession logs a token out.
func (s *Store) DropSession(tokenHash string) error {
	_, err := s.db.Exec(`DELETE FROM sessions WHERE token_hash = ?`, tokenHash)
	return err
}

// ---- pilot data ----

// GetData reads one thing a pilot keeps (JSON), or "" if there's nothing.
func (s *Store) GetData(pilot int64, scope, key string) (string, error) {
	var v string
	err := s.db.QueryRow(`SELECT value FROM pilot_data WHERE pilot_id = ? AND scope = ? AND key = ?`, pilot, scope, key).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return v, err
}

// AllData is everything a pilot keeps in one scope.
func (s *Store) AllData(pilot int64, scope string) (map[string]json.RawMessage, error) {
	rows, err := s.db.Query(`SELECT key, value FROM pilot_data WHERE pilot_id = ? AND scope = ?`, pilot, scope)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]json.RawMessage{}
	for rows.Next() {
		var k, v string
		if err := rows.Scan(&k, &v); err != nil {
			return nil, err
		}
		out[k] = json.RawMessage(v)
	}
	return out, rows.Err()
}

// SetData keeps something for a pilot (value is JSON; "" or "null" deletes it).
func (s *Store) SetData(pilot int64, scope, key, value string, now time.Time) error {
	if value == "" || value == "null" {
		_, err := s.db.Exec(`DELETE FROM pilot_data WHERE pilot_id = ? AND scope = ? AND key = ?`, pilot, scope, key)
		return err
	}
	_, err := s.db.Exec(`INSERT INTO pilot_data (pilot_id, scope, key, value, updated) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (pilot_id, scope, key) DO UPDATE SET value = excluded.value, updated = excluded.updated`, pilot, scope, key, value, ms(now))
	return err
}

// ---- lockouts ----

// Lockout is how a name or address is doing with wrong codes.
type Lockout struct {
	Key    string `json:"key"`
	Fails  int    `json:"fails"`
	Rounds int    `json:"rounds"`
	Until  int64  `json:"until"`
}

// GetLockout reads one ("" key means none yet).
func (s *Store) GetLockout(key string) (Lockout, error) {
	l := Lockout{Key: key}
	err := s.db.QueryRow(`SELECT fails, rounds, until FROM lockouts WHERE key = ?`, key).Scan(&l.Fails, &l.Rounds, &l.Until)
	if errors.Is(err, sql.ErrNoRows) {
		return l, nil
	}
	return l, err
}

// PutLockout saves one.
func (s *Store) PutLockout(l Lockout, now time.Time) error {
	_, err := s.db.Exec(`INSERT INTO lockouts (key, fails, rounds, until, updated) VALUES (?, ?, ?, ?, ?)
		ON CONFLICT (key) DO UPDATE SET fails = excluded.fails, rounds = excluded.rounds, until = excluded.until, updated = excluded.updated`, l.Key, l.Fails, l.Rounds, l.Until, ms(now))
	return err
}

// ClearLockout forgets one (a right code, or the admin).
func (s *Store) ClearLockout(key string) error {
	_, err := s.db.Exec(`DELETE FROM lockouts WHERE key = ?`, key)
	return err
}

// Lockouts lists the ones with wrong codes against them, most recent first.
func (s *Store) Lockouts(limit int) ([]Lockout, error) {
	rows, err := s.db.Query(`SELECT key, fails, rounds, until FROM lockouts ORDER BY updated DESC LIMIT ?`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Lockout
	for rows.Next() {
		var l Lockout
		if err := rows.Scan(&l.Key, &l.Fails, &l.Rounds, &l.Until); err != nil {
			return nil, err
		}
		out = append(out, l)
	}
	return out, rows.Err()
}

// ---- ports and settings ----

// Port is one running copy of a game.
type Port struct {
	ID           string          `json:"id"`
	Game         string          `json:"game"`
	Title        string          `json:"title"`
	Addr         string          `json:"addr"`
	Enabled      bool            `json:"enabled"`
	PasswordHash string          `json:"-"`
	Settings     json.RawMessage `json:"settings"`
}

// Ports lists them all.
func (s *Store) Ports() ([]Port, error) {
	rows, err := s.db.Query(`SELECT id, game, title, addr, enabled, password_hash, settings FROM ports ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Port
	for rows.Next() {
		var p Port
		var settings string
		if err := rows.Scan(&p.ID, &p.Game, &p.Title, &p.Addr, &p.Enabled, &p.PasswordHash, &settings); err != nil {
			return nil, err
		}
		p.Settings = json.RawMessage(settings)
		out = append(out, p)
	}
	return out, rows.Err()
}

// SavePort adds or updates one.
func (s *Store) SavePort(p Port) error {
	if len(p.Settings) == 0 {
		p.Settings = json.RawMessage("{}")
	}
	_, err := s.db.Exec(`INSERT INTO ports (id, game, title, addr, enabled, password_hash, settings) VALUES (?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT (id) DO UPDATE SET game = excluded.game, title = excluded.title, addr = excluded.addr, enabled = excluded.enabled,
		password_hash = excluded.password_hash, settings = excluded.settings`, p.ID, p.Game, p.Title, p.Addr, p.Enabled, p.PasswordHash, string(p.Settings))
	return err
}

// Setting reads one of the server's own settings ("" if unset).
func (s *Store) Setting(key string) string {
	var v string
	_ = s.db.QueryRow(`SELECT value FROM settings WHERE key = ?`, key).Scan(&v)
	return v
}

// SetSetting saves one.
func (s *Store) SetSetting(key, value string) error {
	_, err := s.db.Exec(`INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value)
	return err
}

// ---- matches, ratings and scoreboards ----

// Side is one pilot in a match.
type Side struct {
	Pilot int64 // 0: not a reserved name
	Name  string
	Score int
	Stats map[string]any
}

// Match is a finished match, for the log.
type Match struct {
	Port    string
	Mode    string
	Target  int
	Started time.Time
	Ended   time.Time
	Sides   [2]Side
	Winner  int    // 0, 1 or -1
	Ending  string // 'score' or 'left'
}

const (
	startRating = 1000.0
	kFactor     = 32.0
)

func nullID(id int64) any {
	if id == 0 {
		return nil
	}
	return id
}

// Record logs a finished match and updates the ratings of its reserved pilots.
func (s *Store) Record(m Match) error {
	stats, _ := json.Marshal([]map[string]any{m.Sides[0].Stats, m.Sides[1].Stats})
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`INSERT INTO matches (port, mode, target, started, ended, pilot1, pilot2, name1, name2, score1, score2, winner, ending, stats)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, m.Port, m.Mode, m.Target, ms(m.Started), ms(m.Ended),
		nullID(m.Sides[0].Pilot), nullID(m.Sides[1].Pilot), m.Sides[0].Name, m.Sides[1].Name, m.Sides[0].Score, m.Sides[1].Score,
		m.Winner, m.Ending, string(stats)); err != nil {
		return err
	}
	// Elo: overall, and in this mode. A pilot without a reserved name counts as a new pilot.
	for _, mode := range []string{"", m.Mode} {
		var r [2]float64
		var g [2]int
		for i, sd := range m.Sides {
			r[i] = startRating
			if sd.Pilot != 0 {
				_ = tx.QueryRow(`SELECT rating, games FROM ratings WHERE port = ? AND mode = ? AND pilot_id = ?`, m.Port, mode, sd.Pilot).Scan(&r[i], &g[i])
			}
		}
		for i, sd := range m.Sides {
			if sd.Pilot == 0 {
				continue
			}
			expect := 1 / (1 + math.Pow(10, (r[1-i]-r[i])/400))
			got := 0.5
			if m.Winner == i {
				got = 1
			} else if m.Winner == 1-i {
				got = 0
			}
			if _, err := tx.Exec(`INSERT INTO ratings (port, mode, pilot_id, rating, games) VALUES (?, ?, ?, ?, ?)
				ON CONFLICT (port, mode, pilot_id) DO UPDATE SET rating = excluded.rating, games = excluded.games`,
				m.Port, mode, sd.Pilot, r[i]+kFactor*(got-expect), g[i]+1); err != nil {
				return err
			}
		}
	}
	return tx.Commit()
}

// Row is one pilot on a board.
type Row struct {
	Rank   int     `json:"rank"`
	Name   string  `json:"name"`
	Played int     `json:"played"`
	Won    int     `json:"won"`
	Lost   int     `json:"lost"`
	Points int     `json:"points"`
	Rating float64 `json:"rating,omitempty"`
	Me     bool    `json:"me,omitempty"`
}

// Recent is one of the latest matches.
type Recent struct {
	Mode   string `json:"mode"`
	At     int64  `json:"at"`
	Name1  string `json:"name1"`
	Name2  string `json:"name2"`
	Score1 int    `json:"score1"`
	Score2 int    `json:"score2"`
	Winner int    `json:"winner"`
	Ending string `json:"ending"`
}

// Board is one scoreboard: the top pilots, the asker's own row if they're further down, and
// the latest matches.
type Board struct {
	Period    string   `json:"period"`
	From      int64    `json:"from,omitempty"`
	MinPlayed int      `json:"minPlayed"`
	Top       []Row    `json:"top"`
	Me        *Row     `json:"me,omitempty"`
	Recent    []Recent `json:"recent"`
}

// PeriodStart is when This Week (from Monday, UTC) or This Month began.
func PeriodStart(period string, now time.Time) time.Time {
	now = now.UTC()
	day := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.UTC)
	switch period {
	case "week":
		back := (int(day.Weekday()) + 6) % 7 // days since Monday
		return day.AddDate(0, 0, -back)
	case "month":
		return time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	}
	return time.Time{}
}

// Scoreboard is a board for a port: period is "week", "month" or "all"; mode "" is every mode.
// Only reserved names are ranked, and only matches with at least one are listed. `me` is a
// pilot (0 for nobody) to show even when they're outside the top.
func (s *Store) Scoreboard(port, period, mode string, me int64, top, minWeek, minAll int, now time.Time) (*Board, error) {
	b := &Board{Period: period, Top: []Row{}, Recent: []Recent{}}
	modeWhere, args := "", []any{port}
	if mode != "" {
		modeWhere = " AND mode = ?"
		args = append(args, mode)
	}
	var all []Row
	var ids []int64
	if period == "all" {
		b.MinPlayed = minAll
		q := `SELECT r.pilot_id, p.name, r.rating, r.games,
			(SELECT COUNT(*) FROM matches m WHERE m.port = r.port` + strings.ReplaceAll(modeWhere, "mode", "m.mode") + ` AND ((m.pilot1 = r.pilot_id AND m.winner = 0) OR (m.pilot2 = r.pilot_id AND m.winner = 1))),
			(SELECT COUNT(*) FROM matches m WHERE m.port = r.port` + strings.ReplaceAll(modeWhere, "mode", "m.mode") + ` AND ((m.pilot1 = r.pilot_id AND m.winner = 1) OR (m.pilot2 = r.pilot_id AND m.winner = 0))),
			(SELECT COALESCE(SUM(CASE WHEN m.pilot1 = r.pilot_id THEN m.score1 ELSE m.score2 END), 0) FROM matches m WHERE m.port = r.port` + strings.ReplaceAll(modeWhere, "mode", "m.mode") + ` AND (m.pilot1 = r.pilot_id OR m.pilot2 = r.pilot_id))
			FROM ratings r JOIN pilots p ON p.id = r.pilot_id
			WHERE r.port = ? AND r.mode = ? AND r.games >= ? ORDER BY r.rating DESC, r.games DESC, p.name_key`
		qa := []any{}
		for i := 0; i < 3; i++ {
			if mode != "" {
				qa = append(qa, mode)
			}
		}
		qa = append(qa, port, mode, minAll)
		rows, err := s.db.Query(q, qa...)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var r Row
			var id int64
			if err := rows.Scan(&id, &r.Name, &r.Rating, &r.Played, &r.Won, &r.Lost, &r.Points); err != nil {
				rows.Close()
				return nil, err
			}
			r.Rating = math.Round(r.Rating)
			all = append(all, r)
			ids = append(ids, id)
		}
		rows.Close()
	} else {
		from := PeriodStart(period, now)
		b.From = ms(from)
		b.MinPlayed = minWeek
		q := `WITH sides AS (
				SELECT pilot1 AS id, score1 AS pts, winner = 0 AS won, winner = 1 AS lost FROM matches WHERE port = ? AND ended >= ?` + modeWhere + ` AND pilot1 IS NOT NULL
				UNION ALL
				SELECT pilot2, score2, winner = 1, winner = 0 FROM matches WHERE port = ? AND ended >= ?` + modeWhere + ` AND pilot2 IS NOT NULL
			)
			SELECT sides.id, p.name, COUNT(*), SUM(won), SUM(lost), SUM(pts) FROM sides JOIN pilots p ON p.id = sides.id
			GROUP BY sides.id HAVING COUNT(*) >= ?
			ORDER BY SUM(won) DESC, SUM(won) * 1.0 / COUNT(*) DESC, SUM(pts) DESC, p.name_key`
		qa := []any{port, ms(from)}
		if mode != "" {
			qa = append(qa, mode)
		}
		qa = append(qa, port, ms(from))
		if mode != "" {
			qa = append(qa, mode)
		}
		qa = append(qa, minWeek)
		rows, err := s.db.Query(q, qa...)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var r Row
			var id int64
			if err := rows.Scan(&id, &r.Name, &r.Played, &r.Won, &r.Lost, &r.Points); err != nil {
				rows.Close()
				return nil, err
			}
			all = append(all, r)
			ids = append(ids, id)
		}
		rows.Close()
	}
	for i := range all {
		all[i].Rank = i + 1
		all[i].Me = me != 0 && ids[i] == me
		if i < top {
			b.Top = append(b.Top, all[i])
		} else if all[i].Me {
			r := all[i]
			b.Me = &r
		}
	}
	// the latest matches with at least one reserved name in them
	q := `SELECT mode, ended, name1, name2, score1, score2, winner, ending FROM matches
		WHERE port = ?` + modeWhere + ` AND (pilot1 IS NOT NULL OR pilot2 IS NOT NULL)`
	if period != "all" {
		q += ` AND ended >= ?`
		args = append(args, b.From)
	}
	q += ` ORDER BY ended DESC, id DESC LIMIT ?`
	args = append(args, top)
	rows, err := s.db.Query(q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var r Recent
		if err := rows.Scan(&r.Mode, &r.At, &r.Name1, &r.Name2, &r.Score1, &r.Score2, &r.Winner, &r.Ending); err != nil {
			return nil, err
		}
		b.Recent = append(b.Recent, r)
	}
	return b, rows.Err()
}

// MatchCount is how many matches a port has logged.
func (s *Store) MatchCount(port string) (n int64) {
	_ = s.db.QueryRow(`SELECT COUNT(*) FROM matches WHERE port = ?`, port).Scan(&n)
	return
}
