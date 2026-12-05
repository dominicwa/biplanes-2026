import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mayhemConfig, clubConfig, WORLD } from '../src/config.js';
import { createWorld, stepWorld, TICK } from '../src/sim/world.js';
import { placeAnimal } from '../src/sim/animals.js';

const G = WORLD.groundY;
const idle = { turn: 0, throttle: 0, fire: false };
/** Animal Mayhem with nothing about, so a test brings on only what it needs. */
const se = (on = {}) => Object.assign(mayhemConfig(), { balloons: false, goats: false, chickens: false, cows: false, eagle: false, weather: false }, on);
const fly = (p, extra) => Object.assign(p, { state: 'air', engine: true, a: 0, vx: 0, vy: 0, throttle: 0, ...extra });
/** Run for `secs`; `each(w)` runs before every tick; stops early when `until(w, events)` says so. */
const run = (w, secs, { inputs = [idle, idle], each = () => {}, until = () => false } = {}) => {
  const seen = [];
  for (let i = 0; i < secs / TICK; i++) {
    each(w);
    stepWorld(w, inputs, TICK);
    seen.push(...w.events);
    if (until(w, w.events)) break;
  }
  return seen;
};

test('Sancho can be shot anywhere on him, head to feet', () => {
  for (const up of [1, 4, 8, 12, 15]) {
    const w = createWorld(Object.assign(clubConfig(), { balloons: false, weather: false, sausage: false, jayel: false, geordie: false, sancho: false }), { seed: 3 });
    const s = placeAnimal(w, 'sancho', 100, { t: 99 });
    w.bullets.push({ x: 70, y: G - up, vx: 200, vy: 0, life: 2, owner: 0 });
    const seen = run(w, 0.4);
    assert.ok(seen.some((e) => e.type === 'sanchoShot'), `a bullet ${up} up should hit him`);
    assert.equal(s.state, 'dead');
  }
});

test('Poop Flute: a goat charmed by the tune turns its bum up and covers the other plane in sludge', () => {
  const w = createWorld(se(), { seed: 21 });
  const [me, them] = w.planes;
  me.tool = 'flute';
  const goat = placeAnimal(w, 'goat', 100, { t: 99 });
  let seen = run(w, 0.05, { inputs: [{ ...idle, alt: true }, idle], each: () => fly(me, { x: 110, y: G - 30 }) });
  assert.ok(seen.some((e) => e.type === 'fluteStart'));
  // hover over the goat while the flute plays, the other plane parked up and to the left
  seen = run(w, 6, { each: () => { fly(me, { x: 110, y: G - 30 }); fly(them, { x: 40, y: G - 60, a: Math.PI }); }, until: (ww, ev) => ev.some((e) => e.type === 'slimed') });
  for (const t of ['charmed', 'bumsUp', 'sludgeBlast', 'slimed']) assert.ok(seen.some((e) => e.type === t), `${t} should have happened`);
  assert.ok(goat.state === 'blast' || goat.state === 'dazed');
  assert.ok(them.slimeT > 9);
  assert.equal(them.lastHitBy, me.id);
  assert.equal(w.stats[me.id].slimes, 1);
  // the pilot splutters (and is sick) now and then, which jerks the plane about, and it wears off
  seen = run(w, 14, { each: () => fly(them, { x: 250, y: 60, a: Math.PI }) });
  assert.ok(seen.filter((e) => e.type === 'splutter' || e.type === 'planeSick').length >= 3);
  assert.ok(seen.some((e) => e.type === 'slimeOff'));
  assert.equal(them.slimeT, 0);
});

test('Poop Flute: a giant chicken lets go a river', () => {
  const count = (size) => {
    const w = createWorld(se(), { seed: 22 });
    const [me, them] = w.planes;
    placeAnimal(w, 'chicken', 100, { size, life: 99 });
    me.fluteT = 5; me.noteT = 0; me.noteN = 0;
    let most = 0;
    run(w, 4, { each: (ww) => { fly(me, { x: 110, y: G - 40 }); fly(them, { x: 60, y: G - 90 }); me.fluteT = 5; most = Math.max(most, ww.sludge.length); } });
    return most;
  };
  assert.ok(count(5) > count(1) * 2);
});

test('Giraffe Neck: swings out when the other plane comes close and knocks it a long way, without breaking it', () => {
  const w = createWorld(se(), { seed: 23 });
  const [me, them] = w.planes;
  me.tool = 'neck';
  fly(me, { x: 100, y: 60, vx: 40 });
  fly(them, { x: 128, y: 62, vx: -40, a: Math.PI });
  const seen = run(w, 0.8, { inputs: [{ ...idle, throttle: 1 }, { ...idle, throttle: 1 }] });
  assert.ok(seen.some((e) => e.type === 'neckOut'));
  assert.ok(seen.some((e) => e.type === 'neckSwat' && e.what === 'plane' && e.id === them.id));
  assert.equal(them.state, 'air');
  assert.equal(them.hp, w.cfg.planeHp, 'the neck itself does no damage');
  assert.equal(them.lastHitBy, me.id);
  const dx = them.x - 128 + 40 * 0.8;
  assert.ok(Math.hypot(dx, them.y - 62) > 50, 'knocked a long way');
});

test('Giraffe Neck: B swings it at an animal, which flies off and splats where it lands', () => {
  const w = createWorld(se(), { seed: 24 });
  const [me, them] = w.planes;
  me.tool = 'neck';
  const goat = placeAnimal(w, 'goat', 112, { t: 99 });
  them.state = 'dead'; them.respawnT = 99;
  const seen = run(w, 4, { inputs: [{ ...idle, alt: true }, idle], each: (ww) => { if (ww.t < 0.7) fly(me, { x: 100, y: G - 14 }); else if (me.state === 'air') fly(me, { x: 100, y: 40 }); } });
  assert.ok(seen.some((e) => e.type === 'neckSwat' && e.what === 'animal'));
  assert.ok(seen.some((e) => e.type === 'splat' && e.by === me.id), 'the goat splats on landing');
  assert.equal(goat.state, 'dead');
});

/** Mr. Dog Fan Club with nobody about. */
const club = (on = {}) => Object.assign(clubConfig(), { balloons: false, weather: false, sausage: false, jayel: false, geordie: false, sancho: false }, on);

test('Golf in Cornflakes: flakes sprayed into the front of the other plane cut its engine out for a while', () => {
  const hit = (themA) => {
    const w = createWorld(club({ golfEvery: [99, 99] }), { seed: 31 });
    const [me, them] = w.planes;
    me.tool = 'golf';
    const seen = run(w, 0.6, { inputs: [{ ...idle, alt: true }, idle], each: () => { fly(me, { x: 100, y: 80, vx: 50 }); fly(them, { x: 130, y: 80, a: themA, vx: 50 * Math.cos(themA), vy: -50 * Math.sin(themA) }); }, until: (ww, ev) => ev.some((e) => e.type === 'engineClog') });
    return [seen.some((e) => e.type === 'engineClog' && e.id === them.id), them];
  };
  const [headOn, them] = hit(Math.PI);
  assert.ok(headOn, 'nose to nose: clogged');
  assert.equal(them.engine, false);
  assert.ok(them.clogT > 0, "and it can't be restarted for a bit");
  assert.ok(hit(Math.PI - 0.6)[0], 'at an angle to the nose: still clogged');
  assert.ok(!hit(0)[0], 'from behind: the propeller is the other end');
});

test('Golf in Cornflakes: flakes stick to animals, which stop to shake them off', () => {
  const w = createWorld(se({ tools: ['golf'], golfEvery: [99, 99] }), { seed: 32 });
  const [me, them] = w.planes;
  me.tool = 'golf'; them.state = 'dead'; them.respawnT = 99;
  const goat = placeAnimal(w, 'goat', 140, { t: 99 });
  let seen = run(w, 0.5, { inputs: [{ ...idle, alt: true }, idle], each: () => fly(me, { x: 112, y: G - 8 }) });
  assert.ok(goat.flakes > 0, 'covered in cornflakes');
  me.state = 'dead'; me.respawnT = 99;
  seen = run(w, 6);
  assert.ok(seen.filter((e) => e.type === 'flakeShake' && e.id === goat.id).length >= 2);
  assert.ok(goat.state !== 'shakeOff' || goat.t > 0);
});

test('Golf in Cornflakes: a spray pushes a balloon along, and a golf ball pops it', () => {
  const w = createWorld(club({ golfEvery: [99, 99] }), { seed: 33 });
  const [me, them] = w.planes;
  me.tool = 'golf'; them.state = 'dead'; them.respawnT = 99;
  w.balloons.push({ x: 140, y: 84, vx: 0, hp: 1, phase: 0 });
  const bl = w.balloons[0];
  run(w, 1, { inputs: [{ ...idle, alt: true }, idle], each: () => fly(me, { x: 110, y: 80 }) });
  assert.ok(bl.x > 152, `pushed the way the flakes go (${bl.x.toFixed(1)})`);
  w.balls.push({ id: 999, owner: 0, x: bl.x - 20, y: bl.y - 4, vx: 150, vy: 0, life: 3, rolling: false });
  const seen = run(w, 0.4);
  assert.ok(seen.some((e) => e.type === 'pop' && e.by === 0));
});

test('Golf in Cornflakes: characters get covered too, and shake them off', () => {
  const w = createWorld(club({ golfEvery: [99, 99] }), { seed: 34 });
  const [me, them] = w.planes;
  me.tool = 'golf'; them.state = 'dead'; them.respawnT = 99;
  const s = placeAnimal(w, 'sancho', 140, { t: 99, tx: 140 });
  run(w, 0.5, { inputs: [{ ...idle, alt: true }, idle], each: () => fly(me, { x: 112, y: G - 10 }) });
  assert.ok(s.flakes > 0);
  me.state = 'dead'; me.respawnT = 99;
  const seen = run(w, 5);
  assert.ok(seen.some((e) => e.type === 'flakeShake' && e.id === s.id));
});
