// The Poop Flute (Animal Mayhem toy box, button B). Press B and the pilot plays a
// mesmerising tune for a few seconds. Any animal the plane passes close to while it plays is
// charmed: it sways along, then has a violent reaction. It turns its bum up at the sky,
// towards the other player's plane, and lets go a powerful stream of brown sludge at it (a
// river, from a giant chicken). Sludge sticks to a plane it hits for a while, and the pilot
// coughs, splutters and now and then is sick over the side, which jerks the plane off its
// line. It doesn't bring the plane down on its own.
//
// Part of the deterministic simulation: every random choice comes from the world's rng.

import { WORLD } from '../config.js';
import { PLANE_RADIUS, inHut } from './plane.js';
import { KINDS, size, centre } from './animals.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};
/** The states of a charmed animal, in order: swaying, turning its bum up, letting go. */
export const FLUTED = new Set(['charmed', 'aim', 'blast']);
// animals going about their business can be charmed (not flying, mad or dazed)
const CHARMABLE = new Set(['in', 'out', 'graze', 'eat', 'chew', 'walk', 'peck', 'follow', 'feed', 'home', 'panic', 'snack', 'flee']);
/** A chicken this big lets go a river, not a stream. */
export const RIVER = 4;

/** The turn input of a pilot covered in sludge: every so often a fit jerks the plane off its line. */
export function slimy(w, p, inp) {
  if (!(p.slimeT > 0) || !(p.fitT > 0) || p.state !== 'air') return inp;
  return { ...inp, turn: Math.max(-1, Math.min(1, inp.turn + p.fitTurn * w.cfg.slimeSwerve)) };
}

/** Where a charmed animal's bum is (the sludge comes out of it), tipped up by `elev`. */
export function bumOf(a) {
  const [cx, cy] = centre(a), r = KINDS[a.kind].r * size(a), e = a.elev || 0;
  return [cx - a.dir * r * 0.95 * M.cos(e), cy - r * 0.95 * M.sin(e)];
}

/** Charm an animal: from a plane (`by` its id) or the pointer (-1). */
export function charm(w, a, by) {
  Object.assign(a, { state: 'charmed', t: w.rng.range(0.9, 1.6), charmBy: by, charm: 0, hop: 0, vx: 0, elev: 0 });
  w.events.push({ type: 'charmed', x: a.x, kind: a.kind, id: a.id, by });
}

/** Who a charmed animal aims at: the nearest plane in the air that isn't the one playing. */
function targetFor(w, a) {
  let best = null, bd = Infinity;
  for (const p of w.planes) {
    if (p.id === a.charmBy || (p.state !== 'air' && p.state !== 'ground')) continue;
    const d = M.hypot(wrapDx(a.x, p.x), p.y - a.y);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

/** Point a charmed animal's bum at its target (leading it a little). */
function aimAt(w, a) {
  const p = targetFor(w, a);
  a.target = p ? p.id : -1;
  if (!p) { a.elev = 1.2; return; }
  const [bx, by] = bumOf(a);
  const lead = M.hypot(wrapDx(bx, p.x), p.y - by) / w.cfg.sludgeSpeed;
  const tx = bx + wrapDx(bx, p.x + p.vx * lead), ty = p.y + p.vy * lead - 0.5 * w.cfg.sludgeGravity * lead * lead;
  // the bum points away from the head, so it faces away from the target
  a.dir = tx < bx ? 1 : -1;
  a.elev = Math.max(0.15, Math.min(1.45, M.atan2(by - ty, Math.abs(tx - bx))));
}

export function stepFlute(w, dt, pressedAlt) {
  const { cfg, rng } = w;
  w.sludge ||= [];
  // playing
  const players = [];
  for (const p of w.planes) {
    p.fluteCool = Math.max(0, (p.fluteCool || 0) - dt);
    if (p.state !== 'air' && p.state !== 'ground') { p.fluteT = 0; p.slimeT = 0; p.fitT = 0; continue; }
    if (p.tool === 'flute' && pressedAlt[p.id] && p.state === 'air' && !(p.fluteT > 0) && !p.fluteCool) {
      p.fluteT = cfg.fluteTime; p.noteT = 0; p.noteN = 0;
      w.events.push({ type: 'fluteStart', id: p.id, x: p.x, y: p.y });
    }
    if (p.fluteT > 0) {
      p.fluteT -= dt;
      p.noteT -= dt;
      if (p.noteT <= 0) { p.noteT = 0.3; w.events.push({ type: 'fluteNote', id: p.id, x: p.x, y: p.y, n: p.noteN++ }); }
      if (p.fluteT <= 0) { p.fluteT = 0; p.fluteCool = cfg.fluteCooldown; w.events.push({ type: 'fluteEnd', id: p.id, x: p.x }); }
      else players.push({ x: p.x, y: p.y, id: p.id });
    }
    // covered in sludge: coughing, spluttering, and being sick over the side now and then
    if (p.slimeT > 0) {
      p.slimeT -= dt;
      p.fitT = Math.max(0, (p.fitT || 0) - dt);
      p.fitGap = (p.fitGap ?? 0.6) - dt;
      if (p.fitGap <= 0 && p.state === 'air') {
        p.fitGap = rng.range(cfg.slimeFits[0], cfg.slimeFits[1]);
        p.fitT = rng.range(0.3, 0.6);
        p.fitTurn = rng() < 0.5 ? 1 : -1;
        w.events.push({ type: rng() < 0.4 ? 'planeSick' : 'splutter', id: p.id, x: p.x, y: p.y });
      }
      if (p.slimeT <= 0) { p.slimeT = 0; p.fitT = 0; w.events.push({ type: 'slimeOff', id: p.id, x: p.x, y: p.y }); }
    }
  }
  // the pointer's flute, in Auto Pilot mode
  const f = w.pointerFlute;
  if (f) {
    f.t -= dt; f.noteT -= dt;
    if (w.pointer) { f.x = w.pointer.x; f.y = w.pointer.y; }
    if (f.noteT <= 0) { f.noteT = 0.3; w.events.push({ type: 'fluteNote', id: -1, x: f.x, y: f.y, n: f.n++ }); }
    players.push({ x: f.x, y: f.y, id: -1 });
    if (f.t <= 0) w.pointerFlute = null;
  }
  // animals: charmed by a flute nearby, then their bums go up, then out it comes
  for (const a of w.animals) {
    if (KINDS[a.kind].folk) continue;
    a.fluteCool = Math.max(0, (a.fluteCool || 0) - dt);
    if (CHARMABLE.has(a.state) && !a.fluteCool) {
      const near = players.find((q) => M.hypot(wrapDx(a.x, q.x), q.y - (a.y - KINDS[a.kind].cy * size(a))) < cfg.fluteReach);
      if (near) {
        a.charm = (a.charm || 0) + dt; a.charmBy = near.id;
        if (a.charm >= cfg.fluteCharm) charm(w, a, near.id);
      } else a.charm = Math.max(0, (a.charm || 0) - dt * 0.5);
      continue;
    }
    if (!FLUTED.has(a.state)) continue;
    a.t -= dt; a.phase += dt * 4;
    if (a.state === 'charmed') {
      if (a.t <= 0) { a.state = 'aim'; a.t = 0.8; a.elev0 = 0; aimAt(w, a); w.events.push({ type: 'bumsUp', x: a.x, kind: a.kind, id: a.id }); }
    } else if (a.state === 'aim') {
      aimAt(w, a);
      if (a.t <= 0) {
        const river = size(a) >= RIVER;
        a.state = 'blast'; a.t = cfg.blastTime * (river ? 1.8 : 1); a.spurt = 0;
        w.events.push({ type: 'sludgeBlast', x: a.x, kind: a.kind, id: a.id, river, len: a.t });
      }
    } else {
      aimAt(w, a);
      const river = size(a) >= RIVER, big = KINDS[a.kind].r * size(a);
      a.spurt += dt * cfg.sludgeRate * (river ? 3 : 1);
      const [bx, by] = bumOf(a);
      const sp = cfg.sludgeSpeed * (river ? 1.15 : 1);
      while (a.spurt >= 1) {
        a.spurt -= 1;
        const e = a.elev + rng.range(-0.05, 0.05), s = sp * rng.range(0.92, 1.05);
        w.sludge.push({ x: bx, y: by, vx: -a.dir * M.cos(e) * s, vy: -M.sin(e) * s, r: Math.min(3.2, (river ? 1.4 : 0.9) + big * 0.08) * rng.range(0.8, 1.2), owner: a.charmBy, life: 3 });
      }
      if (a.t <= 0) {
        a.state = 'dazed'; a.t = 1.5; a.elev = 0; a.rot = 0; a.fluteCool = cfg.fluteRest;
        w.events.push({ type: 'sludgeDone', x: a.x, kind: a.kind, id: a.id });
      }
    }
  }
  // the sludge, flying
  const wind = w.weather ? w.weather.wind : 0;
  for (const s of w.sludge) {
    s.vy += cfg.sludgeGravity * dt;
    s.vx += wind * 0.2 * dt;
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    if (cfg.wrap) s.x = ((s.x % WORLD.w) + WORLD.w) % WORLD.w;
    const p = w.planes.find((q) => q.id !== s.owner && (q.state === 'air' || q.state === 'ground') && M.hypot(wrapDx(s.x, q.x), q.y - s.y) < PLANE_RADIUS + s.r * 0.5);
    if (p) {
      s.gone = true;
      if (!(p.slimeT > 0)) { p.fitGap = 0.4; w.events.push({ type: 'slimed', id: p.id, by: s.owner, x: s.x, y: s.y }); }
      else if (rng() < 0.15) w.events.push({ type: 'sludgeHit', id: p.id, x: s.x, y: s.y });
      p.slimeT = cfg.slimeTime;
      if (s.owner >= 0) { p.lastHitBy = s.owner; p.lastHitT = w.t; }
      continue;
    }
    if (s.y >= G - 0.5 || inHut(s.x, s.y)) {
      s.gone = true;
      if (rng() < 0.2) w.events.push({ type: 'sludgeLand', x: s.x, y: Math.min(s.y, G - 0.5), r: s.r });
    }
  }
  w.sludge = w.sludge.filter((s) => !s.gone && s.life > 0 && s.y > -60);
  if (w.sludge.length > 600) w.sludge.splice(0, w.sludge.length - 600);
}
