// The mighty eagle (Animal Mayhem). Now and then it glides across the sky, flapping
// slowly. If a plane comes close it stops, sits up and looks around, then cries out and
// bursts with rays of light: anything nearby catches fire and burns to soot. Then it
// squawks and nose dives into the ground at a mighty rate. The impact shakes the world,
// cracks the ground and wipes out anything near it, the eagle included.
// It takes three hits to bring down: 3 points, or 5 if it's shot on the way down.

import { WORLD } from '../config.js';
import { burn, splat } from './animals.js';
import { zapSinger } from './weather.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
export const EAGLE_RADIUS = 9;

export const eagleAlive = (e) => e.state !== 'dead' && e.state !== 'gone';

export function stepEagles(w, dt, { burnPlane, crashPlane }) {
  const { cfg, rng } = w;
  if (cfg.eagle) {
    w.spawnT.eagle = (w.spawnT.eagle ?? rng.range(cfg.eagleEvery[0] * 0.5, cfg.eagleEvery[1] * 0.6)) - dt;
    if (w.spawnT.eagle <= 0) {
      w.spawnT.eagle = rng.range(cfg.eagleEvery[0], cfg.eagleEvery[1]);
      if (!w.eagles.length) {
        const dir = rng() < 0.5 ? 1 : -1;
        const y = rng.range(38, 82);
        w.eagles.push({ id: w.nextAnimalId++, x: dir > 0 ? -34 : WORLD.w + 34, y, baseY: y, dir, state: 'fly', t: 0, age: 0, phase: 0, cool: 0, hp: cfg.eagleHp, vx: 0, vy: 0, rot: 0 });
        w.events.push({ type: 'eagle', x: dir > 0 ? 0 : WORLD.w });
      }
    }
  }
  for (const e of w.eagles) {
    e.age += dt;
    e.cool = Math.max(0, e.cool - dt);
    if (e.state === 'fly') {
      e.x += e.dir * cfg.eagleSpeed * dt;
      // long glides, sinking gently, then a few slow beats of the wings to climb back
      const rising = M.sin(e.age * 0.45) > 0.35;
      e.flapping = rising;
      if (rising) e.phase += dt * 3.2;
      e.y += (rising ? -5 : 2.2) * dt;
      e.y += (e.baseY - e.y) * 0.1 * dt;
      const onScreen = e.x > 10 && e.x < WORLD.w - 10;
      if (!e.cool && onScreen) {
        const near = w.planes.some((p) => (p.state === 'air' || p.state === 'falling') && M.hypot(wrapDx(e.x, p.x), p.y - e.y) < cfg.eagleSense);
        if (near) { e.state = 'perch'; e.t = cfg.eaglePerch; e.phase = 0; w.events.push({ type: 'eaglePerch', x: e.x, y: e.y }); }
      }
    } else if (e.state === 'perch') {
      // it stops in mid air, sits up and looks about, wings beating slowly to hold still
      e.flapping = true;
      e.phase += dt * 4;
      e.t -= dt;
      if (e.t <= 0) { e.state = 'hover'; e.t = 1.1; w.events.push({ type: 'eagleCry', x: e.x, y: e.y }); }
    } else if (e.state === 'hover') {
      e.flapping = true;
      e.phase += dt * 7;
      e.t -= dt;
      if (e.t <= 0) {
        blast(w, e, burnPlane);
        e.state = 'squawk'; e.t = 0.7;
        w.events.push({ type: 'eagleSquawk', x: e.x, y: e.y });
      }
    } else if (e.state === 'squawk') {
      e.phase += dt * 10;
      e.t -= dt;
      e.y -= 6 * dt; // rearing up for it
      if (e.t <= 0) {
        e.state = 'dive'; e.vx = e.dir * 30; e.vy = -25;
        w.events.push({ type: 'eagleDive', x: e.x, y: e.y });
      }
    } else if (e.state === 'dive') {
      e.vy = Math.min(cfg.eagleDiveSpeed, e.vy + cfg.eagleDiveSpeed * 2.2 * dt);
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (cfg.wrap) e.x = ((e.x % WORLD.w) + WORLD.w) % WORLD.w;
      if (e.y >= G - 3) impact(w, e, crashPlane);
    } else if (e.state === 'dead') {
      // shot down: tumbling, feathers everywhere
      e.vy += cfg.gravity * dt;
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.rot += e.spin * dt;
      if (e.y >= G - 3) { e.state = 'gone'; w.events.push({ type: 'eagleThud', x: e.x, y: G - 2 }); }
    }
  }
  w.eagles = w.eagles.filter((e) => e.state !== 'gone' && e.x > -40 && e.x < WORLD.w + 40);
}

const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

function blast(w, e, burnPlane) {
  const r = w.cfg.eagleBlast;
  const inside = (x, y) => M.hypot(wrapDx(e.x, x), y - e.y) < r;
  w.events.push({ type: 'eagleBlast', x: e.x, y: e.y, r });
  for (const p of w.planes) if (p.state !== 'dead' && inside(p.x, p.y)) burnPlane(p);
  for (const a of w.animals) if (inside(a.x, a.y - 3)) burn(w, a);
  for (const b of w.balloons) if (b.hp > 0 && inside(b.x, b.y)) { b.hp = 0; w.events.push({ type: 'pop', x: b.x, y: b.y, by: -1, burnt: true }); }
  for (const b of w.bullets) if (inside(b.x, b.y)) b.life = 0;
  if (w.singer && w.singer.state !== 'down' && inside(w.singer.x, w.singer.y - 8)) w.singer.scorched = true;
}

/** The eagle meets the ground. Everything near it goes. */
function impact(w, e, crashPlane) {
  const r = w.cfg.eagleImpact;
  e.state = 'gone';
  w.events.push({ type: 'eagleImpact', x: e.x, y: G, r });
  // it leaves a crater (a golf ball that lands in one starts the putting green)
  (w.craters ||= []).push({ id: w.nextAnimalId++, x: e.x, r, t: w.cfg.craterLife });
  const near = (x, y) => M.hypot(wrapDx(e.x, x), (y - G) * 0.8) < r;
  for (const p of w.planes) if (p.state !== 'dead' && near(p.x, p.y)) crashPlane(p);
  for (const a of w.animals) if (a.state !== 'dead' && near(a.x, a.y)) splat(w, a, -1, wrapDx(e.x, a.x) * 4);
  if (w.singer && w.singer.state !== 'down' && Math.abs(wrapDx(e.x, w.singer.x)) < r) zapSinger(w, w.singer);
}

/** A bullet hits the eagle. Returns the points it's worth (only for the last hit). */
export function shootEagle(w, e, by, bvx) {
  e.hp -= 1;
  if (e.hp > 0) { w.events.push({ type: 'eagleHit', x: e.x, y: e.y, dir: Math.sign(bvx) || 1 }); return 0; }
  const points = e.state === 'dive' ? w.cfg.eagleDivePoints : w.cfg.eaglePoints;
  w.events.push({ type: 'eagleDown', x: e.x, y: e.y, by, points, dive: e.state === 'dive' });
  Object.assign(e, { state: 'dead', vx: e.state === 'dive' ? e.vx : bvx * 0.15 + e.dir * 8, vy: e.state === 'dive' ? Math.min(e.vy, 60) : -15, spin: (bvx >= 0 ? 1 : -1) * 6 });
  return points;
}

/** The live eagle a bullet at (x, y) hits, if any. */
export const eagleAt = (w, x, y) => w.eagles.find((e) => eagleAlive(e) && M.hypot(wrapDx(e.x, x), y - e.y) < EAGLE_RADIUS);
