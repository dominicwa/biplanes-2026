// The mouse in No Players mode. Clicks reach the simulation as "pokes" queued on the world
// (w.pokes), so whatever they do still happens inside the deterministic step:
//   a plane: its engine cuts out
//   a balloon: the burner roars and it shoots off up into the sky for good
//   a cow: her eyes go wide, she drops all her milk and runs off
//   a goat: it jumps and dances about
//   a chicken: it turns into a chicken nugget (which the other animals eat)
//   the eagle: it drops an egg, which splats on the ground (and gets eaten)
//   Little Sausage: he dives out of the way; JLP: he despairs of you; Geordie: he throws
//   his drink; Sancho: he shrugs
//   the sun or moon: the day hurries on to the other end (the renderer knows where they are)
//   anywhere else: the pointer's own tool (w.mouseTool, changed with the usual keys, a
//   gamepad or a tap on a toy box icon): Terry's Crazy Hook on a rope, hanging from the
//   pointer while it's held; a sack of chicken feed dropped from there; a cup of Earl Grey
//   that drops (spilling as it goes); or cornflakes (and golf balls) sprayed the way the
//   pointer moves while it's held; the Poop Flute, played wherever the pointer goes for a
//   few seconds; or the Giraffe Neck, swinging round from where you click

import { WORLD } from '../config.js';
import { animalAt, KINDS, size } from './animals.js';
import { eagleAlive } from './eagle.js';
import { startMouseHook } from './hook.js';
import { pokeFolk } from './folk.js';
import { pokeNeck } from './neck.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
const near = (ax, ay, bx, by, r) => {
  let dx = Math.abs(ax - bx); dx = Math.min(dx, WORLD.w - dx);
  return M.hypot(dx, ay - by) < r;
};
const CALM = new Set(['in', 'graze', 'out', 'eat', 'chew', 'walk', 'peck', 'follow', 'feed', 'home', 'panic', 'dazed', 'snack']);

export function applyPokes(w, dt) {
  const { cfg } = w;
  // the sun or moon was clicked: half a day goes by in a couple of seconds
  if (w.dayRush > 0) {
    const step = Math.min(w.dayRush, cfg.dayLength * 0.3 * dt);
    w.dayShift += step; w.dayRush -= step;
  }
  for (const pk of w.pokes) {
    if (pk.type === 'time') {
      if (cfg.dayNight && !w.dayRush) { w.dayRush = cfg.dayLength / 2; w.events.push({ type: 'timeRush' }); }
    } else if (pk.type === 'down') {
      w.pointer = { x: pk.x, y: pk.y, vx: 0, vy: 0, lx: pk.x, ly: pk.y };
      click(w, pk.x, pk.y, pk.touch ? 1.7 : 1);
    } else if (pk.type === 'move' && w.pointer) {
      w.pointer.x = pk.x; w.pointer.y = pk.y;
    } else if (pk.type === 'up') { w.pointer = null; w.spray = null; }
    else if (pk.type === 'cycle') cycleMouseTool(w, pk.dir);
  }
  w.pokes = [];
  const ptr = w.pointer;
  if (ptr) {
    // how fast the pointer is moving, smoothed, so a hook can be thrown
    const f = Math.min(1, dt * 12);
    ptr.vx += ((ptr.x - ptr.lx) / dt - ptr.vx) * f; ptr.vy += ((ptr.y - ptr.ly) / dt - ptr.vy) * f;
    ptr.lx = ptr.x; ptr.ly = ptr.y;
    if (ptr.spray) spray(w, ptr, dt);
  }
  // eggs from the eagle
  for (const e of w.eggs) {
    e.vy += cfg.gravity * dt; e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.y >= G - 1) {
      e.gone = true;
      const x = Math.max(4, Math.min(WORLD.w - 4, e.x));
      w.patches.push({ id: w.nextAnimalId++, x, food: 1, t: 40, kind: 'egg' });
      w.events.push({ type: 'eggSplat', x, y: G - 1 });
    }
  }
  w.eggs = w.eggs.filter((e) => !e.gone);
}

// `k` widens what counts as a hit, for a fingertip
function click(w, x, y, k = 1) {
  const { cfg } = w;
  const plane = w.planes.find((p) => p.state === 'air' && near(p.x, p.y, x, y, 9 * k));
  if (plane) {
    if (plane.engine) { plane.engine = false; w.events.push({ type: 'engineCut', id: plane.id, x: plane.x, y: plane.y }); }
    return;
  }
  const eagle = w.eagles.find((e) => eagleAlive(e) && near(e.x, e.y, x, y, 12 * k));
  if (eagle) {
    w.eggs.push({ x: eagle.x, y: eagle.y + 3, vx: (eagle.state === 'fly' ? eagle.dir * cfg.eagleSpeed : 0) * 0.6, vy: 0 });
    w.events.push({ type: 'eggDrop', x: eagle.x, y: eagle.y });
    return;
  }
  const balloon = w.balloons.find((b) => b.hp > 0 && !b.rocket && near(b.x, b.y - 4, x, y, 10 * k));
  if (balloon) {
    balloon.rocket = true; balloon.vy = -cfg.balloonSpeed;
    w.events.push({ type: 'balloonRocket', x: balloon.x, y: balloon.y });
    return;
  }
  // the characters: Little Sausage dives, JLP despairs, Geordie throws, Sancho shrugs
  const f = animalAt(w, x, y, 3 * k, (b) => KINDS[b.kind].folk);
  if (f && pokeFolk(w, f)) return;
  const a = animalAt(w, x, y, 3 * k, (b) => CALM.has(b.state) && !KINDS[b.kind].folk);
  if (a) {
    if (a.kind === 'goat') {
      Object.assign(a, { state: 'dance', t: 2.6, hop: 0, step: 0 });
      w.events.push({ type: 'bleat', x: a.x, id: a.id });
    } else if (a.kind === 'cow') {
      Object.assign(a, { state: 'shock', t: 0.7 });
      w.events.push({ type: 'moo', x: a.x, id: a.id });
    } else {
      // chickens (and chicks) become nuggets
      a.state = 'dead';
      const s = a.kind === 'chick' ? 0.5 : size(a);
      w.patches.push({ id: w.nextAnimalId++, x: a.x, food: 1, t: 40, kind: 'nugget', size: s });
      w.events.push({ type: 'nugget', x: a.x, y: a.y - KINDS[a.kind].cy * s, size: s });
    }
    return;
  }
  const tool = w.mouseTool || 'hook';
  if (tool === 'feed') {
    w.bags.push({ owner: -1, x, y: Math.min(y, G - 4), vx: 0, vy: 0, rot: 0, spin: w.rng.range(-6, 6) });
    w.events.push({ type: 'feedDrop', id: -1, x, y });
  } else if (tool === 'tea') {
    // a cup of tea, dropped from the sky (with the tune), slopping as it falls
    w.cups.push({ owner: -1, x, y: Math.min(y, G - 6), vx: 0, vy: 0, rot: 0, spin: w.rng.range(-5, 5), life: 6, spill: true });
    w.events.push({ type: 'teaStart', id: -1, x });
  } else if (tool === 'golf') w.pointer.spray = { on: false, ballT: w.rng.range(0.2, 0.6) };
  else if (tool === 'flute') {
    // the Poop Flute, played wherever the pointer goes for a while
    w.pointerFlute = { x, y, t: cfg.fluteTime, noteT: 0, n: 0 };
    w.events.push({ type: 'fluteStart', id: -1, x, y });
  } else if (tool === 'neck') pokeNeck(w, x, y);
  else if (tool === 'ear') {
    // a handful of music, floating up from where you click
    w.notes ||= [];
    for (let i = 0; i < 4; i++) w.notes.push({ x: x + w.rng.range(-5, 5), y: Math.min(y, G - 4) + w.rng.range(-3, 3), vy: -w.cfg.noteRise * w.rng.range(0.8, 1.2), sway: w.rng() * 6, kind: Math.floor(w.rng() * 3), life: w.cfg.noteLife });
    w.events.push({ type: 'notesPoke', x, y });
  } else if (tool === 'vhs') {
    // press play on the nearest plane in the air
    let best = null, bd = Infinity;
    for (const p of w.planes) {
      if (p.state !== 'air' || p.podT > 0) continue;
      const d = M.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) {
      best.podT = w.cfg.podTime; best.podK = w.cfg.podThrust; best.turnK = w.cfg.podTurn;
      w.events.push({ type: 'podOn', id: best.id, x: best.x, y: best.y });
    }
  } else if (y < G - 4) startMouseHook(w, x, y);
}

/** The pointer's next (or last) tool, from the ones in the game. */
function cycleMouseTool(w, dir) {
  const list = w.cfg.tools;
  if (list.length < 2) return;
  const i = list.indexOf(w.mouseTool);
  w.mouseTool = list[(i + dir + list.length) % list.length];
  w.spray = null;
  if (w.pointer) w.pointer.spray = null;
  w.events.push({ type: 'toolSwitch', id: -1, tool: w.mouseTool, x: WORLD.w / 2 });
}

/** Cornflakes out of the pointer, the way it's moving (the renderer draws them from w.spray). */
function spray(w, ptr, dt) {
  const { cfg, rng } = w;
  const sp = M.hypot(ptr.vx, ptr.vy), st = ptr.spray;
  if (sp < 25) { w.spray = null; st.on = false; return; }
  const dx = ptr.vx / sp, dy = ptr.vy / sp;
  if (!st.on) { st.on = true; w.events.push({ type: 'flakes', id: -1, x: ptr.x }); }
  w.spray = { x: ptr.x, y: ptr.y, dx, dy };
  st.ballT -= dt;
  if (st.ballT <= 0) {
    st.ballT = rng.range(cfg.golfEvery[0], cfg.golfEvery[1]);
    w.balls.push({ id: w.nextAnimalId++, owner: -1, x: ptr.x, y: ptr.y, vx: dx * cfg.golfSpeed + rng.range(-8, 8), vy: dy * cfg.golfSpeed + rng.range(-8, 8), life: 7, rolling: false });
    w.events.push({ type: 'golfBall', id: -1, x: ptr.x });
  }
}
