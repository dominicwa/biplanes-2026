// Online play in the browser: the connection to the server, the pilot's name, and playing back
// the server's stream of inputs into a world of our own (see sync.js for how it fits together).

import { createWorld, stepWorld, TICK } from '../sim/world.js';
import { VERSION } from '../version.js';
import { NET_PROTOCOL, onlineConfig, encodeInput, decodeInput, restore, hashWorld, cleanName } from './sync.js';

const STORE_KEY = 'biplanes2026.pilot';

/**
 * Where the server is, if there is one: `?server=` on the page's address, else the
 * `<meta name="biplanes-server">` the build (or the server serving the game) put in the page.
 * An empty one means the server that served the page. Returns `{ ws, http }` or null.
 */
export function findServer(loc = location, doc = document) {
  let s = new URLSearchParams(loc.search).get('server');
  if (s == null) s = doc.querySelector('meta[name="biplanes-server"]')?.getAttribute('content');
  if (s == null) return null;
  s = s.trim();
  let base;
  try { base = new URL(s || '/', loc.href); } catch { return null; }
  if (!/^(https?|wss?):$/.test(base.protocol)) return null;
  const secure = base.protocol === 'https:' || base.protocol === 'wss:';
  const host = base.host, path = base.pathname.replace(/\/+$/, '');
  return { ws: `${secure ? 'wss' : 'ws'}://${host}${path}/ws`, http: `${secure ? 'https' : 'http'}://${host}${path}` };
}

function loadPilot() {
  let p = {};
  try { p = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { /* storage unavailable */ }
  if (typeof p.token !== 'string' || p.token.length < 16) {
    const b = new Uint8Array(18);
    crypto.getRandomValues(b);
    p.token = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  }
  p.name = typeof p.name === 'string' ? p.name : '';
  return p;
}
const savePilot = (p) => { try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ } };

/** What the server's error codes mean, for the player. */
export function errorText(m) {
  const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  if (m.code === 'version') return newer(m.server, VERSION) ? `The server has v${m.server}. Reload the page to update the game.` : `The server is still on v${m.server}. Try again once it's been updated.`;
  if (m.code === 'nocode') return 'No match is waiting with that code.';
  if (m.code === 'closed') return 'Lost the connection to the server.';
  if (m.code === 'offline') return "Can't reach the server just now.";
  return 'Something went wrong. Try again.';
}

/**
 * The connection. `onMessage(msg)` hears everything the server says, plus `{ t: 'closed' }`
 * when the connection drops. Messages wait until the server has said welcome.
 */
export function makeNet({ onMessage = () => {}, server = findServer() } = {}) {
  const pilot = loadPilot();
  let ws = null, welcomed = false, helloName = null, queue = [], pinger = 0, rtt = 0, lastIn = null;
  const raw = (m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
  const hello = () => { helloName = cleanName(pilot.name); raw({ t: 'hello', v: VERSION, p: NET_PROTOCOL, token: pilot.token, name: helloName }); };

  function connect() {
    if (!server) return;
    if (ws && ws.readyState <= 1) return;
    welcomed = false;
    try { ws = new WebSocket(server.ws); } catch { onMessage({ t: 'error', code: 'offline' }); return; }
    const me = ws;
    ws.onopen = () => {
      hello();
      pinger = setInterval(() => raw({ t: 'ping', c: performance.now() }), 2000);
    };
    ws.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'pong') { rtt = performance.now() - m.c; return; }
      if (m.t === 'welcome') { welcomed = true; const q = queue; queue = []; q.forEach(send); }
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
    quick: (mode) => send({ t: 'quick', mode }),
    host: (mode, target) => send({ t: 'host', mode, target }),
    join: (code) => send({ t: 'join', code }),
    cancel: () => send({ t: 'cancel' }),
    leave: () => { if (welcomed) raw({ t: 'leave' }); },
    again: () => send({ t: 'again' }),
    desync: () => raw({ t: 'desync' }),
    /** Our controls, sent only when they change. */
    input(i) {
      const e = encodeInput(i);
      if (lastIn && e.every((v, k) => v === lastIn[k])) return;
      lastIn = e;
      raw({ t: 'in', i: e });
    },
    resetInput() { lastIn = null; },
    async scoreboard(mode) {
      if (!server) throw new Error('no server');
      const r = await fetch(`${server.http}/api/scoreboard${mode ? `?mode=${encodeURIComponent(mode)}` : ''}`);
      if (!r.ok) throw new Error('scoreboard ' + r.status);
      return r.json();
    },
    close() { clearInterval(pinger); if (ws) { const w = ws; ws = null; w.close(); } },
  };
}

/**
 * Plays the server's stream back into our own world, a little behind the server (just enough
 * to ride out the network's jitter), checking the server's hashes as it goes. `start` is the
 * server's start message; `net` asks for the server's world when ours drifts.
 */
export function makePlayback(start, net) {
  const cfg = onlineConfig(start.mode, start.target);
  let world = createWorld(cfg, { players: 2, seed: start.seed });
  let inputs = [encodeInput({}), encodeInput({})];
  let serverTick = 0, playT = 0, asked = 0, drifts = 0;
  const changes = [], hashes = [], arrivals = [];

  // how far behind the server to play, in ticks: the spread of recent arrival times, plus a bit
  const buffer = () => {
    if (arrivals.length < 2) return 6;
    let lo = Infinity, hi = -Infinity;
    for (const d of arrivals) { lo = Math.min(lo, d); hi = Math.max(hi, d); }
    return Math.max(3, Math.min(40, Math.ceil(hi - lo) + 2));
  };

  return {
    me: start.me,
    names: start.names,
    mode: start.mode,
    cfg,
    get world() { return world; },
    get drifts() { return drifts; },
    get lag() { return serverTick - world.tick; },
    /** A frame from the server: the tick it has reached, input changes, maybe a hash. */
    feed(f) {
      serverTick = Math.max(serverTick, f.k);
      for (const c of f.c) if (c[0] > world.tick) changes.push(c);
      if (f.h && f.h[0] > world.tick) hashes.push(f.h);
      arrivals.push(f.k - performance.now() / 1000 / TICK);
      if (arrivals.length > 120) arrivals.shift();
    },
    /** The server's whole world, after ours drifted (or fell too far behind). */
    snap(m) {
      world = restore(m.s, cfg);
      inputs = m.in;
      serverTick = Math.max(serverTick, m.k);
      playT = m.k;
      while (changes.length && changes[0][0] <= m.k) changes.shift();
      while (hashes.length && hashes[0][0] <= m.k) hashes.shift();
    },
    /** Play on by `dt` seconds of real time; `each(world)` runs after every tick. */
    step(dt, each) {
      const lag = serverTick - world.tick, b = buffer();
      // a long way behind (the tab was hidden): ask for the server's world, and hurry meanwhile
      if (lag > 6 / TICK && performance.now() - asked > 3000) { asked = performance.now(); net.desync(); }
      if (lag > b + 60) playT = serverTick - b;
      else playT += (dt / TICK) * (1 + Math.max(-0.25, Math.min(0.5, (lag - b) / 60)));
      playT = Math.max(world.tick, Math.min(serverTick, playT));
      let n = 0;
      while (world.tick < Math.floor(playT) && !world.over && n++ < 900) {
        const k = world.tick + 1;
        while (changes.length && changes[0][0] <= k) { const [, s, i] = changes.shift(); inputs[s] = i; }
        stepWorld(world, inputs.map(decodeInput), TICK);
        while (hashes.length && hashes[0][0] < world.tick) hashes.shift();
        if (hashes.length && hashes[0][0] === world.tick) {
          const [, h] = hashes.shift();
          if (hashWorld(world) !== h && performance.now() - asked > 2000) { drifts++; asked = performance.now(); net.desync(); }
        }
        each(world);
      }
    },
  };
}
