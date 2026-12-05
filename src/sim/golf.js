// Golf in Cornflakes (Mr. Dog Fan Club toy box). A press of B sprays cornflakes out of
// the front of the plane, and every so often a golf ball flies out with them. A ball does a
// little damage to a plane, knocks an animal dizzy for a while and pops a balloon.
// The renderer draws each flake; here the spray is a cone in front of the plane (or the
// pointer, in No Players mode). Flakes sprayed into the front of the other plane get into its
// engine and cut it out for a while; they stick to animals, which shake to get them off; and
// they push balloons along the way they're sprayed.
//
// A ball that ends up in one of Little Sausage's holes (or a crater the eagle made) starts the putting green: a flag pops up
// with a hole beside the crater, the grass turns to a green, spectators walk on, and Mr. Dog
// (a golfer with a dog's face, in a black suit and sunglasses) flies in from the sky,
// shoving everything out of his way, lands, and putts the ball in. The crowd claps, they all
// walk off together, and whoever hit the ball scores. An almost invisible dome keeps
// everyone else out while it goes on.

import { WORLD } from '../config.js';
import { PLANE_RADIUS } from './plane.js';
import { KINDS, centre, animalAt } from './animals.js';
import { FOLK_BONKABLE } from './folk.js';

const G = WORLD.groundY;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};
// animals that can take a ball on the head: on their feet, going about their business
const BONKABLE = new Set(['in', 'out', 'graze', 'eat', 'chew', 'walk', 'peck', 'follow', 'feed', 'home', 'panic', 'snack', 'dance', 'flee', 'mad', ...FOLK_BONKABLE]);

/** When each part of the putting green happens, in seconds from the ball going in the crater. */
export const GREEN = { crowd: 0.6, fly: 4.2, land: 6.4, putt: 7.6, holed: 8.8, leave: 11, fade: 14, end: 16 };

/** The world's craters (from the eagle) age, and are forgotten. */
function stepCraters(w, dt) {
  w.craters ||= [];
  for (const c of w.craters) c.t -= dt;
  w.craters = w.craters.filter((c) => c.t > 0);
}

/**
 * Sprays, balls, and the putting green. `damage(p, by, amount)` hurts a plane through the
 * world's own rules; `score(w, id, pts)` scores.
 */
export function stepGolf(w, dt, pressedAlt, { damage, score }) {
  const { cfg, rng } = w;
  w.balls ||= [];
  stepCraters(w, dt);
  for (const p of w.planes) {
    p.flakeCool = Math.max(0, (p.flakeCool || 0) - dt);
    if (p.state !== 'air') { p.flakeT = 0; continue; }
    if (p.tool === 'golf' && pressedAlt[p.id] && !(p.flakeT > 0) && !(p.flakeCool > 0)) {
      p.flakeT = cfg.flakeTime; p.ballT = rng.range(0.15, 0.6);
      w.events.push({ type: 'flakes', id: p.id, x: p.x });
    }
    if (!(p.flakeT > 0)) continue;
    p.flakeT -= dt; p.ballT -= dt;
    if (p.ballT <= 0) {
      // every so often, a golf ball comes out with the cornflakes
      p.ballT = rng.range(cfg.golfEvery[0], cfg.golfEvery[1]);
      const hx = Math.cos(p.a), hy = -Math.sin(p.a), sp = cfg.golfSpeed;
      w.balls.push({ id: w.nextAnimalId++, owner: p.id, x: p.x + hx * 7, y: p.y + hy * 7, vx: p.vx + hx * sp + rng.range(-8, 8), vy: p.vy + hy * sp + rng.range(-8, 8), life: 7, rolling: false });
      w.events.push({ type: 'golfBall', id: p.id, x: p.x });
    }
    if (p.flakeT <= 0) { p.flakeT = 0; p.flakeCool = cfg.flakeCooldown; }
  }

  stepSprays(w, dt);

  for (const b of w.balls) {
    b.life -= dt;
    if (!b.rolling) b.vy += cfg.golfGravity * dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (cfg.wrap) b.x = ((b.x % WORLD.w) + WORLD.w) % WORLD.w;
    else if (b.x < -10 || b.x > WORLD.w + 10) { b.gone = true; continue; }
    if (w.green && inDome(w, b.x, b.y)) { b.gone = true; w.events.push({ type: 'domeBump', x: b.x, y: b.y }); continue; }
    if (!b.rolling) {
      const q = w.planes.find((o) => o.id !== b.owner && (o.state === 'air' || o.state === 'ground') && Math.hypot(wrapDx(b.x, o.x), o.y - b.y) < PLANE_RADIUS);
      if (q) {
        b.gone = true;
        w.events.push({ type: 'golfHit', id: q.id, by: b.owner, x: b.x, y: b.y });
        damage(q, b.owner, cfg.golfDamage);
        continue;
      }
      const bl = w.balloons.find((o) => o.hp > 0 && Math.hypot(wrapDx(b.x, o.x), o.y - 4 - b.y) < 8);
      if (bl) {
        // a golf ball through a balloon: pop
        b.gone = true; bl.hp = 0;
        w.events.push({ type: 'pop', x: bl.x, y: bl.y, by: b.owner });
        continue;
      }
      const a = animalAt(w, b.x, b.y, 0.4, (o) => BONKABLE.has(o.state));
      if (a) {
        bonk(w, a, b.owner);
        b.vx *= -0.35; b.vy = -Math.abs(b.vy) * 0.4 - 10;
        b.x += Math.sign(b.vx || 1) * 1.5;
        continue;
      }
    }
    if (b.y >= G - 0.6) {
      b.y = G - 0.6;
      // into a crater: the putting green
      const c = !w.green && w.craters.find((k) => Math.abs(wrapDx(k.x, b.x)) < k.r * 0.35);
      if (c) { b.gone = true; startGreen(w, c, b); continue; }
      if (!b.rolling && Math.abs(b.vy) > 12) {
        b.vy = -Math.abs(b.vy) * 0.45; b.vx *= 0.75;
        w.events.push({ type: 'golfBounce', x: b.x, y: G });
      } else {
        b.rolling = true; b.vy = 0;
        b.vx -= Math.sign(b.vx) * Math.min(Math.abs(b.vx), 30 * dt);
      }
    }
  }
  w.balls = w.balls.filter((b) => !b.gone && b.life > 0);

  for (const a of w.animals) if (a.dizzy > 0) a.dizzy = Math.max(0, a.dizzy - dt);
  if (w.green) stepGreen(w, dt, score);
}

// animals (and characters) that can have cornflakes stuck on them, and stop to shake them off
const FLAKEABLE = new Set(['in', 'out', 'graze', 'eat', 'chew', 'walk', 'peck', 'follow', 'feed', 'home', 'snack', 'inch', 'pause', 'look', 'scan', 'dance', 'stagger', 'strut']);

/** Where a spray of cornflakes reaches: planes spraying, and the pointer in No Players mode. */
function sprays(w) {
  const out = [];
  for (const p of w.planes) {
    if (!(p.flakeT > 0) || p.state !== 'air') continue;
    const hx = Math.cos(p.a), hy = -Math.sin(p.a);
    out.push({ x: p.x + hx * 6, y: p.y + hy * 6, dx: hx, dy: hy, owner: p.id });
  }
  if (w.spray) out.push({ ...w.spray, owner: -1 });
  return out;
}

/** Is (x, y) in a spray's cone? Returns how far along it is (0 to 1), or -1. */
function inSpray(w, s, x, y) {
  const dx = wrapDx(s.x, x), dy = y - s.y, d = Math.hypot(dx, dy);
  if (d > w.cfg.flakeReach) return -1;
  if (d > 3 && (dx * s.dx + dy * s.dy) / d < Math.cos(w.cfg.flakeCone)) return -1;
  return d / w.cfg.flakeReach;
}

/** Cornflakes clogging engines, sticking to animals and pushing balloons. */
function stepSprays(w, dt) {
  const { cfg, rng } = w;
  const list = sprays(w);
  for (const p of w.planes) {
    p.clogT = Math.max(0, (p.clogT || 0) - dt);
    if (p.state !== 'air' || !list.length) { p.flakesIn = 0; continue; }
    // flakes into the propeller: the spray has to come at the front of the plane (within flakeFront either side of the nose)
    const hx = Math.cos(p.a), hy = -Math.sin(p.a);
    const s = list.find((q) => q.owner !== p.id && inSpray(w, q, p.x, p.y) >= 0 && -(q.dx * hx + q.dy * hy) > Math.cos(cfg.flakeFront));
    if (!s) { p.flakesIn = Math.max(0, (p.flakesIn || 0) - dt); continue; }
    p.flakesIn = (p.flakesIn || 0) + dt;
    if (p.flakesIn >= cfg.flakeClog && p.engine) {
      p.engine = false; p.restartT = 0; p.clogT = cfg.clogTime; p.flakesIn = 0;
      if (s.owner >= 0) { p.lastHitBy = s.owner; p.lastHitT = w.t; }
      w.events.push({ type: 'engineClog', id: p.id, by: s.owner, x: p.x, y: p.y });
    }
  }
  for (const a of w.animals) {
    if (a.state === 'shakeOff') {
      a.t -= dt; a.phase += dt * 20;
      if (a.t <= 0) { a.state = a.was || 'out'; a.t = a.wasT || 2; }
      continue;
    }
    if (list.length && (FLAKEABLE.has(a.state) || a.state === 'panic' || a.state === 'flee')) {
      const [ax, ay] = centre(a);
      if (list.some((q) => inSpray(w, q, ax, ay) >= 0)) {
        if (!(a.flakes > 0)) { a.shakeT = rng.range(0.6, 1.2); w.events.push({ type: 'flaked', id: a.id, kind: a.kind, x: ax, y: ay }); }
        a.flakes = cfg.flakeStick;
      }
    }
    if (!(a.flakes > 0)) continue;
    a.flakes -= dt;
    // now and then it stops to shake them off, which gets some of them
    a.shakeT = (a.shakeT ?? 1) - dt;
    if (a.shakeT <= 0 && FLAKEABLE.has(a.state)) {
      a.shakeT = rng.range(1.4, 3);
      a.was = a.state; a.wasT = a.t; a.state = 'shakeOff'; a.t = 0.7; a.hop = 0;
      a.flakes -= cfg.flakeStick * 0.25;
      const [ax, ay] = centre(a);
      w.events.push({ type: 'flakeShake', id: a.id, kind: a.kind, x: ax, y: ay });
    }
    if (a.flakes <= 0) a.flakes = 0;
  }
  // balloons are pushed along the way the flakes are going
  for (const bl of w.balloons) {
    if (bl.hp <= 0) continue;
    for (const s of list) {
      const k = inSpray(w, s, bl.x, bl.y - 4);
      if (k < 0) continue;
      const f = cfg.flakePush * (1 - k * 0.6) * dt;
      bl.shx = (bl.shx || 0) + s.dx * f; bl.shy = (bl.shy || 0) + s.dy * f;
    }
  }
}

/** A golf ball on the head: it stops, sways, and sees stars for a while. */
export function bonk(w, a, by = -1) {
  a.dizzy = w.cfg.dizzyTime;
  const [x, y] = centre(a);
  w.events.push({ type: 'bonk', kind: a.kind, id: a.id, by, x, y: y - KINDS[a.kind].r });
  if (a.state !== 'mad') { a.state = 'dazed'; a.t = w.cfg.dizzyTime; a.hop = 0; a.rot = 0; a.vx = 0; }
}

/** Is (x, y) under the dome over the putting green? */
export function inDome(w, x, y) {
  const g = w.green;
  return !!g && g.t < GREEN.fade + 1 && Math.hypot(wrapDx(g.x, x), (y - G) * 0.9) < w.cfg.domeR;
}

function startGreen(w, crater, ball) {
  const { rng } = w;
  // the hole goes on the side of the crater nearer the middle of the field, so it's on screen
  const side = crater.x < WORLD.w / 2 ? 1 : -1;
  const bx = crater.x, hx = crater.x + side * 10;
  // spectators walk on from both sides to stand round the edge of the green
  const n = 3 + Math.floor(rng() * 3);
  const crowd = [];
  for (let i = 0; i < n; i++) {
    const from = i % 2 ? 1 : -1;
    const spot = bx + side * 5 + from * rng.range(15, 27);
    crowd.push({ x: spot + from * rng.range(30, 50), tx: spot, dir: -from, look: Math.floor(rng() * 1000), walk: rng.range(0, 6), clap: 0, delay: rng.range(0, 1.4) });
  }
  // the way off at the end: towards the nearer side of the screen
  const exit = crater.x < WORLD.w / 2 ? -1 : 1;
  w.green = {
    x: bx + side * 5, bx, hx, side, exit, owner: ball.owner, t: 0, crowd, craterId: crater.id,
    ball: { x: bx, y: G - 0.6 },
    // Mr. Dog flies in from high up on the far side, and lands just behind the ball
    dog: { x: bx - side * 170, y: 0, from: [bx - side * 170, 0], to: [bx - side * 2.8, G], dir: side, state: 'away', walk: 0 },
  };
  w.events.push({ type: 'greenStart', x: bx, hx, by: ball.owner });
  w.craters = w.craters.filter((c) => c !== crater);
}

function stepGreen(w, dt, score) {
  const { cfg } = w;
  const g = w.green;
  const t0 = g.t;
  g.t += dt;
  const at = (k) => t0 < GREEN[k] && g.t >= GREEN[k];
  const dog = g.dog;

  // the crowd: on, watch, clap, off
  for (const s of g.crowd) {
    if (g.t < GREEN.crowd + s.delay) continue;
    const leaving = g.t >= GREEN.leave;
    const goal = leaving ? s.x + g.exit * 100 : s.tx;
    const d = goal - s.x;
    if (Math.abs(d) > 0.3) {
      s.dir = Math.sign(d);
      s.x += s.dir * Math.min(Math.abs(d), (leaving ? 16 : 20) * dt);
      s.walk += dt * 9;
      s.moving = true;
    } else {
      s.moving = false;
      // turn to watch the hole
      s.dir = wrapDx(s.x, g.hx) >= 0 ? 1 : -1;
    }
    s.clap = g.t >= GREEN.holed && g.t < GREEN.leave ? 1 : 0;
  }

  if (at('fly')) { dog.state = 'fly'; w.events.push({ type: 'dogFly', x: dog.x }); }
  if (dog.state === 'fly') {
    // swooping down out of the sky, fist first
    const k = Math.min(1, (g.t - GREEN.fly) / (GREEN.land - GREEN.fly));
    const e = 1 - (1 - k) * (1 - k);
    const [fx, fy] = dog.from, [tx, ty] = dog.to;
    const px = dog.x, py = dog.y;
    dog.x = fx + (tx - fx) * e;
    dog.y = fy + (ty - fy) * e - Math.sin(k * Math.PI) * 10;
    dog.vx = (dog.x - px) / dt; dog.vy = (dog.y - py) / dt;
    shove(w, dog);
  }
  if (at('land')) { dog.state = 'stand'; dog.x = dog.to[0]; dog.y = G; w.events.push({ type: 'dogLand', x: dog.x }); }
  if (at('putt')) { dog.state = 'putt'; w.events.push({ type: 'putt', x: g.bx }); }
  if (g.t >= GREEN.putt && g.t < GREEN.holed) {
    // the ball rolls, slows, and drops in
    const k = (g.t - GREEN.putt) / (GREEN.holed - GREEN.putt);
    g.ball.x = g.bx + (g.hx - g.bx) * (1 - (1 - k) * (1 - k));
  }
  if (at('holed')) {
    g.ball = null;
    dog.state = 'cheer';
    w.events.push({ type: 'holed', x: g.hx, by: g.owner, points: cfg.golfPoints });
    if (g.owner >= 0) score(w, g.owner, cfg.golfPoints);
  }
  if (at('leave')) { dog.state = 'walk'; dog.dir = g.exit; w.events.push({ type: 'greenLeave', x: g.x }); }
  if (dog.state === 'walk') { dog.x += g.exit * 16 * dt; dog.walk += dt * 9; }

  // the dome keeps everyone else out
  if (g.t < GREEN.fade + 1) dome(w, g);
  if (g.t >= GREEN.end) { w.green = null; w.events.push({ type: 'greenEnd' }); }
}

/** Mr. Dog on his way in: anything in his way gets shoved aside. */
function shove(w, dog) {
  const R = 14;
  for (const p of w.planes) {
    if (p.state !== 'air' && p.state !== 'falling') continue;
    const dx = wrapDx(dog.x, p.x), dy = p.y - (dog.y - 6), d = Math.hypot(dx, dy);
    if (d > R || d < 1e-6) continue;
    p.vx += (dx / d) * 90; p.vy += (dy / d) * 90;
    p.a = Math.atan2(-p.vy, p.vx);
    p.x = dog.x + (dx / d) * R; p.y = dog.y - 6 + (dy / d) * R;
    w.events.push({ type: 'shove', id: p.id, x: p.x, y: p.y });
  }
  for (const a of w.animals) {
    if (a.state === 'dead' || a.state === 'hooked' || a.state === 'flung' || a.state === 'burnt') continue;
    const [ax, ay] = centre(a);
    const dx = wrapDx(dog.x, ax), d = Math.hypot(dx, ay - (dog.y - 6));
    if (d > R + KINDS[a.kind].r) continue;
    const s = dx >= 0 ? 1 : -1;
    Object.assign(a, { state: 'flung', vx: s * 28, vy: -26, flungBy: -1, spin: s * 4, y: Math.min(a.y, G - 0.5) });
    w.events.push({ type: 'shove', kind: a.kind, x: ax, y: ay });
  }
  for (const b of w.balloons) if (b.hp > 0 && Math.hypot(wrapDx(dog.x, b.x), b.y - dog.y) < R + 6) b.x += wrapDx(dog.x, b.x) >= 0 ? 2 : -2;
}

/** The dome: planes, animals, bullets, sacks and balls bounce off or stop at it. */
function dome(w, g) {
  const R = w.cfg.domeR;
  for (const p of w.planes) {
    if (p.state === 'dead') continue;
    const dx = wrapDx(g.x, p.x), dy = (p.y - G) * 0.9, d = Math.hypot(dx, dy);
    if (d >= R + PLANE_RADIUS * 0.5 || d < 1e-6) continue;
    const nx = dx / d, ny = dy / d;
    const vn = p.vx * nx + p.vy * ny;
    if (p.state === 'ground') {
      // a plane rolling at it just stops
      if (p.vx * nx < 0) { p.vx = 0; w.events.push({ type: 'domeBump', x: p.x, y: p.y }); }
      continue;
    }
    if (vn >= 0) continue;
    // bounce off, nose and all
    p.vx -= 1.8 * vn * nx; p.vy -= 1.8 * vn * ny;
    if (p.state === 'air') p.a = Math.atan2(-p.vy, p.vx);
    w.events.push({ type: 'domeBump', x: g.x + nx * R, y: G + (ny * R) / 0.9 });
  }
  for (const a of w.animals) {
    if (a.state === 'dead' || a.state === 'hooked') continue;
    const dx = wrapDx(g.x, a.x);
    if (Math.abs(dx) >= R) continue;
    if (a.state === 'flung') { a.vx = -a.vx * 0.5; a.x = g.x + Math.sign(dx || 1) * R; continue; }
    // walk back out the way it came
    a.x = g.x + Math.sign(dx || 1) * R;
    a.dir = Math.sign(dx || 1);
  }
  for (const b of w.bullets) if (inDome(w, b.x, b.y)) { b.life = 0; w.events.push({ type: 'domeBump', x: b.x, y: b.y }); }
  for (const b of w.bags || []) if (inDome(w, b.x, b.y)) { b.vy = -Math.abs(b.vy) * 0.5; b.vx = -b.vx; }
}
