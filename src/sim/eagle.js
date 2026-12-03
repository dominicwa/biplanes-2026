// The magnificent eagle (2026 Special Edition). Now and then it glides across the sky,
// flapping slowly. If a plane comes close it stops, hovers, cries out and bursts with
// rays of light: anything nearby catches fire and burns to soot. Bullets can't touch it.

import { WORLD } from '../config.js';
import { burn } from './animals.js';

export const EAGLE_RADIUS = 9;

export function stepEagles(w, dt, { burnPlane }) {
  const { cfg, rng } = w;
  if (cfg.eagle) {
    w.spawnT.eagle = (w.spawnT.eagle ?? rng.range(cfg.eagleEvery[0] * 0.5, cfg.eagleEvery[1] * 0.6)) - dt;
    if (w.spawnT.eagle <= 0) {
      w.spawnT.eagle = rng.range(cfg.eagleEvery[0], cfg.eagleEvery[1]);
      if (!w.eagles.length) {
        const dir = rng() < 0.5 ? 1 : -1;
        const y = rng.range(38, 82);
        w.eagles.push({ id: w.nextAnimalId++, x: dir > 0 ? -34 : WORLD.w + 34, y, baseY: y, dir, state: 'fly', t: 0, age: 0, phase: 0, cool: 0 });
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
      const rising = Math.sin(e.age * 0.45) > 0.35;
      e.flapping = rising;
      if (rising) e.phase += dt * 3.2;
      e.y += (rising ? -5 : 2.2) * dt;
      e.y += (e.baseY - e.y) * 0.1 * dt;
      if (!e.cool) {
        const near = w.planes.some((p) => (p.state === 'air' || p.state === 'falling') && Math.hypot(wrapDx(e.x, p.x), p.y - e.y) < cfg.eagleSense);
        if (near) { e.state = 'hover'; e.t = 1.1; w.events.push({ type: 'eagleCry', x: e.x, y: e.y }); }
      }
    } else if (e.state === 'hover') {
      e.flapping = true;
      e.phase += dt * 7;
      e.t -= dt;
      if (e.t <= 0) {
        blast(w, e, burnPlane);
        e.state = 'fly'; e.cool = 6;
      }
    }
  }
  w.eagles = w.eagles.filter((e) => e.x > -40 && e.x < WORLD.w + 40);
}

const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

function blast(w, e, burnPlane) {
  const r = w.cfg.eagleBlast;
  const inside = (x, y) => Math.hypot(wrapDx(e.x, x), y - e.y) < r;
  w.events.push({ type: 'eagleBlast', x: e.x, y: e.y, r });
  for (const p of w.planes) if (p.state !== 'dead' && inside(p.x, p.y)) burnPlane(p);
  for (const a of w.animals) if (inside(a.x, a.y - 3)) burn(w, a);
  for (const b of w.balloons) if (b.hp > 0 && inside(b.x, b.y)) { b.hp = 0; w.events.push({ type: 'pop', x: b.x, y: b.y, by: -1, burnt: true }); }
  for (const b of w.bullets) if (inside(b.x, b.y)) b.life = 0;
  if (w.singer && w.singer.state !== 'down' && inside(w.singer.x, w.singer.y - 8)) w.singer.scorched = true;
}

/** Does a bullet at (x, y) hit an eagle? It just fizzles. */
export const eagleAt = (w, x, y) => w.eagles.find((e) => Math.hypot(wrapDx(e.x, x), y - e.y) < EAGLE_RADIUS);
