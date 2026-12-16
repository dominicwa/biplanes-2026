// Online play in the browser: the connection to the server, the pilot's name, and playing back
// the server's stream of inputs into a world of our own (see sync.js for how it fits together).

import { createWorld, stepWorld, TICK } from '../sim/world.js';
import { WORLD } from '../config.js';
import { VERSION } from '../version.js';
import { NET_PROTOCOL, onlineConfig, encodeInput, decodeInput, snapshot, restore, hashWorld, cleanName } from './sync.js';

const STORE_KEY = 'biplanes2026.pilot';

/**
 * Where the server is, if there is one: the `<meta name="biplanes-server">` a Pilot Server puts
 * in the copy of the game it serves (no other copy has one: those are local play only), or
 * `?server=` on the address of a page served from this machine, for development.
 * An empty one means the server that served the page, at the page's own folder (so a server
 * behind a proxy path, like https://example.com/pilot/, still finds itself). Returns
 * `{ ws, http }` or null.
 */
export function findServer(loc = location, doc = document) {
  let s = doc.querySelector('meta[name="biplanes-server"]')?.getAttribute('content');
  if (s == null && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(loc.hostname)) s = new URLSearchParams(loc.search).get('server');
  if (s == null) return null;
  s = s.trim();
  let base;
  try { base = new URL(s || '.', loc.href); } catch { return null; }
  if (!/^(https?|wss?):$/.test(base.protocol)) return null;
  const secure = base.protocol === 'https:' || base.protocol === 'wss:';
  const host = base.host, path = base.pathname.replace(/\/+$/, '');
  return { ws: `${secure ? 'wss' : 'ws'}://${host}${path}/ws`, http: `${secure ? 'https' : 'http'}://${host}${path}` };
}

/** The pilot on this device: their name, and the session that proves a reserved one is theirs. */
function loadPilot() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { /* storage unavailable */ }
  return {
    name: typeof p.name === 'string' ? p.name : '',
    session: typeof p.session === 'string' ? p.session : '',
    reserved: typeof p.reserved === 'string' ? p.reserved : '',
  };
}
const nameKey = (s) => cleanName(s).toLowerCase();
const savePilot = (p) => { try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ } };

/** What the server's error codes mean, for the player. */
export function errorText(m) {
  const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  if (m.code === 'version') return newer(m.server, VERSION) ? `The server has v${m.server}. Reload the page to update the game.` : `The server is still on v${m.server}. Try again once it's been updated.`;
  if (m.code === 'nocode') return 'No match is waiting with that code.';
  if (m.code === 'reserved') return 'That name is reserved. Type its Pilot Code, or pick another name.';
  if (m.code === 'full') return 'The server is full just now. Try again in a minute.';
  if (m.code === 'closed') return 'Lost the connection to the server.';
  if (m.code === 'offline') return "Can't reach the server just now.";
  return 'Something went wrong. Try again.';
}

/** What a try at a Pilot Code came to, for the player. */
export function loginText(m) {
  if (m.state === 'new') return 'Reserved! Nobody else can fly as you now.';
  if (m.state === 'ok') return 'Welcome back!';
  if (m.state === 'wrong') return "That isn't the name's Pilot Code.";
  if (m.state === 'locked') { const min = Math.max(1, Math.ceil((m.until - Date.now()) / 60000)); return `Too many wrong codes. Try again in ${min} minute${min === 1 ? '' : 's'}.`; }
  if (m.state === 'short') return 'A Pilot Code needs at least 4 characters.';
  if (m.state === 'noname') return 'Pick a Pilot Name first.';
  if (m.state === 'slow') return 'Hold on a moment and try again.';
  return '';
}

/**
 * The connection. `onMessage(msg)` hears everything the server says, plus `{ t: 'closed' }`
 * when the connection drops. Messages wait until the server has said welcome.
 */
export function makeNet({ onMessage = () => {}, server = findServer() } = {}) {
  const pilot = loadPilot();
  let ws = null, welcomed = false, helloName = null, queue = [], pinger = 0, rtt = 0;
  const raw = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  // the session goes with the name it reserved, and only with that one
  const mine = () => !!pilot.session && nameKey(pilot.name) === nameKey(pilot.reserved);
  const hello = () => { helloName = cleanName(pilot.name); raw({ t: 'hello', v: VERSION, p: NET_PROTOCOL, token: mine() ? pilot.session : '', name: helloName }); };

  function connect() {
    if (!server) return;
    if (ws && ws.readyState <= 1) return;
    welcomed = false;
    try { ws = new WebSocket(server.ws); } catch { onMessage({ t: 'error', code: 'offline' }); return; }
    const me = ws;
    ws.onopen = () => {
      hello();
      pinger = setInterval(() => raw({ t: 'ping', c: performance.now(), r: Math.round(rtt) }), 2000);
    };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'pong') { rtt = performance.now() - m.c; return; }
      if (m.t === 'welcome') {
        welcomed = true;
        // a session the server no longer knows is forgotten
        if (mine() && !m.reserved) { pilot.session = ''; pilot.reserved = ''; savePilot(pilot); }
        const q = queue; queue = []; q.forEach(send);
      }
      if (m.t === 'login') {
        if (m.state === 'new' || m.state === 'ok') { pilot.session = m.token; pilot.reserved = m.name; helloName = cleanName(pilot.name); savePilot(pilot); }
        if (m.state === 'out') { pilot.session = ''; pilot.reserved = ''; savePilot(pilot); }
      }
      onMessage(m);
    };
    ws.onclose = () => {
      clearInterval(pinger);
      if (ws !== me) return;
      const was = welcomed;
      ws = null; welcomed = false; queue = [];
      onMessage({ t: 'closed', code: was ? 'closed' : 'offline' });
    };
  }
  function send(m) {
    if (!welcomed) { queue.push(m); connect(); return; }
    if (cleanName(pilot.name) !== helloName) hello();
    raw(m);
  }

  return {
    available: !!server,
    server,
    connect,
    get connected() { return welcomed; },
    get rtt() { return rtt; },
    get name() { return pilot.name; },
    set name(v) { pilot.name = String(v).slice(0, 24); savePilot(pilot); },
    /** Whether the name typed is one this device has reserved. */
    get mine() { return mine(); },
    /** Is a name free, reserved, or ours? The answer comes back as `{ t: 'name' }`. */
    checkName: (name) => send({ t: 'checkName', name }),
    /** Reserve the name with a code, or prove it's ours. The answer comes back as `{ t: 'login' }`. */
    login: (code) => send({ t: 'login', name: pilot.name, code }),
    logout() { if (welcomed) raw({ t: 'logout' }); pilot.session = ''; pilot.reserved = ''; savePilot(pilot); },
    /** The pilot's data kept on the server (a reserved name only): comes back as `{ t: 'data' }`. */
    getData: (scope) => send({ t: 'getData', scope }),
    setData: (scope, key, value) => send({ t: 'setData', scope, key, value }),
    /** Say Mid-Air Taunt `n` (0..2) in the match. */
    taunt: (n) => raw({ t: 'taunt', n }),
    quick: (mode) => send({ t: 'quick', mode }),
    host: (mode, target) => send({ t: 'host', mode, target }),
    join: (code) => send({ t: 'join', code }),
    cancel: () => send({ t: 'cancel' }),
    leave: () => { if (welcomed) raw({ t: 'leave' }); },
    again: () => send({ t: 'again' }),
    desync: () => raw({ t: 'desync' }),
    /** A peer-to-peer handshake message, for the other player of the match. */
    rtc: (d) => raw({ t: 'rtc', d }),
    /** Our controls (encoded), for tick `k`. Playback sends them only when they change. */
    input: (i, k) => raw({ t: 'in', i, k }),
    async scoreboard(period = 'week', mode = '') {
      if (!server) throw new Error('no server');
      const q = new URLSearchParams({ period });
      if (mode) q.set('mode', mode);
      if (mine()) q.set('me', pilot.reserved);
      const r = await fetch(`${server.http}/api/scoreboard?${q}`);
      if (!r.ok) throw new Error('scoreboard ' + r.status);
      return r.json();
    },
    close() { clearInterval(pinger); if (ws) { const w = ws; ws = null; w.close(); } },
  };
}

/** How far ahead of the server's last word our game may play (ticks): two seconds. */
const MAX_AHEAD = 240;
/**
 * How a plane put right is shown: it glides from where it was drawn to where it is, the gap
 * shrinking by this time constant (seconds); a gap wider than `max` (world units) is a jump (a
 * crash, a respawn) and is shown at once.
 */
export const NET_SMOOTH = { tau: 0.12, max: 40 };
/**
 * Our own controls wait a little before they take effect, so that both sides guess less far
 * ahead: a third of how late the other player's controls would reach us without it, between
 * `min` and `max` ticks (67 ms), looked at again every `every` seconds.
 */
export const INPUT_DELAY = { min: 1, max: 8, share: 1 / 3, every: 2 };
/**
 * Shown only once the server has confirmed them, so that nothing pops and comes back (the port's
 * setting; with it off they show as soon as they're guessed, and a wrong guess comes back).
 */
const CONFIRMED_EVENTS = new Set(['pop', 'score', 'win']);

/**
 * Online play with prediction. We keep two worlds:
 *  - the **confirmed** one, played from the server's stream, every input on the tick the server
 *    gave it, as far as the server has got (its hashes are checked against this one);
 *  - the **predicted** one, the one shown, played ahead of the server by about the trip there
 *    and back. Our own controls go into it at once and are sent stamped with the tick they went
 *    in on, so they land on the server on that same tick; the other pilot is guessed to go on
 *    doing what they last did.
 * When the server's word for a tick differs from what the prediction took (the other pilot
 * moved, or our input came late), the predicted world starts again from the confirmed one and
 * plays the ticks since then once more. The simulation is cheap, so this is quick.
 * `start` is the server's start message; `net` sends inputs and asks for the server's world
 * when ours drifts.
 */
export function makePlayback(start, net, { tau = NET_SMOOTH.tau, inputDelay = 'auto', confirmed = start.confirm !== false } = {}) {
  const sure = (e) => confirmed && CONFIRMED_EVENTS.has(e.type);
  const cfg = onlineConfig(start.mode, start.target, start.width);
  const me = start.me, them = 1 - me;
  const idle = encodeInput({});
  const clone = (w) => restore(snapshot(w), cfg);
  // the confirmed world, and the inputs in it
  let conf = createWorld(cfg, { players: 2, seed: start.seed });
  let inputs = [idle, idle];
  // the predicted world (shown), and what it took for each tick ahead of the confirmed one
  let pred = clone(conf);
  const took = new Map(); // tick → [our input, theirs]
  const mine = new Map(); // tick → our input put in on that tick
  let dirty = false;
  // events already shown, so that playing ticks again doesn't show them twice
  const shown = new Map(); // tick → Set of keys
  const evKey = (e) => `${e.type}|${e.id ?? ''}|${e.by ?? ''}|${e.kind ?? ''}`;
  let serverTick = 0, playT = 0, asked = 0, drifts = 0, rollbacks = 0, sent = null, stamp = 0, lead = 0, early = null;
  const changes = [], hashes = [], offs = [];
  // the other player's controls that came straight from them (peer to peer), ahead of the server
  const direct = []; // [tick, input], in tick order
  // how late the other player's controls reach us (ticks after the one they were for), and so
  // how long our own wait
  const lates = [], heard = new Set();
  let delay = inputDelay === 'auto' ? 4 : inputDelay, delayT = 0;
  const hear = (k, i) => {
    const key = k + ':' + i.join(',');
    if (heard.has(key)) return;
    heard.add(key);
    if (heard.size > 64) heard.delete(heard.values().next().value);
    lates.push(pred.tick - k);
    if (lates.length > 16) lates.shift();
  };
  /** The other player's controls on tick k: what the server said, or later word straight from them. */
  const theirs = (k) => {
    let i = inputs[them];
    for (const [dk, di] of direct) { if (dk > k) break; if (dk > conf.tick) i = di; }
    return i;
  };
  // where each plane is drawn, off from where it is, while a correction is smoothed away
  const gap = [{ x: 0, y: 0, a: 0 }, { x: 0, y: 0, a: 0 }];
  const fixes = { n: 0, sum: 0, max: 0 }; // how far the other plane was put right, in world units
  const wrapD = (d, w) => (d > w / 2 ? d - w : d < -w / 2 ? d + w : d);
  const nowT = () => performance.now() / 1000 / TICK;
  const same = (a, b) => a === b || (a.length === b.length && a.every((v, i) => v === b[i]));

  /** Play the confirmed world on to what the server has said, noticing where the prediction erred. */
  function confirm(each) {
    let n = 0;
    while (conf.tick < serverTick && !conf.over && n++ < 900) {
      const k = conf.tick + 1;
      while (changes.length && changes[0][0] <= k) { const [, s, i] = changes.shift(); inputs[s] = i; }
      const t = took.get(k);
      if (t && !(same(t[0], inputs[me]) && same(t[1], inputs[them]))) dirty = true;
      took.delete(k); mine.delete(k); shown.delete(k);
      while (direct.length && direct[0][0] <= k) direct.shift();
      stepWorld(conf, inputs.map(decodeInput), TICK);
      if (conf.events.length) {
        const ok = conf.events.filter(sure);
        if (ok.length) each({ ...conf, events: ok });
      }
      while (hashes.length && hashes[0][0] < conf.tick) hashes.shift();
      if (hashes.length && hashes[0][0] === conf.tick) {
        const [, h] = hashes.shift();
        if (hashWorld(conf) !== h && performance.now() - asked > 2000) { drifts++; asked = performance.now(); net.desync(); }
      }
    }
    if (pred.tick < conf.tick) dirty = true;
  }

  /** Play the predicted world one tick on. Events go to `each` the first time a tick is seen. */
  function predict(each) {
    const k = pred.tick + 1;
    const t = [mine.get(k) ?? took.get(k - 1)?.[0] ?? inputs[me], theirs(k)];
    took.set(k, t);
    const pair = [];
    pair[me] = decodeInput(t[0]); pair[them] = decodeInput(t[1]);
    stepWorld(pred, pair, TICK);
    if (!pred.events.length) return;
    let seen = shown.get(k);
    if (!seen) shown.set(k, seen = new Set());
    const fresh = pred.events.filter((e) => { const key = evKey(e); if (sure(e) || seen.has(key)) return false; seen.add(key); return true; });
    if (fresh.length) each({ ...pred, events: fresh });
  }

  return {
    me,
    names: start.names,
    mode: start.mode,
    cfg,
    /** The world to show: the prediction, or the confirmed one once the match is over. */
    get world() { return conf.over ? conf : pred; },
    /** The world to draw: the shown one, with planes just put right still gliding into place. */
    get view() {
      if (conf.over) return conf;
      // balloons and scores as the server has them (a balloon popped by a guess comes back)
      const planes = pred.planes.map((p, i) => {
        const g = gap[i], score = confirmed ? conf.planes[i].score : p.score;
        if (Math.abs(g.x) + Math.abs(g.y) < 0.05 && Math.abs(g.a) < 0.005) return p.score === score ? p : { ...p, score };
        let x = p.x + g.x;
        if (cfg.wrap) x = ((x % WORLD.w) + WORLD.w) % WORLD.w;
        return { ...p, score, x, y: p.y + g.y, a: ((p.a + g.a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) };
      });
      return { ...pred, planes, balloons: confirmed ? conf.balloons : pred.balloons };
    },
    get over() { return conf.over; },
    get drifts() { return drifts; },
    /** How often the prediction was put right. */
    get rollbacks() { return rollbacks; },
    /** How far the other plane was put right: times, average and most (world units). */
    get fixes() { return { n: fixes.n, mean: fixes.n ? +(fixes.sum / fixes.n).toFixed(2) : 0, max: +fixes.max.toFixed(2) }; },
    /** How many ticks ahead of the server's last word we play. */
    get lag() { return pred.tick - conf.tick; },
    get lead() { return lead; },
    /** How long our own controls wait (ticks). */
    get delay() { return delay; },
    /** How late the other player's controls reach us, typically (ticks). */
    get late() { const s = [...lates].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length * 0.75)] : 0; },
    /** The other player's controls for tick k, straight from them. */
    direct(k, i) {
      if (k <= conf.tick || !Array.isArray(i)) return;
      hear(k, i);
      let at = direct.length;
      while (at > 0 && direct[at - 1][0] > k) at--;
      if (at > 0 && direct[at - 1][0] === k) { if (same(direct[at - 1][1], i)) return; direct[at - 1][1] = i; } else direct.splice(at, 0, [k, i]);
      const t = took.get(k);
      if (k <= pred.tick && !(t && same(t[1], theirs(k)))) dirty = true;
    },
    /** A frame from the server: the tick it has reached, input changes, maybe a hash. */
    feed(f) {
      serverTick = Math.max(serverTick, f.k);
      for (const c of f.c) if (c[0] > conf.tick) { changes.push(c); if (c[1] === them) hear(c[0], c[2]); }
      if (f.h && f.h[0] > conf.tick) hashes.push(f.h);
      if (f.e && typeof f.e[me] === 'number') early = f.e[me];
      offs.push(f.k - nowT());
      if (offs.length > 240) offs.shift();
    },
    /** The server's whole world, after ours drifted (or fell too far behind). */
    snap(m) {
      conf = restore(m.s, cfg);
      inputs = m.in;
      serverTick = Math.max(serverTick, m.k);
      while (changes.length && changes[0][0] <= m.k) changes.shift();
      while (hashes.length && hashes[0][0] <= m.k) hashes.shift();
      for (const k of [...took.keys()]) if (k <= m.k) { took.delete(k); mine.delete(k); shown.delete(k); }
      dirty = true;
    },
    /** The other pilot left: we win. */
    walkover() {
      if (conf.over) return;
      conf.over = true; conf.winner = me; conf.events = [{ type: 'win', id: me }];
    },
    /**
     * Play on by `dt` seconds of real time with our controls `input` (null: none), sending them
     * when they change. `each(world)` hears the events of each tick played.
     */
    step(dt, input, each) {
      // far behind the server (the tab was hidden): ask for its world, and hurry meanwhile
      if (serverTick - conf.tick > 6 / TICK && performance.now() - asked > 3000) { asked = performance.now(); net.desync(); }
      confirm(each);
      if (conf.over) return;
      // how long our own controls wait: a share of how late theirs would come without it (both
      // sides do the same, so between them they wait part of the trip and guess the rest)
      if (inputDelay === 'auto' && (delayT += dt) >= INPUT_DELAY.every && lates.length >= 4) {
        delayT = 0;
        const want = Math.round((this.late + delay) * INPUT_DELAY.share);
        delay = Math.max(INPUT_DELAY.min, Math.min(INPUT_DELAY.max, delay + Math.max(-2, Math.min(2, want - delay))));
      }
      // how far ahead to play: about the trip to the server and back, kept right by how early
      // the server says our inputs come (aim for a couple of ticks, more on a jittery line)
      let hi = -Infinity, lo = Infinity;
      for (const o of offs) { hi = Math.max(hi, o); lo = Math.min(lo, o); }
      const jitter = offs.length > 1 ? Math.min(20, hi - lo) : 4;
      if (!lead) lead = Math.max(6, (net.rtt || 150) / 1000 / TICK + 4);
      if (early != null) { lead = Math.max(2, Math.min(MAX_AHEAD, lead + (2 + jitter / 2 - early) * 0.3)); early = null; }
      const target = offs.length ? nowT() + hi + lead : conf.tick + lead;
      if (Math.abs(target - playT) > 60) playT = target;
      else playT += (dt / TICK) * (1 + Math.max(-0.2, Math.min(0.2, (target - playT) / 60)));
      playT = Math.max(conf.tick, Math.min(serverTick + MAX_AHEAD, playT));
      // the server put something differently: start again from what it said
      if (dirty) {
        dirty = false; rollbacks++;
        const to = pred.tick, was = pred.planes.map((p) => ({ x: p.x, y: p.y, a: p.a, state: p.state }));
        pred = clone(conf);
        while (pred.tick < to && pred.tick < conf.tick + MAX_AHEAD) predict(each);
        { const o = was[them], p = pred.planes[them], d = Math.hypot(wrapD(o.x - p.x, WORLD.w), o.y - p.y);
          if (o.state === p.state && d < NET_SMOOTH.max) { fixes.n++; fixes.sum += d; fixes.max = Math.max(fixes.max, d); } }
        if (tau > 0) {
          pred.planes.forEach((p, i) => {
            const o = was[i], g = gap[i];
            g.x += cfg.wrap ? wrapD(o.x - p.x, WORLD.w) : o.x - p.x;
            g.y += o.y - p.y;
            g.a += Math.atan2(Math.sin(o.a - p.a), Math.cos(o.a - p.a));
            if (o.state !== p.state || p.state === 'dead' || Math.hypot(g.x, g.y) > NET_SMOOTH.max) { g.x = 0; g.y = 0; g.a = 0; }
          });
        }
      }
      const fade = tau > 0 ? Math.exp(-dt / tau) : 0;
      for (const g of gap) { g.x *= fade; g.y *= fade; g.a *= fade; }
      let n = 0;
      while (pred.tick < Math.floor(playT) && n++ < 900) {
        const k = pred.tick + 1;
        if (input) {
          const e = encodeInput(input);
          if (!sent || !same(e, sent)) { sent = e; stamp = Math.max(stamp, k + delay); mine.set(stamp, e); net.input(e, stamp); }
        }
        predict(each);
      }
    },
  };
}
