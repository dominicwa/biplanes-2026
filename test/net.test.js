import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MODES } from '../src/config.js';
import { createWorld, stepWorld, liven, TICK } from '../src/sim/world.js';
import { makePilot, think } from '../src/ai/pilot.js';
import { makeRng } from '../src/sim/rng.js';
import { onlineConfig, snapshot, restore, hashWorld, encodeInput, decodeInput, cleanName } from '../src/net/sync.js';

/** Inputs from two computer pilots, with the toy box pressed and cycled now and then. */
function driver(w, seed) {
  const rng = makeRng(seed);
  const pilots = [0, 1].map((i) => makePilot(i, rng));
  let n = 0;
  return () => {
    n++;
    return w.planes.map((p, i) => decodeInput(encodeInput({ ...think(pilots[i], w), alt: n % 500 < 2, cycle: n % 1700 === 3 ? 1 : 0 })));
  };
}

for (const md of MODES) {
  test(`${md.name}: a world back from its snapshot plays on exactly the same`, () => {
    for (const seed of [3, 11]) {
      const w = createWorld(onlineConfig(md.id, 15), { seed });
      liven(w);
      const next = driver(w, seed);
      for (let t = 0; t < 90 / TICK; t++) stepWorld(w, next(), TICK);
      assert.ok(!w.over && w.animals.length + w.planes[0].score > 0, 'still playing');
      const copy = restore(snapshot(w), onlineConfig(md.id, 15));
      assert.equal(hashWorld(copy), hashWorld(w));
      for (let t = 0; t < 60 / TICK; t++) {
        const inputs = next();
        stepWorld(w, inputs, TICK);
        stepWorld(copy, inputs.map((x) => ({ ...x })), TICK);
      }
      assert.equal(hashWorld(copy), hashWorld(w), `seed ${seed} drifted`);
      assert.equal(snapshot(copy), snapshot(w));
      assert.ok(w.t > 140, 'played on');
    }
  });
}

test('snapshots keep shared objects shared, and numbers JSON cannot hold', () => {
  const w = createWorld(onlineConfig('se', 10), { seed: 1 });
  w.planes[0].neck = { hit: [w.planes[1]] };
  w.planes[1].odd = [-0, Infinity, undefined];
  const c = restore(snapshot(w), w.cfg);
  assert.equal(c.planes[0].neck.hit[0], c.planes[1]);
  assert.ok(Object.is(c.planes[1].odd[0], -0));
  assert.equal(c.planes[1].odd[1], Infinity);
  assert.equal(c.planes[1].odd.length, 3);
  assert.equal(c.rng(), w.rng());
});

test('inputs survive the trip as the same numbers; names are tidied', () => {
  const i = decodeInput(encodeInput({ turn: -0.4567, throttle: 1.2, fire: true, alt: 0, cycle: -3 }));
  assert.deepEqual(i, { turn: -0.46, throttle: 1, fire: true, alt: false, cycle: -1 });
  assert.deepEqual(decodeInput(JSON.parse(JSON.stringify(encodeInput(i)))), i);
  assert.equal(cleanName('  <b>Ace</b>   Pilot!!  '), 'bAceb Pilot');
  assert.equal(cleanName(''), 'Pilot');
  assert.equal(cleanName('x'.repeat(40)).length, 16);
});

test('online games always end: no Endless', () => {
  assert.equal(onlineConfig('classic', 0).targetScore, 10);
  assert.equal(onlineConfig('club', 5).targetScore, 5);
});

test('the simulation only uses maths that is the same in every browser', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const dir = new URL('../src/sim/', import.meta.url);
  for (const f of readdirSync(dir)) {
    if (f === 'dmath.js') continue;
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /Math\.(sin|cos|tan|asin|acos|atan2?|exp|expm1|log\w*|pow|hypot|cbrt|sinh|cosh|tanh)\(|[^/*]\*\*[^/*]/, `${f} uses engine maths: use dmath.js`);
  }
});

test('dmath agrees with Math to a unit or two in the last place', async () => {
  const M = await import('../src/sim/dmath.js');
  const rng = makeRng(9);
  for (let i = 0; i < 20000; i++) {
    const x = (rng() - 0.5) * 50, y = (rng() - 0.5) * 400, z = rng() * 2 - 1;
    assert.ok(Math.abs(M.sin(x) - Math.sin(x)) < 3e-16 && Math.abs(M.cos(x) - Math.cos(x)) < 3e-16, `sin/cos ${x}`);
    assert.ok(Math.abs(M.atan2(y, x) - Math.atan2(y, x)) < 1e-15, `atan2 ${y} ${x}`);
    assert.ok(Math.abs(M.asin(z) - Math.asin(z)) < 1e-15, `asin ${z}`);
    assert.ok(Math.abs(M.exp(x / 5) / Math.exp(x / 5) - 1) < 1e-15, `exp ${x}`);
    assert.ok(Math.abs(M.hypot(x, y) / Math.hypot(x, y) - 1) < 1e-15, `hypot ${x} ${y}`);
  }
  for (const [y, x] of [[0, 0], [-0, 0], [0, -0], [-0, -0], [1, 0], [-1, 0], [0, -1], [-0, -1]]) assert.ok(Object.is(M.atan2(y, x), Math.atan2(y, x)), `atan2(${y}, ${x})`);
});

test('findServer: an empty tag is the server that served the page, at its own folder (behind a proxy path too); ?server= only on this machine', async () => {
  const { findServer } = await import('../src/net/client.js');
  const doc = (c) => ({ querySelector: () => (c == null ? null : { getAttribute: () => c }) });
  const at = (href, c) => findServer(new URL(href), doc(c));
  assert.deepEqual(at('https://x.com/', ''), { ws: 'wss://x.com/ws', http: 'https://x.com' });
  assert.deepEqual(at('https://x.com/pilot/', ''), { ws: 'wss://x.com/pilot/ws', http: 'https://x.com/pilot' });
  assert.deepEqual(at('http://x.com/pilot/play/b2/', ''), { ws: 'ws://x.com/pilot/play/b2/ws', http: 'http://x.com/pilot/play/b2' });
  assert.deepEqual(at('https://me.github.io/biplanes-2026/', 'https://x.com/pilot/'), { ws: 'wss://x.com/pilot/ws', http: 'https://x.com/pilot' });
  assert.equal(at('https://me.github.io/', null), null);
  // ?server= is for development, on this machine only: a copy elsewhere is local play only
  assert.equal(at('https://me.github.io/biplanes-2026/?server=https://x.com', null), null);
  assert.deepEqual(at('http://localhost:8080/?server=http://localhost:8787', null), { ws: 'ws://localhost:8787/ws', http: 'http://localhost:8787' });
  assert.deepEqual(at('http://127.0.0.1:8080/?server=http://localhost:8787', null), { ws: 'ws://localhost:8787/ws', http: 'http://localhost:8787' });
});

test('offline.js offers everything online.js does, so a build without online play still runs', async () => {
  const online = await import('../src/net/online.js');
  const offline = await import('../src/net/offline.js');
  assert.deepEqual(Object.keys(offline).sort(), Object.keys(online).sort());
  const real = Object.keys(Object.getOwnPropertyDescriptors(online.makeNet({ server: null }))).sort();
  const stub = offline.makeNet();
  assert.deepEqual(Object.keys(stub).sort(), real);
  for (const k of real) assert.equal(typeof stub[k], typeof online.makeNet({ server: null })[k], k);
  assert.equal(stub.available, false);
});

test('the build for GitHub Pages has no online code; the Pilot Server package has it', async () => {
  const { gameHtml } = await import('../scripts/build.js');
  const [local, online] = await Promise.all([gameHtml(), gameHtml({ online: true })]);
  for (const s of ['RTCPeerConnection', 'new WebSocket']) {
    assert.ok(!local.includes(s), `local build has ${s}`);
    assert.ok(online.includes(s), `online build lacks ${s}`);
  }
});

test("a Pilot Server's settings in the page: Exit Game's address, the shape and the frame", async () => {
  const { pageSettings } = await import('../src/net/page.js');
  const doc = (tags) => ({
    location: { href: 'https://games.example/play/biplanes/' },
    querySelector: (q) => { const n = q.match(/name="([^"]+)"/)[1]; return n in tags ? { getAttribute: () => tags[n] } : null; },
  });
  const none = pageSettings(doc({}));
  assert.equal(none.exit, null);
  assert.equal(none.shape, 0);
  assert.equal(none.frame.kind, 'barn');
  const set = pageSettings(doc({ 'pilot-exit': '../../', 'pilot-screen': '4:3', 'pilot-frame': 'gradient', 'pilot-frame-colours': '#112233 #445566', 'pilot-frame-image': 'https://x.example/a.png' }));
  assert.equal(set.exit, 'https://games.example/');
  assert.equal(set.shape, 4 / 3);
  assert.deepEqual(set.frame, { kind: 'gradient', colours: ['#112233', '#445566'], image: 'https://x.example/a.png' });
  // anything it doesn't know: fill the window, the barn doors, the usual colours
  const odd = pageSettings(doc({ 'pilot-exit': '', 'pilot-screen': '7:1', 'pilot-frame': 'castle', 'pilot-frame-colours': 'red' }));
  assert.equal(odd.exit, 'https://games.example/');
  assert.equal(odd.shape, 0);
  assert.equal(odd.frame.kind, 'barn');
  assert.deepEqual(odd.frame.colours, ['#2a3d52', '#0d1620']);
});

test('a wider play area: the server picks the width, two of them interleaved never mix, and it plays the same every time', () => {
  assert.equal(onlineConfig('classic', 10).width, 320);
  assert.equal(onlineConfig('classic', 10, 400).width, 400);
  assert.equal(onlineConfig('classic', 10, 9999).width, 320); // nonsense: the original
  const run = () => {
    // a wide match and a narrow one stepped turn about, as a server or a browser might
    const ws = [createWorld(onlineConfig('se', 15, 467), { seed: 7 }), createWorld(onlineConfig('se', 15), { seed: 7 })];
    const drivers = ws.map((w, i) => driver(w, 11 + i));
    let wideX = 0;
    for (let t = 0; t < 60 / TICK; t++) {
      ws.forEach((w, i) => stepWorld(w, drivers[i](), TICK));
      for (const p of ws[0].planes) { assert.ok(p.x >= 0 && p.x < 467, `x ${p.x}`); wideX = Math.max(wideX, p.x); }
      for (const p of ws[1].planes) assert.ok(p.x >= 0 && p.x < 320, `x ${p.x}`);
    }
    return { hashes: ws.map(hashWorld), wideX };
  };
  const a = run(), b = run();
  assert.deepEqual(a.hashes, b.hashes);
  assert.ok(a.wideX > 330, 'the planes use the wider space');
  // and the wide one apart is the same as the wide one interleaved
  const solo = createWorld(onlineConfig('se', 15, 467), { seed: 7 });
  const d = driver(solo, 11);
  for (let t = 0; t < 60 / TICK; t++) stepWorld(solo, d(), TICK);
  assert.equal(hashWorld(solo), a.hashes[0]);
});

test('who is playing: the player the Pilot Arcade logged in, from its tags in the page, or a guest', async () => {
  const { findPlayer } = await import('../src/net/client.js');
  const doc = (tags) => ({ querySelector: (q) => { const n = q.match(/name="([^"]+)"/)[1]; return n in tags ? { getAttribute: () => tags[n] } : null; } });
  assert.equal(findPlayer(doc({})), null);
  assert.equal(findPlayer(doc({ 'pilot-player': 'Ace' })), null, 'a name without a token proves nothing');
  assert.deepEqual(findPlayer(doc({ 'pilot-player': ' Ace ', 'pilot-token': 'abc123' })), { name: 'Ace', token: 'abc123' });
});
