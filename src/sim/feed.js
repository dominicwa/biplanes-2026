// Chicken feed (Animal Mayhem toy box, button B). Each press drops a sack
// of feed. On the ground it bursts into a patch that brings the chickens running (see
// animals.js). Drop it on the other plane and it's covered in feed: any chicken it flies low
// over flaps up and hangs on to it, which drags it down a little.

import { WORLD } from '../config.js';
import { PLANE_RADIUS, inHut } from './plane.js';
import { henFromHut } from './animals.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

export function stepFeed(w, dt, pressedAlt) {
  const { cfg, rng } = w;
  const wind = w.weather ? w.weather.wind : 0;
  w.bags ||= []; w.patches ||= [];
  for (const p of w.planes) {
    p.feedT = Math.max(0, (p.feedT || 0) - dt);
    p.feedCool = Math.max(0, (p.feedCool || 0) - dt);
    if (p.tool !== 'feed' || !pressedAlt[p.id] || p.state !== 'air' || p.feedCool) continue;
    p.feedCool = cfg.feedCooldown;
    w.bags.push({ owner: p.id, x: p.x, y: p.y + 3, vx: p.vx * 0.8, vy: p.vy * 0.8 + 6, rot: 0, spin: rng.range(-6, 6) });
    w.events.push({ type: 'feedDrop', id: p.id, x: p.x, y: p.y });
  }
  for (const b of w.bags) {
    b.vy += w.cfg.gravity * dt;
    const drag = Math.min(1, 0.5 * dt);
    b.vx += (wind - b.vx) * drag;
    b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.spin * dt;
    if (cfg.wrap) b.x = ((b.x % WORLD.w) + WORLD.w) % WORLD.w;
    // on the other plane: covered in feed
    const q = w.planes.find((o) => o.id !== b.owner && o.state === 'air' && M.hypot(wrapDx(b.x, o.x), o.y - b.y) < PLANE_RADIUS + 2.5);
    if (q) {
      b.gone = true;
      q.feedT = cfg.feedSticky;
      q.lastHitBy = b.owner; q.lastHitT = w.t;
      w.events.push({ type: 'feedHit', id: q.id, by: b.owner, x: b.x, y: b.y });
      henFromHut(w);
      continue;
    }
    if (b.y >= G - 1 || inHut(b.x, b.y)) {
      // it bursts, and here come the chickens
      b.gone = true;
      const x = Math.max(4, Math.min(WORLD.w - 4, b.x));
      w.patches.push({ id: w.nextAnimalId++, x, food: cfg.feedServings, t: 30 });
      w.events.push({ type: 'feedSpill', x, y: G - 1 });
      henFromHut(w);
      if (rng() < 0.5) henFromHut(w);
    }
  }
  w.bags = w.bags.filter((b) => !b.gone && b.y < WORLD.h + 20);
  if (w.patches.length > 8) w.patches.splice(0, w.patches.length - 8);
}
