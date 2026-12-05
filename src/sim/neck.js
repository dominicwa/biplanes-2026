// The Giraffe Neck (Animal Mayhem toy box). Nobody knows quite how the pilot came by it.
// When the other plane passes close, the neck swings out of the cockpit in a full circle and
// the head clobbers anything in the way: planes, animals, balloons, the eagle, even bullets.
// It doesn't break anything itself. It just knocks things a very long way, and they break
// only if they hit something else (the ground, the hangar, another plane). B swings it too.
//
// Part of the deterministic simulation: every random choice comes from the world's rng.

import { WORLD } from '../config.js';
import { KINDS, size, centre } from './animals.js';
import { UNTOUCHABLE } from './folk.js';
import { eagleAlive } from './eagle.js';

const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};
const TAU = Math.PI * 2;
const ALIVE = (a) => a.state !== 'dead' && a.state !== 'burnt' && !UNTOUCHABLE.has(a.state) && a.state !== 'hooked';

/** How far out the neck is (0 to 1) at `k` of the way through a swing: out fast, round, back in. */
const reach = (k) => Math.min(1, k / 0.15, (1 - k) / 0.15);

/**
 * Where a swinging neck's head is: `s` is the swing ({ t, max, a0, dir }), (x, y) where the
 * neck comes from. Also used by the renderer.
 */
export function neckHead(s, x, y, len) {
  const k = Math.min(1, s.t / s.max), ang = s.a0 + s.dir * TAU * k, l = len * reach(k);
  return { x: x + Math.cos(ang) * l, y: y + Math.sin(ang) * l, ang, k, l };
}

/** Start a swing from (x, y) that comes round to (tx, ty) a fifth of the way round, then carries on. */
function startSwing(w, x, y, tx, ty, dir) {
  const at = Math.atan2(ty - y, wrapDx(x, tx));
  return { t: 0, max: w.cfg.neckSwing, a0: at - Math.PI * 2 * 0.2 * dir, dir, hit: [] };
}

/** A plane, an animal, a balloon or the eagle knocked away by the head. */
function knockAway(w, s, owner, hx, hy, ox, oy) {
  const { cfg, rng } = w;
  const r = cfg.neckHead;
  // which way: out from where the neck comes from, swept round the way it's swinging
  const away = (x, y) => {
    const dx = wrapDx(ox, x), dy = y - oy, d = Math.hypot(dx, dy) || 1;
    const rx = dx / d, ry = dy / d, tx = -ry * s.dir, ty = rx * s.dir;
    const nx = rx + tx * 0.7, ny = ry + ty * 0.7, n = Math.hypot(nx, ny);
    return [nx / n, ny / n];
  };
  // each thing is knocked once a swing
  const hit = (o) => { if (s.hit.includes(o)) return false; s.hit.push(o); return true; };
  const swat = (what, x, y, extra = {}) => w.events.push({ type: 'neckSwat', what, x, y, by: owner, ...extra });
  for (const p of w.planes) {
    if (p.id === owner || (p.state !== 'air' && p.state !== 'ground')) continue;
    if (Math.hypot(wrapDx(hx, p.x), p.y - hy) > r + 5 || !hit(p)) continue;
    const [nx, ny] = away(p.x, p.y);
    // (a plane on the ground just slides along it)
    p.shx = (p.shx || 0) + nx * cfg.neckPush; p.shy = p.state === 'ground' ? 0 : (p.shy || 0) + ny * cfg.neckPush;
    if (owner >= 0) { p.lastHitBy = owner; p.lastHitT = w.t; }
    swat('plane', hx, hy, { id: p.id });
  }
  for (const a of w.animals) {
    if (!ALIVE(a) || a.state === 'flung') continue;
    const [ax, ay] = centre(a);
    if (Math.hypot(wrapDx(hx, ax), ay - hy) > r + KINDS[a.kind].r * size(a) || !hit(a)) continue;
    const [nx, ny] = away(ax, ay), k = cfg.neckPush / Math.sqrt(size(a));
    Object.assign(a, { state: 'flung', flungBy: owner, vx: nx * k, vy: Math.min(ny * k, -k * 0.35), spin: rng.range(-12, 12), y: Math.min(a.y, WORLD.groundY - 0.5) });
    swat('animal', hx, hy, { kind: a.kind, id: a.id });
  }
  for (const b of w.balloons) {
    if (b.hp <= 0 || Math.hypot(wrapDx(hx, b.x), b.y - 4 - hy) > r + 8 || !hit(b)) continue;
    const [nx, ny] = away(b.x, b.y - 4);
    b.shx = (b.shx || 0) + nx * cfg.neckPush * 0.6; b.shy = (b.shy || 0) + ny * cfg.neckPush * 0.6;
    swat('balloon', hx, hy);
  }
  for (const e of w.eagles) {
    if (!eagleAlive(e) || Math.hypot(wrapDx(hx, e.x), e.y - hy) > r + 7 || !hit(e)) continue;
    const [nx, ny] = away(e.x, e.y);
    e.shx = (e.shx || 0) + nx * cfg.neckPush * 0.8; e.shy = (e.shy || 0) + ny * cfg.neckPush * 0.8;
    swat('eagle', hx, hy);
  }
  // bullets are batted back, and now they're yours
  for (const b of w.bullets) {
    if (b.owner === owner || Math.hypot(wrapDx(hx, b.x), b.y - hy) > r + 1) continue;
    const [nx, ny] = away(b.x, b.y), sp = Math.hypot(b.vx, b.vy);
    b.vx = nx * sp; b.vy = ny * sp; b.owner = owner;
    swat('bullet', hx, hy);
  }
}

/** Glide anything the head knocked away (planes go in stepWorld, before they fly: see `shovePlane`). */
function glide(w, o, dt) {
  if (!o.shx && !o.shy) return;
  o.x += o.shx * dt; o.y += o.shy * dt;
  const k = Math.exp(-w.cfg.neckDecay * dt);
  o.shx *= k; o.shy *= k;
  if (Math.hypot(o.shx, o.shy) < 0.3) o.shx = o.shy = 0;
}

/** A plane knocked by the head slides away on top of its own flying. */
export function shovePlane(w, p, dt) {
  if (p.state !== 'air' && p.state !== 'ground') { p.shx = p.shy = 0; return; }
  if (p.state === 'ground') p.shy = 0;
  glide(w, p, dt);
  if (w.cfg.wrap) p.x = ((p.x % WORLD.w) + WORLD.w) % WORLD.w;
}

export function stepNeck(w, dt, pressedAlt) {
  const { cfg } = w;
  for (const p of w.planes) {
    p.neckCool = Math.max(0, (p.neckCool || 0) - dt);
    if (p.state !== 'air' || p.tool !== 'neck' || !cfg.tools.includes('neck')) { p.neck = null; continue; }
    if (!p.neck && !p.neckCool) {
      // the other plane close by (or B) and out it swings
      let near = null, nd = Infinity;
      for (const q of w.planes) {
        if (q === p || (q.state !== 'air' && q.state !== 'ground')) continue;
        const d = Math.hypot(wrapDx(p.x, q.x), q.y - p.y);
        if (d < nd) { nd = d; near = q; }
      }
      if (nd < cfg.neckReach || pressedAlt[p.id]) {
        const t = near && nd < cfg.neckReach * 2 ? near : { x: p.x + Math.cos(p.a) * 10, y: p.y - Math.sin(p.a) * 10 };
        p.neck = startSwing(w, p.x, p.y, t.x, t.y, p.spawn.facing);
        w.events.push({ type: 'neckOut', id: p.id, x: p.x, y: p.y });
      }
    }
    if (!p.neck) continue;
    p.neck.t += dt;
    const h = neckHead(p.neck, p.x, p.y, cfg.neckLen);
    if (h.k > 0.08 && h.k < 0.92) knockAway(w, p.neck, p.id, h.x, h.y, p.x, p.y);
    if (p.neck.t >= p.neck.max) { p.neck = null; p.neckCool = cfg.neckCooldown; }
  }
  // the pointer's neck, in No Players mode: it swings round from where you click
  const m = w.mouseNeck;
  if (m) {
    m.t += dt;
    const h = neckHead(m, m.x, m.y, cfg.neckLen);
    if (h.k > 0.08 && h.k < 0.92) knockAway(w, m, -1, h.x, h.y, m.x, m.y);
    if (m.t >= m.max) w.mouseNeck = null;
  }
  for (const b of w.balloons) glide(w, b, dt);
  for (const e of w.eagles) glide(w, e, dt);
}

/** A click with the neck in No Players mode: it swings round from there. */
export function pokeNeck(w, x, y) {
  w.mouseNeck = { ...startSwing(w, x, y, x + 1, y, 1), x, y };
  w.events.push({ type: 'neckOut', id: -1, x, y });
}
