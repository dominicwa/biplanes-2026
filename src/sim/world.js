// The whole match state and one fixed tick of it. Deterministic: same seed and
// same inputs give the same game, which the computer pilot and replays rely on.

import { WORLD } from '../config.js';
import { makeRng } from './rng.js';
import { makePlane, placeOnRunway, stepPlane, crash, inHut, HUT, PLANE_RADIUS, useWidth } from './plane.js';
import { stepAnimals, animalAt, splat, deadly, pointsFor, placeAnimal, RUNWAYS } from './animals.js';
import { stepEagles, eagleAt, eagleAlive, shootEagle } from './eagle.js';
import { stepHooks, stepMouseHook } from './hook.js';
import { stepFeed } from './feed.js';
import { stepTea, wobbly } from './tea.js';
import { stepGolf } from './golf.js';
import { stepDrinks, stepSanchoPlanes } from './folk.js';
import { stepClub } from './club.js';
import { stepPod } from './pod.js';
import { stepFlute, slimy } from './flute.js';
import { stepNeck, shovePlane } from './neck.js';
import { applyPokes } from './poke.js';
import { stepPoops } from './poop.js';
import { stepWeather, makeWeather } from './weather.js';
import * as M from './dmath.js';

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
  useWidth(cfg.width);
  const rng = makeRng(seed);
  const planes = spawnPoints(players).map((s, i) => makePlane(i, s));
  planes.forEach((p) => { placeOnRunway(p, cfg); p.tool = cfg.tools[0] || null; });
  const clouds = [];
  for (let i = 0; i < cfg.clouds; i++) {
    clouds.push({ x: rng() * WORLD.w, y: 18 + rng() * 80, s: 0.6 + rng() * 0.8, v: 3 + rng() * 5, seed: Math.floor(rng() * 1e6) });
  }
  return {
    cfg, rng, t: 0, tick: 0, planes, bullets: [], balloons: [], clouds,
    nextBalloon: rng.range(cfg.balloonEvery[0], cfg.balloonEvery[1]),
    animals: [], eagles: [], hooks: [], poops: [], altHeld: [], cycleHeld: [], bags: [], patches: [], eggs: [], teaDrops: [], cups: [], balls: [], craters: [], green: null, drinks: [], tunnels: [], notes: [], club: null, sludge: [], mouseNeck: null, pointerFlute: null,
    // for the end of the game: the score as it went, and the awards
    scoreLog: [[0, ...planes.map(() => 0)]],
    stats: planes.map(() => ({ kills: 0, eagleDist: 0, eagleT: 0, eagleMin: Infinity, cows: [], milk: 0, head: 0, fed: 0, balloons: 0, struck: 0, sliced: 0, holes: 0, teas: 0, sancho: 0, jayTea: 0, ears: 0, pods: 0, slimes: 0, swats: 0 })),
    dayShift: 0, dayRush: 0, pokes: [], pointer: null, mouseHook: null, spray: null,
    // the pointer's tool in Auto Pilot mode
    mouseTool: cfg.tools.includes('hook') ? 'hook' : cfg.tools[0] || 'hook', over: false, spawnT: {}, nextAnimalId: 0,
    weather: makeWeather(cfg.weather ? rng.range(20, 45) : 30), singer: null,
    events: [], winner: -1,
  };
}

/** A plane takes a hit (a bullet, a golf ball): down it goes when it has no hit points left. */
function damagePlane(w, p, by, dmg) {
  const { cfg, rng } = w;
  p.hp -= dmg;
  p.lastHitBy = by; p.lastHitT = w.t;
  w.events.push({ type: 'hit', id: p.id, by, x: p.x, y: p.y });
  if (p.hp > 1e-6) return;
  w.events.push({ type: 'shotDown', id: p.id, by, x: p.x, y: p.y });
  score(w, by);
  if (p.state === 'ground') { crash(p, 'shot', w.events); p.respawnT = cfg.respawnDelay; }
  else { p.state = 'falling'; p.engine = false; p.spin = (rng() < 0.5 ? -1 : 1) * (2 + rng() * 2); }
}

function score(w, id, pts = 1) {
  const p = w.planes[id];
  if (!p) return;
  p.score += pts;
  logScore(w);
  w.events.push({ type: 'score', id });
  if (w.cfg.targetScore > 0 && p.score >= w.cfg.targetScore && !w.over) {
    w.winner = id; w.over = true;
    w.events.push({ type: 'win', id });
  }
}

function logScore(w) { w.scoreLog.push([w.t, ...w.planes.map((p) => p.score)]); }

/** Start in the middle of things (the title screen): animals or characters about, and some weather. */
export function liven(w) {
  const { cfg, rng } = w;
  const on = (lo, hi) => rng.range(lo, hi);
  // one of the characters (only ever one at a time)
  const folk = ['sausage', 'jayel', 'geordie', 'sancho'].filter((k) => cfg[k]);
  if (folk.length) {
    const kind = folk[Math.floor(rng() * folk.length)];
    const at = { sausage: [30, 110], jayel: [HUT.x + 30, HUT.x + 60], geordie: [HUT.x - 70, HUT.x - 50], sancho: [WORLD.w - 100, WORLD.w - 30] }[kind];
    placeAnimal(w, kind, on(at[0], at[1]), { dir: kind === 'geordie' ? 1 : -1 });
    w.lastFolk = kind;
  }
  if (cfg.goats) for (const [a, b] of RUNWAYS) placeAnimal(w, 'goat', on(a + 15, b - 15), { t: on(5, 12) });
  if (cfg.cows) placeAnimal(w, 'cow', on(RUNWAYS[1][0] + 30, RUNWAYS[1][1] - 20), { t: on(4, 8) });
  if (cfg.chickens) {
    const hen = placeAnimal(w, 'chicken', HUT.x - on(14, 30));
    placeAnimal(w, 'chick', hen.x - 4, { mother: hen.id });
    placeAnimal(w, 'chicken', HUT.x + on(14, 30));
  }
  if (cfg.weather) {
    // rain or snow, already set in (never a storm, so no singer yet)
    const kind = rng() < 0.5 ? 'rain' : 'snow';
    Object.assign(w.weather, kind === 'rain' ? { rain: 0.55, dark: 0.35 } : { snow: 0.75, dark: 0.2 }, { kind, t: on(40, 60) });
  }
}

/** End the game now, as if the target score was reached: the leader wins (or it's a draw). */
export function endGame(w) {
  if (w.over) return;
  const best = Math.max(...w.planes.map((p) => p.score));
  const top = w.planes.filter((p) => p.score === best);
  w.winner = top.length === 1 ? top[0].id : -1;
  w.over = true;
  logScore(w);
  w.events.push({ type: 'win', id: w.winner });
}

/** A plane that hits a goat loses a point (never below zero). */
function penalty(w, id) {
  const p = w.planes[id];
  if (!p || p.score <= 0) return;
  p.score -= 1;
  logScore(w);
  w.events.push({ type: 'penalty', id, x: p.x, y: Math.min(p.y, WORLD.groundY - 2) });
}

/** Set a plane on fire: the eagle's light or lightning. Nobody scores. */
function burnPlane(w, p, cause = 'eagle') {
  if (p.state === 'dead') return;
  w.events.push({ type: 'burnPlane', id: p.id, x: p.x, y: p.y, cause });
  if (p.state === 'ground') { crash(p, 'burn', w.events); p.respawnT = w.cfg.respawnDelay; return; }
  if (p.state === 'falling' && p.burning) return;
  p.state = 'falling'; p.engine = false; p.burning = true; p.lastHitBy = -1;
  p.spin = (w.rng() < 0.5 ? -1 : 1) * (1.5 + w.rng() * 2);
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
  useWidth(cfg.width);
  w.events = [];
  w.t += dt; w.tick++;
  if (w.over) return;
  const scoresBefore = w.planes.map((p) => p.score);
  applyPokes(w, dt);

  // planes
  for (const p of w.planes) {
    const inp = inputs[p.id] || { turn: 0, throttle: 0, fire: false };
    if (p.state === 'dead') {
      p.respawnT -= dt;
      if (p.respawnT <= 0) { placeOnRunway(p, cfg); w.events.push({ type: 'spawn', id: p.id }); }
      continue;
    }
    const before = w.events.length;
    shovePlane(w, p, dt); // knocked away by a giraffe's neck
    stepPlane(p, slimy(w, p, wobbly(w, p, inp)), cfg, dt, w.events);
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
        const hx = M.cos(p.a), hy = -M.sin(p.a);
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
    if (M.hypot(a.x - b.x, a.y - b.y) < PLANE_RADIUS * 1.6) {
      for (const p of [a, b]) { crash(p, 'collision', w.events); p.respawnT = cfg.respawnDelay; }
    }
  }

  // bullets
  for (const b of w.bullets) {
    b.vy += cfg.bulletGravity * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (cfg.wrap) b.x = ((b.x % WORLD.w) + WORLD.w) % WORLD.w;
    const eagle = eagleAt(w, b.x, b.y);
    if (eagle) {
      // three hits bring it down
      b.life = 0;
      const pts = shootEagle(w, eagle, b.owner, b.vx);
      if (pts) score(w, b.owner, pts);
      continue;
    }
    const beast = animalAt(w, b.x, b.y, 0.5);
    if (beast) {
      b.life = 0;
      beast.hp -= cfg.bulletDamage;
      if (beast.hp <= 1e-6) { const pts = pointsFor(beast); splat(w, beast, b.owner, b.vx); if (pts) score(w, b.owner, pts); }
      else w.events.push({ type: 'wound', kind: beast.kind, x: b.x, y: b.y, id: beast.id, by: b.owner });
      continue;
    }
    if (b.y >= WORLD.groundY || inHut(b.x, b.y)) { b.life = 0; w.events.push({ type: 'thud', x: b.x, y: Math.min(b.y, WORLD.groundY) }); continue; }
    for (const p of w.planes) {
      if (p.id === b.owner || (p.state !== 'air' && p.state !== 'ground')) continue;
      if (M.hypot(p.x - b.x, p.y - b.y) < PLANE_RADIUS) {
        b.life = 0;
        damagePlane(w, p, b.owner, cfg.bulletDamage);
        break;
      }
    }
    if (b.life <= 0) continue;
    for (const bl of w.balloons) {
      if (bl.hp > 0 && M.hypot(bl.x - b.x, bl.y - 4 - b.y) < 8) {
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
    // the burner flares now and then; a balloon set off by a click roars away for good
    if (bl.rocket) { bl.vy = (bl.vy || 0) - 160 * dt; bl.y += bl.vy * dt; bl.burn = 1; continue; }
    if (cfg.balloonBurners) {
      bl.burnT = (bl.burnT ?? rng.range(1, 6)) - dt;
      bl.burn = bl.burnT < 0 ? 1 : 0;
      if (bl.burnT < -0.6) { bl.burnT = rng.range(3, 8); }
      else if (bl.burn && !bl.burnOn) w.events.push({ type: 'burner', x: bl.x, y: bl.y });
      bl.burnOn = bl.burn;
    }
    bl.y -= cfg.balloonSpeed * dt;
    bl.phase += dt;
    bl.x += (bl.vx + M.sin(bl.phase * 0.8) * 3 + w.weather.wind * 0.4) * dt;
    if (cfg.wrap) bl.x = ((bl.x % WORLD.w) + WORLD.w) % WORLD.w;
    if (bl.hp <= 0) continue;
    for (const p of w.planes) {
      if ((p.state === 'air' || p.state === 'falling') && M.hypot(p.x - bl.x, p.y - (bl.y - 4)) < 10) {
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

  // animals and characters, the eagle, the toy box and the weather
  const burnIt = (p, cause) => burnPlane(w, p, cause);
  const crashIt = (p) => { crash(p, 'eagle', w.events); p.respawnT = cfg.respawnDelay; };
  const before = w.events.length;
  stepAnimals(w, dt);
  // a goat or cow flung off a hook that splats on landing scores like shooting one, and so
  // does one killed by an animal your tea drove mad
  for (const e of w.events.slice(before)) if (e.type === 'splat' && (e.landed || e.mad) && e.by >= 0 && e.points) score(w, e.by, e.points);
  stepEagles(w, dt, { burnPlane: burnIt, crashPlane: crashIt });
  // button B: pressed this tick, not held from before
  const pressedAlt = w.planes.map((p) => {
    const alt = !!(inputs[p.id] && inputs[p.id].alt);
    const pressed = alt && !w.altHeld[p.id];
    w.altHeld[p.id] = alt;
    return pressed;
  });
  // the other two: cycle through the toy box
  for (const p of w.planes) {
    const c = (inputs[p.id] && inputs[p.id].cycle) || 0;
    const list = cfg.tools;
    if (!list.includes(p.tool)) p.tool = list[0] || null;
    if (c && c !== w.cycleHeld[p.id] && list.length > 1) {
      p.tool = list[(list.indexOf(p.tool) + c + list.length) % list.length];
      w.events.push({ type: 'toolSwitch', id: p.id, tool: p.tool, x: p.x });
    }
    w.cycleHeld[p.id] = c;
  }
  stepHooks(w, inputs, dt, pressedAlt);
  stepFeed(w, dt, pressedAlt);
  stepTea(w, dt, pressedAlt, { score });
  stepGolf(w, dt, pressedAlt, { score, damage: (p, by, dmg) => damagePlane(w, p, by, dmg) });
  stepDrinks(w, dt, (p, by, dmg) => damagePlane(w, p, by, dmg));
  stepClub(w, dt, { score });
  stepPod(w, dt, pressedAlt);
  stepFlute(w, dt, pressedAlt);
  stepNeck(w, dt, pressedAlt);
  stepMouseHook(w, dt);
  stepWeather(w, dt, { burnPlane: burnIt });
  for (const p of w.planes) {
    if (p.state === 'dead' || (p.state === 'ground' && Math.abs(p.vx) <= 3)) continue;
    const a = animalAt(w, p.x, p.y, PLANE_RADIUS - 1, (b) => b.state !== 'hooked' && b.state !== 'cling' && b.state !== 'flyup');
    if (!a) continue;
    const flung = a.state === 'flung';
    splat(w, a, flung ? a.flungBy : -1, p.vx);
    // goats and cows (and anything flying at you) take the plane down with them
    if (!flung && !deadly(a)) continue;
    const wasShot = p.state === 'falling';
    crash(p, wasShot ? 'shot' : 'animal', w.events);
    p.respawnT = cfg.respawnDelay;
    if (wasShot) continue;
    if (flung && a.flungBy >= 0 && a.flungBy !== p.id) score(w, a.flungBy);
    else penalty(w, p.id);
  }
  w.animals = w.animals.filter((a) => a.state !== 'dead');
  stepPoops(w, dt);
  for (const e of w.eagles) {
    if (!eagleAlive(e)) continue;
    for (const p of w.planes) {
      if ((p.state === 'air' || p.state === 'falling') && M.hypot(p.x - e.x, p.y - e.y) < PLANE_RADIUS + 7) { crash(p, 'eagle', w.events); p.respawnT = cfg.respawnDelay; }
    }
  }

  stepSanchoPlanes(w, dt, scoresBefore, score);
  tally(w, dt);

  for (const c of w.clouds) {
    c.x += c.v * dt;
    if (c.x > WORLD.w + 40) c.x -= WORLD.w + 80;
  }
}

/** Keep count for the awards at the end: animals killed, distance kept from the eagle, cows milked. */
function tally(w, dt) {
  const st = w.stats;
  const milk = (by, id, litres) => {
    const s = st[by];
    if (!s) return;
    if (!s.cows.includes(id)) s.cows.push(id);
    s.milk += litres;
  };
  for (const e of w.events) {
    if ((e.type === 'splat' || e.type === 'eagleDown') && e.by >= 0 && st[e.by]) st[e.by].kills++;
    if (e.type === 'headHooked' && st[e.by]) st[e.by].head++;
    if (e.type === 'feedHit' && st[e.by]) st[e.by].fed++;
    if (e.type === 'crash' && e.cause === 'balloon' && st[e.id]) st[e.id].balloons++;
    if (e.type === 'burnPlane' && e.cause === 'lightning' && st[e.id]) st[e.id].struck++;
    if (e.type === 'slice' && st[e.by]) st[e.by].sliced++;
    if (e.type === 'holed' && st[e.by]) st[e.by].holes++;
    if (e.type === 'teaStart' && st[e.id]) st[e.id].teas++;
    if (e.type === 'sanchoOn' && st[e.id]) st[e.id].sancho++;
    if (e.type === 'jayTea' && st[e.by]) st[e.by].jayTea++;
    if (e.type === 'earFull' && st[e.id]) st[e.id].ears++;
    if (e.type === 'podOn' && st[e.id]) st[e.id].pods++;
    if (e.type === 'slimed' && st[e.by]) st[e.by].slimes++;
    if (e.type === 'neckSwat' && e.what !== 'bullet' && st[e.by]) st[e.by].swats++;
    if (e.kind !== 'cow') continue;
    if (e.type === 'wound' && e.by >= 0) milk(e.by, e.id, 3);
    else if (e.type === 'hooked' && e.by >= 0) milk(e.by, e.id, 8);
    else if (e.type === 'splat' && e.by >= 0) milk(e.by, e.id, 15);
  }
  const eagle = w.eagles.find((e) => e.state !== 'dead' && e.state !== 'gone' && e.x > 0 && e.x < WORLD.w);
  if (!eagle) return;
  for (const p of w.planes) {
    if (p.state !== 'air') continue;
    let dx = Math.abs(p.x - eagle.x); dx = Math.min(dx, WORLD.w - dx);
    const d = M.hypot(dx, p.y - eagle.y);
    st[p.id].eagleDist += d * dt;
    st[p.id].eagleMin = Math.min(st[p.id].eagleMin, d);
    st[p.id].eagleT += dt;
  }
}
