import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classicConfig, WORLD } from '../src/config.js';
import { createWorld, stepWorld, TICK } from '../src/sim/world.js';
import { pitchOf, placeOnRunway, DEG } from '../src/sim/plane.js';
import { makePilot, think } from '../src/ai/pilot.js';
import { makeRng } from '../src/sim/rng.js';
import { VERSION } from '../src/version.js';
import { readFileSync } from 'node:fs';

const quiet = () => { const c = classicConfig(); c.balloons = false; return c; };

/** Put plane 0 in the air at (x, y), flying at `speed` with heading `deg`. */
function airborne(w, x, y, deg, speed) {
  const p = w.planes[0];
  Object.assign(p, { state: 'air', x, y, a: deg * DEG, vx: Math.cos(deg * DEG) * speed, vy: -Math.sin(deg * DEG) * speed, engine: true, strain: 0 });
  return p;
}

/** Fly with a steering rule for up to `secs`, stopping early when `until` is true. */
function fly(w, secs, rule, until = () => false) {
  for (let i = 0; i < secs / TICK; i++) {
    stepWorld(w, [rule(w.planes[0]), { turn: 0, throttle: 0, fire: false }], TICK);
    if (until(w.planes[0])) return true;
  }
  return false;
}

const holdPitch = (target) => (p) => ({ turn: Math.sign(target - pitchOf(p.a)) * (Math.abs(target - pitchOf(p.a)) > 12 ? 1 : 0), throttle: 1, fire: false });

test('full throttle level flight holds its height', () => {
  const w = createWorld(quiet(), { players: 2 });
  const p = airborne(w, 40, 100, 0, 60);
  fly(w, 3, () => ({ turn: 0, throttle: 1, fire: false }));
  assert.equal(p.state, 'air');
  assert.ok(Math.abs(p.y - 100) < 6, `drifted to y=${p.y}`);
  assert.ok(p.engine);
});

test('a sustained steep climb cuts the engine, and the plane then falls', () => {
  const w = createWorld(quiet(), { players: 2 });
  const p = airborne(w, 80, 150, 90, 70);
  const cut = fly(w, 4, holdPitch(90), (q) => !q.engine);
  assert.ok(cut, 'engine never cut');
  const yAtCut = p.y;
  fly(w, 1.5, () => ({ turn: 0, throttle: 1, fire: false }));
  assert.ok(p.vy > 0, 'should be falling');
  assert.ok(p.y > yAtCut - 40);
});

test('a shallow climb does not cut the engine', () => {
  const w = createWorld(quiet(), { players: 2 });
  const p = airborne(w, 80, 160, 22.5, 70);
  fly(w, 1.2, holdPitch(22.5));
  assert.ok(p.engine);
});

test('pointing the nose down after a cut restarts the engine before the ground', () => {
  const w = createWorld(quiet(), { players: 2 });
  const p = airborne(w, 80, 140, 90, 70);
  fly(w, 4, holdPitch(90), (q) => !q.engine);
  assert.equal(p.engine, false);
  const restarted = fly(w, 4, (q) => ({ turn: pitchOf(q.a) > -80 ? 1 : 0, throttle: 1, fire: false }), (q) => q.engine || q.state === 'dead');
  assert.ok(restarted && p.engine, 'engine did not restart');
  assert.notEqual(p.state, 'dead');
  // and it can pull out
  fly(w, 2, holdPitch(10));
  assert.equal(p.state, 'air');
});

test('take-off from the runway', () => {
  const w = createWorld(quiet(), { players: 2 });
  const p = w.planes[0];
  const up = fly(w, 3, (q) => ({ turn: Math.hypot(q.vx, q.vy) > 30 ? 1 : 0, throttle: 1, fire: false }), (q) => q.state === 'air');
  assert.ok(up, 'never took off');
  assert.ok(p.x < WORLD.w / 2 - 13, 'took off after reaching the hangar');
});

test('flying into the ground crashes and gives the other player the point', () => {
  const w = createWorld(quiet(), { players: 2 });
  const p = airborne(w, 60, 150, -60, 80);
  fly(w, 2, () => ({ turn: 0, throttle: 1, fire: false }), (q) => q.state === 'dead');
  assert.equal(p.state, 'dead');
  assert.equal(w.planes[1].score, 1);
});

test('one bullet shoots a plane down in classic, and scores', () => {
  const w = createWorld(quiet(), { players: 2 });
  const a = w.planes[0], b = w.planes[1];
  Object.assign(a, { state: 'air', x: 60, y: 80, a: 0, vx: 60, vy: 0 });
  Object.assign(b, { state: 'air', x: 120, y: 80, a: 0, vx: 60, vy: 0 });
  let fired = false;
  for (let i = 0; i < 120 && b.state === 'air'; i++) {
    stepWorld(w, [{ turn: 0, throttle: 1, fire: !fired }, { turn: 0, throttle: 1, fire: false }], TICK);
    fired = true;
  }
  assert.equal(b.state, 'falling');
  assert.equal(a.score, 1);
});

test('only one bullet in the air at a time in classic', () => {
  const w = createWorld(quiet(), { players: 2 });
  airborne(w, 60, 60, 90, 60);
  for (let i = 0; i < 120; i++) stepWorld(w, [{ turn: 0, throttle: 1, fire: true }, { turn: 0, throttle: 0, fire: false }], TICK);
  assert.ok(w.bullets.filter((b) => b.owner === 0).length <= 1);
});

test('rotation moves in fixed steps', () => {
  const w = createWorld(quiet(), { players: 2 });
  const p = airborne(w, 60, 60, 0, 60);
  stepWorld(w, [{ turn: 1, throttle: 1, fire: false }, {}], TICK);
  assert.ok(Math.abs(p.a - 22.5 * DEG) < 1e-9, `heading ${p.a / DEG}`);
});

test('same seed and inputs give the same game', () => {
  const run = () => {
    const cfg = classicConfig();
    const w = createWorld(cfg, { players: 2, seed: 42 });
    const rng = makeRng(9);
    const pilots = [makePilot(0, rng), makePilot(1, rng)];
    for (let i = 0; i < 120 * 20; i++) stepWorld(w, pilots.map((pl) => think(pl, w)), TICK);
    return JSON.stringify(w.planes.map(({ x, y, a, score }) => [x, y, a, score]));
  };
  assert.equal(run(), run());
});

test('the computer pilots fight without flying into the ground', () => {
  const cfg = classicConfig();
  cfg.aiLevel = 2;
  const w = createWorld(cfg, { players: 2, seed: 5 });
  const rng = makeRng(11);
  const pilots = [makePilot(0, rng), makePilot(1, rng)];
  const causes = {};
  for (let i = 0; i < 120 * 120; i++) {
    stepWorld(w, pilots.map((pl) => think(pl, w)), TICK);
    for (const e of w.events) if (e.type === 'crash') causes[e.cause] = (causes[e.cause] || 0) + 1;
  }
  assert.ok((causes.ground || 0) + (causes.hut || 0) <= 2, JSON.stringify(causes));
  assert.ok((causes.shot || 0) >= 3, 'they should shoot each other down: ' + JSON.stringify(causes));
});

test('respawn puts the plane back on its runway', () => {
  const cfg = quiet();
  const w = createWorld(cfg, { players: 2 });
  const p = w.planes[1];
  p.state = 'dead'; p.respawnT = 0.05;
  for (let i = 0; i < 20; i++) stepWorld(w, [{}, {}], TICK);
  assert.equal(p.state, 'ground');
  assert.equal(p.facing, -1);
  placeOnRunway(p, cfg);
});

test('src/version.js matches package.json', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(VERSION, pkg.version);
});
