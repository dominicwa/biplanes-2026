// The whole match state and one fixed tick of it. Deterministic: same seed and
// same inputs give the same game, which the computer pilot and replays rely on.

import { WORLD } from '../config.js';
import { makeRng } from './rng.js';
import { makePlane, placeOnRunway, stepPlane, crash, inHut, HUT, PLANE_RADIUS } from './plane.js';
import { stepGoats, splat, goatAt, GOAT_RADIUS } from './goats.js';

export const TICK = 1 / 120;

export function spawnPoints(n) {
  if (n <= 2) return [{ x: 34, facing: 1 }, { x: WORLD.w - 34, facing: -1 }].slice(0, Math.max(n, 1));
  const out = [];
  for (let i = 0; i < n; i++) {
    const left = i % 2 === 0;
    const k = Math.floor(i / 2);
    out.push({ x: left ? 30 + k * 22 : WORLD.w - 30 - k * 22, facing: left ? 1 : -1 });
  }
  return out;
}

export function createWorld(cfg, { players = 2, seed = 1 } = {}) {
  const rng = makeRng(seed);
  const planes = spawnPoints(players).map((s, i) => makePlane(i, s));
  planes.forEach((p) => placeOnRunway(p, cfg));
  const clouds = [];
  for (let i = 0; i < cfg.clouds; i++) {
    clouds.push({ x: rng() * WORLD.w, y: 18 + rng() * 80, s: 0.6 + rng() * 0.8, v: 3 + rng() * 5, seed: Math.floor(rng() * 1e6) });
  }
  return {
    cfg, rng, t: 0, tick: 0, planes, bullets: [], balloons: [], clouds,
    nextBalloon: rng.range(cfg.balloonEvery[0], cfg.balloonEvery[1]),
    goats: [], nextGoat: cfg.goats ? rng.range(2, 5) : 0, nextGoatId: 0,
    events: [], winner: -1,
  };
}

function score(w, id, pts = 1) {
  const p = w.planes[id];
  if (!p) return;
  p.score += pts;
  w.events.push({ type: 'score', id });
  if (w.cfg.targetScore > 0 && p.score >= w.cfg.targetScore && w.winner < 0) {
    w.winner = id;
    w.events.push({ type: 'win', id });
  }
}

/** A plane that hits a goat loses a point (never below zero). */
function penalty(w, id) {
  const p = w.planes[id];
  if (!p || p.score <= 0) return;
  p.score -= 1;
  w.events.push({ type: 'penalty', id, x: p.x, y: Math.min(p.y, WORLD.groundY - 2) });
}

/** Who gets the point when plane p goes down without being shot. */
function creditFor(w, p) {
  if (p.lastHitBy >= 0 && w.t - p.lastHitT < 6) return p.lastHitBy;
  if (!w.cfg.crashGivesPoint) return -1;
  const others = w.planes.filter((q) => q.id !== p.id);
  return others.length === 1 ? others[0].id : -1;
}

/** Advance the world by one tick. `inputs[i]` drives plane i. */
export function stepWorld(w, inputs, dt = TICK) {
  const { cfg, rng } = w;
  w.events = [];
  w.t += dt; w.tick++;
  if (w.winner >= 0) return;

  // planes
  for (const p of w.planes) {
    const inp = inputs[p.id] || { turn: 0, throttle: 0, fire: false };
    if (p.state === 'dead') {
      p.respawnT -= dt;
      if (p.respawnT <= 0) { placeOnRunway(p, cfg); w.events.push({ type: 'spawn', id: p.id }); }
      continue;
    }
    const before = w.events.length;
    stepPlane(p, inp, cfg, dt, w.events);
    for (let i = before; i < w.events.length; i++) {
      const e = w.events[i];
      if (e.type === 'crash') {
        p.respawnT = cfg.respawnDelay;
        if (e.cause !== 'shot') { const c = creditFor(w, p); if (c >= 0) score(w, c); }
      }
    }
    // guns
    p.cooldown = Math.max(0, p.cooldown - dt);
    if (inp.fire && p.cooldown === 0 && (p.state === 'air' || p.state === 'ground')) {
      const mine = w.bullets.reduce((n, b) => n + (b.owner === p.id), 0);
      if (mine < cfg.maxBullets) {
        const hx = Math.cos(p.a), hy = -Math.sin(p.a);
        w.bullets.push({
          owner: p.id, life: cfg.bulletLife,
          x: p.x + hx * 8, y: p.y + hy * 8,
          vx: hx * cfg.bulletSpeed + p.vx * cfg.bulletInherit,
          vy: hy * cfg.bulletSpeed + p.vy * cfg.bulletInherit,
        });
        p.cooldown = cfg.fireCooldown;
        w.events.push({ type: 'fire', id: p.id, x: p.x, y: p.y });
      }
    }
  }

  // mid-air collisions: both go down, nobody scores
  const live = w.planes.filter((p) => p.state === 'air');
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], b = live[j];
    if (Math.hypot(a.x - b.x, a.y - b.y) < PLANE_RADIUS * 1.6) {
      for (const p of [a, b]) { crash(p, 'collision', w.events); p.respawnT = cfg.respawnDelay; }
    }
  }

  // bullets
  for (const b of w.bullets) {
    b.vy += cfg.bulletGravity * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (cfg.wrap) b.x = ((b.x % WORLD.w) + WORLD.w) % WORLD.w;
    const goat = goatAt(w, b.x, b.y, GOAT_RADIUS + 0.5);
    if (goat) { b.life = 0; splat(w, goat, b.owner, b.vx); score(w, b.owner); continue; }
    if (b.y >= WORLD.groundY || inHut(b.x, b.y)) { b.life = 0; w.events.push({ type: 'thud', x: b.x, y: Math.min(b.y, WORLD.groundY) }); continue; }
    for (const p of w.planes) {
      if (p.id === b.owner || (p.state !== 'air' && p.state !== 'ground')) continue;
      if (Math.hypot(p.x - b.x, p.y - b.y) < PLANE_RADIUS) {
        b.life = 0;
        p.hp -= cfg.bulletDamage;
        p.lastHitBy = b.owner; p.lastHitT = w.t;
        w.events.push({ type: 'hit', id: p.id, by: b.owner, x: p.x, y: p.y });
        if (p.hp <= 1e-6) {
          w.events.push({ type: 'shotDown', id: p.id, by: b.owner, x: p.x, y: p.y });
          score(w, b.owner);
          if (p.state === 'ground') { crash(p, 'shot', w.events); p.respawnT = cfg.respawnDelay; }
          else { p.state = 'falling'; p.engine = false; p.spin = (rng() < 0.5 ? -1 : 1) * (2 + rng() * 2); }
        }
        break;
      }
    }
    if (b.life <= 0) continue;
    for (const bl of w.balloons) {
      if (bl.hp > 0 && Math.hypot(bl.x - b.x, bl.y - 4 - b.y) < 8) {
        b.life = 0; bl.hp -= cfg.bulletDamage;
        if (bl.hp <= 1e-6) w.events.push({ type: 'pop', x: bl.x, y: bl.y, by: b.owner });
        break;
      }
    }
  }
  w.bullets = w.bullets.filter((b) => b.life > 0);

  // balloons drift up from behind the hut
  if (cfg.balloons) {
    w.nextBalloon -= dt;
    if (w.nextBalloon <= 0) {
      w.nextBalloon = rng.range(cfg.balloonEvery[0], cfg.balloonEvery[1]);
      w.balloons.push({ x: HUT.x + rng.range(-6, 6), y: WORLD.groundY - 12, vx: rng.range(-1, 1) * cfg.balloonSpeed * 0.7, hp: cfg.balloonHp, phase: rng() * 6 });
    }
  }
  for (const bl of w.balloons) {
    bl.y -= cfg.balloonSpeed * dt;
    bl.phase += dt;
    bl.x += (bl.vx + Math.sin(bl.phase * 0.8) * 3) * dt;
    if (cfg.wrap) bl.x = ((bl.x % WORLD.w) + WORLD.w) % WORLD.w;
    if (bl.hp <= 0) continue;
    for (const p of w.planes) {
      if ((p.state === 'air' || p.state === 'falling') && Math.hypot(p.x - bl.x, p.y - (bl.y - 4)) < 10) {
        bl.hp = 0;
        w.events.push({ type: 'pop', x: bl.x, y: bl.y, by: -1 });
        const wasShot = p.state === 'falling';
        crash(p, wasShot ? 'shot' : 'balloon', w.events);
        p.respawnT = cfg.respawnDelay;
        if (!wasShot) { const c = creditFor(w, p); if (c >= 0) score(w, c); }
      }
    }
  }
  w.balloons = w.balloons.filter((bl) => bl.hp > 0 && bl.y > -40);

  // goats: anything that runs into one goes up with it
  stepGoats(w, dt);
  for (const p of w.planes) {
    if (p.state === 'dead' || (p.state === 'ground' && Math.abs(p.vx) <= 3)) continue;
    const g = goatAt(w, p.x, p.y, PLANE_RADIUS + GOAT_RADIUS - 1);
    if (g) {
      splat(w, g, -1, p.vx);
      const wasShot = p.state === 'falling';
      crash(p, wasShot ? 'shot' : 'goat', w.events);
      p.respawnT = cfg.respawnDelay;
      if (!wasShot) penalty(w, p.id);
    }
  }
  w.goats = w.goats.filter((g) => g.state !== 'dead');

  for (const c of w.clouds) {
    c.x += c.v * dt;
    if (c.x > WORLD.w + 40) c.x -= WORLD.w + 80;
  }
}
