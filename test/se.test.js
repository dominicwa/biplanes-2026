import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classicConfig, seConfig, MODES, WORLD } from '../src/config.js';
import { createWorld, stepWorld, TICK } from '../src/sim/world.js';
import { makePilot, think } from '../src/ai/pilot.js';
import { makeRng } from '../src/sim/rng.js';
import { RUNWAYS } from '../src/sim/animals.js';
import { timeOfDay } from '../src/sim/weather.js';

const idle = { turn: 0, throttle: 0, fire: false };
/** 2026 SE with nothing switched on, so a test brings on only what it needs. */
const se = (on = {}) => {
  const c = seConfig();
  Object.assign(c, { balloons: false, goats: false, chickens: false, cows: false, eagle: false, weather: false }, on);
  return c;
};
const run = (w, secs, inputs = [idle, idle], until = () => false) => {
  for (let i = 0; i < secs / TICK; i++) { stepWorld(w, inputs, TICK); if (until(w)) return true; }
  return false;
};
/** An animal standing still at x. */
const put = (w, x, kind = 'goat', extra = {}) => {
  const a = { id: 900 + w.animals.length, kind, x, y: WORLD.groundY, dir: 1, state: kind === 'cow' ? 'eat' : 'graze', tx: x, t: 60, phase: 0, hop: 0, rot: 0, hp: 1, speed: 16, say: 0, life: 60, ...extra };
  w.animals.push(a);
  return a;
};
const goatAt = (w, x) => put(w, x);

test('modes: Classic has no goats, 2026 Special Edition does', () => {
  assert.deepEqual(MODES.map((m) => m.id), ['classic', 'se']);
  assert.equal(classicConfig().goats, false);
  assert.equal(seConfig().goats, true);
  const w = createWorld(classicConfig(), { seed: 3 });
  run(w, 120);
  assert.equal(w.animals.length + w.eagles.length, 0);
  for (const k of ['goats', 'chickens', 'cows', 'eagle', 'dayNight', 'weather']) assert.equal(classicConfig()[k], false, k);
  assert.equal(classicConfig().secondary, 'none');
});

test('goats come onto the runways, bleat, and wander off again', () => {
  const w = createWorld(se({ goats: true }), { seed: 5 });
  w.planes.forEach((p) => { p.state = 'dead'; p.respawnT = 1e9; });
  let seen = 0, bleats = 0, grazed = false;
  for (let i = 0; i < 90 / TICK; i++) {
    stepWorld(w, [idle, idle], TICK);
    bleats += w.events.filter((e) => e.type === 'bleat').length;
    for (const g of w.animals) {
      seen = Math.max(seen, g.id + 1);
      if (g.state === 'graze') {
        grazed = true;
        assert.ok(RUNWAYS.some(([a, b]) => g.x > a - 8 && g.x < b + 8), `grazing off the runway at ${g.x}`);
      }
    }
    assert.ok(w.animals.length <= w.cfg.maxGoats);
  }
  assert.ok(seen >= 4, `only ${seen} goats in 90 s`);
  assert.ok(grazed && bleats > 0);
});

test('a plane rolling into a goat explodes with it and loses a point', () => {
  const w = createWorld(se(), { seed: 1 });
    const p = w.planes[0];
  p.score = 2;
  goatAt(w, p.x + 25);
  const types = [];
  run(w, 5, [{ turn: 0, throttle: 1, fire: false }, idle], (ww) => { types.push(...ww.events.map((e) => e.type)); return p.state === 'dead'; });
  assert.equal(p.state, 'dead');
  assert.ok(types.includes('splat') && types.includes('crash') && types.includes('penalty'));
  assert.equal(p.score, 1);
  assert.equal(w.planes[1].score, 0, 'nobody else scores');
  assert.equal(w.animals.length, 0);
});

test('a goat walks round a parked plane instead of into it', () => {
  const w = createWorld(se(), { seed: 1 });
    const p = w.planes[0];
  const g = goatAt(w, p.x + 20);
  Object.assign(g, { state: 'out', dir: -1 });
  run(w, 6);
  assert.equal(p.state, 'ground');
});

test('shooting a goat scores a point', () => {
  const w = createWorld(se(), { seed: 1 });
    const p = w.planes[0];
  p.score = 0;
  goatAt(w, p.x + 60);
  // fire straight along the runway from the parked plane
  run(w, 2, [{ turn: 0, throttle: 0, fire: true }, idle], (ww) => ww.events.some((e) => e.type === 'splat'));
  assert.equal(p.score, 1);
  assert.equal(w.animals.length, 0);
});

test('the computer waits for a goat on its runway, then takes off', () => {
  const ww = createWorld(se(), { seed: 2 });
  ww.planes[1].state = 'dead'; ww.planes[1].respawnT = 1e9;
  const gg = goatAt(ww, ww.planes[0].x + 30);
  gg.t = 3;
  const pl = makePilot(0, makeRng(9));
  let splats = 0;
  for (let i = 0; i < 15 / TICK; i++) {
    stepWorld(ww, [think(pl, ww), idle], TICK);
    splats += ww.events.filter((e) => e.type === 'splat').length;
  }
  assert.equal(splats, 0);
  assert.notEqual(ww.planes[0].state, 'ground', 'still sitting on the runway');
  assert.ok(ww.planes[0].y < WORLD.groundY - 20 || ww.planes[0].state === 'air');
});

/** Put plane 0 in the air at (x, y), flying level at `speed`. */
const fly = (w, x, y, speed = 60, dir = 1) => Object.assign(w.planes[0], { state: 'air', x, y, a: dir > 0 ? 0 : Math.PI, vx: speed * dir, vy: 0, engine: true, strain: 0 });
const level = { turn: 0, throttle: 0.7, fire: false };

test('chickens come out of the hangar, peck about and go back in, sometimes with a chick', () => {
  const c = se({ chickens: true, chickSpawn: 1 });
  const w = createWorld(c, { seed: 4 });
  w.planes.forEach((p) => { p.state = 'dead'; p.respawnT = 1e9; });
  const kinds = new Set(), sounds = new Set();
  let most = 0;
  for (let i = 0; i < 120 / TICK; i++) {
    stepWorld(w, [idle, idle], TICK);
    w.animals.forEach((a) => kinds.add(a.kind));
    w.events.forEach((e) => sounds.add(e.type));
    most = Math.max(most, w.animals.filter((a) => a.kind === 'chicken').length);
  }
  assert.ok(kinds.has('chicken') && kinds.has('chick'));
  assert.ok(sounds.has('cluck') && sounds.has('tweet'));
  assert.ok(most <= c.maxChickens);
});

test('a chicken panics when a plane comes near, and a goat butts it away', () => {
  const w = createWorld(se(), { seed: 1 });
  const hen = put(w, 100, 'chicken', { state: 'peck' });
  fly(w, 80, WORLD.groundY - 20);
  stepWorld(w, [level, idle], TICK);
  assert.equal(hen.state, 'panic');

  const w2 = createWorld(se(), { seed: 1 });
  const hen2 = put(w2, 100, 'chicken', { state: 'peck', t: 10 });
  put(w2, 96, 'goat', { dir: 1 });
  const types = [];
  run(w2, 0.2, [idle, idle], (ww) => { types.push(...ww.events.map((e) => e.type)); return false; });
  assert.ok(types.includes('butt'));
  assert.ok(hen2.vx > 0 || hen2.state === 'flung' || hen2.state === 'dazed');
});

test('a cow takes two shots; hitting one costs a point', () => {
  const w = createWorld(se(), { seed: 1 });
  const p = w.planes[0];
  const cow = put(w, p.x + 70, 'cow', { hp: 2 });
  let wounds = 0, splats = 0;
  for (let i = 0; i < 4 / TICK; i++) {
    stepWorld(w, [{ turn: 0, throttle: 0, fire: true }, idle], TICK);
    wounds += w.events.filter((e) => e.type === 'wound').length;
    splats += w.events.filter((e) => e.type === 'splat' && e.kind === 'cow').length;
  }
  assert.equal(wounds, 1);
  assert.equal(splats, 1);
  assert.equal(p.score, 1);
  void cow;
});

test('the eagle stops for a plane that comes close, and burns it with its blast', () => {
  const w = createWorld(se(), { seed: 1 });
  w.eagles.push({ id: 1, x: 160, y: 70, baseY: 70, dir: 1, state: 'fly', t: 0, age: 0, phase: 0, cool: 0 });
  const p = fly(w, 120, 70, 0);
  Object.assign(p, { vx: 0, vy: 0 });
  w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
  const types = [];
  for (let i = 0; i < 2 / TICK && !types.includes('eagleBlast'); i++) {
    // hold the plane still where it is, so it's inside the blast
    Object.assign(p, { x: 120, y: 70, vx: 0, vy: 0 });
    stepWorld(w, [level, idle], TICK);
    types.push(...w.events.map((e) => e.type));
  }
  assert.ok(types.includes('eagleCry') && types.includes('eagleBlast'));
  assert.equal(p.state, 'falling');
  assert.ok(p.burning);
});

test('bullets fizzle on the eagle', () => {
  const w = createWorld(se(), { seed: 1 });
  w.eagles.push({ id: 1, x: 200, y: 70, baseY: 70, dir: 1, state: 'fly', t: 0, age: 0, phase: 0, cool: 99 });
  w.bullets.push({ owner: 0, life: 1, x: 190, y: 70, vx: 150, vy: 0 });
  const types = [];
  run(w, 0.2, [idle, idle], (ww) => { types.push(...ww.events.map((e) => e.type)); return false; });
  assert.ok(types.includes('fizzle'));
});

test('the hook pays out while held, hangs below and trails behind, and reels back in', () => {
  const w = createWorld(se(), { seed: 1 });
  w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
  const p = fly(w, 40, 60, 60);
  const hold = { ...level, alt: true };
  run(w, 0.6, [hold, idle]);
  run(w, 2, [level, idle]);
  const k = w.hooks[0];
  assert.ok(k && k.len > 20 && k.len <= w.cfg.hookMaxLen, `rope ${k && k.len}`);
  const dx = ((k.x - p.x + 480) % 320) - 160;
  assert.ok(k.y > p.y + 5, 'hangs below');
  assert.ok(dx < 0, 'trails behind a plane flying right');
  stepWorld(w, [{ ...level, alt: true }, idle], TICK);
  run(w, 1, [level, idle]);
  assert.equal(w.hooks[0], null);
});

test('the hook scoops up an animal and flings it; a fast landing splats it', () => {
  const w = createWorld(se(), { seed: 3 });
  w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
  const goat = put(w, 150, 'goat');
  const p = fly(w, 120, WORLD.groundY - 28, 50);
  const k = { owner: 0, state: 'out', len: 30, x: 120, y: WORLD.groundY - 10, vx: 50, vy: 0, carry: null };
  w.hooks[0] = k;
  const types = [];
  for (let i = 0; i < 6 / TICK; i++) {
    if (p.state === 'air') Object.assign(p, { y: WORLD.groundY - 28, vy: 0, a: 0 });
    stepWorld(w, [level, idle], TICK);
    types.push(...w.events.map((e) => e.type));
    if (types.includes('splat') || types.includes('crash')) break;
  }
  assert.ok(types.includes('hooked') && types.includes('fling'), types.join(' '));
  assert.ok(goat.state === 'dead' || goat.state === 'dazed' || goat.state === 'flung');
});

test('the hook snags the other plane and drags it about, then lets go', () => {
  const w = createWorld(se(), { seed: 1 });
  const p = fly(w, 100, 80, 60);
  const q = Object.assign(w.planes[1], { state: 'air', x: 96, y: 100, a: Math.PI, vx: -60, vy: 0, engine: true });
  w.hooks[0] = { owner: 0, state: 'out', len: 22, x: 96, y: 100, vx: 60, vy: 0, carry: null };
  const types = [];
  run(w, 1.5, [level, { turn: 0, throttle: 1, fire: false }], (ww) => { types.push(...ww.events.map((e) => e.type)); return false; });
  assert.ok(types.includes('hookCatch') && types.includes('hookSnap'));
  assert.equal(q.lastHitBy, 0);
  void p;
});

test('weather spells change, storms bring lightning, and the singer gets zapped', () => {
  const w = createWorld(se({ weather: true }), { seed: 11 });
  w.planes.forEach((p) => { p.state = 'dead'; p.respawnT = 1e9; });
  Object.assign(w.weather, { kind: 'storm', t: 60, storm: 1, rain: 1, dark: 0.85 });
  const types = new Set();
  for (let i = 0; i < 60 / TICK; i++) { stepWorld(w, [idle, idle], TICK); w.events.forEach((e) => types.add(e.type)); }
  for (const t of ['lightning', 'thunder', 'singerOn', 'singerZapped']) assert.ok(types.has(t), t);
  const kinds = new Set();
  const w2 = createWorld(se({ weather: true }), { seed: 12 });
  w2.planes.forEach((p) => { p.state = 'dead'; p.respawnT = 1e9; });
  for (let i = 0; i < 900 / TICK; i++) { stepWorld(w2, [idle, idle], TICK); kinds.add(w2.weather.kind); }
  assert.ok(kinds.size >= 3, [...kinds].join());
});

test('the day turns: dawn, noon, dusk and midnight come round', () => {
  const w = createWorld(se(), { seed: 1 });
  w.cfg.dayLength = 100; w.cfg.dayStart = 0;
  w.t = 50; assert.ok(Math.abs(timeOfDay(w) - 0.5) < 1e-9);
  w.t = 125; assert.ok(Math.abs(timeOfDay(w) - 0.25) < 1e-9);
  w.cfg.dayNight = false; assert.equal(timeOfDay(w), 0);
});

test('2026 SE is deterministic too', () => {
  const play = () => {
    const w = createWorld(seConfig(), { seed: 77 });
    const pilots = [makePilot(0, makeRng(1)), makePilot(1, makeRng(2))];
    for (let i = 0; i < 90 / TICK; i++) stepWorld(w, [think(pilots[0], w), think(pilots[1], w)], TICK);
    return JSON.stringify([w.planes.map((p) => [p.x, p.y, p.score]), w.animals.map((a) => [a.kind, a.x]), w.weather]);
  };
  assert.equal(play(), play());
});
