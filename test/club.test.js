import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clubConfig, WORLD } from '../src/config.js';
import { createWorld, stepWorld, liven, TICK } from '../src/sim/world.js';
import { makePilot, think } from '../src/ai/pilot.js';
import { makeRng } from '../src/sim/rng.js';
import { placeAnimal, splat } from '../src/sim/animals.js';
import { GREEN } from '../src/sim/golf.js';

const G = WORLD.groundY;
const idle = { turn: 0, throttle: 0, fire: false };
/** Mr. Dog Fan Club with nobody about, so a test brings on only who it needs. */
const club = (on = {}) => Object.assign(clubConfig(), { balloons: false, weather: false, sausage: false, jayel: false, geordie: false, sancho: false }, on);
/** Run for `secs`, stopping early when `until(w, events)` says so. `each` runs after every tick. */
const run = (w, secs, { until = () => false, each = () => {} } = {}) => {
  const seen = [];
  for (let i = 0; i < secs / TICK; i++) {
    stepWorld(w, [idle, idle], TICK);
    seen.push(...w.events);
    each(w);
    if (until(w, w.events)) return seen;
  }
  return seen;
};
const fly = (p, extra) => Object.assign(p, { state: 'air', engine: true, a: 0, vx: 0, vy: 0, throttle: 0, ...extra });

test('Little Sausage dives away from a plane, and digs a hole where he lands (one hole at a time)', () => {
  const w = createWorld(club(), { seed: 2 });
  w.craters.push({ id: 777, x: 260, r: 12, t: 30, hole: true }); // an old hole of his
  const s = placeAnimal(w, 'sausage', 120, { dir: -1 });
  fly(w.planes[0], { x: 70, y: G - 20, vx: 60 });
  const ev = run(w, 1.5, { until: () => s.state === 'dive' });
  assert.equal(s.state, 'dive');
  assert.ok(ev.some((e) => e.type === 'sausageEek'));
  assert.equal(s.dir, 1, 'away from the plane');
  const x0 = s.x;
  run(w, 4, { until: () => s.state === 'hide' });
  assert.equal(s.state, 'hide');
  assert.ok(s.x > x0 + 20, 'he went a good way');
  const holes = w.craters.filter((c) => c.hole);
  assert.equal(holes.length, 1, 'the old hole closed up');
  assert.ok(Math.abs(holes[0].x - s.x) < 1);
  assert.equal(holes[0].id, s.hole);
});

test('Little Sausage hides, then pops out or burrows along to a new hole', () => {
  const w = createWorld(club(), { seed: 5 });
  let burrowed = false, emerged = false;
  for (let k = 0; k < 8 && !(burrowed && emerged); k++) {
    const s = placeAnimal(w, 'sausage', 100 + k * 5, { state: 'hide', t: 0.1, y: G + 3 });
    w.craters = [{ id: 900 + k, x: s.x, r: 12, t: 30, hole: true }]; s.hole = 900 + k;
    const ev = run(w, 20, { until: () => s.state === 'inch' });
    if (ev.some((e) => e.type === 'burrow')) {
      burrowed = true;
      assert.ok(w.tunnels.length >= 1, 'a tunnel');
      assert.notEqual(w.craters.find((c) => c.hole).id, 900 + k, 'a new hole');
    } else emerged = true;
    assert.equal(s.state, 'inch');
    assert.equal(s.y, G);
    w.animals.length = 0;
  }
  assert.ok(burrowed && emerged, 'both happen');
});

test("a golf ball in Little Sausage's hole brings on Mr. Dog, for 5 points", () => {
  const w = createWorld(club(), { seed: 3 });
  w.craters.push({ id: 51, x: 150, r: 12, t: 30, hole: true });
  w.balls.push({ id: 52, owner: 1, x: 150, y: G - 0.7, vx: 0, vy: 10, life: 5 });
  run(w, 0.5, { until: () => !!w.green });
  assert.ok(w.green, 'the green');
  assert.equal(w.craters.filter((c) => c.hole).length, 0, 'the hole became the green');
  let holed = null;
  run(w, GREEN.end + 1, { until: (_, ev) => { holed = ev.find((e) => e.type === 'holed'); return !!holed; } });
  assert.ok(holed);
  assert.equal(holed.by, 1);
  assert.equal(w.planes[1].score, w.cfg.golfPoints);
  assert.equal(w.stats[1].holes, 1);
});

test('JLP catches falling tea in his own cup: a point, once a cup', () => {
  const w = createWorld(club(), { seed: 4 });
  const j = placeAnimal(w, 'jayel', 150);
  w.teaDrops.push({ owner: 0, x: 150, y: G - 12, vx: 0, vy: 0, life: 3 });
  const ev = run(w, 0.5, { until: () => j.state === 'sip' });
  assert.equal(j.state, 'sip');
  assert.ok(ev.some((e) => e.type === 'jayTea' && e.by === 0));
  assert.equal(w.planes[0].score, 1);
  assert.equal(w.stats[0].jayTea, 1);
  // more tea while he's sipping: caught, but no more points
  w.teaDrops.push({ owner: 0, x: 151, y: G - 12, vx: 0, vy: 0, life: 3 });
  run(w, 0.5);
  assert.equal(w.teaDrops.length, 0);
  assert.equal(w.planes[0].score, 1);
  assert.ok(!j.red, 'no scalding for JLP');
});

test('hurt JLP and he beams back up; nobody is splatted', () => {
  const w = createWorld(club(), { seed: 6 });
  const j = placeAnimal(w, 'jayel', 150);
  const g = placeAnimal(w, 'geordie', 200);
  splat(w, j, 0, 30);
  splat(w, g, 0, 30);
  assert.equal(j.state, 'beamout');
  assert.equal(g.state, 'ko');
  assert.ok(!w.events.some((e) => e.type === 'splat'));
  run(w, 6);
  assert.ok(!w.animals.includes(j), 'gone back to his ship');
  assert.equal(g.state, 'leave', 'Geordie comes round and leaves');
});

test('running into a person crashes the plane and loses a point', () => {
  const w = createWorld(club(), { seed: 7 });
  const g = placeAnimal(w, 'geordie', 80);
  w.planes[0].score = 1;
  fly(w.planes[0], { x: 70, y: G - 6, vx: 60 });
  const ev = run(w, 0.5, { until: () => w.planes[0].state === 'dead' });
  assert.ok(ev.some((e) => e.type === 'crash' && e.cause === 'animal' && e.id === 0));
  assert.equal(w.planes[0].score, 0);
  assert.equal(g.state, 'ko');
});

test('Geordie throws his drink at a plane overhead, and down it goes', () => {
  const w = createWorld(club(), { seed: 8 });
  const g = placeAnimal(w, 'geordie', 150, { state: 'rage', t: 0.01, drink: 'pint' });
  const held = { x: 165, y: G - 75 };
  fly(w.planes[1], held);
  const ev = run(w, 3, { each: (w) => { const p = w.planes[1]; if (p.state === 'air') Object.assign(p, held, { vx: 0, vy: 0, a: Math.PI }); }, until: (_, e) => e.some((x) => x.type === 'drinkHit') });
  assert.ok(ev.some((e) => e.type === 'drinkThrow' && e.drink === 'pint'));
  assert.ok(ev.some((e) => e.type === 'drinkHit' && e.id === 1));
  assert.equal(w.planes[1].state, 'falling');
  assert.notEqual(g.drink, undefined);
});

test('shoot Sancho and you are Sancho: keep the banner five seconds for 3 points', () => {
  const w = createWorld(club(), { seed: 9 });
  const s = placeAnimal(w, 'sancho', 100);
  w.bullets.push({ owner: 0, x: 90, y: G - 8, vx: 150, vy: 0, life: 1 });
  let ev = run(w, 0.5, { until: () => s.state === 'dead' });
  assert.equal(s.state, 'dead');
  assert.ok(ev.some((e) => e.type === 'sanchoShot' && e.by === 0));
  assert.ok(ev.some((e) => e.type === 'sanchoOn' && e.id === 0));
  assert.ok(w.planes[0].sanchoT > w.cfg.sanchoTime - 0.5);
  ev = run(w, w.cfg.sanchoTime + 0.2);
  assert.ok(ev.some((e) => e.type === 'sanchoDone' && e.id === 0));
  assert.equal(w.planes[0].score, w.cfg.sanchoPoints);
  assert.equal(w.planes[0].sanchoT, 0);
  assert.equal(w.stats[0].sancho, 1);
});

test('Sancho shot down by the other player: the shot scores, and the banner is theirs', () => {
  const w = createWorld(club(), { seed: 10 });
  const p = fly(w.planes[0], { x: 150, y: 80, vx: 40, sanchoT: 4 });
  w.bullets.push({ owner: 1, x: 140, y: 80, vx: 150, vy: 0, life: 1 });
  const ev = run(w, 0.5, { until: () => p.state === 'falling' });
  assert.equal(p.state, 'falling');
  assert.equal(p.sanchoT, 0);
  assert.ok(ev.some((e) => e.type === 'sanchoDrop' && e.id === 0));
  assert.equal(w.planes[1].score, 1, 'one point, for the shot');
  assert.ok(w.planes[1].sanchoT > w.cfg.sanchoTime - 0.1);
});

test('Sancho going down any other way gives the other player a point', () => {
  const w = createWorld(club({ crashGivesPoint: false }), { seed: 11 });
  const p = fly(w.planes[0], { x: 150, y: G - 3, vx: 20, vy: 90, a: -1.3, sanchoT: 4 });
  const ev = run(w, 1, { until: () => p.state === 'dead' });
  assert.ok(ev.some((e) => e.type === 'crash' && e.id === 0));
  assert.ok(ev.some((e) => e.type === 'sanchoDrop'));
  assert.equal(w.planes[1].score, 1);
  assert.equal(w.planes[1].sanchoT || 0, 0, 'nobody shot them, so nobody gets the banner');
});

test('Mr. Dog Fan Club: the characters come and go, and it is all deterministic', () => {
  const play = () => {
    const cfg = clubConfig(); cfg.targetScore = 0;
    const w = createWorld(cfg, { seed: 31 });
    liven(w);
    const rng = makeRng(99);
    const pilots = [makePilot(0, rng), makePilot(1, rng)];
    const kinds = new Set();
    for (let i = 0; i < 90 / TICK; i++) {
      stepWorld(w, w.planes.map((p, k) => think(pilots[k], w)), TICK);
      for (const a of w.animals) kinds.add(a.kind);
    }
    return { scores: w.planes.map((p) => p.score), state: w.animals.map((a) => `${a.kind}:${a.state}:${a.x.toFixed(3)}`).join(','), kinds: [...kinds].sort().join(',') };
  };
  const a = play(), b = play();
  assert.deepEqual(a, b);
  assert.equal(a.kinds, 'geordie,jayel,sancho,sausage');
});

test('Mr. Dog Fan Club: only one character about at a time, and they take turns', () => {
  const cfg = clubConfig(); cfg.targetScore = 0;
  const w = createWorld(cfg, { seed: 41 });
  liven(w);
  const kinds = new Set();
  let most = 0;
  for (let i = 0; i < 400 / TICK; i++) {
    stepWorld(w, [idle, idle], TICK);
    const folk = w.animals.filter((a) => ['sausage', 'jayel', 'geordie', 'sancho'].includes(a.kind));
    most = Math.max(most, folk.length);
    for (const a of folk) kinds.add(a.kind);
  }
  assert.equal(most, 1);
  assert.ok(kinds.size >= 3, [...kinds].join());
});

test("Geordie's nightclub: music floats up, and Data's Left Ear catches it, 5 points when it's full", () => {
  const w = createWorld(club({ tools: ['ear'] }), { seed: 42 });
  const g = placeAnimal(w, 'geordie', 80, { state: 'dance', t: 99, life: 99, anger: 99 });
  run(w, 2);
  assert.ok(w.club && w.club.k > 0.9, 'the club is open');
  assert.ok(w.notes.length > 0, 'music');
  assert.ok(w.notes.every((n) => n.vy < 0), 'floating up');
  // a plane with the ear sits in the music till the ear is full
  const p = fly(w.planes[0], { tool: 'ear' });
  let full = null;
  const ev = run(w, 30, {
    each: (w) => { const n = w.notes.find((n) => n.y < 140); if (n) Object.assign(p, { state: 'air', x: n.x + 3.2, y: n.y - 0.9, vx: 0, vy: 0, a: 0 }); },
    until: (_, e) => (full = e.find((x) => x.type === 'earFull')),
  });
  assert.ok(full, 'the ear filled up');
  assert.equal(ev.filter((e) => e.type === 'earNote' && e.id === 0).length, w.cfg.earNotes);
  assert.equal(p.score, w.cfg.earPoints);
  assert.equal(p.ear, 0, 'and empties again');
  // when he stops dancing the club goes
  g.state = 'stagger'; g.t = 9; g.tx = 40;
  run(w, 3);
  assert.equal(w.club, null);
});

test('Geordie only drinks cans, staggers between dances, and is sick before he goes home', () => {
  const w = createWorld(club(), { seed: 43 });
  const g = placeAnimal(w, 'geordie', 80, { state: 'dance', t: 0.1, anger: 1, life: 99 });
  const seen = run(w, 12, { until: () => g.state === 'stagger' });
  assert.ok(seen.some((e) => e.type === 'drinkThrow' && e.drink === 'can'));
  assert.equal(g.state, 'stagger');
  g.life = 0;
  const ev = run(w, 20, { until: () => g.state === 'leave' });
  const order = ev.filter((e) => e.type === 'stumble' || e.type === 'vomit').map((e) => e.type);
  assert.deepEqual(order, ['stumble', 'vomit']);
  assert.equal(g.state, 'leave');
});

test('Sancho plays his guitar, and asks if you are Sancho', () => {
  let played = false, asked = false;
  for (let seed = 50; seed < 60 && !(played && asked); seed++) {
    const w = createWorld(club(), { seed });
    placeAnimal(w, 'sancho', 150, { life: 99 });
    const ev = run(w, 40);
    if (ev.filter((e) => e.type === 'pluck').length >= 10) played = true;
    if (ev.some((e) => e.type === 'sanchoAsk')) asked = true;
  }
  assert.ok(played && asked);
});

test('Star Wars on VHS: a pod racer, much faster, turns badly, and turns back into a plane', () => {
  const w = createWorld(club({ tools: ['vhs'] }), { seed: 44 });
  w.cfg.wrap = true;
  const go = { turn: 0, throttle: 1, fire: false };
  const p = fly(w.planes[0], { x: 100, y: 60, vx: 60, tool: 'vhs', throttle: 1 });
  const q = fly(w.planes[1], { x: 100, y: 120, vx: 60, a: 0, throttle: 1 });
  const step = (alt) => stepWorld(w, [{ ...go, alt }, go], TICK);
  step(true);
  assert.ok(w.events.some((e) => e.type === 'podOn' && e.id === 0));
  for (let i = 0; i < 2 / TICK; i++) { step(false); p.y = 60; q.y = 120; p.vy = q.vy = 0; p.a = 0; q.a = Math.PI; }
  assert.ok(p.vx > Math.abs(q.vx) * 1.4, `pod ${p.vx} plane ${q.vx}`);
  assert.equal(p.turnK, w.cfg.podTurn);
  let off = false;
  for (let i = 0; i < w.cfg.podTime / TICK && !off; i++) { step(false); p.y = 60; p.vy = 0; off = w.events.some((e) => e.type === 'podOff'); }
  assert.ok(off);
  assert.equal(p.podK, 1);
  assert.equal(p.turnK, 1);
});
