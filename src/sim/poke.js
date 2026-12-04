// The mouse in No Players mode. Clicks reach the simulation as "pokes" queued on the world
// (w.pokes), so whatever they do still happens inside the deterministic step:
//   a plane: its engine cuts out
//   a balloon: the burner roars and it shoots off up into the sky for good
//   a cow: her eyes go wide, she drops all her milk and runs off
//   a goat: it jumps and dances about
//   a chicken: it turns into a chicken nugget (which the other animals eat)
//   the eagle: it drops an egg, which splats on the ground (and gets eaten)
//   the sun or moon: the day hurries on to the other end (the renderer knows where they are)
//   anywhere else in the sky: a hook on a rope, hanging from the pointer while it's held

import { WORLD } from '../config.js';
import { animalAt, KINDS, size } from './animals.js';
import { eagleAlive } from './eagle.js';
import { startMouseHook } from './hook.js';

const G = WORLD.groundY;
const near = (ax, ay, bx, by, r) => {
  let dx = Math.abs(ax - bx); dx = Math.min(dx, WORLD.w - dx);
  return Math.hypot(dx, ay - by) < r;
};
const CALM = new Set(['in', 'graze', 'out', 'eat', 'chew', 'walk', 'peck', 'follow', 'feed', 'home', 'panic', 'dazed', 'snack']);

export function applyPokes(w, dt) {
  const { cfg } = w;
  // the sun or moon was clicked: half a day goes by in a couple of seconds
  if (w.dayRush > 0) {
    const step = Math.min(w.dayRush, cfg.dayLength * 0.3 * dt);
    w.dayShift += step; w.dayRush -= step;
  }
  for (const pk of w.pokes) {
    if (pk.type === 'time') {
      if (cfg.dayNight && !w.dayRush) { w.dayRush = cfg.dayLength / 2; w.events.push({ type: 'timeRush' }); }
    } else if (pk.type === 'down') {
      w.pointer = { x: pk.x, y: pk.y, vx: 0, vy: 0, lx: pk.x, ly: pk.y };
      click(w, pk.x, pk.y, pk.touch ? 1.7 : 1);
    } else if (pk.type === 'move' && w.pointer) {
      w.pointer.x = pk.x; w.pointer.y = pk.y;
    } else if (pk.type === 'up') w.pointer = null;
  }
  w.pokes = [];
  const ptr = w.pointer;
  if (ptr) {
    // how fast the pointer is moving, smoothed, so a hook can be thrown
    const f = Math.min(1, dt * 12);
    ptr.vx += ((ptr.x - ptr.lx) / dt - ptr.vx) * f; ptr.vy += ((ptr.y - ptr.ly) / dt - ptr.vy) * f;
    ptr.lx = ptr.x; ptr.ly = ptr.y;
  }
  // eggs from the eagle
  for (const e of w.eggs) {
    e.vy += cfg.gravity * dt; e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.y >= G - 1) {
      e.gone = true;
      const x = Math.max(4, Math.min(WORLD.w - 4, e.x));
      w.patches.push({ id: w.nextAnimalId++, x, food: 1, t: 40, kind: 'egg' });
      w.events.push({ type: 'eggSplat', x, y: G - 1 });
    }
  }
  w.eggs = w.eggs.filter((e) => !e.gone);
}

// `k` widens what counts as a hit, for a fingertip
function click(w, x, y, k = 1) {
  const { cfg } = w;
  const plane = w.planes.find((p) => p.state === 'air' && near(p.x, p.y, x, y, 9 * k));
  if (plane) {
    if (plane.engine) { plane.engine = false; w.events.push({ type: 'engineCut', id: plane.id, x: plane.x, y: plane.y }); }
    return;
  }
  const eagle = w.eagles.find((e) => eagleAlive(e) && near(e.x, e.y, x, y, 12 * k));
  if (eagle) {
    w.eggs.push({ x: eagle.x, y: eagle.y + 3, vx: (eagle.state === 'fly' ? eagle.dir * cfg.eagleSpeed : 0) * 0.6, vy: 0 });
    w.events.push({ type: 'eggDrop', x: eagle.x, y: eagle.y });
    return;
  }
  const balloon = w.balloons.find((b) => b.hp > 0 && !b.rocket && near(b.x, b.y - 4, x, y, 10 * k));
  if (balloon) {
    balloon.rocket = true; balloon.vy = -cfg.balloonSpeed;
    w.events.push({ type: 'balloonRocket', x: balloon.x, y: balloon.y });
    return;
  }
  const a = animalAt(w, x, y, 3 * k, (b) => CALM.has(b.state));
  if (a) {
    if (a.kind === 'goat') {
      Object.assign(a, { state: 'dance', t: 2.6, hop: 0, step: 0 });
      w.events.push({ type: 'bleat', x: a.x, id: a.id });
    } else if (a.kind === 'cow') {
      Object.assign(a, { state: 'shock', t: 0.7 });
      w.events.push({ type: 'moo', x: a.x, id: a.id });
    } else {
      // chickens (and chicks) become nuggets
      a.state = 'dead';
      const s = a.kind === 'chick' ? 0.5 : size(a);
      w.patches.push({ id: w.nextAnimalId++, x: a.x, food: 1, t: 40, kind: 'nugget', size: s });
      w.events.push({ type: 'nugget', x: a.x, y: a.y - KINDS[a.kind].cy * s, size: s });
    }
    return;
  }
  if (y < G - 4) startMouseHook(w, x, y);
}
