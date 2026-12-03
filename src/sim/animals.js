// Ground animals (2026 Special Edition): goats, barn chickens and their chicks, and the cow.
// Goats and the cow wander in from the edges of the field, graze on the runways and wander
// off again. Chickens come out of the hangar, peck about and go back in. Any of them can be
// shot, run into, hooked and flung, or burnt to soot. Part of the deterministic simulation:
// every random choice comes from the world's rng.

import { WORLD } from '../config.js';
import { HUT } from './plane.js';

/** Where goats and cows like to graze: the two runways, either side of the hangar. */
export const RUNWAYS = [[16, 124], [196, 304]];

/**
 * Per kind: hit radius, height of its middle above its feet, whether a plane that runs
 * into it explodes, and the points for shooting it.
 */
export const KINDS = {
  goat: { r: 4.5, cy: 4.5, deadly: true, points: 1 },
  cow: { r: 8, cy: 8, deadly: true, points: 1 },
  chicken: { r: 2.6, cy: 2.6, deadly: false, points: 0 },
  chick: { r: 1.5, cy: 1.4, deadly: false, points: 0 },
};

const G = WORLD.groundY;
const alive = (a) => a.state !== 'dead' && a.state !== 'burnt';

/** The middle of an animal, for hits. */
export const centre = (a) => [a.x, a.y - KINDS[a.kind].cy - (a.hop || 0)];

/** The live animal whose middle is within r (+ its own radius) of (x, y), if any. */
export function animalAt(w, x, y, r, test = () => true) {
  return w.animals.find((a) => {
    if (!alive(a) || !test(a)) return false;
    const [ax, ay] = centre(a);
    return Math.hypot(ax - x, ay - y) < r + KINDS[a.kind].r;
  });
}

function add(w, a) {
  const out = { id: w.nextAnimalId++, y: G, vx: 0, vy: 0, t: 0, phase: w.rng() * 6, hop: 0, rot: 0, hp: 1, say: 0, ...a };
  w.animals.push(out);
  return out;
}

const count = (w, kind) => w.animals.filter((a) => a.kind === kind && a.state !== 'dead').length;

function fromEdge(w, kind, speed, extra = {}) {
  const { rng } = w;
  const left = rng() < 0.5;
  const [a, b] = RUNWAYS[left ? 0 : 1];
  return add(w, { kind, x: left ? -10 : WORLD.w + 10, dir: left ? 1 : -1, state: 'in', tx: rng.range(a + 8, b - 8), speed: speed * rng.range(0.8, 1.2), ...extra });
}

function spawn(w, dt) {
  const { cfg, rng } = w;
  const timer = (key, every, fn) => {
    w.spawnT[key] = (w.spawnT[key] ?? rng.range(2, every[1] * 0.5)) - dt;
    if (w.spawnT[key] <= 0) { w.spawnT[key] = rng.range(every[0], every[1]); fn(); }
  };
  if (cfg.goats) timer('goat', cfg.goatEvery, () => { if (count(w, 'goat') < cfg.maxGoats) fromEdge(w, 'goat', cfg.goatSpeed); });
  if (cfg.cows) timer('cow', cfg.cowEvery, () => { if (count(w, 'cow') < 1) fromEdge(w, 'cow', cfg.cowSpeed, { hp: cfg.cowHp }); });
  if (cfg.chickens) timer('chicken', cfg.chickenEvery, () => {
    if (count(w, 'chicken') >= cfg.maxChickens) return;
    const hen = add(w, { kind: 'chicken', x: HUT.x + rng.range(-3, 3), dir: rng() < 0.5 ? 1 : -1, state: 'peck', t: 0.6, life: rng.range(20, 40), speed: 6 });
    w.events.push({ type: 'cluck', x: hen.x });
    if (rng() < cfg.chickSpawn) {
      add(w, { kind: 'chick', x: hen.x - hen.dir * 3, dir: hen.dir, state: 'follow', mother: hen.id, speed: 9 });
      w.events.push({ type: 'tweet', x: hen.x });
    }
  });
}

/** A plane sitting still on the ground just ahead of an animal stops it. */
function blocked(w, a, reach = 16) {
  for (const p of w.planes) {
    if (p.state !== 'ground' || Math.abs(p.vx) > 3) continue;
    const dx = p.x - a.x;
    if (dx * a.dir > 0 && Math.abs(dx) < reach) return true;
  }
  return false;
}

function walk(a, dt, scale = 1, hop = 0) {
  a.x += a.dir * a.speed * scale * dt;
  a.phase += dt * 13 * Math.max(0.4, scale);
  a.hop = hop ? Math.abs(Math.sin(a.phase)) * hop : 0;
}

const say = (w, a, type, rate, dt) => { if (w.rng() < dt * rate) w.events.push({ type, x: a.x, id: a.id }); };

/** Something scary near a chicken: a plane, a goat or cow, a flying animal, the eagle. */
function threat(w, a) {
  for (const p of w.planes) {
    if (p.state === 'dead') continue;
    if (p.state === 'ground' && Math.abs(p.vx) < 3) continue;
    if (Math.hypot(p.x - a.x, p.y - a.y) < 32) return p.x;
  }
  for (const b of w.animals) {
    if (b === a || !alive(b)) continue;
    const near = b.state === 'flung' ? 22 : b.kind === 'goat' ? 9 : b.kind === 'cow' ? 15 : 0;
    if (near && Math.hypot(b.x - a.x, b.y - a.y) < near) return b.x;
  }
  for (const e of w.eagles) if (Math.hypot(e.x - a.x, e.y - a.y) < 60) return e.x;
  return null;
}

function goat(w, a, dt) {
  const { cfg, rng } = w;
  // goats butt chickens out of the way
  a.butt = Math.max(0, (a.butt || 0) - dt);
  if (!a.butt) {
    const hen = w.animals.find((b) => (b.kind === 'chicken' || b.kind === 'chick') && alive(b) && b.state !== 'flung' && b.state !== 'hooked' && Math.abs(b.x - a.x) < 7 && (b.x - a.x) * a.dir >= -1);
    if (hen) {
      a.butt = 2;
      Object.assign(hen, { state: 'flung', vx: a.dir * 28, vy: -24, flungBy: -1, spin: a.dir * 8 });
      w.events.push({ type: 'butt', x: a.x, id: a.id });
      w.events.push({ type: 'squawk', x: hen.x, id: hen.id });
    }
  }
  if (a.state === 'in') {
    a.dir = a.tx >= a.x ? 1 : -1;
    if (blocked(w, a)) { a.state = 'graze'; a.t = rng.range(cfg.goatGraze[0], cfg.goatGraze[1]); a.hop = 0; return; }
    walk(a, dt, 1, 3);
    if ((a.tx - a.x) * a.dir <= 0) {
      a.state = 'graze'; a.t = rng.range(cfg.goatGraze[0], cfg.goatGraze[1]); a.hop = 0;
      w.events.push({ type: 'bleat', x: a.x, id: a.id });
    }
  } else if (a.state === 'graze') {
    a.t -= dt;
    if (a.hop > 0 || a.step > 0) {
      // a little skip to a new patch of grass
      walk(a, dt, 0.5, 3);
      a.step -= dt;
      if (a.step <= 0) { a.step = 0; a.hop = 0; }
    } else if (rng() < dt * 0.35) {
      const [lo, hi] = RUNWAYS[a.x < WORLD.w / 2 ? 0 : 1];
      a.dir = a.x < lo + 10 ? 1 : a.x > hi - 10 ? -1 : rng() < 0.5 ? 1 : -1;
      if (!blocked(w, a)) a.step = rng.range(0.2, 0.6);
    }
    say(w, a, 'bleat', 0.22, dt);
    if (a.t <= 0) {
      a.state = 'out'; a.hop = 0; a.step = 0;
      a.dir = a.x < WORLD.w / 2 ? -1 : 1;
      w.events.push({ type: 'bleat', x: a.x, id: a.id });
    }
  } else if (a.state === 'out') {
    if (blocked(w, a)) a.dir = -a.dir;
    walk(a, dt, 1.15, 3);
  }
}

function cow(w, a, dt) {
  const { rng } = w;
  if (a.state === 'in' || a.state === 'out') {
    if (a.state === 'in') a.dir = a.tx >= a.x ? 1 : -1;
    if (blocked(w, a, 24)) {
      if (a.state === 'out') a.dir = -a.dir;
      else { a.state = 'eat'; a.t = rng.range(3, 6); return; }
    }
    walk(a, dt);
    say(w, a, 'moo', 0.12, dt);
    if (a.state === 'in' && (a.tx - a.x) * a.dir <= 0) { a.state = 'eat'; a.t = rng.range(3, 6); w.events.push({ type: 'moo', x: a.x, id: a.id }); }
  } else if (a.state === 'eat') {
    a.t -= dt;
    if (a.t <= 0) { a.state = 'chew'; a.t = rng.range(3, 5); }
  } else if (a.state === 'chew') {
    // chewing, looking out at you, quite unimpressed
    a.t -= dt;
    a.phase += dt * 6;
    say(w, a, 'moo', 0.08, dt);
    if (a.t <= 0) {
      if (rng() < 0.5) { a.state = 'eat'; a.t = rng.range(2, 5); }
      else { a.state = 'out'; a.dir = a.x < WORLD.w / 2 ? -1 : 1; w.events.push({ type: 'moo', x: a.x, id: a.id }); }
    }
  }
}

function chicken(w, a, dt) {
  const { rng } = w;
  a.life -= dt;
  a.say = Math.max(0, a.say - dt);
  const from = a.state === 'home' ? null : threat(w, a);
  if (from != null) {
    if (a.state !== 'panic' && !a.say) { w.events.push({ type: 'squawk', x: a.x, id: a.id }); a.say = 0.7; }
    a.state = 'panic'; a.t = 1.2; a.dir = a.x >= from ? 1 : -1;
  }
  const flock = () => Math.max(8, Math.min(WORLD.w - 8, HUT.x + rng.range(-75, 75)));
  if (a.state === 'panic') {
    a.t -= dt;
    walk(a, dt, 3, 1.5);
    a.x = Math.max(4, Math.min(WORLD.w - 4, a.x));
    if (a.t <= 0) { a.state = 'walk'; a.tx = flock(); a.hop = 0; }
  } else if (a.state === 'walk' || a.state === 'home') {
    a.dir = a.tx >= a.x ? 1 : -1;
    walk(a, dt, 1);
    if ((a.tx - a.x) * a.dir <= 0) {
      if (a.state === 'home') { a.state = 'dead'; a.gone = true; return; }
      a.state = 'peck'; a.t = rng.range(0.6, 2.5);
    }
    say(w, a, 'cluck', 0.25, dt);
  } else if (a.state === 'peck') {
    a.t -= dt;
    a.phase += dt * 9;
    say(w, a, 'cluck', 0.35, dt);
    if (a.t <= 0) { a.state = 'walk'; a.tx = flock(); }
  }
  if (a.life <= 0 && (a.state === 'walk' || a.state === 'peck')) { a.state = 'home'; a.tx = HUT.x; }
}

function chick(w, a, dt) {
  const mum = w.animals.find((b) => b.id === a.mother && alive(b) && b.state !== 'flung' && b.state !== 'hooked');
  if (!mum) { a.state = 'home'; a.tx = HUT.x; }
  if (a.state === 'home') {
    a.dir = a.tx >= a.x ? 1 : -1;
    walk(a, dt, 1, 0.8);
    if ((a.tx - a.x) * a.dir <= 0) { a.state = 'dead'; a.gone = true; }
  } else {
    const tx = mum.x - mum.dir * 4;
    if (Math.abs(tx - a.x) > 1.5) { a.dir = tx > a.x ? 1 : -1; walk(a, dt, mum.state === 'panic' ? 2 : 1, 0.8); }
    else { a.hop = 0; a.phase += dt * 6; }
  }
  say(w, a, 'tweet', 0.3, dt);
}

const BRAINS = { goat, cow, chicken, chick };

/** Move every animal one tick, and bring new ones on. */
export function stepAnimals(w, dt) {
  const { cfg } = w;
  spawn(w, dt);
  for (const a of w.animals) {
    if (a.state === 'dead' || a.state === 'hooked') continue;
    if (a.state === 'burnt') {
      // soot falls to the ground, then crumbles
      if (a.y < G) { a.vy = (a.vy || 0) + cfg.gravity * dt; a.y = Math.min(G, a.y + a.vy * dt); }
      a.t -= dt;
      if (a.t <= 0) { a.state = 'dead'; a.gone = true; w.events.push({ type: 'crumble', x: a.x, y: a.y, kind: a.kind }); }
      continue;
    }
    if (a.state === 'flung') {
      a.vy += cfg.gravity * dt;
      a.x += a.vx * dt; a.y += a.vy * dt;
      a.rot += (a.spin || 0) * dt;
      if (cfg.wrap) a.x = ((a.x % WORLD.w) + WORLD.w) % WORLD.w;
      if (a.y >= G) {
        const speed = Math.hypot(a.vx, a.vy);
        a.y = G;
        if (speed > cfg.splatSpeed) splat(w, a, a.flungBy, a.vx, true);
        else { a.state = 'dazed'; a.t = 1.5; a.rot = 0; a.vx = a.vy = 0; a.hop = 0; }
      }
      continue;
    }
    if (a.state === 'dazed') {
      a.t -= dt;
      if (a.t <= 0) {
        if (a.kind === 'chicken' || a.kind === 'chick') { a.state = 'home'; a.tx = HUT.x; }
        else { a.state = 'out'; a.dir = a.x < WORLD.w / 2 ? -1 : 1; }
      }
      continue;
    }
    BRAINS[a.kind](w, a, dt);
  }
  w.animals = w.animals.filter((a) => a.state !== 'dead' && (a.state === 'flung' || (a.x > -14 && a.x < WORLD.w + 14)));
}

/** Kill an animal: one 'splat' event, which the renderer and audio turn into a mess. */
export function splat(w, a, by, vx = 0, landed = false) {
  a.state = 'dead';
  const [x, y] = centre(a);
  w.events.push({ type: 'splat', kind: a.kind, x, y: Math.min(y, G - 2), by, vx, dir: a.dir, spray: w.cfg.goatSpray, landed });
}

/** Burn an animal to soot (the eagle's light, or lightning). */
export function burn(w, a) {
  if (!alive(a)) return;
  a.state = 'burnt'; a.t = 2.2; a.hop = 0; a.vx = 0; a.vy = Math.min(0, a.vy || 0);
  w.events.push({ type: 'burn', x: a.x, y: a.y - KINDS[a.kind].cy, kind: a.kind });
}
