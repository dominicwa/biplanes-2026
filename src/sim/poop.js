// Near misses (Animal Mayhem). A plane that skims past a land animal without hitting
// it scares the poop out of it. The size of the poop is the size of the animal times how
// narrow the miss was: a chick that a plane missed by a mile leaves nothing, a huge chicken
// that a wheel nearly clipped leaves a monument. Big ones stay longer. In the snow they get
// a white cap (the renderer adds the steam). Not every near miss does it: see poopChance.

import { WORLD } from '../config.js';
import { PLANE_RADIUS } from './plane.js';
import { KINDS, size, centre } from './animals.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
// only animals going about their business: not on a hook, in the air or on a plane
const SCAREABLE = new Set(['in', 'out', 'graze', 'eat', 'chew', 'walk', 'peck', 'follow', 'feed', 'home', 'panic', 'dazed', 'snack', 'dance', 'shock', 'drain', 'flee']);

/**
 * How narrow a miss was, from 0 (just outside `margin`) to 1 (a hair's breadth).
 * `gap` is the closest the plane's edge came to the animal's edge.
 */
export function narrowness(gap, margin) {
  if (!(margin > 0) || gap >= margin) return 0;
  return 1 - Math.max(0, gap) / margin;
}

/**
 * The size of the poop: the animal's size (its body radius, grown if it's been fed) times
 * the narrowness of the miss. A full-size cow missed by a whisker gives 8; a chick, 1.5.
 */
export function poopSize(a, gap, margin) {
  return KINDS[a.kind].r * size(a) * narrowness(gap, margin);
}

/** The gap between a plane and an animal: 0 or less means they've hit. */
const gapTo = (p, a) => {
  const [ax, ay] = centre(a);
  let dx = Math.abs(p.x - ax); dx = Math.min(dx, WORLD.w - dx);
  return M.hypot(dx, p.y - ay) - (PLANE_RADIUS - 1) - KINDS[a.kind].r * size(a);
};

export function stepPoops(w, dt) {
  const { cfg } = w;
  w.poops ||= [];
  if (cfg.poop) {
    for (const a of w.animals) {
      if (!SCAREABLE.has(a.state) || KINDS[a.kind].folk) { a.miss = null; continue; }
      a.poopCool = Math.max(0, (a.poopCool || 0) - dt);
      let gap = Infinity;
      for (const p of w.planes) if (p.state === 'air') gap = Math.min(gap, gapTo(p, a));
      if (gap < cfg.poopMargin) {
        // a plane is close: remember the closest it gets on this pass
        a.miss = Math.min(a.miss ?? Infinity, gap);
      } else if (a.miss != null) {
        // it's gone by, and missed: out it comes
        const amt = poopSize(a, a.miss, cfg.poopMargin);
        a.miss = null;
        if (amt >= cfg.poopMin && !a.poopCool && w.rng() < cfg.poopChance) {
          a.poopCool = 1.5;
          const x = Math.max(2, Math.min(WORLD.w - 2, a.x - (a.dir || 1) * KINDS[a.kind].r * size(a) * 0.7));
          w.poops.push({ id: w.nextAnimalId++, x, amt, t: cfg.poopLife + amt * cfg.poopLifePerSize, snow: 0 });
          w.events.push({ type: 'poop', x, y: G - 1, amt, big: KINDS[a.kind].r * size(a), kind: a.kind, id: a.id });
        }
      }
    }
  }
  const snowing = w.weather ? w.weather.snow : 0;
  for (const pp of w.poops) {
    pp.t -= dt;
    // a cap of snow builds up while it snows, and melts when it stops
    pp.snow = snowing > 0.3 ? Math.min(1, pp.snow + dt * 0.1 * snowing) : Math.max(0, pp.snow - dt * 0.04);
  }
  w.poops = w.poops.filter((pp) => pp.t > 0);
  if (w.poops.length > 24) w.poops.splice(0, w.poops.length - 24);
}
