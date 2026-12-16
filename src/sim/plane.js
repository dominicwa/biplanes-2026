// The flight model. A plane is plain data; stepPlane moves it one tick.
// Coordinates: x right, y down. Heading `a` in radians: 0 = right, π/2 = up.

import { WORLD } from '../config.js';
import * as M from './dmath.js';

export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;
export const PLANE_RADIUS = 5;
export const WHEEL_DROP = 3; // centre of the plane sits this far above the ground when rolling

export const HUT = { x: WORLD.w / 2, w: 26, h: 18 };

/** Make WORLD the width of a match (its cfg.width): every step and draw of a world starts here,
 *  so a world of another width (online, or after the window changed) is never stepped wrong. */
export function useWidth(width) {
  const W = width > 0 ? width : 320;
  if (WORLD.w !== W) { WORLD.w = W; HUT.x = W / 2; }
}

export const wrapAngle = (a) => ((a % TAU) + TAU) % TAU;
/** Signed shortest difference b - a, in (-π, π]. */
export const angleDiff = (a, b) => {
  let d = wrapAngle(b - a);
  return d > Math.PI ? d - TAU : d;
};
/** Nose-up angle in degrees, -90..90, whichever way the plane faces. */
export const pitchOf = (a) => M.asin(Math.max(-1, Math.min(1, M.sin(a)))) / DEG;

export function makePlane(id, spawn) {
  const p = {
    id, x: 0, y: 0, vx: 0, vy: 0, a: 0,
    state: 'dead', facing: 1, throttle: 0, engine: true,
    strain: 0, restartT: 0, turnAcc: 0, lastTurn: 0,
    hp: 1, cooldown: 0, respawnT: 0, spin: 0, lastHitBy: -1, lastHitT: 0,
    spawn, score: 0,
  };
  return p;
}

export function placeOnRunway(p, cfg) {
  const { x, facing } = p.spawn;
  Object.assign(p, {
    x, y: WORLD.groundY - WHEEL_DROP, vx: 0, vy: 0, a: facing > 0 ? 0 : Math.PI,
    state: 'ground', facing, throttle: 0, engine: true, strain: 0, restartT: 0,
    turnAcc: 0, lastTurn: 0, hp: cfg.planeHp, cooldown: 0, spin: 0, lastHitBy: -1, burning: false,
  });
}

export function inHut(x, y, pad = 0) {
  return Math.abs(x - HUT.x) < HUT.w / 2 + pad && y > WORLD.groundY - HUT.h - pad;
}

function turn(p, t, cfg, dt, rateDeg) {
  const steps = Math.round(cfg.rotationSteps);
  const rate = rateDeg * DEG;
  if (steps > 0) {
    const step = TAU / steps;
    if (Math.abs(t) < 0.2) { p.turnAcc = 0; p.lastTurn = 0; }
    else {
      const s = Math.sign(t);
      if (p.lastTurn !== s) { p.a += s * step; p.turnAcc = 0; p.lastTurn = s; }
      else {
        p.turnAcc += Math.abs(t) * rate * dt;
        while (p.turnAcc >= step) { p.a += s * step; p.turnAcc -= step; }
      }
    }
    p.a = wrapAngle(Math.round(p.a / step) * step);
  } else {
    p.a = wrapAngle(p.a + t * rate * dt);
  }
}

/**
 * Advance one plane by dt. `inp` = { turn: -1..1 (+ = anticlockwise), throttle: 0..1, fire }.
 * Pushes events ({ type, ... }) to `ev`. Returns nothing; the plane is mutated.
 */
export function stepPlane(p, inp, cfg, dt, ev) {
  if (p.state === 'dead') return;
  const g = WORLD.groundY;

  if (p.state === 'falling') {
    p.vy += cfg.gravity * dt;
    const sp = M.hypot(p.vx, p.vy);
    p.vx -= p.vx * cfg.drag * sp * dt;
    p.vy -= p.vy * cfg.drag * sp * dt;
    p.a = wrapAngle(p.a + p.spin * dt);
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (cfg.wrap) p.x = ((p.x % WORLD.w) + WORLD.w) % WORLD.w;
    if (p.y >= g - 2 || inHut(p.x, p.y)) crash(p, 'shot', ev);
    return;
  }

  p.throttle = Math.max(0, Math.min(1, inp.throttle));

  if (p.state === 'ground') {
    p.engine = true; p.strain = 0;
    turn(p, inp.turn, cfg, dt, cfg.turnRate);
    // keep the nose between level and the take-off pitch, on the side we face
    const f = p.facing;
    let rel = f > 0 ? angleDiff(0, p.a) : angleDiff(p.a, Math.PI);
    rel = Math.max(0, Math.min(cfg.takeoffPitch * DEG, rel));
    p.a = wrapAngle(f > 0 ? rel : Math.PI - rel);
    let v = p.vx * f;
    v += cfg.thrust * (p.thrustK || 1) * (p.podK || 1) * p.throttle * dt - cfg.drag * v * v * dt;
    v = Math.max(0, v - cfg.groundFriction * dt);
    p.vx = v * f; p.vy = 0;
    p.x += p.vx * dt;
    if (cfg.wrap) p.x = ((p.x % WORLD.w) + WORLD.w) % WORLD.w;
    if (inHut(p.x, p.y, 3)) return crash(p, 'hut', ev);
    if (rel > 0.01 && v >= cfg.stallSpeed) {
      p.state = 'air';
      p.vx = M.cos(p.a) * v; p.vy = -M.sin(p.a) * v;
      ev.push({ type: 'takeoff', id: p.id });
    }
    return;
  }

  // in the air
  let sp = M.hypot(p.vx, p.vy);
  const flying = p.engine && sp > cfg.stallSpeed;
  turn(p, inp.turn, cfg, dt, (flying ? cfg.turnRate : cfg.stallTurnRate) * (p.turnK || 1));
  const hx = M.cos(p.a), hy = -M.sin(p.a);

  if (p.engine) { p.vx += hx * cfg.thrust * (p.thrustK || 1) * (p.podK || 1) * p.throttle * dt; p.vy += hy * cfg.thrust * (p.thrustK || 1) * (p.podK || 1) * p.throttle * dt; }
  // gravity: the part along the nose always acts (climbs slow you, dives speed you up);
  // the part across the wings is held up by lift while the wings have grip
  const span = Math.max(1, cfg.fullGripSpeed - cfg.stallSpeed);
  const grip = Math.max(0, Math.min(1, (sp - cfg.stallSpeed) / span));
  const gAlong = cfg.gravity * hy;
  const gx = gAlong * hx, gy = gAlong * hy;
  // lift needs the air flowing along the wings: it fades as the nose points away from
  // the direction of travel, so a stalled plane falls rather than floating nose-high
  const align = sp > 0 ? (p.vx * hx + p.vy * hy) / sp : 0;
  const lift = grip * (align > 0 ? align * align : 0);
  p.vx += (gx + (0 - gx) * (1 - lift)) * dt;
  p.vy += (gy + (cfg.gravity - gy) * (1 - lift)) * dt;
  sp = M.hypot(p.vx, p.vy);
  p.vx -= p.vx * cfg.drag * sp * dt;
  p.vy -= p.vy * cfg.drag * sp * dt;
  sp = M.hypot(p.vx, p.vy);

  // wings: swing the velocity towards the nose, keeping its size
  const along = p.vx * hx + p.vy * hy;
  if (grip > 0 && along > 0 && sp > 0) {
    const k = 1 - M.exp(-cfg.grip * grip * Math.min(1, 0.2 + along / sp) * dt);
    let nx = p.vx + (hx * sp - p.vx) * k, ny = p.vy + (hy * sp - p.vy) * k;
    const n = M.hypot(nx, ny) || 1;
    p.vx = nx / n * sp; p.vy = ny / n * sp;
  }

  // engine: steep climbs strain it until it cuts; a steep dive restarts it
  const pitch = pitchOf(p.a);
  if (p.engine) {
    if (pitch > cfg.climbAngle && p.throttle > 0.05) {
      p.strain += dt * (0.5 + 0.5 * (pitch - cfg.climbAngle) / Math.max(1, 90 - cfg.climbAngle));
    } else {
      p.strain = Math.max(0, p.strain - cfg.strainRecover * dt);
    }
    if (p.strain >= cfg.climbLimit || sp < cfg.stallSpeed * 0.75) {
      p.engine = false; p.restartT = 0;
      ev.push({ type: 'engineCut', id: p.id, x: p.x, y: p.y });
    }
  } else {
    p.strain = Math.max(0, p.strain - cfg.strainRecover * dt);
    if (pitch < -cfg.restartAngle && sp > cfg.restartSpeed && !(p.clogT > 0)) {
      p.restartT += dt;
      if (p.restartT >= cfg.restartDelay) {
        p.engine = true; p.strain = 0;
        ev.push({ type: 'engineStart', id: p.id, x: p.x, y: p.y });
      }
    } else p.restartT = 0;
  }

  p.x += p.vx * dt; p.y += p.vy * dt;
  if (cfg.wrap) p.x = ((p.x % WORLD.w) + WORLD.w) % WORLD.w;
  else p.x = Math.max(4, Math.min(WORLD.w - 4, p.x));
  if (cfg.ceiling && p.y < 6) { p.y = 6; if (p.vy < 0) p.vy = 0; }

  if (inHut(p.x, p.y, 2)) return crash(p, 'hut', ev);
  if (p.y >= g - WHEEL_DROP) {
    const facing = hx >= 0 ? 1 : -1;
    const off = Math.abs(facing > 0 ? angleDiff(0, p.a) : angleDiff(Math.PI, p.a)) / DEG;
    // wheels down only: the plane must be the right way up (facing its home direction)
    if (facing === p.spawn.facing && p.vy <= cfg.landMaxVy && off <= cfg.landMaxPitch && p.vx * facing >= 0) {
      p.state = 'ground'; p.facing = facing; p.y = g - WHEEL_DROP; p.vy = 0;
      p.a = facing > 0 ? 0 : Math.PI; p.engine = true; p.strain = 0;
      ev.push({ type: 'land', id: p.id, x: p.x, y: p.y });
    } else crash(p, 'ground', ev);
  }
}

export function crash(p, cause, ev) {
  p.state = 'dead';
  ev.push({ type: 'crash', id: p.id, cause, x: p.x, y: Math.min(p.y, WORLD.groundY - 2) });
}

/** Copy of the parts of a plane the flight model reads and writes (for look-ahead). */
export function clonePlane(p) {
  return { ...p, spawn: p.spawn };
}
