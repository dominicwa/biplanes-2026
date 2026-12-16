// The characters of Mr. Dog Fan Club. They live in the world's animal list (so planes, bullets,
// hooks, golf balls and Mr. Dog's shove all reach them), with brains of their own here.
//
// Little Sausage wriggles along the grass and now and then rolls. A plane coming at him and
// he curls up and springs away through the air; where he lands he makes a hole, wriggles into
// it and hides, and either pops back out or burrows along under the ground (leaving a tunnel)
// and comes up somewhere else. One hole at a time: a golf ball in it brings on Mr. Dog.
//
// JLP (kind 'jayel') beams down from space (a tiny flash high in the sky first), looks about,
// takes out a pocket instrument now and then, and sometimes looks out at you, shakes his head
// and puts his hand over his face. Falling tea he catches in his own cup and sips (a point for
// whoever spilt it). Hurt him and he simply beams back up.
//
// Geordie Clubber staggers about, and wherever he stops to dance a nightclub springs up round
// him (the crowd, the bouncers, the DJ and the lasers, in club.js). He drinks can after can, and
// after a few he gets angry and throws the can into the sky, where it can bring down a passing
// plane. When he's had enough he stumbles over, is sick, and goes home.
//
// Sancho struts about to guitar chords, shrugs at you, holds out a hand, points out at you and
// asks if you are Sancho, and now and then takes the guitar off his back and plays a tune.
// Shoot him and you become Sancho: a banner saying so trails behind your plane for a few
// seconds. Keep it till it falls off and it's worth points; go down with it and the other player
// gets one; and if they shot you down, the banner is theirs.
//
// Only one of them is about at a time.
//
// Part of the deterministic simulation: every random choice comes from the world's rng.

import { WORLD } from '../config.js';
import { HUT, PLANE_RADIUS } from './plane.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

/** Per kind, as for the animals: hit radius, height of the middle, deadly to run into, points. */
export const FOLK_KINDS = {
  sausage: { r: 2.4, cy: 1.2, deadly: false, points: 1, folk: true },
  // people are tall: `half` stretches their hit area up and down from the middle, head to feet
  jayel: { r: 2.6, cy: 6.5, half: 4, deadly: true, points: 0, folk: true, person: true },
  geordie: { r: 2.6, cy: 6, half: 3.5, deadly: true, points: 0, folk: true, person: true },
  sancho: { r: 2.6, cy: 8, half: 5.5, deadly: true, points: 0, folk: true, person: true },
};
/** States in which nothing can touch them: beaming, underground, out cold. */
export const UNTOUCHABLE = new Set(['beamin', 'beamout', 'hide', 'burrow', 'ko']);
/** States a golf ball can knock them dizzy in. */
export const FOLK_BONKABLE = ['inch', 'pause', 'roll', 'look', 'scan', 'shake', 'facepalm', 'sip', 'dance', 'drink', 'rage', 'stagger', 'strut', 'shrug', 'offer', 'ask', 'play', 'enter', 'leave'];
// the field either side of the hangar, where people like to stand
// where the folk stand: either side of the hangar, clear of the edges
const spots = () => [[24, HUT.x - 26], [HUT.x + 26, WORLD.w - 24]];
const spot = (w) => { const [a, b] = spots()[w.rng() < 0.5 ? 0 : 1]; return w.rng.range(a, b); };

/** The starting state of each character, for placing one straight onto the field. */
export function folkBase(w, kind) {
  const { cfg, rng } = w;
  return {
    sausage: { state: 'inch', t: rng.range(2, 4), speed: cfg.sausageSpeed, tx: spot(w), life: rng.range(40, 70) },
    jayel: { state: 'look', t: rng.range(2, 4), speed: 9, life: rng.range(cfg.jayelStay[0], cfg.jayelStay[1]) },
    geordie: { state: 'dance', t: rng.range(3, 5), speed: 12, drink: 'can', drinks: 0, anger: 2 + Math.floor(rng() * 2), life: rng.range(cfg.geordieStay[0], cfg.geordieStay[1]) },
    sancho: { state: 'strut', t: rng.range(3, 6), speed: 11, tx: spot(w), strumT: 0.3, chord: 0, life: rng.range(cfg.sanchoStay[0], cfg.sanchoStay[1]) },
  }[kind];
}

/** Is this one of the characters (still about)? */
const isFolk = (a) => FOLK_KINDS[a.kind] && a.state !== 'dead';

/**
 * Bring a character on now and then, one at a time: a little while after the last one has gone,
 * one of the others (picked at random) turns up. `add` puts one in the world.
 */
export function spawnFolk(w, dt, add) {
  const { cfg, rng } = w;
  const kinds = Object.keys(FOLK_KINDS).filter((k) => cfg[k]);
  if (!kinds.length) return;
  if (w.animals.some(isFolk)) { w.spawnT.folk = rng.range(cfg.folkGap[0], cfg.folkGap[1]); return; }
  w.spawnT.folk = (w.spawnT.folk ?? rng.range(1, cfg.folkGap[1] * 0.5)) - dt;
  if (w.spawnT.folk > 0) return;
  // somebody different from last time, when there's a choice
  const pick = kinds.length > 1 ? kinds.filter((k) => k !== w.lastFolk) : kinds;
  bringOn(w, add, pick[Math.floor(rng() * pick.length)]);
}

/** On comes a character, each in their own way. */
export function bringOn(w, add, kind) {
  const { rng } = w;
  w.lastFolk = kind;
  if (kind === 'sausage') {
    // up he comes, out of a new hole
    const s = add(w, { kind: 'sausage', x: spot(w), dir: rng() < 0.5 ? 1 : -1, ...folkBase(w, 'sausage') });
    dig(w, s); s.state = 'emerge'; s.t = 0.8; s.y = G + 3;
    return s;
  }
  if (kind === 'jayel') {
    const j = add(w, { kind: 'jayel', x: spot(w), dir: rng() < 0.5 ? 1 : -1, ...folkBase(w, 'jayel') });
    j.state = 'beamin'; j.t = 1.6;
    w.events.push({ type: 'beamIn', x: j.x, id: j.id });
    return j;
  }
  return fromEdge(w, add, kind);
}

function fromEdge(w, add, kind) {
  const left = w.rng() < 0.5;
  const tx = kind === 'geordie' ? clubSpot(w, left) : left ? w.rng.range(spots()[0][0] + 10, spots()[0][1]) : w.rng.range(spots()[1][0], spots()[1][1] - 10);
  return add(w, { kind, x: left ? -8 : WORLD.w + 8, dir: left ? 1 : -1, ...folkBase(w, kind), state: 'enter', tx });
}

/** Somewhere with room for a nightclub round it (on the left of the hangar, or the right). */
function clubSpot(w, left = w.rng() < 0.5) {
  const [a, b] = spots()[left ? 0 : 1];
  return w.rng.range(a + 20, b - 20);
}

/** Walk along at the character's own speed, legs going. */
function walk(a, dt, k = 1) {
  a.x += a.dir * a.speed * k * dt;
  a.phase += dt * 9 * k;
}

const BRAINS = { sausage, jayel, geordie, sancho };

/** One tick of a character. */
export function stepFolk(w, a, dt) { BRAINS[a.kind](w, a, dt); }

// ---- Little Sausage ----

/** The nearest plane coming his way, close enough to be frightening. */
function incoming(w, a) {
  const R = w.cfg.sausageSense;
  for (const p of w.planes) {
    if (p.state !== 'air' && !(p.state === 'ground' && Math.abs(p.vx) > 12)) continue;
    const dx = wrapDx(p.x, a.x), dy = a.y - p.y;
    if (M.hypot(dx, dy) > R) continue;
    // coming towards him, or right on top of him
    if (dx * p.vx > 0 || Math.abs(dx) < 10) return p;
  }
  return null;
}

/** A new hole where he is (the only one: the last one closes up). */
function dig(w, a) {
  w.craters = (w.craters || []).filter((c) => !c.hole);
  if (w.green && Math.abs(wrapDx(w.green.x, a.x)) < w.cfg.domeR + 8) { a.hole = null; return; }
  const c = { id: w.nextAnimalId++, x: a.x, r: 12, t: w.cfg.holeLife, hole: true };
  w.craters.push(c);
  a.hole = c.id;
  w.events.push({ type: 'dig', x: a.x, id: a.id });
}

const myHole = (w, a) => (w.craters || []).find((c) => c.id === a.hole);
const SCARED = new Set(['inch', 'pause', 'roll', 'emerge']);

function sausage(w, a, dt) {
  const { cfg, rng } = w;
  a.life -= dt;
  a.t -= dt;
  a.phase += dt;
  // tunnels age (and there are only ever a few)
  if (a.state === 'out') { a.state = 'inch'; a.t = rng.range(1, 2); a.rot = 0; a.y = G; }
  // something coming? curl up, and spring out of the way
  if (SCARED.has(a.state) && a.y >= G - 0.01) {
    const p = incoming(w, a);
    if (p) {
      a.state = 'curl'; a.t = 0.28; a.rot = 0;
      a.dir = wrapDx(p.x, a.x) >= 0 ? 1 : -1;
      if ((a.x < 14 && a.dir < 0) || (a.x > WORLD.w - 14 && a.dir > 0)) a.dir = -a.dir;
      w.events.push({ type: 'sausageEek', x: a.x, id: a.id });
      return;
    }
  }
  if (a.state === 'inch') {
    // inching along: his middle humps up, and he moves while it comes down
    const hump = M.sin(a.phase * 6);
    a.x += a.dir * a.speed * Math.max(0, -M.cos(a.phase * 6)) * 1.6 * dt;
    a.arch = (hump + 1) / 2;
    if (a.x < 10) a.dir = 1; else if (a.x > WORLD.w - 10) a.dir = -1;
    if (Math.abs(a.x - HUT.x) < HUT.w / 2 + 4) a.dir = a.x < HUT.x ? -1 : 1;
    if (a.t <= 0) {
      const r = rng();
      if (r < 0.25) { a.state = 'roll'; a.t = rng.range(0.8, 1.6); w.events.push({ type: 'sausageRoll', x: a.x }); }
      else if (r < 0.55) { a.state = 'pause'; a.t = rng.range(0.8, 2); }
      else { a.t = rng.range(2, 4); if (rng() < 0.4) a.dir = -a.dir; }
    }
    if (a.life <= 0) { dig(w, a); a.state = 'dig'; a.t = 0.8; a.leaving = true; }
  } else if (a.state === 'pause') {
    a.arch = 0;
    if (a.t <= 0) { a.state = 'inch'; a.t = rng.range(2, 4); if (rng() < 0.5) a.dir = -a.dir; }
  } else if (a.state === 'roll') {
    // over and over along the grass
    a.x += a.dir * a.speed * 2.6 * dt;
    a.rot += a.dir * a.speed * 2.6 * dt / 1.3;
    if (a.x < 10 || a.x > WORLD.w - 10 || Math.abs(a.x - HUT.x) < HUT.w / 2 + 3) a.dir = -a.dir;
    if (a.t <= 0) { a.state = 'inch'; a.t = rng.range(2, 4); a.rot = 0; }
  } else if (a.state === 'curl') {
    a.curl = 1 - Math.max(0, a.t) / 0.28;
    if (a.t <= 0) {
      // and he's off: up and away through the air, unrolling as he goes
      a.state = 'dive'; a.curl = 1;
      a.vx = a.dir * rng.range(34, 48); a.vy = -rng.range(62, 80); a.spin = a.dir * rng.range(6, 10);
      w.events.push({ type: 'sausageDive', x: a.x, id: a.id });
    }
  } else if (a.state === 'dive') {
    a.vy += cfg.gravity * dt;
    a.x += a.vx * dt; a.y += a.vy * dt;
    a.rot += a.spin * dt;
    a.curl = Math.max(0, a.curl - dt * 2.5);
    if (a.x < 6 || a.x > WORLD.w - 6) { a.vx = -a.vx; a.x = Math.max(6, Math.min(WORLD.w - 6, a.x)); }
    if (a.y >= G) {
      a.y = G; a.rot = 0; a.curl = 0; a.vx = a.vy = 0;
      w.events.push({ type: 'sausageLand', x: a.x, id: a.id });
      if (Math.abs(a.x - HUT.x) < HUT.w / 2 + 2) { a.x = HUT.x + (a.dir || 1) * (HUT.w / 2 + 3); a.state = 'inch'; a.t = 2; return; }
      // a hole where he lands, and into it he goes
      dig(w, a);
      a.state = a.hole != null ? 'dig' : 'inch'; a.t = 0.8;
    }
  } else if (a.state === 'dig') {
    // wriggling down into his hole
    a.y = G + 3 * (1 - Math.max(0, a.t) / 0.8);
    a.arch = Math.abs(M.sin(a.phase * 14)) * 0.4;
    if (a.t <= 0) {
      if (a.leaving) { a.state = 'dead'; a.gone = true; return; }
      a.state = 'hide'; a.t = rng.range(cfg.sausageHide[0], cfg.sausageHide[1]); a.y = G + 3;
    }
  } else if (a.state === 'hide') {
    if (a.t <= 0) { a.state = 'peek'; a.t = 1.1; a.y = G + 1.2; }
  } else if (a.state === 'peek') {
    // just his eyes over the edge of the hole, looking about
    if (incoming(w, a)) { a.state = 'hide'; a.t = rng.range(1, 2.5); a.y = G + 3; return; }
    if (a.t <= 0) {
      if (rng() < 0.45) {
        // along under the ground to somewhere else
        a.state = 'burrow'; a.y = G + 5.7; a.tx = spot(w); a.dir = a.tx >= a.x ? 1 : -1;
        w.tunnels = (w.tunnels || []).slice(-2);
        a.tunnel = { id: w.nextAnimalId++, x0: a.x, x1: a.x, t: cfg.holeLife };
        w.tunnels.push(a.tunnel);
        w.events.push({ type: 'burrow', x: a.x, id: a.id });
      } else { a.state = 'emerge'; a.t = 0.6; }
    }
  } else if (a.state === 'burrow') {
    a.x += a.dir * a.speed * 3 * dt;
    a.arch = (M.sin(a.phase * 10) + 1) / 4;
    if (a.tunnel) a.tunnel.x1 = a.x;
    if ((a.tx - a.x) * a.dir <= 0 || Math.abs(a.x - HUT.x) < HUT.w / 2 + 3) {
      // and up he comes, through a new hole
      a.tunnel = null; a.y = G + 3;
      dig(w, a);
      a.state = 'emerge'; a.t = 0.8;
    }
  } else if (a.state === 'emerge') {
    a.y = G + 3 * Math.max(0, a.t) / 0.8;
    if (a.t <= 0) { a.y = G; a.state = 'inch'; a.t = rng.range(2, 4); a.dir = rng() < 0.5 ? 1 : -1; }
  }
  // the green took his hole: out he pops
  if ((a.state === 'hide' || a.state === 'peek' || a.state === 'dig') && a.hole != null && !myHole(w, a) && !a.leaving) {
    a.state = 'emerge'; a.t = 0.5; a.hole = null;
  }
}

// ---- JLP ----

function jayel(w, a, dt) {
  const { rng } = w;
  a.t -= dt; a.phase += dt;
  a.life -= dt;
  if (a.state === 'beamin') { if (a.t <= 0) { a.state = 'look'; a.t = rng.range(2, 4); } return; }
  if (a.state === 'beamout') { if (a.t <= 0) { a.state = 'dead'; a.gone = true; } return; }
  if (a.state === 'out') { a.state = 'shake'; a.t = 1.6; w.events.push({ type: 'jayShake', x: a.x, id: a.id }); return; }
  if (a.state === 'sip') { if (a.t <= 0) { a.state = 'look'; a.t = rng.range(1.5, 3); } return; }
  if (a.life <= 0 && a.state === 'look') { beamOut(w, a); return; }
  if (a.t > 0) return;
  if (a.state === 'shake') { a.state = 'facepalm'; a.t = 2.2; w.events.push({ type: 'jayFacepalm', x: a.x, id: a.id }); return; }
  if (a.state !== 'look') { a.state = 'look'; a.t = rng.range(2, 4); if (rng() < 0.5) a.dir = -a.dir; return; }
  const r = rng();
  if (r < 0.4) { a.state = 'scan'; a.t = 4; w.events.push({ type: 'jayScan', x: a.x, id: a.id }); }
  else if (r < 0.75) { a.state = 'shake'; a.t = 1.6; w.events.push({ type: 'jayShake', x: a.x, id: a.id }); }
  else { a.t = rng.range(2, 3.5); a.dir = -a.dir; }
}

/** Up he goes, back to his ship. */
export function beamOut(w, a) {
  if (a.state === 'beamout') return;
  a.state = 'beamout'; a.t = 1.4; a.vx = a.vy = 0; a.rot = 0;
  if (a.y < G) a.y = Math.min(G, a.y);
  w.events.push({ type: 'beamOut', x: a.x, y: a.y, id: a.id });
}

/** Falling tea near JLP: he catches it in his own cup. Returns him if he does. */
export function catchTea(w, d) {
  const j = w.animals.find((a) => a.kind === 'jayel' && !UNTOUCHABLE.has(a.state) && a.state !== 'hooked' && a.state !== 'flung' && a.y >= G - 0.5 && Math.abs(wrapDx(a.x, d.x)) < 5 && d.y > G - 17 && d.y < G - 3);
  if (!j) return null;
  if (j.state !== 'sip') {
    j.state = 'sip'; j.t = 3.6; j.dir = wrapDx(j.x, d.x) >= 0 ? 1 : -1;
    w.events.push({ type: 'jayTea', x: j.x, y: G - 10, by: d.owner, id: j.id, points: w.cfg.jayelTeaPoints });
    return { j, first: true };
  }
  return { j, first: false };
}

// ---- Geordie Clubber ----

/** The states in which he's at the club (it's there round him while he's in one of these). */
export const CLUBBING = new Set(['dance', 'drink', 'rage', 'throw']);

function geordie(w, a, dt) {
  const { rng } = w;
  a.t -= dt; a.phase += dt;
  a.life -= dt;
  if (a.state === 'out') { a.state = 'rage'; a.t = 1; w.events.push({ type: 'geordieRage', x: a.x, id: a.id }); return; }
  if (a.state === 'enter') {
    walk(a, dt);
    if ((a.tx - a.x) * a.dir <= 0) { a.state = 'dance'; a.t = rng.range(3, 5); }
    return;
  }
  if (a.state === 'leave') { walk(a, dt, 0.8); return; }
  if (a.state === 'ko') { if (a.t <= 0) leave(a); return; }
  if (a.state === 'stagger') {
    // all over the place: lurching on, stopping, swaying back
    const lurch = 0.35 + 0.65 * Math.max(0, M.sin(a.phase * 2.3));
    walk(a, dt, 0.55 * lurch);
    if (rng() < dt * 0.6) a.dir = (a.tx - a.x) >= 0 ? 1 : -1;
    else if (rng() < dt * 0.35) a.dir = -a.dir;
    if (Math.abs(a.tx - a.x) < 2 || a.t <= 0) {
      if (a.life <= 0) { a.state = 'stumble'; a.t = 1.8; w.events.push({ type: 'stumble', x: a.x, id: a.id }); return; }
      a.state = 'dance'; a.t = rng.range(3, 5);
    }
    return;
  }
  if (a.state === 'stumble') {
    // over he goes, and lies there a moment
    if (a.t <= 0) { a.state = 'vomit'; a.t = 2.6; w.events.push({ type: 'vomit', x: a.x + a.dir * 3, id: a.id, dir: a.dir }); }
    return;
  }
  if (a.state === 'vomit') { if (a.t <= 0) leave(a); return; }
  if (a.state === 'dance') {
    if (a.t > 0) return;
    if (a.life <= 0) { stagger(w, a); return; }
    a.state = 'drink'; a.t = 1.6;
    w.events.push({ type: 'gulp', x: a.x, id: a.id, drink: a.drink });
  } else if (a.state === 'drink') {
    if (a.t > 0) return;
    a.drinks++;
    if (a.drinks >= a.anger) { a.state = 'rage'; a.t = 1; w.events.push({ type: 'geordieRage', x: a.x, id: a.id }); }
    else { a.state = 'dance'; a.t = rng.range(3, 5.5); }
  } else if (a.state === 'rage') {
    if (a.t <= 0) { a.state = 'throw'; a.t = 0.7; a.thrown = false; }
  } else if (a.state === 'throw') {
    if (!a.thrown && a.t <= 0.7 * 0.38) { a.thrown = true; throwDrink(w, a); }
    if (a.t <= 0) {
      // another can, and off he staggers to dance somewhere else
      a.drink = 'can'; a.drinks = 0; a.anger = 2 + Math.floor(rng() * 2);
      stagger(w, a);
    }
  }
}

function stagger(w, a) {
  a.state = 'stagger'; a.t = 9;
  a.tx = clubSpot(w, a.x < HUT.x);
  if (Math.abs(a.tx - a.x) < 12) a.tx = clubSpot(w, a.x >= HUT.x);
  a.dir = a.tx >= a.x ? 1 : -1;
}

function leave(a) { a.state = 'leave'; a.dir = a.x < WORLD.w / 2 ? -1 : 1; a.rot = 0; }

/** Up into the sky it goes, at whichever plane is nearest (or just up). */
function throwDrink(w, a) {
  const { cfg, rng } = w;
  const hx = a.x, hy = G - 13;
  let best = null, bd = 170;
  for (const p of w.planes) {
    if (p.state !== 'air') continue;
    const d = M.hypot(wrapDx(hx, p.x), p.y - hy);
    if (d < bd && p.y < G - 15) { bd = d; best = p; }
  }
  const sp = cfg.drinkSpeed * rng.range(0.9, 1.1);
  let vx, vy;
  if (best) {
    // lead the plane a little, and allow for the drop
    const T = bd / sp;
    const tx = hx + wrapDx(hx, best.x) + best.vx * T, ty = best.y + best.vy * T - 0.5 * cfg.gravity * T * T;
    const d = M.hypot(tx - hx, ty - hy) || 1;
    vx = (tx - hx) / d * sp; vy = (ty - hy) / d * sp;
    a.dir = vx >= 0 ? 1 : -1;
  } else {
    const ang = -Math.PI / 2 + a.dir * rng.range(0.2, 0.6);
    vx = M.cos(ang) * sp; vy = M.sin(ang) * sp;
  }
  w.drinks = w.drinks || [];
  w.drinks.push({ x: hx + a.dir * 2, y: hy, vx, vy, kind: a.drink, rot: 0, spin: rng.range(-12, 12), life: 6 });
  w.events.push({ type: 'drinkThrow', x: a.x, id: a.id, drink: a.drink });
}

/** Drinks in the air. `damage(p, by, amount)` hurts a plane through the world's own rules. */
export function stepDrinks(w, dt, damage) {
  const { cfg } = w;
  if (!w.drinks || !w.drinks.length) return;
  for (const d of w.drinks) {
    d.vy += cfg.gravity * dt; d.life -= dt;
    d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.spin * dt;
    if (cfg.wrap) d.x = ((d.x % WORLD.w) + WORLD.w) % WORLD.w;
    const q = w.planes.find((o) => o.state === 'air' && M.hypot(wrapDx(d.x, o.x), o.y - d.y) < PLANE_RADIUS + 1);
    if (q) {
      d.gone = true;
      w.events.push({ type: 'drinkHit', id: q.id, x: d.x, y: d.y, drink: d.kind });
      damage(q, -1, cfg.drinkDamage);
      continue;
    }
    if (d.y >= G - 0.5 && d.vy > 0) { d.gone = true; w.events.push({ type: 'drinkSmash', x: d.x, y: G - 1, drink: d.kind }); }
  }
  w.drinks = w.drinks.filter((d) => !d.gone && d.life > 0 && d.y > -80);
}

// ---- Sancho ----

/**
 * Sancho's tune: [semitones above A3 (null for a rest), seconds to the next note]. Up and
 * down a Spanish-sounding scale (A, B flat, C sharp, D, E, F, G), with a flourish at the end.
 */
export const SANCHO_TUNE = [
  [7, 0.2], [8, 0.2], [11, 0.2], [12, 0.4], [11, 0.2], [8, 0.2], [7, 0.55], [null, 0.15],
  [7, 0.2], [8, 0.2], [11, 0.2], [14, 0.4], [12, 0.2], [11, 0.2], [12, 0.18], [11, 0.18], [8, 0.18], [7, 0.8],
];
export const SANCHO_PLAY = 0.9 + SANCHO_TUNE.reduce((t, [, len]) => t + len, 0) + 1;

function sancho(w, a, dt) {
  const { rng } = w;
  a.t -= dt;
  a.life -= dt;
  if (a.state === 'out') { a.state = 'shrug'; a.t = 1.8; w.events.push({ type: 'sanchoShrug', x: a.x, id: a.id }); return; }
  if (a.state === 'ko') { if (a.t <= 0) leave(a); return; }
  const strutting = a.state === 'enter' || a.state === 'strut' || a.state === 'leave';
  if (strutting) {
    walk(a, dt, 0.9);
    // the guitar, on every other stride
    a.strumT -= dt;
    if (a.strumT <= 0) { a.strumT = 1.1; a.chord = (a.chord + 1) % 4; w.events.push({ type: 'strum', x: a.x, chord: a.chord, id: a.id }); }
  }
  if (a.state === 'enter') {
    if ((a.tx - a.x) * a.dir <= 0) { a.state = 'strut'; a.t = rng.range(3, 6); a.tx = spot(w); a.dir = a.tx >= a.x ? 1 : -1; }
  } else if (a.state === 'strut') {
    if ((a.tx - a.x) * a.dir <= 0 || Math.abs(a.x - HUT.x) < HUT.w / 2 + 4) { a.tx = spot(w); a.dir = a.tx >= a.x ? 1 : -1; }
    if (a.t <= 0) {
      if (a.life <= 0) { leave(a); return; }
      const r = rng();
      if (r < 0.25) { a.state = 'shrug'; a.t = 1.8; w.events.push({ type: 'sanchoShrug', x: a.x, id: a.id }); }
      else if (r < 0.45) { a.state = 'offer'; a.t = 2.2; w.events.push({ type: 'sanchoOffer', x: a.x, id: a.id }); }
      else if (r < 0.7) { a.state = 'ask'; a.t = 2.4; w.events.push({ type: 'sanchoAsk', x: a.x, id: a.id }); }
      else { a.state = 'play'; a.t = SANCHO_PLAY; a.note = 0; a.noteT = 0.9; }
    }
  } else if (a.state === 'play') {
    // guitar round to the front, a little tune, and back over his shoulder
    a.noteT -= dt;
    if (a.noteT <= 0 && a.note < SANCHO_TUNE.length) {
      const [n, len] = SANCHO_TUNE[a.note];
      a.noteT = len;
      if (n != null) w.events.push({ type: 'pluck', x: a.x, id: a.id, note: n, len });
      a.note++;
    }
    if (a.t <= 0) { a.state = 'strut'; a.t = rng.range(3, 6); }
  } else if (a.state === 'shrug' || a.state === 'offer' || a.state === 'ask') {
    if (a.t <= 0) { a.state = 'strut'; a.t = rng.range(3, 6); }
  }
}

/** Plane `id` is Sancho now: on goes the banner. */
export function becomeSancho(w, id, x, y) {
  const p = w.planes[id];
  if (!p || (p.state !== 'air' && p.state !== 'ground')) return;
  p.sanchoT = w.cfg.sanchoTime;
  w.events.push({ type: 'sanchoOn', id, x: x ?? p.x, y: y ?? p.y });
}

/**
 * The banner's rules, once the planes have done whatever they did this tick. `before` holds
 * each plane's score from the start of the tick; `score(w, id, pts)` scores.
 */
export function stepSanchoPlanes(w, dt, before, score) {
  const { cfg } = w;
  for (const p of w.planes) {
    if (!(p.sanchoT > 0)) continue;
    const others = w.planes.filter((q) => q.id !== p.id);
    if (p.state === 'falling' || p.state === 'dead') {
      // down with the banner: the other player gets a point (unless they already have one
      // for it), and if they shot you down, the banner's theirs
      p.sanchoT = 0;
      w.events.push({ type: 'sanchoDrop', id: p.id, x: p.x, y: p.y, vx: p.vx || 0, vy: p.vy || 0, facing: p.spawn.facing });
      if (others.length === 1 && others[0].score <= before[others[0].id]) score(w, others[0].id, 1);
      const k = w.planes[p.lastHitBy];
      if (k && k.id !== p.id && w.t - p.lastHitT < 0.5 && (k.state === 'air' || k.state === 'ground')) becomeSancho(w, k.id);
      continue;
    }
    p.sanchoT -= dt;
    if (p.sanchoT <= 0) {
      // you kept it till it fell off
      p.sanchoT = 0;
      w.events.push({ type: 'sanchoDone', id: p.id, x: p.x, y: p.y, vx: p.vx || 0, vy: p.vy || 0, facing: p.spawn.facing, points: cfg.sanchoPoints });
      score(w, p.id, cfg.sanchoPoints);
    }
  }
}

/**
 * A character that would have splatted (shot, run into, flung too hard, burnt): people aren't
 * splatted. JLP beams out; Sancho, shot by a plane, becomes its pilot; anyone else is
 * knocked out cold for a bit, then leaves. Returns true if it took care of it.
 */
export function knock(w, a, by = -1) {
  const k = FOLK_KINDS[a.kind];
  if (!k || !k.person) return false;
  a.hp = 1; a.hop = 0; a.vx = a.vy = 0;
  if (a.kind === 'jayel') { beamOut(w, a); return true; }
  if (a.kind === 'sancho' && by >= 0 && w.planes[by]) {
    a.state = 'dead'; a.gone = true;
    w.events.push({ type: 'sanchoShot', x: a.x, y: a.y - 8, by, id: a.id });
    becomeSancho(w, by);
    return true;
  }
  a.state = 'ko'; a.t = 4; a.y = WORLD.groundY; a.rot = 0;
  w.events.push({ type: 'knockedOut', kind: a.kind, x: a.x, y: a.y - 6, id: a.id });
  return true;
}

/** A click on a character in Auto Pilot mode. Returns true if it did something. */
export function pokeFolk(w, a) {
  if (a.kind === 'sausage' && SCARED.has(a.state)) {
    a.state = 'curl'; a.t = 0.28; a.dir = w.rng() < 0.5 ? 1 : -1;
    w.events.push({ type: 'sausageEek', x: a.x, id: a.id });
    return true;
  }
  if (a.kind === 'jayel' && (a.state === 'look' || a.state === 'scan')) { a.state = 'shake'; a.t = 1.6; w.events.push({ type: 'jayShake', x: a.x, id: a.id }); return true; }
  if (a.kind === 'geordie' && (a.state === 'dance' || a.state === 'drink')) { a.drinks = a.anger; a.state = 'rage'; a.t = 1; w.events.push({ type: 'geordieRage', x: a.x, id: a.id }); return true; }
  if (a.kind === 'sancho' && a.state === 'strut') { a.state = 'ask'; a.t = 2.4; w.events.push({ type: 'sanchoAsk', x: a.x, id: a.id }); return true; }
  return false;
}

/** Tunnels fade, like holes. */
export function stepTunnels(w, dt) {
  if (!w.tunnels) return;
  for (const t of w.tunnels) t.t -= dt;
  w.tunnels = w.tunnels.filter((t) => t.t > 0);
}
