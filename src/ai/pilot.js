// The computer pilot. It flies with the same controls a person has
// ({ turn, throttle, fire }), so it obeys the same physics and can stall too.
// Each think it simulates a few control choices ahead and avoids any that crash.

import { WORLD } from '../config.js';
import { stepPlane, clonePlane, angleDiff, pitchOf, DEG, HUT, useWidth } from '../sim/plane.js';

const LEVELS = [
  { react: 0.22, aimErr: 10 * DEG, cone: 8 * DEG, lookahead: 0.9, strainUse: 0.45, fireChance: 0.5 },
  { react: 0.12, aimErr: 5 * DEG, cone: 10 * DEG, lookahead: 1.2, strainUse: 0.65, fireChance: 0.8 },
  { react: 0.05, aimErr: 2 * DEG, cone: 12 * DEG, lookahead: 1.5, strainUse: 0.8, fireChance: 1 },
];

export function makePilot(id, rng) {
  return { id, rng, nextThink: 0, out: { turn: 0, throttle: 1, fire: false }, err: 0 };
}

/** Shortest wrapped x distance from a to b. */
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

/** Seconds until crashing if we steer for heading `goal`, or Infinity. */
function timeToCrash(p, goal, cfg, horizon) {
  const q = clonePlane(p);
  const ev = [];
  const dt = 1 / 30;
  let restarted = false;
  for (let t = 0; t < horizon; t += dt) {
    // engine out: nose down until it catches, then pull out level
    let g = goal;
    if (!q.engine) { g = -Math.PI / 2; restarted = true; }
    else if (restarted) g = Math.cos(q.a) >= 0 ? 0 : Math.PI;
    stepPlane(q, { turn: steer(q, g, cfg), throttle: 1, fire: false }, cfg, dt, ev);
    if (q.state === 'dead') return t;
    if (q.state === 'ground') return Infinity; // landed safely
    if (p.engine && !q.engine && q.y > WORLD.groundY - 70) return t; // stalling this low is as bad
  }
  // still very low and sinking at the end counts as risky
  if (q.y > WORLD.groundY - 14 && q.vy > 10) return horizon;
  return Infinity;
}

/** Turn input that rotates plane q towards heading `goal`. */
function steer(q, goal, cfg) {
  const d = angleDiff(q.a, goal);
  const steps = Math.round(cfg.rotationSteps);
  const tol = steps > 0 ? Math.PI / steps : 2 * DEG;
  return Math.abs(d) < tol ? 0 : Math.sign(d);
}

function pickTarget(w, me) {
  let best = null, bd = Infinity;
  for (const q of w.planes) {
    if (q.id === me.id || q.state !== 'air') continue;
    const d = Math.hypot(wrapDx(me.x, q.x), q.y - me.y);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

/** Decide this tick's controls for plane `me`. */
export function think(pilot, w) {
  useWidth(w.cfg.width);
  const me = w.planes[pilot.id];
  const cfg = w.cfg;
  const L = LEVELS[Math.max(0, Math.min(2, cfg.aiLevel | 0))];
  if (w.t < pilot.nextThink) return pilot.out;
  pilot.nextThink = w.t + L.react * (0.6 + pilot.rng() * 0.8);
  const out = { turn: 0, throttle: 1, fire: false };
  pilot.out = out;
  if (me.state === 'dead' || me.state === 'falling') return out;

  const pitch = pitchOf(me.a);
  const sp = Math.hypot(me.vx, me.vy);
  const facingRight = Math.cos(me.a) >= 0;
  // on the runway: roll, then lift the nose and climb out away from the hut
  if (me.state === 'ground') {
    const towardHut = Math.sign(HUT.x - me.x) === me.facing && Math.abs(HUT.x - me.x) < 70;
    out.turn = sp > cfg.stallSpeed * 0.9 || towardHut ? me.facing : 0;
    // a goat or cow on the runway ahead: wait a few seconds for it to move, unless we're
    // already fast enough to hop it
    const goat = (w.animals || []).some((g) => (g.kind === 'goat' || g.kind === 'cow' || g.kind === 'jayel' || g.kind === 'geordie' || g.kind === 'sancho') && g.state !== 'dead' && g.state !== 'flung' && g.y > WORLD.groundY - 12 && (g.x - me.x) * me.facing > 0 && Math.abs(g.x - me.x) < 70);
    if (!goat) pilot.goatWait = 0;
    else if (!pilot.goatWait) pilot.goatWait = w.t;
    if (goat && sp < cfg.stallSpeed * 0.6 && w.t - pilot.goatWait < 5) out.throttle = 0;
    return out;
  }

  let goal;
  const target = pickTarget(w, me);
  if (!me.engine) {
    // engine out: nose straight down, it restarts, then pull out
    goal = -Math.PI / 2;
  } else if (me.y > WORLD.groundY - 45 || (target == null)) {
    goal = facingRight ? 30 * DEG : Math.PI - 30 * DEG; // climb to work height
    if (me.y < 60) goal = facingRight ? 0 : Math.PI;
  } else {
    // lead the target: aim where our bullet will meet it
    const dx = wrapDx(me.x, target.x), dy = target.y - me.y;
    const dist = Math.hypot(dx, dy);
    const tHit = dist / cfg.bulletSpeed;
    const lx = dx + target.vx * tHit, ly = dy + target.vy * tHit;
    if (pilot.rng() < 0.05) pilot.err = (pilot.rng() * 2 - 1) * L.aimErr;
    goal = Math.atan2(-ly, lx) + pilot.err;
    const off = Math.abs(angleDiff(me.a, goal));
    if (off < L.cone && dist < cfg.bulletSpeed * cfg.bulletLife * 0.9 && pilot.rng() < L.fireChance) out.fire = true;
    // don't drift into a long climb that kills the engine
    if (me.strain > cfg.climbLimit * L.strainUse && pitchOf(goal) > cfg.climbAngle - 5) {
      goal = facingRight ? 10 * DEG : Math.PI - 10 * DEG;
    }
    // if it is on our tail, break hard
    const theirDx = wrapDx(target.x, me.x), theirDy = me.y - target.y;
    const theirAim = Math.abs(angleDiff(target.a, Math.atan2(-theirDy, theirDx)));
    if (theirAim < 15 * DEG && Math.hypot(theirDx, theirDy) < 70 && off > 60 * DEG) {
      goal = me.a + (pilot.rng() < 0.5 ? 1 : -1) * Math.PI / 2;
    }
  }

  // dodge planes and balloons we're about to fly into
  if (me.engine) {
    const obstacles = [
      ...w.planes.filter((q) => q.id !== me.id && (q.state === 'air' || q.state === 'falling')),
      ...w.balloons.map((b) => ({ x: b.x, y: b.y - 4, vx: 0, vy: -cfg.balloonSpeed })),
    ];
    // keep well clear of the eagle
    for (const e of w.eagles || []) {
      if (e.state === 'dead') continue;
      const dx = wrapDx(me.x, e.x), dy = e.y - me.y;
      if (Math.hypot(dx, dy) < cfg.eagleSense + 30) goal = Math.atan2(dy, -dx);
    }
    for (const o of obstacles) {
      let hit = false;
      for (let t = 0.1; t <= 0.7 && !hit; t += 0.1) {
        const dx = wrapDx(me.x + me.vx * t, o.x + o.vx * t), dy = (o.y + o.vy * t) - (me.y + me.vy * t);
        if (Math.hypot(dx, dy) < 15) hit = true;
      }
      if (hit) {
        const ar = Math.atan2(-(o.y - me.y), wrapDx(me.x, o.x));
        goal = me.a - Math.sign(angleDiff(me.a, ar) || 1) * Math.PI / 2;
        out.fire = out.fire && o.vx !== 0;
        break;
      }
    }
  }

  // keep away from the very top when there's no ceiling, we lose sight of the fight
  if (me.engine && me.y < 15 && pitch > 0) goal = facingRight ? -15 * DEG : Math.PI + 15 * DEG;

  // safety: try our wish first, then escape headings; keep the one that survives longest
  const level = facingRight ? 0 : Math.PI;
  const climb = facingRight ? 35 * DEG : Math.PI - 35 * DEG;
  const options = [goal, climb, level, me.a, Math.PI / 2, -Math.PI / 2];
  let best = goal, bestT = -1;
  for (const g of options) {
    const tt = timeToCrash(me, g, cfg, L.lookahead);
    if (tt === Infinity) { best = g; bestT = Infinity; break; }
    if (tt > bestT) { bestT = tt; best = g; }
  }
  out.turn = steer(me, best, cfg);
  return out;
}
