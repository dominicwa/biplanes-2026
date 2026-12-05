import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classicConfig, mayhemConfig, clubConfig, MODES, WORLD } from '../src/config.js';
import { createWorld, stepWorld, endGame, liven, TICK } from '../src/sim/world.js';
import { makePilot, think } from '../src/ai/pilot.js';
import { makeRng } from '../src/sim/rng.js';
import { RUNWAYS } from '../src/sim/animals.js';
import { timeOfDay } from '../src/sim/weather.js';

const idle = { turn: 0, throttle: 0, fire: false };
/** Animal Mayhem with nothing switched on (but every toy), so a test brings on only what it needs. */
const se = (on = {}) => {
  const c = mayhemConfig();
  Object.assign(c, { balloons: false, goats: false, chickens: false, cows: false, eagle: false, weather: false, tools: ['hook', 'feed', 'tea', 'golf'] }, on);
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

test('modes: Classic has no goats, Animal Mayhem does, Mr. Dog Fan Club has its characters', () => {
  assert.deepEqual(MODES.map((m) => m.id), ['classic', 'se', 'club']);
  assert.deepEqual(MODES.map((m) => m.name), ['Classic', 'Animal Mayhem', 'Mr. Dog Fan Club']);
  assert.equal(classicConfig().goats, false);
  assert.equal(mayhemConfig().goats, true);
  assert.deepEqual(mayhemConfig().tools, ['hook', 'feed', 'flute', 'neck']);
  assert.deepEqual(clubConfig().tools, ['tea', 'golf', 'ear', 'vhs']);
  for (const k of ['goats', 'chickens', 'cows', 'eagle']) assert.equal(clubConfig()[k], false, k);
  for (const k of ['sausage', 'jayel', 'geordie', 'sancho']) { assert.equal(clubConfig()[k], true, k); assert.equal(classicConfig()[k], false, k); assert.equal(mayhemConfig()[k], false, k); }
  const w = createWorld(classicConfig(), { seed: 3 });
  run(w, 120);
  assert.equal(w.animals.length + w.eagles.length, 0);
  for (const k of ['goats', 'chickens', 'cows', 'eagle', 'dayNight', 'weather']) assert.equal(classicConfig()[k], false, k);
  assert.deepEqual(classicConfig().tools, []);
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

const eagle = (w, x, y, extra = {}) => {
  const e = { id: 1, x, y, baseY: y, dir: 1, state: 'fly', t: 0, age: 0, phase: 0, cool: 0, hp: w.cfg.eagleHp, vx: 0, vy: 0, rot: 0, ...extra };
  w.eagles.push(e);
  return e;
};

test('the eagle sits up and looks about, burns a plane with its blast, then nose dives into the ground', () => {
  const w = createWorld(se(), { seed: 1 });
  const e = eagle(w, 160, 70);
  const p = fly(w, 120, 70, 0);
  w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
  const goat = put(w, 0);
  const types = [];
  for (let i = 0; i < 6 / TICK && !types.includes('eagleImpact'); i++) {
    // hold the plane still where it is, so it's inside the blast
    if (p.state === 'air') Object.assign(p, { x: 120, y: 70, vx: 0, vy: 0 });
    // and put a goat where the eagle's going to land
    if (e.state === 'dive') goat.x = e.x;
    stepWorld(w, [level, idle], TICK);
    types.push(...w.events.map((ev) => ev.type));
  }
  const order = ['eaglePerch', 'eagleCry', 'eagleBlast', 'eagleSquawk', 'eagleDive', 'eagleImpact'].map((t) => types.indexOf(t));
  assert.ok(order.every((k, i) => k >= 0 && (i === 0 || k > order[i - 1])), types.filter((t) => t.startsWith('eagle')).join(' '));
  assert.ok(p.burning);
  assert.equal(w.eagles.length, 0, 'gone into the ground');
  assert.equal(goat.state, 'dead', 'wiped out by the impact');
});

test('the eagle takes three hits: 3 points, or 5 when it is shot in its dive', () => {
  for (const [state, pts] of [['fly', 3], ['dive', 5]]) {
    const w = createWorld(se(), { seed: 1 });
    w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
    const e = eagle(w, 200, 70, { cool: 99, state, vx: 0, vy: 0 });
    const types = [];
    for (let n = 0; n < 3; n++) {
      Object.assign(e, { x: 200, y: 70, vy: 0 });
      w.bullets.push({ owner: 0, life: 1, x: 195, y: 70, vx: 150, vy: 0 });
      stepWorld(w, [idle, idle], TICK);
      types.push(...w.events.map((ev) => ev.type));
    }
    assert.deepEqual(types.filter((t) => t === 'eagleHit' || t === 'eagleDown'), ['eagleHit', 'eagleHit', 'eagleDown']);
    assert.equal(w.planes[0].score, pts, state);
    run(w, 3);
    assert.equal(w.eagles.length, 0);
  }
});

test('hook the eagle and it whirls your plane round it instead', () => {
  const w = createWorld(se(), { seed: 1 });
  w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
  const e = eagle(w, 150, 60, { cool: 99 });
  const p = fly(w, 130, 40, 60);
  w.hooks[0] = { owner: 0, state: 'out', len: 24, x: 148, y: 60, vx: 60, vy: 0, carry: null };
  const types = [];
  let turned = 0, last = p.a;
  for (let i = 0; i < 1.5 / TICK; i++) {
    e.x = 150; e.y = 60;
    stepWorld(w, [level, idle], TICK);
    types.push(...w.events.map((ev) => ev.type));
    if (w.hooks[0] && w.hooks[0].carry) { let d = p.a - last; d = Math.atan2(Math.sin(d), Math.cos(d)); turned += Math.abs(d); }
    last = p.a;
  }
  assert.ok(types.includes('hookEagle'), types.join(' '));
  assert.ok(turned > Math.PI, `only turned ${turned.toFixed(2)} rad`);
  assert.equal(e.state, 'fly');
});

test('chicken feed on the ground brings the chickens, who eat it and grow, and the biggest eats the chick', () => {
  const w = createWorld(se({ chickens: true, tools: ['feed'] }), { seed: 2 });
  w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
  w.spawnT.chicken = 1e9;
  const hen = put(w, 120, 'chicken', { state: 'peck', t: 1, speed: 6 });
  const p = fly(w, 100, 120, 20);
  const types = [];
  stepWorld(w, [{ ...level, alt: true }, idle], TICK);
  types.push(...w.events.map((ev) => ev.type));
  for (let i = 0; i < 12 / TICK; i++) {
    if (p.state === 'air') Object.assign(p, { y: 60, vy: 0, a: 0 });
    stepWorld(w, [level, idle], TICK);
    types.push(...w.events.map((ev) => ev.type));
  }
  assert.ok(types.includes('feedDrop') && types.includes('feedSpill') && types.includes('gobble'), types.join(' '));
  assert.ok(hen.size > 2, `hen only grew to ${hen.size}`);
  const chick = put(w, hen.x + 2, 'chick', { state: 'follow', mother: -1, speed: 9 });
  run(w, 0.5);
  assert.equal(chick.state, 'dead', 'eaten');
});

test('chicken feed on a plane: chickens fly up and hang on, and drag it down a little', () => {
  const w = createWorld(se({ chickens: true, tools: ['feed'] }), { seed: 2 });
  w.spawnT.chicken = 1e9;
  const hen = put(w, 150, 'chicken', { state: 'peck', t: 1, speed: 6 });
  const q = Object.assign(w.planes[1], { state: 'air', x: 140, y: WORLD.groundY - 40, a: 0, vx: 0, vy: 0, engine: true });
  fly(w, 140, WORLD.groundY - 70, 0);
  w.bags.push({ owner: 0, x: 140, y: WORLD.groundY - 50, vx: 0, vy: 40, rot: 0, spin: 0 });
  const types = [];
  for (let i = 0; i < 2 / TICK && hen.state !== 'cling'; i++) {
    Object.assign(q, { x: 140, y: WORLD.groundY - 40, vx: 0, vy: 0 });
    stepWorld(w, [idle, idle], TICK);
    types.push(...w.events.map((ev) => ev.type));
  }
  assert.ok(types.includes('feedHit') && types.includes('latch'), types.join(' '));
  assert.equal(hen.state, 'cling');
  assert.equal(hen.on, 1);
  // hanging on: it pulls the plane down a little
  const pulled = (pull) => {
    w.cfg.feedPull = pull;
    Object.assign(q, { x: 140, y: WORLD.groundY - 40, vx: 60, vy: 0, a: 0 });
    stepWorld(w, [idle, idle], TICK);
    return q.vy;
  };
  const without = pulled(0), withHen = pulled(6);
  assert.ok(withHen > without && withHen - without < 0.2, `${without} → ${withHen}`);
  assert.ok(Math.abs(hen.x - q.x) < 6);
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

test('Animal Mayhem is deterministic too', () => {
  const play = () => {
    const w = createWorld(mayhemConfig(), { seed: 77 });
    const pilots = [makePilot(0, makeRng(1)), makePilot(1, makeRng(2))];
    for (let i = 0; i < 90 / TICK; i++) stepWorld(w, [think(pilots[0], w), think(pilots[1], w)], TICK);
    return JSON.stringify([w.planes.map((p) => [p.x, p.y, p.score]), w.animals.map((a) => [a.kind, a.x]), w.weather]);
  };
  assert.equal(play(), play());
});

test('toolbox: each plane picks one, and the cycle buttons change it', () => {
  const w = createWorld(se(), { seed: 1 });
  assert.deepEqual(w.cfg.tools, ['hook', 'feed', 'tea', 'golf']);
  assert.equal(w.planes[0].tool, 'hook');
  stepWorld(w, [{ ...idle, cycle: 1 }, idle], TICK);
  assert.equal(w.planes[0].tool, 'feed');
  assert.ok(w.events.some((e) => e.type === 'toolSwitch'));
  stepWorld(w, [{ ...idle, cycle: 1 }, idle], TICK); // held: no change
  assert.equal(w.planes[0].tool, 'feed');
  stepWorld(w, [idle, idle], TICK);
  stepWorld(w, [{ ...idle, cycle: -1 }, idle], TICK);
  assert.equal(w.planes[0].tool, 'hook');
  assert.equal(w.planes[1].tool, 'hook');
  assert.equal(createWorld(classicConfig(), { seed: 1 }).planes[0].tool, null);
});

test('End Game: the leader wins, a tie is a draw, and the game stops', () => {
  const w = createWorld(se(), { seed: 1 });
  w.planes[0].score = 3; w.planes[1].score = 5;
  endGame(w);
  assert.equal(w.winner, 1);
  assert.ok(w.over);
  const t = w.t; stepWorld(w, [idle, idle], TICK);
  assert.equal(w.events.length, 0);
  assert.ok(w.t > t);
  const d = createWorld(se(), { seed: 1 });
  endGame(d);
  assert.equal(d.winner, -1);
  assert.deepEqual(d.scoreLog.at(-1).slice(1), [0, 0]);
});

test('the score is logged as it goes, and the awards are counted', () => {
  const w = createWorld(se(), { seed: 1 });
  w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
  const goat = put(w, 200);
  const cow = put(w, 100, 'cow', { hp: 2 });
  w.bullets.push({ owner: 0, life: 1, x: 190, y: WORLD.groundY - 4.5, vx: 150, vy: 0 });
  w.bullets.push({ owner: 0, life: 1, x: 90, y: WORLD.groundY - 8, vx: 150, vy: 0 });
  run(w, 0.2);
  assert.equal(goat.state, 'dead');
  assert.equal(w.stats[0].kills, 1);
  assert.deepEqual(w.stats[0].cows, [cow.id]);
  assert.ok(w.stats[0].milk > 0);
  assert.deepEqual(w.scoreLog.at(-1).slice(1), [1, 0]);
});

test('No Players: clicks cut engines, set balloons off, send cows running, make nuggets and eggs', () => {
  const w = createWorld(se({ dayNight: true }), { seed: 1 });
  const p = fly(w, 60, 60, 60);
  const goat = put(w, 150);
  const cow = put(w, 250, 'cow', { hp: 2 });
  const hen = put(w, 200, 'chicken', { state: 'peck', t: 9, speed: 6 });
  const e = eagle(w, 120, 50, { cool: 99 });
  w.balloons.push({ x: 30, y: 100, vx: 0, hp: 1, phase: 0 });
  const click = (x, y) => { w.pokes.push({ type: 'down', x, y }, { type: 'up' }); stepWorld(w, [level, idle], TICK); };
  click(p.x, p.y); assert.equal(p.engine, false);
  click(30, 96); assert.ok(w.balloons[0].rocket);
  click(150, WORLD.groundY - 4); assert.equal(goat.state, 'dance');
  click(250, WORLD.groundY - 8); assert.equal(cow.state, 'shock');
  click(200, WORLD.groundY - 2.5); assert.equal(hen.state, 'dead');
  assert.ok(w.patches.some((f) => f.kind === 'nugget'));
  click(e.x, e.y); assert.equal(w.eggs.length, 1);
  const seen = new Set();
  run(w, 3, [level, idle], (ww) => { ww.events.forEach((ev) => seen.add(ev.type)); return false; });
  assert.ok(seen.has('eggSplat') && seen.has('milkDump'), [...seen].join(' '));
  assert.equal(cow.state, 'flee');
  const day = timeOfDay(w);
  w.pokes.push({ type: 'time' });
  run(w, 3);
  assert.ok(Math.abs(((timeOfDay(w) - day + 1) % 1) - 0.5) < 0.05, `day moved ${timeOfDay(w) - day}`);
});

test('No Players: a fingertip reaches a little further than the mouse', () => {
  const w = createWorld(se(), { seed: 1 });
  const p = fly(w, 60, 60, 60);
  const tap = (touch) => { w.pokes.push({ type: 'down', x: p.x + 12, y: p.y, touch }, { type: 'up' }); stepWorld(w, [level, idle], TICK); };
  tap(false); assert.equal(p.engine, true);
  tap(true); assert.equal(p.engine, false);
});

test('No Players: a hook on the mouse picks up an animal and throws it when let go', () => {
  const w = createWorld(se(), { seed: 1 });
  w.planes.forEach((q) => { q.state = 'dead'; q.respawnT = 1e9; });
  const goat = put(w, 150);
  w.pokes.push({ type: 'down', x: 150, y: WORLD.groundY - 40 });
  stepWorld(w, [idle, idle], TICK);
  assert.ok(w.mouseHook);
  for (let i = 0; i < 120 && goat.state !== 'hooked'; i++) { w.pokes.push({ type: 'move', x: 150, y: WORLD.groundY - 34 + i * 0.1 }); stepWorld(w, [idle, idle], TICK); }
  assert.equal(goat.state, 'hooked');
  for (let i = 0; i < 30; i++) { w.pokes.push({ type: 'move', x: 150 + i * 2, y: WORLD.groundY - 60 - i }); stepWorld(w, [idle, idle], TICK); }
  w.pokes.push({ type: 'up' });
  stepWorld(w, [idle, idle], TICK);
  assert.equal(w.mouseHook, null);
  assert.equal(goat.state, 'flung');
});

test('the Animal Mayhem title screen starts in the middle of things', () => {
  const w = createWorld(mayhemConfig(), { seed: 4 });
  liven(w);
  assert.ok(w.animals.length >= 5);
  assert.ok(['rain', 'snow'].includes(w.weather.kind));
});

test('a near miss scares the poop out of an animal: the closer the miss and the bigger the animal, the bigger the poop', () => {
  const pass = (kind, gap, extra = {}) => {
    const w = createWorld(se({ poopChance: 1 }), { seed: 2 });
    w.planes[1].state = 'dead'; w.planes[1].respawnT = 1e9;
    const a = put(w, 70, kind, extra); // out on the runway, clear of the hangar
    const cy = WORLD.groundY - ({ goat: 4.5, cow: 8, chicken: 2.6, chick: 1.4 })[kind] * (extra.size || 1);
    const r = ({ goat: 4.5, cow: 8, chicken: 2.6, chick: 1.5 })[kind] * (extra.size || 1);
    const p = w.planes[0];
    let poops = [];
    for (let x = 10; x < 130; x += 0.5) {
      Object.assign(p, { state: 'air', x, y: cy - r - 4 - gap, vx: 60, vy: 0, a: 0, engine: true });
      stepWorld(w, [level, idle], TICK);
      poops = poops.concat(w.events.filter((e) => e.type === 'poop'));
    }
    return { poops, a, w };
  };
  const close = pass('goat', 1), far = pass('goat', 6), miles = pass('goat', 20);
  assert.equal(close.poops.length, 1);
  assert.equal(far.poops.length, 1);
  assert.equal(miles.poops.length, 0);
  assert.ok(close.poops[0].amt > far.poops[0].amt * 2, `${close.poops[0].amt} vs ${far.poops[0].amt}`);
  assert.equal(close.w.poops.length, 1);
  const cow = pass('cow', 1), chick = pass('chick', 1);
  assert.ok(cow.poops[0].amt > close.poops[0].amt && close.poops[0].amt > (chick.poops[0]?.amt ?? 0));
  // a big poop stays longer
  assert.ok(cow.w.poops[0].t > close.w.poops[0].t);
  // Classic: nothing
  const w = createWorld(classicConfig(), { seed: 2 });
  assert.equal(w.cfg.poop, false);
  // and only about one near miss in three does it
  let n = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const ww = createWorld(se(), { seed });
    put(ww, 70, 'goat');
    for (let x = 10; x < 130; x += 0.5) { Object.assign(ww.planes[0], { state: 'air', x, y: WORLD.groundY - 4.5 - 4.5 - 4 - 1, vx: 60, vy: 0, a: 0, engine: true }); ww.planes[1].state = 'dead'; ww.planes[1].respawnT = 1e9; stepWorld(ww, [level, idle], TICK); n += ww.events.filter((e) => e.type === 'poop').length; }
  }
  assert.ok(n >= 4 && n <= 18, `${n} poops from 30 near misses`);
});

test('Barbara\'s head rolls away, and a hook can scoop it up and throw it', async () => {
  const { zapSinger } = await import('../src/sim/weather.js');
  const w = createWorld(se({ weather: true }), { seed: 1 });
  w.planes.forEach((q) => { q.state = 'dead'; q.respawnT = 1e9; });
  w.weather.kind = 'clear'; w.weather.t = 999;
  w.singer = { x: 150, y: WORLD.groundY, dir: 1, tx: 150, state: 'sing', t: 5, age: 0 };
  zapSinger(w, w.singer);
  run(w, 3);
  const hd = w.singer.head;
  assert.ok(hd && Math.abs(hd.y - (WORLD.groundY - 2)) < 0.1 && Math.abs(hd.x - 150) > 5, `head at ${hd?.x}, ${hd?.y}`);
  hd.vx = 0; // let it come to rest
  w.pokes.push({ type: 'down', x: hd.x, y: hd.y - 40 });
  stepWorld(w, [idle, idle], TICK);
  for (let i = 0; i < 200 && !hd.held; i++) { w.pokes.push({ type: 'move', x: hd.x, y: hd.y - 34 + i * 0.1 }); stepWorld(w, [idle, idle], TICK); }
  assert.ok(hd.held, 'the hook picked the head up');
  for (let i = 0; i < 30; i++) { w.pokes.push({ type: 'move', x: 120 + i * 2, y: 120 - i }); stepWorld(w, [idle, idle], TICK); }
  w.pokes.push({ type: 'up' });
  stepWorld(w, [idle, idle], TICK);
  assert.equal(hd.held, false);
  assert.ok(hd.y < WORLD.groundY - 10, 'thrown up into the air');
  run(w, 12);
  assert.equal(w.singer, null, 'she goes once her head has landed');
});

test('stats for the awards: balloon crashes and the closest anyone came to the eagle', () => {
  const w = createWorld(se({ eagle: true }), { seed: 1 });
  const p = fly(w, 100, 80, 0);
  w.balloons.push({ x: 100, y: 84, vx: 0, hp: 1, phase: 0 });
  stepWorld(w, [level, idle], TICK);
  assert.equal(w.stats[0].balloons, 1);
  const w2 = createWorld(se({ eagle: true }), { seed: 1 });
  fly(w2, 100, 80, 0);
  eagle(w2, 140, 80, { cool: 99 });
  stepWorld(w2, [level, idle], TICK);
  assert.ok(w2.stats[0].eagleMin > 35 && w2.stats[0].eagleMin < 45, String(w2.stats[0].eagleMin));
  void p;
});

test('end of game awards: up to four, won ones first, with the closest each came to the eagle', async () => {
  const { awards } = await import('../src/render/finale.js');
  const w = createWorld(se(), { seed: 1 });
  Object.assign(w.stats[0], { kills: 2, eagleMin: 70, fed: 3, struck: 1 });
  Object.assign(w.stats[1], { kills: 5, eagleMin: 40, milk: 6, cows: [1], head: 1, balloons: 2 });
  const got = awards(w, () => 0.3);
  assert.equal(got.length, 4);
  assert.ok(got.every((a) => a.won));
  const all = awards(w, () => 0.99).concat(awards(w, () => 0.01), awards(w, () => 0.5));
  const eagleAward = all.find((a) => a.badge === 'eagle');
  if (eagleAward) assert.deepEqual([eagleAward.who, eagleAward.note, eagleAward.vs], ['PLAYER 1', 'Closest 35m', 'vs 20m']);
  // a quiet game still shows the usual three, won by nobody
  const quiet = awards(createWorld(se(), { seed: 1 }));
  assert.equal(quiet.length, 3);
  assert.ok(quiet.every((a) => a.who === 'NOBODY'));
});

const teaUp = (w, x = 200, y = 60) => {
  fly(w, x, y, 60);
  w.planes[0].tool = 'tea';
  stepWorld(w, [{ ...level, alt: true }, idle], TICK);
};

test('Cup of Earl Grey: faster for five seconds, a little wobbly, then the cup goes over the side', () => {
  const w = createWorld(se(), { seed: 4 });
  teaUp(w);
  const p = w.planes[0];
  assert.ok(w.events.some((e) => e.type === 'teaStart'));
  assert.ok(p.teaT > 4.9);
  assert.ok(Math.abs(p.thrustK - 1.21) < 1e-9);
  let sips = 0, drops = 0, wob = 0;
  for (let i = 0; i < 4.5 / TICK; i++) {
    p.a = 0; p.y = 60; p.vy = 0; // keep it level and out of the way
    stepWorld(w, [level, idle], TICK);
    sips += w.events.filter((e) => e.type === 'sip').length;
    drops = Math.max(drops, w.teaDrops.length);
    wob = Math.max(wob, Math.abs(p.wobble));
  }
  assert.ok(sips >= 3, `sips ${sips}`);
  assert.ok(drops > 5);
  assert.ok(wob > 0.2);
  assert.ok(run(w, 1, [level, idle], () => w.cups.length > 0));
  assert.equal(p.thrustK, 1);
  assert.ok(p.teaCool > 0);
  assert.equal(w.stats[0].teas, 1);
  // pressing again during the cooldown does nothing
  stepWorld(w, [{ ...level, alt: true }, idle], TICK);
  assert.ok(!(p.teaT > 0));
});

test('spilt tea scalds the other pilot (very wobbly) and drives an animal mad, red for good', () => {
  const w = createWorld(se(), { seed: 5 });
  const q = w.planes[1];
  Object.assign(q, { state: 'air', x: 300, y: 50, a: Math.PI, vx: -60, vy: 0, engine: true, strain: 0 });
  w.teaDrops.push({ owner: 0, x: 300, y: 50, vx: 0, vy: 0, life: 3 });
  stepWorld(w, [idle, idle], TICK);
  assert.ok(w.events.some((e) => e.type === 'scald' && e.id === 1 && e.by === 0));
  assert.ok(q.scaldT > 2.9);

  const g = put(w, 120, 'goat');
  const c = put(w, 140, 'chicken', { state: 'walk' });
  w.teaDrops.push({ owner: 0, x: 120, y: WORLD.groundY - 4, vx: 0, vy: 0, life: 3 });
  stepWorld(w, [idle, idle], TICK);
  assert.ok(g.red);
  assert.equal(g.state, 'mad');
  const seen = new Set();
  run(w, 30, [idle, idle], () => { seen.add(g.state); return g.state === 'dead' || !w.animals.includes(g); });
  for (const s of ['mad', 'stare', 'flag', 'salute', 'keel', 'fallen']) assert.ok(seen.has(s), s);
  assert.ok(!w.animals.includes(g));
  assert.ok(c.state === 'dead' || c.state !== 'mad'); // bitten or not, it never goes mad itself
});

test('a thrown cup and saucer slices the other plane in two, and scores', async () => {
  const w = createWorld(se(), { seed: 6 });
  const q = w.planes[1];
  Object.assign(q, { state: 'air', x: 300, y: 50, a: Math.PI, vx: -60, vy: 0, engine: true, strain: 0 });
  w.cups.push({ owner: 0, x: 296, y: 50, vx: 80, vy: 0, rot: 0, spin: 5, life: 6 });
  stepWorld(w, [idle, idle], TICK);
  const e = w.events.find((ev) => ev.type === 'slice');
  assert.ok(e && e.by === 0 && e.id === 1);
  assert.equal(q.state, 'dead');
  assert.equal(w.planes[0].score, 1);
  assert.equal(w.stats[0].sliced, 1);
  const { awards } = await import('../src/render/finale.js');
  const a = awards(w, () => 0.3).find((x) => x.title === 'Slice of Cup and Saucer');
  assert.ok(a && a.won && a.who === 'PLAYER 1' && a.note === 'Sliced 1 Plane to Pieces');
});

test('Golf in Cornflakes: a spray now and then lets a golf ball go, which knocks an animal dizzy', () => {
  const w = createWorld(se(), { seed: 8 });
  fly(w, 60, 60, 60);
  w.planes[0].tool = 'golf';
  stepWorld(w, [{ ...level, alt: true }, idle], TICK);
  assert.ok(w.events.some((e) => e.type === 'flakes'));
  assert.ok(w.planes[0].flakeT > 1.5);
  let balls = 0;
  for (let i = 0; i < 1.7 / TICK; i++) { w.planes[0].a = 0; w.planes[0].y = 60; w.planes[0].vy = 0; stepWorld(w, [level, idle], TICK); balls += w.events.filter((e) => e.type === 'golfBall').length; }
  assert.ok(balls >= 1, `balls ${balls}`);
  assert.equal(w.planes[0].flakeT, 0);
  // a ball on an animal's head
  const g = put(w, 250, 'goat');
  w.balls.push({ id: 1, owner: 0, x: 246, y: WORLD.groundY - 6, vx: 60, vy: 0, life: 5, rolling: false });
  stepWorld(w, [idle, idle], TICK);
  assert.ok(w.events.some((e) => e.type === 'bonk' && e.id === g.id));
  assert.ok(g.dizzy > 3);
  assert.equal(g.state, 'dazed');
});

test('a golf ball does a little damage to a plane', () => {
  const w = createWorld(se(), { seed: 9 });
  const q = w.planes[1];
  Object.assign(q, { state: 'air', x: 200, y: 60, a: Math.PI, vx: -60, vy: 0, engine: true, strain: 0 });
  w.balls.push({ id: 1, owner: 0, x: 199, y: 60, vx: 50, vy: 0, life: 5, rolling: false });
  stepWorld(w, [idle, idle], TICK);
  assert.ok(Math.abs(q.hp - (w.cfg.planeHp - w.cfg.golfDamage)) < 1e-9);
  assert.equal(q.state, 'air');
});

test('a golf ball in the eagle\'s crater: the putting green, Mr. Dog putts it, 5 points, and the dome keeps everyone out', async () => {
  const w = createWorld(se(), { seed: 10 });
  w.craters.push({ id: 77, x: 120, r: 34, t: 40 });
  w.balls.push({ id: 1, owner: 0, x: 121, y: WORLD.groundY - 0.7, vx: 5, vy: 20, life: 5, rolling: false });
  stepWorld(w, [idle, idle], TICK);
  const g = w.green;
  assert.ok(g && g.owner === 0);
  assert.ok(w.events.some((e) => e.type === 'greenStart'));
  assert.equal(w.craters.length, 0);
  assert.ok(g.crowd.length >= 3);
  // a plane flying at the dome bounces off it
  const q = w.planes[1];
  Object.assign(q, { state: 'air', x: g.x + 60, y: WORLD.groundY - 20, a: Math.PI, vx: -80, vy: 0, engine: true, strain: 0 });
  let bumped = false, holed = 0, before = 0;
  const seen = new Set();
  run(w, 17, [idle, { turn: 0, throttle: 1, fire: false }], () => {
    if (w.events.some((e) => e.type === 'domeBump')) bumped = true;
    if (w.events.some((e) => e.type === 'holed')) holed = w.planes[0].score - before;
    before = w.planes[0].score;
    if (w.green) seen.add(w.green.dog.state);
    if (w.green && w.green.t < 6 && q.state === 'air') assert.ok(Math.abs(q.x - w.green.x) > 20, 'plane inside the dome');
    return !w.green;
  });
  assert.ok(bumped);
  for (const s of ['fly', 'stand', 'putt', 'cheer', 'walk']) assert.ok(seen.has(s), s);
  assert.equal(holed, 5);
  assert.equal(w.stats[0].holes, 1);
  assert.equal(w.green, null);
  const { awards } = await import('../src/render/finale.js');
  const aw = awards(w, () => 0.3).find((x) => x.title === "Mr Dog's Breakfast");
  assert.ok(aw && aw.won && aw.who === 'PLAYER 1');
});

test('the eagle leaves a crater where it lands', () => {
  const w = createWorld(se({ eagle: true }), { seed: 11 });
  const e = eagle(w, 150, 120, { state: 'dive', vx: 0, vy: 80 });
  run(w, 3, [idle, idle], () => w.craters.length > 0);
  assert.equal(w.craters.length, 1);
  assert.ok(Math.abs(w.craters[0].x - e.x) < 1e-6);
});
