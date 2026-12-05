// Matchmaking and the matches themselves. A pilot connects, says hello, then either joins the
// queue for a mode (Quick Match), hosts a private match (and gets a code to share) or joins one
// with a code. The server runs every match's simulation itself, at the game's 120 ticks a second:
// it is the clock and the referee. Players send their controls; the server stamps each change
// with the tick it lands on and passes the stream to both players, whose own copies of the
// simulation play it back. Every second it adds a hash of its world, so a player whose world has
// drifted can ask for the server's.

import { createHash, randomInt } from 'node:crypto';
import { MODES } from '../src/config.js';
import { createWorld, stepWorld, TICK } from '../src/sim/world.js';
import { VERSION } from '../src/version.js';
import { NET_PROTOCOL, ONLINE_TARGETS, ONLINE_TARGET, onlineConfig, cleanName, encodeInput, decodeInput, snapshot, hashWorld } from '../src/net/sync.js';

/** How often (in ticks) the server sends a hash of its world. */
export const HASH_EVERY = 120;
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const IDLE = encodeInput({});

/**
 * The lobby. `db` is the scoreboard (see db.js); `now()` is a clock in milliseconds and
 * `log(...)` prints. Call `connect(conn)` for each socket (`conn.send(string)`,
 * `conn.close()`) and `pump()` often (the server does it 60 times a second).
 */
export function makeLobby({ db, now = () => performance.now(), log = () => {} } = {}) {
  const pilots = new Set();
  const queue = []; // pilots waiting for a Quick Match
  const rooms = new Map(); // code → room
  const matches = new Set();

  const send = (p, msg) => { try { p.conn.send(JSON.stringify(msg)); } catch { /* gone */ } };

  function leaveWaiting(p) {
    const i = queue.indexOf(p);
    if (i >= 0) queue.splice(i, 1);
    if (p.room && !p.room.match) { rooms.delete(p.room.code); p.room = null; }
  }

  function newCode() {
    for (;;) {
      let c = '';
      for (let i = 0; i < 4; i++) c += CODE_LETTERS[randomInt(CODE_LETTERS.length)];
      if (!rooms.has(c)) return c;
    }
  }

  function openRoom(pilotsIn, mode, target) {
    const room = { code: null, mode, target, pilots: pilotsIn, match: null, again: new Set() };
    for (const p of pilotsIn) p.room = room;
    startMatch(room);
  }

  function startMatch(room) {
    const seed = randomInt(1, 0x7fffffff);
    const cfg = onlineConfig(room.mode, room.target);
    const m = {
      room, seed, cfg, world: createWorld(cfg, { players: 2, seed }),
      t0: now(), startedAt: Date.now(), inputs: [IDLE, IDLE], pending: [IDLE, IDLE], changes: [], hash: null, done: false,
    };
    room.match = m;
    room.again.clear();
    matches.add(m);
    const names = room.pilots.map((p) => p.name);
    room.pilots.forEach((p, me) => { p.slot = me; send(p, { t: 'start', mode: room.mode, target: m.cfg.targetScore, seed, me, names, code: room.code }); });
    log(`match ${room.mode} ${names.join(' vs ')}${room.code ? ` (room ${room.code})` : ''}`);
  }

  /** Step a match up to now, then send both players what happened. */
  function stepMatch(m) {
    if (m.done) return;
    const due = Math.floor((now() - m.t0) / 1000 / TICK);
    let n = 0;
    while (m.world.tick < due && !m.world.over) {
      // a player far behind (the server was busy): skip ahead rather than spin
      if (++n > 240) { m.t0 = now() - m.world.tick * TICK * 1000; break; }
      const k = m.world.tick + 1;
      for (const s of [0, 1]) {
        if (m.pending[s] === m.inputs[s]) continue;
        m.inputs[s] = m.pending[s];
        m.changes.push([k, s, m.inputs[s]]);
      }
      stepWorld(m.world, m.inputs.map(decodeInput), TICK);
      if (m.world.tick % HASH_EVERY === 0) m.hash = [m.world.tick, hashWorld(m.world)];
    }
    if (!n && !m.world.over) return;
    const frame = { t: 'f', k: m.world.tick, c: m.changes };
    if (m.hash) frame.h = m.hash;
    for (const p of m.room.pilots) send(p, frame);
    m.changes = [];
    m.hash = null;
    if (m.world.over) finish(m, 'score');
  }

  function finish(m, ending, leaver = -1) {
    if (m.done) return;
    m.done = true;
    matches.delete(m);
    const w = m.world;
    const scores = w.planes.map((p) => p.score);
    const winner = leaver >= 0 ? 1 - leaver : w.winner;
    try {
      db?.record({ mode: m.room.mode, target: m.cfg.targetScore, startedAt: m.startedAt, pilots: m.room.pilots.map((p) => ({ id: p.id, name: p.name })), scores, winner, ending });
    } catch (e) { log('could not record a match:', e.message); }
    for (const p of m.room.pilots) send(p, { t: 'over', k: w.tick, scores, winner, ending });
  }

  /** A pilot leaves their room: mid-match that's a forfeit, and the other pilot is told. */
  function leaveRoom(p) {
    const room = p.room;
    if (!room) return;
    p.room = null;
    if (!room.match) { rooms.delete(room.code); return; }
    const m = room.match;
    if (!m.done) finish(m, 'left', room.pilots.indexOf(p));
    if (room.code) rooms.delete(room.code);
    for (const q of room.pilots) if (q !== p && q.room === room) { send(q, { t: 'gone' }); q.room = null; }
  }

  const handlers = {
    hello(p, msg) {
      if (msg.v !== VERSION || msg.p !== NET_PROTOCOL) { send(p, { t: 'error', code: 'version', server: VERSION }); p.conn.close(); return; }
      const token = String(msg.token || '');
      if (token.length < 16 || token.length > 128) { send(p, { t: 'error', code: 'token' }); p.conn.close(); return; }
      p.id = createHash('sha256').update(token).digest('hex').slice(0, 32);
      p.name = cleanName(msg.name);
      try { db?.pilot(p.id, p.name); } catch (e) { log('could not save a pilot:', e.message); }
      send(p, { t: 'welcome', name: p.name, online: pilots.size });
    },
    quick(p, msg) {
      const mode = MODES.find((md) => md.id === msg.mode)?.id;
      if (!mode) return send(p, { t: 'error', code: 'mode' });
      leaveWaiting(p); leaveRoom(p);
      const other = queue.find((q) => q.mode === mode && q.id !== p.id);
      if (other) { queue.splice(queue.indexOf(other), 1); openRoom([other, p], mode, ONLINE_TARGET); return; }
      p.mode = mode;
      queue.push(p);
      send(p, { t: 'wait', kind: 'quick', mode });
    },
    host(p, msg) {
      const mode = MODES.find((md) => md.id === msg.mode)?.id;
      if (!mode) return send(p, { t: 'error', code: 'mode' });
      leaveWaiting(p); leaveRoom(p);
      const target = ONLINE_TARGETS.includes(msg.target) ? msg.target : ONLINE_TARGET;
      const code = newCode();
      p.room = { code, mode, target, pilots: [p], match: null, again: new Set() };
      rooms.set(code, p.room);
      send(p, { t: 'wait', kind: 'host', mode, code, target });
    },
    join(p, msg) {
      const code = String(msg.code || '').toUpperCase().replace(/[^A-Z]/g, '');
      const room = rooms.get(code);
      if (!room || room.match || room.pilots.length !== 1 || room.pilots[0] === p) return send(p, { t: 'error', code: 'nocode' });
      leaveWaiting(p); leaveRoom(p);
      room.pilots.push(p);
      p.room = room;
      startMatch(room);
    },
    cancel(p) { leaveWaiting(p); send(p, { t: 'idle' }); },
    in(p, msg) {
      const m = p.room?.match;
      if (!m || m.done) return;
      m.pending[p.slot] = encodeInput(decodeInput(msg.i));
    },
    desync(p) {
      const m = p.room?.match;
      if (!m || m.done) return;
      const t = now();
      if (p.lastSnap && t - p.lastSnap < 2000) return;
      p.lastSnap = t;
      send(p, { t: 'snap', k: m.world.tick, s: snapshot(m.world), in: m.inputs });
    },
    again(p) {
      const room = p.room;
      if (!room || !room.match || !room.match.done) return;
      room.again.add(p);
      for (const q of room.pilots) if (q !== p) send(q, { t: 'again' });
      if (room.again.size === room.pilots.length) startMatch(room);
    },
    leave(p) { leaveWaiting(p); leaveRoom(p); send(p, { t: 'idle' }); },
    ping(p, msg) { send(p, { t: 'pong', c: msg.c }); },
  };

  return {
    connect(conn) {
      const p = { conn, id: null, name: 'Pilot', room: null, slot: 0, mode: null, lastSnap: 0 };
      pilots.add(p);
      return {
        message(text) {
          let msg;
          try { msg = JSON.parse(text); } catch { return; }
          if (!msg || typeof msg.t !== 'string' || !Object.hasOwn(handlers, msg.t)) return;
          if (!p.id && msg.t !== 'hello') return send(p, { t: 'error', code: 'hello' });
          handlers[msg.t](p, msg);
        },
        close() { pilots.delete(p); leaveWaiting(p); leaveRoom(p); },
      };
    },
    pump() { for (const m of [...matches]) stepMatch(m); },
    get stats() { return { online: pilots.size, waiting: queue.length + [...rooms.values()].filter((r) => !r.match).length, playing: matches.size }; },
  };
}
