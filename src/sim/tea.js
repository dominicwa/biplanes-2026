// Cup of Earl Grey (Mr. Dog Fan Club toy box, button B). A press and the pilot sits back
// with a cup of tea for a few seconds: the plane goes a little faster, but the pilot isn't
// really watching, so the controls wobble. Hot tea slops out of the cockpit as they go. On
// the other plane it scalds the pilot (very wobbly controls for a while); on an animal it
// burns its skin red for good, and the poor thing goes mad, attacks the others, then looks
// out at you, waves a little British flag, salutes and falls over dead. When the tea's gone
// the cup and saucer go over the side in a random direction, and if they hit the other
// plane they slice right through it.

import { WORLD } from '../config.js';
import { PLANE_RADIUS, crash } from './plane.js';
import { KINDS, size, centre, splat, animalAt } from './animals.js';
import { catchTea } from './folk.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};
const LIVING = (a) => a.state !== 'dead' && a.state !== 'burnt';
// what a scalded animal does after it's gone mad, in order, and for how long
const FINALE = [['stare', 1.2], ['flag', 2.2], ['salute', 1.3], ['keel', 0.8], ['fallen', 3]];

/** The turn input with the wobble of a distracted (or scalded) pilot added. */
export function wobbly(w, p, inp) {
  const amt = (p.scaldT > 0 ? w.cfg.scaldWobble : 0) + (p.teaT > 0 ? w.cfg.teaWobble : 0);
  if (!amt || p.state !== 'air') return inp;
  return { ...inp, turn: Math.max(-1, Math.min(1, inp.turn + (p.wobble || 0) * amt)) };
}

/**
 * Cups of tea being drunk, spilt and thrown. `score(w, id)` scores one for whoever threw a
 * cup that sliced a plane, through the world's own rules.
 */
export function stepTea(w, dt, pressedAlt, { score }) {
  const { cfg, rng } = w;
  w.teaDrops ||= []; w.cups ||= [];
  for (const p of w.planes) {
    p.scaldT = Math.max(0, (p.scaldT || 0) - dt);
    // the wobble drifts to a new pull every so often
    if (p.teaT > 0 || p.scaldT > 0) {
      p.wobT = (p.wobT || 0) - dt;
      if (p.wobT <= 0) { p.wobT = rng.range(0.15, 0.45); p.wobTarget = rng.range(-1, 1); }
      p.wobble = (p.wobble || 0) + ((p.wobTarget || 0) - (p.wobble || 0)) * Math.min(1, dt * 8);
    } else p.wobble = 0;
    if (p.state === 'dead') { if (p.teaT > 0) { p.teaT = 0; p.thrustK = 1; } continue; }
    if (p.tool === 'tea' && pressedAlt[p.id] && p.state === 'air' && !(p.teaT > 0) && !(p.teaCool > 0)) {
      p.teaT = cfg.teaTime; p.sipT = 0.6; p.spillT = 0.3;
      p.thrustK = (1 + cfg.teaBoost) * (1 + cfg.teaBoost); // thrust against drag: top speed goes up by teaBoost
      w.events.push({ type: 'teaStart', id: p.id, x: p.x });
    }
    p.teaCool = Math.max(0, (p.teaCool || 0) - dt);
    if (!(p.teaT > 0)) continue;
    p.teaT -= dt;
    p.sipT -= dt;
    if (p.sipT <= 0) { p.sipT = rng.range(0.9, 1.4); w.events.push({ type: 'sip', id: p.id, x: p.x }); }
    // hot tea slops out of the cockpit
    p.spillT -= dt;
    if (p.spillT <= 0) {
      p.spillT = rng.range(0.05, 0.16);
      w.teaDrops.push({ owner: p.id, x: p.x, y: p.y + 1, vx: p.vx * 0.85 + rng.range(-12, 12), vy: p.vy * 0.85 + rng.range(-8, 8), life: 3 });
    }
    if (p.teaT <= 0) {
      // tea's gone: over the side with the cup and saucer
      p.teaT = 0; p.thrustK = 1; p.teaCool = cfg.teaCooldown;
      const ang = rng.range(0, Math.PI * 2), sp = cfg.cupSpeed;
      w.cups.push({ owner: p.id, x: p.x, y: p.y - 2, vx: p.vx + M.cos(ang) * sp, vy: p.vy + M.sin(ang) * sp, rot: 0, spin: rng.range(-14, 14), life: 6 });
      w.events.push({ type: 'cupThrow', id: p.id, x: p.x, y: p.y });
    }
  }

  // drops of hot tea
  for (const d of w.teaDrops) {
    d.vy += cfg.gravity * dt; d.life -= dt;
    d.x += d.vx * dt; d.y += d.vy * dt;
    if (cfg.wrap) d.x = ((d.x % WORLD.w) + WORLD.w) % WORLD.w;
    const q = w.planes.find((o) => o.id !== d.owner && o.state === 'air' && M.hypot(wrapDx(d.x, o.x), o.y - d.y) < PLANE_RADIUS);
    if (q) {
      d.gone = true;
      if (!(q.scaldT > 0)) w.events.push({ type: 'scald', id: q.id, by: d.owner, x: q.x, y: q.y });
      q.scaldT = cfg.scaldTime;
      continue;
    }
    // JLP catches it in his own cup, and sips it: a point for whoever spilt it
    const caught = catchTea(w, d);
    if (caught) { d.gone = true; if (caught.first && d.owner >= 0) score(w, d.owner, w.cfg.jayelTeaPoints); continue; }
    const a = animalAt(w, d.x, d.y, 0.6, (b) => !b.red && !KINDS[b.kind].folk && LIVING(b) && b.state !== 'hooked' && b.state !== 'flung');
    if (a) { d.gone = true; scaldAnimal(w, a, d.owner); continue; }
    if (d.y >= G - 0.5) { d.gone = true; w.events.push({ type: 'teaSplash', x: d.x, y: G - 1 }); }
  }
  w.teaDrops = w.teaDrops.filter((d) => !d.gone && d.life > 0);

  // the cup and saucer, spinning
  for (const c of w.cups) {
    c.vy += cfg.gravity * dt; c.life -= dt;
    c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.spin * dt;
    // a cup dropped from the pointer (No Players) slops tea as it falls
    if (c.spill && rng() < dt * 14) w.teaDrops.push({ owner: c.owner, x: c.x, y: c.y + 1, vx: c.vx + rng.range(-10, 10), vy: c.vy * 0.8 + rng.range(-6, 6), life: 3 });
    if (cfg.wrap) c.x = ((c.x % WORLD.w) + WORLD.w) % WORLD.w;
    const q = w.planes.find((o) => o.id !== c.owner && o.state === 'air' && M.hypot(wrapDx(c.x, o.x), o.y - c.y) < PLANE_RADIUS + 1.5);
    if (q) {
      // sliced clean through, along the way the cup was going
      c.gone = true;
      w.events.push({ type: 'slice', id: q.id, by: c.owner, x: q.x, y: q.y, a: q.a, facing: q.spawn.facing, cut: M.atan2(c.vy, c.vx), vx: q.vx, vy: q.vy });
      crash(q, 'sliced', w.events);
      q.respawnT = cfg.respawnDelay;
      score(w, c.owner);
      continue;
    }
    if (c.y >= G - 1) { c.gone = true; w.events.push({ type: 'cupSmash', x: c.x, y: G - 1 }); }
  }
  w.cups = w.cups.filter((c) => !c.gone && c.life > 0 && c.y > -60);
}

/** Hot tea on an animal: red for good, and mad with it. */
export function scaldAnimal(w, a, by = -1) {
  a.red = true;
  a.state = 'mad'; a.t = w.cfg.madTime; a.hop = 0; a.rot = 0; a.madBy = by; a.vx = 0;
  a.dir = w.rng() < 0.5 ? -1 : 1; a.turnT = 0.5; a.biteT = 1;
  w.events.push({ type: 'scaldAnimal', kind: a.kind, id: a.id, x: a.x, y: a.y - KINDS[a.kind].cy * size(a) });
}

/** A mad animal's last minutes. Returns true if it took care of the animal this tick. */
export function stepMad(w, a, dt) {
  const { cfg, rng } = w;
  if (a.state !== 'mad' && !FINALE.some(([s]) => s === a.state)) return false;
  // scalded up in the air (hanging off a plane, say): down it comes first
  if (a.y < G) { a.vy = (a.vy || 0) + cfg.gravity * dt; a.y = Math.min(G, a.y + a.vy * dt); if (a.state === 'mad') a.rot = 0; }
  else a.vy = 0;
  if (a.state === 'mad') {
    a.t -= dt;
    // charging about, turning on a whim
    a.turnT -= dt;
    if (a.turnT <= 0) { a.turnT = rng.range(0.6, 1.6); if (rng() < 0.5) a.dir = -a.dir; }
    a.x += a.dir * cfg.madSpeed * dt;
    if (a.x < 8) a.dir = 1; else if (a.x > WORLD.w - 8) a.dir = -1;
    a.x = Math.max(6, Math.min(WORLD.w - 6, a.x));
    a.phase = (a.phase || 0) + dt * 18;
    a.hop = Math.abs(M.sin(a.phase * 0.5)) * 1.2;
    // it goes for the others, and now and then it gets one
    a.biteT -= dt;
    if (a.biteT <= 0) {
      a.biteT = 0.5;
      const [x, y] = centre(a);
      const v = w.animals.find((b) => b !== a && LIVING(b) && !b.red && b.y >= G - 1 && b.state !== 'hooked' && M.hypot(b.x - x, centre(b)[1] - y) < KINDS[a.kind].r * size(a) + KINDS[b.kind].r * size(b) + 2);
      if (v) {
        w.events.push({ type: 'attack', kind: a.kind, x: v.x, y: centre(v)[1], victim: v.kind });
        if (rng() < cfg.madKill) { splat(w, v, a.madBy ?? -1, a.dir * 20); w.events[w.events.length - 1].mad = true; }
        else { v.state = 'dazed'; v.t = 1.2; v.hop = 0; v.rot = 0; }
        a.biteT = 1.4;
      }
    }
    if (a.t <= 0) { a.state = FINALE[0][0]; a.t = FINALE[0][1]; a.hop = 0; w.events.push({ type: 'madStare', kind: a.kind, x: a.x }); }
    return true;
  }
  const i = FINALE.findIndex(([s]) => s === a.state);
  a.t -= dt;
  if (a.t <= 0) {
    const next = FINALE[i + 1];
    if (!next) { a.state = 'dead'; a.gone = true; return true; }
    a.state = next[0]; a.t = next[1];
    w.events.push({ type: 'mad_' + next[0], kind: a.kind, x: a.x, y: a.y });
  }
  // over it goes, onto its back, legs in the air
  if (a.state === 'keel') a.rot = -a.dir * Math.PI * Math.min(1, 1 - a.t / 0.8);
  return true;
}
