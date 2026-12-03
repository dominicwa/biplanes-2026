import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classicConfig, seConfig, MODES, WORLD } from '../src/config.js';
import { createWorld, stepWorld, TICK } from '../src/sim/world.js';
import { makePilot, think } from '../src/ai/pilot.js';
import { makeRng } from '../src/sim/rng.js';
import { RUNWAYS } from '../src/sim/goats.js';

const idle = { turn: 0, throttle: 0, fire: false };
const se = () => { const c = seConfig(); c.balloons = false; return c; };
const run = (w, secs, inputs = [idle, idle], until = () => false) => {
  for (let i = 0; i < secs / TICK; i++) { stepWorld(w, inputs, TICK); if (until(w)) return true; }
  return false;
};
/** A goat standing still at x. */
const goatAt = (w, x) => { const g = { id: 99, x, dir: 1, state: 'graze', tx: x, t: 60, phase: 0, hop: 0, speed: 16 }; w.goats.push(g); return g; };

test('modes: Classic has no goats, 2026 Special Edition does', () => {
  assert.deepEqual(MODES.map((m) => m.id), ['classic', 'se']);
  assert.equal(classicConfig().goats, false);
  assert.equal(seConfig().goats, true);
  const w = createWorld(classicConfig(), { seed: 3 });
  run(w, 60);
  assert.equal(w.goats.length, 0);
});

test('goats come onto the runways, bleat, and wander off again', () => {
  const w = createWorld(se(), { seed: 5 });
  w.planes.forEach((p) => { p.state = 'dead'; p.respawnT = 1e9; });
  let seen = 0, bleats = 0, grazed = false;
  for (let i = 0; i < 90 / TICK; i++) {
    stepWorld(w, [idle, idle], TICK);
    bleats += w.events.filter((e) => e.type === 'bleat').length;
    for (const g of w.goats) {
      seen = Math.max(seen, g.id + 1);
      if (g.state === 'graze') {
        grazed = true;
        assert.ok(RUNWAYS.some(([a, b]) => g.x > a - 8 && g.x < b + 8), `grazing off the runway at ${g.x}`);
      }
    }
    assert.ok(w.goats.length <= w.cfg.maxGoats);
  }
  assert.ok(seen >= 4, `only ${seen} goats in 90 s`);
  assert.ok(grazed && bleats > 0);
});

test('a plane rolling into a goat explodes with it and loses a point', () => {
  const w = createWorld(se(), { seed: 1 });
  w.cfg.goats = false;
  const p = w.planes[0];
  p.score = 2;
  goatAt(w, p.x + 25);
  const types = [];
  run(w, 5, [{ turn: 0, throttle: 1, fire: false }, idle], (ww) => { types.push(...ww.events.map((e) => e.type)); return p.state === 'dead'; });
  assert.equal(p.state, 'dead');
  assert.ok(types.includes('goatSplat') && types.includes('crash') && types.includes('penalty'));
  assert.equal(p.score, 1);
  assert.equal(w.planes[1].score, 0, 'nobody else scores');
  assert.equal(w.goats.length, 0);
});

test('a goat walks round a parked plane instead of into it', () => {
  const w = createWorld(se(), { seed: 1 });
  w.cfg.goats = false;
  const p = w.planes[0];
  const g = goatAt(w, p.x + 20);
  Object.assign(g, { state: 'out', dir: -1 });
  run(w, 6);
  assert.equal(p.state, 'ground');
});

test('shooting a goat scores a point', () => {
  const w = createWorld(se(), { seed: 1 });
  w.cfg.goats = false;
  const p = w.planes[0];
  p.score = 0;
  goatAt(w, p.x + 60);
  // fire straight along the runway from the parked plane
  run(w, 2, [{ turn: 0, throttle: 0, fire: true }, idle], (ww) => ww.events.some((e) => e.type === 'goatSplat'));
  assert.equal(p.score, 1);
  assert.equal(w.goats.length, 0);
});

test('the computer waits for a goat on its runway, then takes off', () => {
  const ww = createWorld(se(), { seed: 2 });
  ww.cfg.goats = false;
  ww.planes[1].state = 'dead'; ww.planes[1].respawnT = 1e9;
  const gg = goatAt(ww, ww.planes[0].x + 30);
  gg.t = 3;
  const pl = makePilot(0, makeRng(9));
  let splats = 0;
  for (let i = 0; i < 15 / TICK; i++) {
    stepWorld(ww, [think(pl, ww), idle], TICK);
    splats += ww.events.filter((e) => e.type === 'goatSplat').length;
  }
  assert.equal(splats, 0);
  assert.notEqual(ww.planes[0].state, 'ground', 'still sitting on the runway');
  assert.ok(ww.planes[0].y < WORLD.groundY - 20 || ww.planes[0].state === 'air');
});
