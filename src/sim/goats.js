// Goats (2026 Special Edition). They prance in from the edges of the field, graze on
// the runways for a while and wander off again. Part of the deterministic simulation:
// every random choice comes from the world's rng.

import { WORLD } from '../config.js';

export const GOAT_RADIUS = 4.5;
/** Where goats like to graze: the two runways, either side of the hangar. */
export const RUNWAYS = [[16, 124], [196, 304]];

const GOAT_Y = WORLD.groundY - 4.5;

/** The centre of a goat, for hits. */
export const goatCentre = (g) => [g.x, GOAT_Y - g.hop];

function spawnGoat(w) {
  const { rng, cfg } = w;
  const left = rng() < 0.5;
  const [a, b] = RUNWAYS[left ? 0 : 1];
  w.goats.push({
    id: w.nextGoatId++, x: left ? -8 : WORLD.w + 8, dir: left ? 1 : -1,
    state: 'in', tx: rng.range(a + 6, b - 6), t: 0, phase: rng() * 6, hop: 0,
    speed: cfg.goatSpeed * rng.range(0.8, 1.2),
  });
}

/** The live goat whose centre is within r of (x, y), if any. */
export function goatAt(w, x, y, r) {
  return w.goats.find((g) => {
    if (g.state === 'dead') return false;
    const [gx, gy] = goatCentre(g);
    return Math.hypot(gx - x, gy - y) < r;
  });
}

/** A plane sitting still on the ground just ahead of a goat stops it. */
function blocked(w, g) {
  for (const p of w.planes) {
    if (p.state !== 'ground' || Math.abs(p.vx) > 3) continue;
    const dx = p.x - g.x;
    if (dx * g.dir > 0 && Math.abs(dx) < 16) return true;
  }
  return false;
}

function run(g, dt, speedScale) {
  g.x += g.dir * g.speed * speedScale * dt;
  g.phase += dt * 13 * speedScale;
  g.hop = Math.abs(Math.sin(g.phase)) * 3;
}

/** Move every goat one tick, and spawn new ones. Pushes 'bleat' events. */
export function stepGoats(w, dt) {
  const { cfg, rng } = w;
  if (cfg.goats) {
    w.nextGoat -= dt;
    if (w.nextGoat <= 0) {
      w.nextGoat = rng.range(cfg.goatEvery[0], cfg.goatEvery[1]);
      if (w.goats.filter((g) => g.state !== 'dead').length < cfg.maxGoats) spawnGoat(w);
    }
  }
  for (const g of w.goats) {
    if (g.state === 'in') {
      g.dir = g.tx >= g.x ? 1 : -1;
      if (blocked(w, g)) { g.state = 'graze'; g.t = rng.range(cfg.goatGraze[0], cfg.goatGraze[1]); g.hop = 0; continue; }
      run(g, dt, 1);
      if ((g.tx - g.x) * g.dir <= 0) {
        g.state = 'graze'; g.t = rng.range(cfg.goatGraze[0], cfg.goatGraze[1]); g.hop = 0;
        w.events.push({ type: 'bleat', x: g.x, id: g.id });
      }
    } else if (g.state === 'graze') {
      g.t -= dt;
      if (g.hop > 0 || g.step > 0) {
        // a little skip to a new patch of grass
        run(g, dt, 0.5);
        g.step -= dt;
        if (g.step <= 0) { g.step = 0; g.hop = 0; }
      } else if (rng() < dt * 0.35) {
        const [a, b] = RUNWAYS[g.x < WORLD.w / 2 ? 0 : 1];
        g.dir = g.x < a + 10 ? 1 : g.x > b - 10 ? -1 : rng() < 0.5 ? 1 : -1;
        if (!blocked(w, g)) g.step = rng.range(0.2, 0.6);
      }
      if (rng() < dt * 0.22) w.events.push({ type: 'bleat', x: g.x, id: g.id });
      if (g.t <= 0) {
        g.state = 'out'; g.hop = 0; g.step = 0;
        g.dir = g.x < WORLD.w / 2 ? -1 : 1;
        w.events.push({ type: 'bleat', x: g.x, id: g.id });
      }
    } else if (g.state === 'out') {
      if (blocked(w, g)) g.dir = -g.dir;
      run(g, dt, 1.15);
    }
  }
  w.goats = w.goats.filter((g) => g.state !== 'dead' && g.x > -12 && g.x < WORLD.w + 12);
}

/** Kill a goat: one 'goatSplat' event, which the renderer and audio turn into a mess. */
export function splat(w, g, by, vx = 0) {
  g.state = 'dead';
  const [x, y] = goatCentre(g);
  w.events.push({ type: 'goatSplat', x, y, by, vx, dir: g.dir, spray: w.cfg.goatSpray });
}
