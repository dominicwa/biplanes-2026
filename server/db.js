// The scoreboard: one SQLite file (WAL mode, so reads never wait on a write). Node's built-in
// node:sqlite, so there's nothing native to build. Only the server writes to it, one statement
// at a time, so there's nothing to lock.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS pilots (
      id TEXT PRIMARY KEY,            -- a hash of the pilot's secret token, never the token
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      seen_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mode TEXT NOT NULL,
      target INTEGER NOT NULL,
      started_at INTEGER NOT NULL,
      ended_at INTEGER NOT NULL,
      p1 TEXT NOT NULL REFERENCES pilots(id),
      p2 TEXT NOT NULL REFERENCES pilots(id),
      name1 TEXT NOT NULL,              -- the names they flew under that day
      name2 TEXT NOT NULL,
      score1 INTEGER NOT NULL,
      score2 INTEGER NOT NULL,
      winner INTEGER NOT NULL,          -- 0 or 1, or -1 for a draw
      ending TEXT NOT NULL              -- 'score', or 'left' when a pilot left early
    );
    CREATE INDEX IF NOT EXISTS matches_mode ON matches (mode, ended_at);
  `);

  const upsertPilot = db.prepare(`INSERT INTO pilots (id, name, created_at, seen_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET name = excluded.name, seen_at = excluded.seen_at`);
  const insertMatch = db.prepare(`INSERT INTO matches (mode, target, started_at, ended_at, p1, p2, name1, name2, score1, score2, winner, ending)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  // wins and losses by name, as on an arcade machine (whoever flies under a name adds to it),
  // shown as it was last spelt; over every match in one mode, or all of them
  const board = (where) => db.prepare(`
    WITH sides AS (
      SELECT name1 AS name, mode, ended_at AS at, score1 AS pts, winner = 0 AS won, winner = 1 AS lost FROM matches
      UNION ALL
      SELECT name2, mode, ended_at, score2, winner = 1, winner = 0 FROM matches
    )
    SELECT name, MAX(at) AS at, COUNT(*) AS played, SUM(won) AS won, SUM(lost) AS lost, SUM(pts) AS points
    FROM sides ${where}
    GROUP BY lower(name) ORDER BY won DESC, (SUM(won) * 1.0 / COUNT(*)) DESC, points DESC, lower(name) LIMIT ?`);
  const boardAll = board(''), boardMode = board('WHERE mode = ?');
  const recent = (where) => db.prepare(`SELECT mode, ended_at AS at, name1, name2, score1, score2, winner, ending FROM matches ${where} ORDER BY ended_at DESC, id DESC LIMIT ?`);
  const recentAll = recent(''), recentMode = recent('WHERE mode = ?');

  return {
    pilot(id, name, now = Date.now()) { upsertPilot.run(id, name, now, now); },
    /** Record a finished match: `m` has mode, target, startedAt, pilots [{id, name}], scores, winner, ending. */
    record(m, now = Date.now()) {
      insertMatch.run(m.mode, m.target, m.startedAt, now, m.pilots[0].id, m.pilots[1].id, m.pilots[0].name, m.pilots[1].name, m.scores[0], m.scores[1], m.winner, m.ending);
    },
    /** The top pilots and the latest matches, in one mode or (no mode) all of them. */
    scoreboard(mode, limit = 20) {
      const top = mode ? boardMode.all(mode, limit) : boardAll.all(limit);
      const last = mode ? recentMode.all(mode, limit) : recentAll.all(limit);
      return { top: top.map(({ at, ...r }) => r), recent: last.map((r) => ({ ...r })) };
    },
    close() { db.close(); },
  };
}
