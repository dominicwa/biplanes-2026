// The hook (2026 Special Edition secondary weapon, button B). The pilot throws it out on a
// rope: the longer the button is held, the more rope pays out. It's a weight on a rope, so
// gravity hangs it down, the air (and the wind) drags it back as the plane flies, and a loop
// swings it right round. Press again to reel it in.
// It snags the other plane and drags it about for a moment, or picks up an animal, carries
// it a little way and flings it off screaming.

import { WORLD } from '../config.js';
import { animalAt, KINDS } from './animals.js';

const G = WORLD.groundY;
const wrapX = (x) => ((x % WORLD.w) + WORLD.w) % WORLD.w;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

export function stepHooks(w, inputs, dt) {
  const { cfg, rng } = w;
  const wind = w.weather ? w.weather.wind : 0;
  for (const p of w.planes) {
    const alt = !!(inputs[p.id] && inputs[p.id].alt);
    const pressed = alt && !w.altHeld[p.id];
    w.altHeld[p.id] = alt;
    let k = w.hooks[p.id];

    if (cfg.secondary !== 'hook' || p.state === 'dead' || p.state === 'ground') {
      if (k) { drop(w, k); w.hooks[p.id] = null; }
      continue;
    }
    if (!k) {
      if (pressed && p.state === 'air') {
        k = w.hooks[p.id] = { owner: p.id, state: 'pay', len: 2, x: p.x, y: p.y + 2, vx: p.vx, vy: p.vy, carry: null };
        w.events.push({ type: 'hookOut', id: p.id, x: p.x });
      }
      continue;
    }
    if (pressed && k.state !== 'pay' && k.state !== 'reel') {
      k.state = 'reel';
      if (k.carry && k.carry.type === 'animal') fling(w, k);
      k.carry = null;
      w.events.push({ type: 'hookIn', id: p.id, x: p.x });
    }
    if (k.state === 'pay') {
      if (alt && k.len < cfg.hookMaxLen) k.len = Math.min(cfg.hookMaxLen, k.len + cfg.hookPayRate * dt);
      else k.state = 'out';
    } else if (k.state === 'reel') {
      k.len -= cfg.hookReelRate * dt;
      if (k.len <= 3) { w.hooks[p.id] = null; w.events.push({ type: 'hookStow', id: p.id, x: p.x }); continue; }
    }

    const q = k.carry && k.carry.type === 'plane' ? w.planes[k.carry.id] : null;
    if (q) {
      // hooked plane: the hook rides on it, and it's dragged along behind us
      k.x = q.x; k.y = q.y; k.vx = q.vx; k.vy = q.vy;
      const dx = wrapDx(p.x, q.x), dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
      const pull = cfg.hookPull * dt;
      q.vx += (p.vx - q.vx) * pull; q.vy += (p.vy - q.vy) * pull;
      if (d > k.len) { q.vx -= dx / d * (d - k.len) * 6 * dt; q.vy -= dy / d * (d - k.len) * 6 * dt; }
      // yanked round to face where it's being dragged, and the engine strains
      if (Math.hypot(q.vx, q.vy) > 5) q.a = Math.atan2(-q.vy, q.vx);
      q.strain += dt * 1.2;
      q.lastHitBy = p.id; q.lastHitT = w.t;
      k.carry.t -= dt;
      if (k.carry.t <= 0 || q.state !== 'air') {
        // the rope can't take it: one last yank and it lets go
        q.vx += (p.vx - q.vx) * 0.5 + rng.range(-15, 15); q.vy += rng.range(-25, 10);
        k.carry = null;
        w.events.push({ type: 'hookSnap', x: q.x, y: q.y });
      }
      continue;
    }

    // a weight on a rope: gravity, air drag (relative to the wind), then the rope
    k.vy += cfg.gravity * dt;
    const drag = Math.min(1, cfg.hookDrag * dt);
    k.vx += (wind - k.vx) * drag; k.vy += (0 - k.vy) * drag * 0.6;
    k.x += k.vx * dt; k.y += k.vy * dt;
    const dx = wrapDx(p.x, k.x), dy = k.y - p.y, d = Math.hypot(dx, dy);
    if (d > k.len && d > 0) {
      const nx = dx / d, ny = dy / d;
      k.x = p.x + nx * k.len; k.y = p.y + ny * k.len;
      const rv = (k.vx - p.vx) * nx + (k.vy - p.vy) * ny;
      if (rv > 0) { k.vx -= nx * rv; k.vy -= ny * rv; }
    }
    if (k.y > G - 0.5) { k.y = G - 0.5; k.vy = Math.min(0, k.vy) * -0.2; k.vx *= 1 - Math.min(1, 6 * dt); }
    if (cfg.wrap) k.x = wrapX(k.x);

    if (k.carry) {
      // an animal on the hook: carry it a little way, then off it goes
      const a = w.animals.find((b) => b.id === k.carry.id && b.state === 'hooked');
      if (!a) { k.carry = null; continue; }
      a.x = k.x; a.y = k.y + KINDS[a.kind].cy * 1.6;
      a.rot = Math.atan2(k.vx - p.vx, 30) * 0.8;
      k.carry.t -= dt;
      if (k.carry.t <= 0) fling(w, k);
      continue;
    }
    if (k.state === 'reel') continue;
    // snag a plane
    for (const o of w.planes) {
      if (o.id === p.id || o.state !== 'air') continue;
      if (Math.hypot(wrapDx(k.x, o.x), o.y - k.y) < 6) {
        k.carry = { type: 'plane', id: o.id, t: cfg.hookHold };
        o.lastHitBy = p.id; o.lastHitT = w.t;
        w.events.push({ type: 'hookCatch', id: p.id, target: o.id, x: o.x, y: o.y });
        break;
      }
    }
    if (k.carry) continue;
    // or scoop up an animal
    const a = animalAt(w, k.x, k.y, 2.5, (b) => b.state !== 'hooked' && b.state !== 'flung');
    if (a) {
      a.state = 'hooked'; a.hookedBy = p.id; a.hop = 0;
      k.carry = { type: 'animal', id: a.id, t: rng.range(cfg.hookCarry[0], cfg.hookCarry[1]) };
      w.events.push({ type: 'hooked', kind: a.kind, x: a.x, y: a.y, id: a.id });
    }
  }
}

/** Let go of a carried animal: it flies off fast, screaming. */
function fling(w, k) {
  const { rng } = w;
  const a = w.animals.find((b) => b.id === k.carry.id && b.state === 'hooked');
  k.carry = null;
  if (!a) return;
  const p = w.planes[k.owner];
  Object.assign(a, {
    state: 'flung', flungBy: k.owner,
    vx: (k.vx * 0.6 + p.vx) * rng.range(1.1, 1.6) + rng.range(-25, 25),
    vy: (k.vy * 0.6 + p.vy) * rng.range(0.8, 1.3) - rng.range(15, 45),
    spin: rng.range(-14, 14),
  });
  w.events.push({ type: 'fling', kind: a.kind, x: a.x, y: a.y, id: a.id });
}

/** The hook's owner is gone: anything on it falls off. */
function drop(w, k) {
  if (k.carry && k.carry.type === 'animal') {
    const a = w.animals.find((b) => b.id === k.carry.id && b.state === 'hooked');
    if (a) Object.assign(a, { state: 'flung', flungBy: k.owner, vx: k.vx, vy: k.vy, spin: 4 });
  }
}
