// The hook (2026 Special Edition secondary weapon, button B). The pilot throws it out on a
// rope: one press pays it all out. The rope is a chain of little
// weights (verlet), so it bends, goes slack, swings and whips about: gravity hangs it down,
// the air (and the wind) drags it back as the plane flies, and a loop swings it right round.
// Press again to reel it in.
// It snags the other plane and drags it about for a moment, or picks up an animal, carries
// it a little way and flings it off screaming. Hook the eagle and it's far too strong: your
// plane gets whirled round it instead.

import { WORLD } from '../config.js';
import { animalAt, KINDS, size } from './animals.js';
import { eagleAlive } from './eagle.js';

const G = WORLD.groundY;
const NODES = 10;
const wrapX = (x) => ((x % WORLD.w) + WORLD.w) % WORLD.w;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

/** Move the rope one tick. The ends are pinned when `pinEnd` gives a point for them. */
function stepRope(w, k, p, dt, pinEnd) {
  const { cfg } = w;
  const wind = w.weather ? w.weather.wind : 0;
  if (!k.pts) {
    // a hook made by hand (tests, tuning): lay the rope out straight to it
    const hx = p.x + wrapDx(p.x, k.x);
    k.pts = Array.from({ length: NODES }, (_, i) => {
      const f = i / (NODES - 1), x = p.x + (hx - p.x) * f, y = p.y + (k.y - p.y) * f;
      return { x, y, ox: x - (p.vx + (k.vx - p.vx) * f) * dt, oy: y - (p.vy + (k.vy - p.vy) * f) * dt };
    });
  }
  const pts = k.pts, n = pts.length, seg = k.len / (n - 1);
  // the rope lives in the plane's own frame of x, so keep it with the plane across the wrap
  const off = p.x - pts[0].x - wrapDx(pts[0].x, p.x);
  if (off) for (const q of pts) { q.x += off; q.ox += off; }
  pts[0].x = p.x; pts[0].y = p.y; pts[0].ox = p.x - p.vx * dt; pts[0].oy = p.y - p.vy * dt;
  const end = n - 1;
  const heavy = k.carry && k.carry.type === 'animal' ? 0.25 : 0.5;
  for (let i = 1; i < n; i++) {
    const q = pts[i];
    let vx = q.x - q.ox, vy = q.y - q.oy;
    // the heavy hook cuts through the air better than the rope does
    const drag = Math.min(1, cfg.hookDrag * (i === end ? 0.5 : 0.6) * dt);
    vx += (wind * dt - vx) * drag; vy += (0 - vy) * drag * 0.6;
    q.ox = q.x; q.oy = q.y;
    q.x += vx; q.y += vy + cfg.gravity * dt * dt;
    if (q.y > G - 0.5) { q.y = G - 0.5; q.oy = q.y; q.ox = q.x - (q.x - q.ox) * 0.4; }
  }
  if (pinEnd) { const [x, y, vx, vy] = pinEnd; pts[end].x = x; pts[end].y = y; pts[end].ox = x - vx * dt; pts[end].oy = y - vy * dt; }
  // the rope can go slack but never stretch
  const inv = (i) => (i === 0 || (i === end && pinEnd) ? 0 : i === end ? heavy : 1);
  for (let it = 0; it < 8; it++) {
    for (let i = 0; i < end; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d <= seg || d === 0) continue;
      const wa = inv(i), wb = inv(i + 1), sum = wa + wb;
      if (!sum) continue;
      const f = (d - seg) / d / sum;
      a.x += dx * f * wa; a.y += dy * f * wa;
      b.x -= dx * f * wb; b.y -= dy * f * wb;
    }
  }
  const e = pts[end];
  k.vx = (e.x - e.ox) / dt; k.vy = (e.y - e.oy) / dt;
  k.x = cfg.wrap ? wrapX(e.x) : e.x; k.y = e.y;
}

export function stepHooks(w, inputs, dt, pressedAlt) {
  const { cfg, rng } = w;
  for (const p of w.planes) {
    const pressed = pressedAlt[p.id];
    let k = w.hooks[p.id];

    if (p.weapon !== 'hook' || p.state === 'dead' || p.state === 'ground') {
      if (k) { drop(w, k); w.hooks[p.id] = null; }
      continue;
    }
    if (!k) {
      if (pressed && p.state === 'air') {
        const pts = [];
        for (let i = 0; i < NODES; i++) pts.push({ x: p.x, y: p.y + 2, ox: p.x - p.vx * dt, oy: p.y + 2 - p.vy * dt });
        k = w.hooks[p.id] = { owner: p.id, state: 'pay', len: 2, x: p.x, y: p.y + 2, vx: p.vx, vy: p.vy, carry: null, pts };
        w.events.push({ type: 'hookOut', id: p.id, x: p.x });
      }
      continue;
    }
    if (pressed && k.state !== 'pay' && k.state !== 'reel') {
      k.state = 'reel';
      if (k.carry && k.carry.type === 'animal') fling(w, k);
      if (k.carry && k.carry.type === 'head') tossHead(w, k);
      k.carry = null;
      w.events.push({ type: 'hookIn', id: p.id, x: p.x });
    }
    if (k.state === 'pay') {
      if (k.len < cfg.hookMaxLen) k.len = Math.min(cfg.hookMaxLen, k.len + cfg.hookPayRate * dt);
      else k.state = 'out';
    } else if (k.state === 'reel') {
      k.len -= cfg.hookReelRate * dt;
      if (k.len <= 3) { w.hooks[p.id] = null; w.events.push({ type: 'hookStow', id: p.id, x: p.x }); continue; }
    }

    const q = k.carry && k.carry.type === 'plane' ? w.planes[k.carry.id] : null;
    if (q) {
      // hooked plane: the hook rides on it, and it's dragged along behind us
      const dx = wrapDx(p.x, q.x), dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
      const pull = cfg.hookPull * dt;
      q.vx += (p.vx - q.vx) * pull; q.vy += (p.vy - q.vy) * pull;
      if (d > k.len) { q.vx -= dx / d * (d - k.len) * 6 * dt; q.vy -= dy / d * (d - k.len) * 6 * dt; }
      // yanked round to face where it's being dragged, and the engine strains
      if (Math.hypot(q.vx, q.vy) > 5) q.a = Math.atan2(-q.vy, q.vx);
      q.strain += dt * 1.2;
      q.lastHitBy = p.id; q.lastHitT = w.t;
      stepRope(w, k, p, dt, [p.x + dx, q.y, q.vx, q.vy]);
      k.carry.t -= dt;
      if (k.carry.t <= 0 || q.state !== 'air') {
        // the rope can't take it: one last yank and it lets go
        q.vx += (p.vx - q.vx) * 0.5 + rng.range(-15, 15); q.vy += rng.range(-25, 10);
        k.carry = null;
        w.events.push({ type: 'hookSnap', x: q.x, y: q.y });
      }
      continue;
    }

    const eg = k.carry && k.carry.type === 'eagle' ? w.eagles.find((e) => e.id === k.carry.id) : null;
    if (k.carry && k.carry.type === 'eagle') {
      if (!eg || !eagleAlive(eg) || eg.state === 'dive' || p.state !== 'air' || (k.carry.t -= dt) <= 0) {
        // it shrugs us off, and we go flying
        k.carry = null; k.state = 'reel';
        w.events.push({ type: 'hookSnap', x: k.x, y: k.y });
      } else {
        whirl(w, k, p, eg, dt);
        stepRope(w, k, p, dt, [p.x + wrapDx(p.x, eg.x), eg.y, 0, 0]);
        continue;
      }
    }

    stepRope(w, k, p, dt, null);

    if (k.carry && k.carry.type === 'head') {
      // Barbara's head on the hook: carried a little way, then thrown
      if (!carryHead(w, k, p) || (k.carry.t -= dt) <= 0) tossHead(w, k);
      continue;
    }
    if (k.carry) {
      // an animal on the hook: carry it a little way, then off it goes
      const a = w.animals.find((b) => b.id === k.carry.id && b.state === 'hooked');
      if (!a) { k.carry = null; continue; }
      a.x = k.x; a.y = k.y + KINDS[a.kind].cy * size(a) * 1.6;
      a.rot = Math.atan2(k.vx - p.vx, 30) * 0.8;
      k.carry.t -= dt;
      if (k.carry.t <= 0) fling(w, k);
      continue;
    }
    if (k.state === 'reel' || k.len < 6) continue;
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
    // or the eagle, which is a mistake
    const e = w.eagles.find((b) => eagleAlive(b) && b.state !== 'dive' && Math.hypot(wrapDx(k.x, b.x), b.y - k.y) < 8);
    if (e) {
      const dx = wrapDx(e.x, p.x), dy = p.y - e.y;
      // whirl round the way we were already going
      const sense = (dx * p.vy - dy * p.vx) >= 0 ? 1 : -1;
      k.carry = { type: 'eagle', id: e.id, t: cfg.hookEagleHold, sense };
      w.events.push({ type: 'hookEagle', id: p.id, x: e.x, y: e.y });
      continue;
    }
    // or Barbara's fallen head
    if (grabHead(w, k, p.id)) { k.carry.t = rng.range(cfg.hookCarry[0], cfg.hookCarry[1]); continue; }
    // or scoop up an animal
    const a = animalAt(w, k.x, k.y, 2.5, (b) => b.state !== 'hooked' && b.state !== 'flung' && b.state !== 'cling' && b.state !== 'flyup');
    if (a) {
      a.state = 'hooked'; a.hookedBy = p.id; a.hop = 0;
      k.carry = { type: 'animal', id: a.id, t: rng.range(cfg.hookCarry[0], cfg.hookCarry[1]) };
      w.events.push({ type: 'hooked', kind: a.kind, x: a.x, y: a.y, id: a.id, by: p.id });
    }
  }
}

/** A hook hanging from the mouse pointer (No Players mode), while the button is held. */
export function startMouseHook(w, x, y) {
  const pts = Array.from({ length: NODES }, (_, i) => ({ x, y: y + i * 2, ox: x, oy: y + i * 2 }));
  w.mouseHook = { owner: -1, state: 'out', len: 26, x, y: y + 18, vx: 0, vy: 0, carry: null, pts };
  w.events.push({ type: 'hookOut', id: -1, x });
}

export function stepMouseHook(w, dt) {
  const k = w.mouseHook, ptr = w.pointer;
  if (!k) return;
  const { rng } = w;
  const a = k.carry && k.carry.type === 'animal' ? w.animals.find((b) => b.id === k.carry.id && b.state === 'hooked') : null;
  const q = k.carry && k.carry.type === 'plane' ? w.planes[k.carry.id] : null;
  if (!ptr) {
    if (k.carry && k.carry.type === 'head') tossHead(w, k);
    // let go: whatever's on it is thrown
    if (a) {
      Object.assign(a, { state: 'flung', flungBy: -1, vx: k.vx * 1.2 + rng.range(-10, 10), vy: k.vy * 1.2 - 10, spin: rng.range(-14, 14) });
      w.events.push({ type: 'fling', kind: a.kind, x: a.x, y: a.y, id: a.id });
    }
    w.mouseHook = null;
    w.events.push({ type: 'hookStow', id: -1, x: k.x });
    return;
  }
  const anchor = { x: ptr.x, y: ptr.y, vx: ptr.vx, vy: ptr.vy };
  if (q) {
    if (q.state !== 'air') { k.carry = null; return; }
    // the plane dangles from the hook and swings about with the pointer
    const tx = anchor.x, ty = anchor.y + k.len;
    q.vx += ((tx - q.x) * 10 - q.vx * 2.5) * dt; q.vy += ((ty - q.y) * 10 - q.vy * 2.5) * dt;
    if (Math.hypot(q.vx, q.vy) > 5) q.a = Math.atan2(-q.vy, q.vx);
    q.lastHitBy = -1;
    stepRope(w, k, anchor, dt, [anchor.x + wrapDx(anchor.x, q.x), q.y, q.vx, q.vy]);
    return;
  }
  stepRope(w, k, anchor, dt, null);
  if (k.carry && k.carry.type === 'head') { if (!carryHead(w, k, anchor)) k.carry = null; return; }
  if (k.carry) {
    if (!a) { k.carry = null; return; }
    a.x = k.x; a.y = k.y + KINDS[a.kind].cy * size(a) * 1.6;
    a.rot = Math.atan2(k.vx - anchor.vx, 30) * 0.8;
    return;
  }
  const o = w.planes.find((p) => p.state === 'air' && Math.hypot(wrapDx(k.x, p.x), p.y - k.y) < 6);
  if (o) {
    k.carry = { type: 'plane', id: o.id };
    w.events.push({ type: 'hookCatch', id: -1, target: o.id, x: o.x, y: o.y });
    return;
  }
  if (grabHead(w, k, -1)) return;
  const b = animalAt(w, k.x, k.y, 2.5, (c) => c.state !== 'hooked' && c.state !== 'flung' && c.state !== 'cling' && c.state !== 'flyup');
  if (b) {
    b.state = 'hooked'; b.hookedBy = -1; b.hop = 0;
    k.carry = { type: 'animal', id: b.id };
    w.events.push({ type: 'hooked', kind: b.kind, x: b.x, y: b.y, id: b.id, by: -1 });
  }
}

/** Barbara's head, lying about after the lightning found her: the hook can scoop it up. */
function grabHead(w, k, by) {
  const hd = w.singer && w.singer.head;
  if (!hd || hd.held || Math.hypot(wrapDx(k.x, hd.x), hd.y - k.y) > 3.5) return false;
  hd.held = true;
  k.carry = { type: 'head' };
  w.events.push({ type: 'headHooked', by, x: hd.x, y: hd.y });
  return true;
}

function carryHead(w, k, from) {
  const hd = w.singer && w.singer.head;
  if (!hd) return false;
  hd.x = k.x; hd.y = k.y + 2.2; hd.vx = k.vx; hd.vy = k.vy;
  hd.rot = Math.atan2(k.vx - from.vx, 30);
  return true;
}

function tossHead(w, k) {
  const hd = w.singer && w.singer.head;
  k.carry = null;
  if (!hd) return;
  hd.held = false; hd.vx = k.vx * 1.2; hd.vy = k.vy * 1.2 - 10;
  w.events.push({ type: 'headToss', x: hd.x, y: hd.y });
}

/** Hooked on the eagle: it doesn't budge, and the plane swings round and round it. */
function whirl(w, k, p, e, dt) {
  const { cfg } = w;
  const ex = p.x - wrapDx(e.x, p.x);
  let dx = p.x - ex, dy = p.y - e.y;
  const d = Math.hypot(dx, dy) || 1, r = Math.max(16, k.len);
  dx /= d; dy /= d;
  if (d > r) {
    p.x = ex + dx * r; p.y = e.y + dy * r;
    const rv = p.vx * dx + p.vy * dy;
    if (rv > 0) { p.vx -= dx * rv; p.vy -= dy * rv; }
  }
  const tx = -dy * k.carry.sense, ty = dx * k.carry.sense;
  const tv = p.vx * tx + p.vy * ty, f = Math.min(1, 5 * dt);
  p.vx += tx * (cfg.hookEagleSpin - tv) * f; p.vy += ty * (cfg.hookEagleSpin - tv) * f;
  p.a = Math.atan2(-p.vy, p.vx);
  p.strain += dt * 1.5;
  if (cfg.wrap) p.x = wrapX(p.x);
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
