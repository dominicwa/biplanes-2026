// Draws a world onto a canvas at any size. The world is 320×200 units and is
// scaled to fit, so it stays sharp at any resolution.

import { WORLD } from '../config.js';
import { HUT, pitchOf, useWidth } from '../sim/plane.js';
import { drawPlane, drawHangar, drawWindsock, drawBalloon, drawCloud, drawGoat, PLAYER_COLORS } from './shapes.js';
import { drawChicken, drawChick, drawCow, drawEagle, drawSinger, drawSingerHead, drawHook, drawFeedBag, drawTeacup, drawUnionFlag } from './critters.js';
import { KINDS } from '../sim/animals.js';
import { GREEN } from '../sim/golf.js';
import { drawMrDog, drawSpectator, drawPin, drawGolfBall, drawFlake, drawCornflakeBox } from './golfers.js';
import { makeSky } from './sky.js';
import { drawSausage, drawJayEl, drawGeordie, drawSancho, drawDrink, drawBanner, drawEar, drawVhs, SAUSAGE_MID } from './folk.js';
import { drawClub, drawLasers, drawNote, drawStrappedEar, drawPod, NEON } from './club.js';
import { SANCHO_PLAY } from '../sim/folk.js';
import { neckHead } from '../sim/neck.js';
import { drawFlute, drawSludgeBlob, drawSlime, drawNeck, drawFluteIcon, drawNeckIcon, SLUDGE, FLUTE_NOTES } from './toys.js';

const G = WORLD.groundY;
const BLOOD = ['#c1121f', '#9d0208', '#e5383b', '#7a0010'];
const MILK = ['#ffffff', '#f4f6f8', '#e9edf2'];
const FLAME = ['#ffd166', '#ff9f1c', '#ff6b35', '#e63946'];
const FEATHERS = ['#5b3a1e', '#6e4724', '#3a2412', '#f5f1e6'];
const GRAIN = ['#e8c35a', '#d4a637', '#f2dc8a', '#b98a2c'];
const HEN = ['#c0703a', '#9c5228', '#e3b07a'];
const TEA = ['#8a5a2b', '#a06a35', '#6e4420'];
const RAINBOW_CONFETTI = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ffffff'];
const FLAKES = ['#f2c14e', '#e8a93a', '#f7d27a', '#d9962b'];
const SICK = ['#a8b84a', '#c9c25a', '#8a9a3a'];
const CHINA = ['#fbfaf6', '#f4f1ea', '#3d5a99', '#7d8fb3'];
// how big a mess each animal makes, and what flies off it
const MESS = {
  goat: { size: 1, bits: ['#f7f5ef', '#e7e1d3', '#cfc9bd'] },
  cow: { size: 2.2, bits: ['#f4f1ea', '#26221f', '#eda3a8'] },
  chicken: { size: 0.45, bits: ['#c0703a', '#9c5228', '#d7261e'], feathers: true },
  chick: { size: 0.2, bits: ['#ffd93b', '#f6c624'], feathers: true },
  // Little Sausage: no blood, just bits of sausage
  sausage: { size: 0.4, bits: ['#b8673a', '#6e3416', '#e8a27a'], dry: true },
};
const GLASS = ['rgba(220,235,240,0.9)', '#ffffff', '#c9cdd3'];
const DRINK_SPLASH = { can: ['#f4e04d', '#ffffff', '#c62f2f'], pint: ['#d9921f', '#fbf3dc', '#e8b04a'], cocktail: ['#ff6fa8', '#ffc2da', '#3bb8e8'] };
const BEAM = 'rgba(190,230,255,';
const SOOTY = { body: '#2a2420', trim: '#0e0c0b', wing: '#3a322c', name: '' };
const mixHex = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
};
const wrapDx = (a, b) => { let d = b - a; if (d > WORLD.w / 2) d -= WORLD.w; if (d < -WORLD.w / 2) d += WORLD.w; return d; };

/**
 * `shape`: 0 fills the canvas, the play area in the middle and more sky and ground around it;
 * a width / height ratio keeps to a box of that shape in the middle, and leaves the rest of the
 * canvas clear for a frame behind it. Either way the play area itself is the same for everyone.
 */
export function makeRenderer(canvas, { maxDpr = 3, shape = 0 } = {}) {
  const ctx = canvas.getContext('2d');
  const fx = { parts: [], stains: [], texts: [], rays: [], cracks: [], halves: [], sips: [], banners: [], beams: [], plucks: {}, bonks: {}, vhs: null, dome: 0, shake: 0, flash: 0, flashCol: '255,255,255' };
  const sky = makeSky();
  const grazing = new Map(); // goat id → how far its head is down (eased, for looks only)
  // extra flapping for a chicken or cow in a panic, kept here: drawing never changes the world
  const flaps = new Map();
  const flap = (a, step) => { const v = (flaps.get(a.id) || 0) + step; flaps.set(a.id, v); return v; };
  const props = [];
  // s, ox, oy: where the play area is; box: the part of the canvas the game covers (in pixels);
  // ext: that box in world units, if it's more than the play area
  let view = { s: 1, ox: 0, oy: 0, w: 0, h: 0, box: [0, 0, 0, 0], ext: null };
  let hills = null, wide = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr)), hgt = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
    let bw = w, bh = hgt;
    if (shape) { bw = Math.min(w, hgt * shape); bh = Math.min(hgt, w / shape); }
    const bx = (w - bw) / 2, by = (hgt - bh) / 2;
    const s = Math.min(bw / WORLD.w, bh / WORLD.h);
    const ox = bx + (bw - WORLD.w * s) / 2, oy = by + (bh - WORLD.h * s) / 2;
    // a pixel to spare, and room for the shake
    const m = 6;
    const ext = ox - bx > 0.01 || oy - by > 0.01 ? { x0: (bx - ox) / s - m, y0: (by - oy) / s - m, x1: (bx + bw - ox) / s + m, y1: (by + bh - oy) / s + m } : null;
    view = { s, ox, oy, w, h: hgt, box: [bx, by, bw, bh], ext, width: WORLD.w };
    hills = null;
    wide = ext && { hills: makeHills(ext.x0, ext.x1), trees: treesIn(ext.x0, ext.x1) };
  }

  // trees along the field edge (from x0 to x1: beyond the play area when the game fills the window)
  function treesIn(x0 = 0, x1 = WORLD.w) {
    const trees = [];
    for (let x = 6 + Math.ceil((x0 - 6) / 23) * 23; x < x1; x += 23) {
      if (Math.abs(x - HUT.x) < 26) continue;
      trees.push([x, 5 + ((((x * 7) % 5) + 5) % 5)]);
    }
    return trees;
  }

  function makeHills(x0 = -10, x1 = WORLD.w + 10) {
    const layer = (base, amp, seed, freq) => {
      const pts = [];
      for (let x = x0; x <= x1; x += 4) {
        const y = base - amp * (0.55 * Math.sin(x * freq + seed) + 0.3 * Math.sin(x * freq * 2.3 + seed * 2) + 0.15 * Math.sin(x * freq * 5.1 + seed * 3));
        pts.push([x, y]);
      }
      return pts;
    };
    return [layer(150, 18, 1.3, 0.018), layer(168, 10, 4.1, 0.031)];
  }

  function burst(x, y, n, opts) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = (opts.speed || 30) * (0.3 + Math.random());
      fx.parts.push({
        x, y, vx: Math.cos(a) * sp + (opts.push || 0), vy: Math.sin(a) * sp - (opts.up || 0), life: (opts.life || 1) * (0.6 + Math.random() * 0.6),
        max: 1, r: (opts.r || 1.2) * (0.6 + Math.random() * 0.8), col: opts.col[Math.floor(Math.random() * opts.col.length)],
        g: opts.g ?? 40, kind: opts.kind || 'dot', spin: Math.random() * 6,
      });
      fx.parts[fx.parts.length - 1].max = fx.parts[fx.parts.length - 1].life;
    }
  }

  function puff(x, y, col = 'rgba(60,60,60,0.55)', r = 1.6) {
    fx.parts.push({ x, y, vx: (Math.random() - 0.5) * 4, vy: -4 - Math.random() * 4, life: 1.2, max: 1.2, r, col, g: 0, kind: 'smoke', grow: 3 });
  }

  /** React to world events with particles and shake. */
  function onEvents(events) {
    for (const e of events) {
      if (e.type === 'crash' && e.cause === 'sliced') {
        // no bang yet: the two halves fall first (see 'slice')
      } else if (e.type === 'crash') {
        burst(e.x, e.y, 26, { col: ['#ffb347', '#ff6b35', '#ffd166', '#5a4630'], speed: 45, up: 25, life: 1.1, r: 1.4 });
        burst(e.x, e.y, 10, { col: ['#3a3a3a', '#5a4630'], speed: 30, up: 40, life: 1.8, r: 1, kind: 'chunk', g: 80 });
        for (let i = 0; i < 8; i++) puff(e.x + (Math.random() - 0.5) * 8, e.y - Math.random() * 4, 'rgba(50,50,50,0.6)', 3);
        fx.shake = Math.max(fx.shake, 3);
      } else if (e.type === 'hit') {
        burst(e.x, e.y, 10, { col: ['#ffd166', '#ffffff'], speed: 35, life: 0.4, r: 0.8, g: 0 });
        fx.flash = 0.08; fx.flashCol = '255,255,255';
      } else if (e.type === 'pop') {
        burst(e.x, e.y - 3, 18, { col: ['#f2c14e', '#e4572e', '#f7f3e3'], speed: 30, life: 1.4, r: 1.3, kind: 'chunk', g: 50 });
      } else if (e.type === 'splat') {
        const m0 = MESS[e.kind] || MESS.goat, m = { ...m0, size: m0.size * (e.size || 1) };
        const k = (e.spray ?? 1) * m.size, push = Math.max(-40, Math.min(40, (e.vx || 0) * 0.3));
        if (k > 0 && !m.dry) {
          burst(e.x, e.y, Math.round(70 * k), { col: BLOOD, speed: 60 * Math.sqrt(k), up: 50, life: 1.6, r: 0.9, g: 140, kind: 'blood', push });
          burst(e.x, e.y, Math.round(20 * k), { col: BLOOD, speed: 22 * Math.sqrt(k), up: 20, life: 0.9, r: 2.2, g: 0, kind: 'smoke', push });
          fx.stains.push({ x: e.x, r: 4 + 4 * k, life: 14, max: 14 });
        }
        if (e.kind === 'cow') burst(e.x, e.y, 90, { col: MILK, speed: 80, up: 60, life: 1.8, r: 1, g: 130, kind: 'milk', push });
        burst(e.x, e.y, Math.round(10 + 10 * m.size), { col: m.bits, speed: 45, up: 40, life: 1.4, r: m.feathers ? 0.7 : 0.9 * Math.sqrt(m.size), kind: 'chunk', g: m.feathers ? 25 : 110, push });
        fx.shake = Math.max(fx.shake, 1 + 1.5 * m.size);
        if (e.by >= 0 && e.points) fx.texts.push({ x: e.x, y: e.y - 8, text: '+' + e.points, col: PLAYER_COLORS[e.by % PLAYER_COLORS.length].wing, life: 1.4 });
      } else if (e.type === 'wound') {
        burst(e.x, e.y, 14, { col: BLOOD, speed: 30, up: 20, life: 1, r: 0.8, g: 140, kind: 'blood' });
        if (e.kind === 'cow') burst(e.x, e.y, 20, { col: MILK, speed: 40, up: 30, life: 1.2, r: 0.8, g: 130, kind: 'milk' });
      } else if (e.type === 'burn' || e.type === 'burnPlane') {
        burst(e.x, e.y, 24, { col: FLAME, speed: 25, up: 30, life: 0.8, r: 1.2, g: -20 });
        for (let i = 0; i < 4; i++) puff(e.x, e.y, 'rgba(25,20,20,0.7)', 2.4);
      } else if (e.type === 'crumble') {
        burst(e.x, e.y - 2, 22, { col: ['#1b1715', '#2a2420', '#3a322c'], speed: 12, up: 6, life: 1.6, r: 0.8, kind: 'chunk', g: 60 });
        for (let i = 0; i < 3; i++) puff(e.x + (Math.random() - 0.5) * 4, e.y - 2, 'rgba(30,30,30,0.5)', 2);
      } else if (e.type === 'fizzle' || e.type === 'hookSnap') {
        burst(e.x, e.y, 8, { col: ['#fff3b0', '#ffd166'], speed: 25, life: 0.35, r: 0.6, g: 0 });
      } else if (e.type === 'pluck') {
        fx.plucks[e.id] = performance.now();
      } else if (e.type === 'vomit') {
        fx.vomit = { x: e.x, dir: e.dir || 1, t: 1.8 };
      } else if (e.type === 'stumble') {
        burst(e.x, G - 0.5, 8, { col: ['rgba(160,130,90,0.7)'], speed: 10, up: 4, life: 0.6, r: 1, g: 0, kind: 'smoke' });
      } else if (e.type === 'earNote') {
        burst(e.x, e.y, 6, { col: NEON, speed: 14, life: 0.45, r: 0.5, g: 0 });
      } else if (e.type === 'earFull') {
        burst(e.x, e.y, 40, { col: NEON, speed: 40, up: 10, life: 1.2, r: 0.8, g: 20 });
        fx.texts.push({ x: e.x, y: e.y - 9, text: '+' + e.points, col: PLAYER_COLORS[e.id % PLAYER_COLORS.length].wing, life: 2, big: true });
      } else if (e.type === 'podOn' || e.type === 'podOff') {
        // a puff, and the picture goes all VHS for a moment
        burst(e.x, e.y, 22, { col: e.type === 'podOn' ? ['#bfe6ff', '#ffffff', '#7fc8ff'] : ['#d9d9d9', '#ffffff'], speed: 30, life: 0.6, r: 1, g: 0 });
        for (let i = 0; i < 4; i++) puff(e.x + (Math.random() - 0.5) * 6, e.y + (Math.random() - 0.5) * 4, 'rgba(220,230,240,0.6)', 2.2);
        fx.vhs = { text: e.type === 'podOn' ? '\u25B6 PLAY' : '\u23CF EJECT', t: 1.6, max: 1.6, id: e.id };
      } else if (e.type === 'eagleBlast') {
        fx.rays.push({ x: e.x, y: e.y, r: e.r, life: 0.7, max: 0.7, spin: Math.random() * 6 });
        fx.flash = 0.25; fx.flashCol = '255,236,150'; fx.shake = Math.max(fx.shake, 4);
      } else if (e.type === 'lightning') {
        sky.addBolt(e);
        fx.flash = 0.3; fx.flashCol = '235,240,255';
        if (e.ground) {
          fx.shake = Math.max(fx.shake, 4);
          burst(e.x, G - 1, 30, { col: ['#ffffff', '#cfe0ff', '#ffd166'], speed: 50, up: 30, life: 0.6, r: 0.6, g: 80 });
          fx.stains.push({ x: e.x, r: 6, life: 20, max: 20, col: '#1b1715' });
        }
      } else if (e.type === 'singerZapped') {
        burst(e.x, e.y, 40, { col: ['#ffffff', '#cfe0ff', '#ffd166'], speed: 40, up: 30, life: 0.9, r: 0.6, g: 60 });
        for (let i = 0; i < 6; i++) puff(e.x, e.y, 'rgba(40,40,45,0.6)', 2.2);
      } else if (e.type === 'hooked' || e.type === 'fling') {
        burst(e.x, e.y, 6, { col: ['rgba(180,150,100,0.7)'], speed: 12, up: 6, life: 0.5, r: 1, g: 0, kind: 'smoke' });
      } else if (e.type === 'eagleHit') {
        burst(e.x, e.y, 14, { col: FEATHERS, speed: 30, up: 10, push: e.dir * 20, life: 1.8, r: 0.9, g: 12, kind: 'chunk' });
      } else if (e.type === 'eagleDown') {
        burst(e.x, e.y, 50, { col: FEATHERS, speed: 50, up: 20, life: 2.4, r: 1, g: 12, kind: 'chunk' });
        fx.flash = 0.12; fx.flashCol = '255,255,255'; fx.shake = Math.max(fx.shake, 3);
        if (e.by >= 0) fx.texts.push({ x: e.x, y: e.y - 10, text: '+' + e.points, col: PLAYER_COLORS[e.by % PLAYER_COLORS.length].wing, life: 2.2, big: true });
      } else if (e.type === 'eagleThud') {
        burst(e.x, e.y, 24, { col: FEATHERS, speed: 25, up: 25, life: 2, r: 0.9, g: 15, kind: 'chunk' });
        burst(e.x, G, 8, { col: ['rgba(150,120,80,0.6)'], speed: 14, up: 6, life: 0.8, r: 2, g: 0, kind: 'smoke' });
        fx.shake = Math.max(fx.shake, 2.5);
      } else if (e.type === 'eagleImpact') {
        // the whole world shudders, the ground cracks open
        fx.shake = 14; fx.flash = 0.2; fx.flashCol = '255,240,210';
        burst(e.x, G - 1, 70, { col: ['#7d6a4f', '#5a4630', '#a0845c', '#3d3226'], speed: 90, up: 70, life: 1.8, r: 1.3, kind: 'chunk', g: 140 });
        burst(e.x, G - 1, 40, { col: FEATHERS, speed: 60, up: 50, life: 2.5, r: 1, g: 15, kind: 'chunk' });
        for (let i = 0; i < 14; i++) puff(e.x + (Math.random() - 0.5) * e.r * 1.6, G - Math.random() * 6, 'rgba(120,100,75,0.55)', 3 + Math.random() * 3);
        fx.cracks.push(makeCrack(e.x, e.r));
        fx.stains.push({ x: e.x, r: e.r * 0.7, life: 40, max: 40, col: '#3d3226' });
      } else if (e.type === 'feedSpill' || e.type === 'feedHit') {
        burst(e.x, e.y, 30, { col: GRAIN, speed: e.type === 'feedHit' ? 35 : 22, up: 15, life: 1.2, r: 0.45, g: 90 });
        if (e.type === 'feedHit') fx.texts.push({ x: e.x, y: e.y - 8, text: 'tasty!', col: '#f2dc8a', life: 1.4 });
      } else if (e.type === 'gobble') {
        burst(e.x, e.y - 1, e.eaten ? 16 : 5, { col: e.eaten ? HEN.concat(['#ffd93b']) : GRAIN, speed: 14, up: 10, life: 0.7, r: 0.45, g: 40, kind: e.eaten ? 'chunk' : 'dot' });
      } else if (e.type === 'chickenFight') {
        burst(e.x, e.y, 18, { col: HEN, speed: 26, up: 14, life: 1.4, r: 0.6, g: 18, kind: 'chunk' });
        burst(e.x, G - 1, 5, { col: ['rgba(180,150,100,0.6)'], speed: 10, up: 4, life: 0.6, r: 1.4, g: 0, kind: 'smoke' });
      } else if (e.type === 'latch') {
        burst(e.x, e.y + 2, 8, { col: HEN, speed: 14, up: 4, life: 1, r: 0.5, g: 20, kind: 'chunk' });
      } else if (e.type === 'milkDump') {
        burst(e.x, e.y - 1, 120, { col: MILK, speed: 30, up: -10, life: 1.6, r: 0.9, g: 140, kind: 'milk' });
      } else if (e.type === 'nugget') {
        for (let i = 0; i < 4; i++) puff(e.x, e.y, 'rgba(240,230,210,0.8)', 1.5);
        burst(e.x, e.y, 14, { col: ['#c0703a', '#9c5228', '#e3b07a', '#ffffff'], speed: 22, up: 18, life: 1.2, r: 0.6, g: 25, kind: 'chunk' });
      } else if (e.type === 'poop') {
        const k = Math.sqrt(e.amt);
        burst(e.x, e.y, Math.round(4 + e.amt * 2), { col: ['#5b3a1f', '#6e4728', '#3f2814'], speed: 6 + k * 5, up: 6 + k * 3, life: 0.7, r: 0.35 + k * 0.15, g: 60, kind: 'chunk' });
      } else if (e.type === 'eggSplat') {
        burst(e.x, e.y, 16, { col: ['#ffffff', '#f4f1ea', '#ffc23a'], speed: 20, up: 12, life: 0.8, r: 0.6, g: 120 });
      } else if (e.type === 'balloonRocket') {
        burst(e.x, e.y + 3, 24, { col: FLAME, speed: 25, up: -20, life: 0.6, r: 0.9, g: 30 });
      } else if (e.type === 'penalty') {
        fx.texts.push({ x: e.x, y: e.y - 10, text: '-1', col: '#ff6b6b', life: 1.6 });
      } else if (e.type === 'thud') {
        burst(e.x, e.y, 4, { col: ['#a0845c', '#7d6a4f'], speed: 14, up: 12, life: 0.5, r: 0.7, g: 60 });
      } else if (e.type === 'engineCut') {
        for (let i = 0; i < 4; i++) puff(e.x, e.y, 'rgba(40,40,40,0.65)', 2);
      } else if (e.type === 'engineStart') {
        for (let i = 0; i < 3; i++) puff(e.x, e.y, 'rgba(230,230,230,0.8)', 1.6);
      } else if (e.type === 'slice') {
        // cut clean in two along the cup's path: the halves part and fall
        const nx = -Math.sin(e.cut), ny = Math.cos(e.cut);
        for (const side of [1, -1]) {
          fx.halves.push({ id: e.id, facing: e.facing, a: e.a, side, cut: e.cut, x: e.x, y: e.y, rot: 0,
            vx: e.vx * 0.5 + nx * side * 14, vy: e.vy * 0.5 + ny * side * 14 - 10, spin: side * (1.5 + Math.random() * 2) });
        }
        burst(e.x, e.y, 18, { col: ['#ffffff', '#fff3b0', '#c9ced6'], speed: 50, life: 0.4, r: 0.5, g: 0 });
        burst(e.x, e.y, 12, { col: CHINA, speed: 40, up: 10, life: 1.2, r: 0.6, g: 90, kind: 'chunk' });
        fx.flash = 0.1; fx.flashCol = '255,255,255'; fx.shake = Math.max(fx.shake, 2);
        if (e.by >= 0) fx.texts.push({ x: e.x, y: e.y - 10, text: 'SLICED!', col: PLAYER_COLORS[e.by % PLAYER_COLORS.length].wing, life: 1.8 });
      } else if (e.type === 'scald') {
        burst(e.x, e.y - 2, 14, { col: ['rgba(255,255,255,0.8)'], speed: 12, up: 10, life: 1, r: 1.2, g: -10, kind: 'smoke' });
        fx.texts.push({ x: e.x, y: e.y - 9, text: 'AARGH!', col: '#ffb4a2', life: 1.4 });
      } else if (e.type === 'scaldAnimal') {
        for (let i = 0; i < 5; i++) puff(e.x, e.y, 'rgba(255,255,255,0.7)', 1.4);
      } else if (e.type === 'teaSplash') {
        burst(e.x, e.y, 6, { col: TEA, speed: 12, up: 10, life: 0.5, r: 0.4, g: 90 });
        fx.stains.push({ x: e.x, r: 1.2, life: 6, max: 6, col: '#7a5a34' });
      } else if (e.type === 'cupSmash') {
        burst(e.x, e.y, 22, { col: CHINA, speed: 30, up: 25, life: 1.4, r: 0.6, g: 120, kind: 'chunk' });
      } else if (e.type === 'cupThrow') {
        burst(e.x, e.y, 6, { col: TEA, speed: 16, life: 0.8, r: 0.45, g: 90 });
      } else if (e.type === 'sip') {
        fx.sips[e.id] = performance.now();
      } else if (e.type === 'attack') {
        burst(e.x, e.y, 10, { col: e.victim === 'chicken' || e.victim === 'chick' ? HEN : ['#e8e2d6', '#c9bfae'], speed: 20, up: 10, life: 0.9, r: 0.5, g: 30, kind: 'chunk' });
        fx.texts.push({ x: e.x, y: e.y - 6, text: '!', col: '#ff6b6b', life: 0.7 });
      } else if (e.type === 'mad_keel') {
        burst(e.x, G - 0.5, 6, { col: ['rgba(180,150,100,0.7)'], speed: 10, up: 4, life: 0.6, r: 1.2, g: 0, kind: 'smoke' });
      } else if (e.type === 'bonk') {
        burst(e.x, e.y, 6, { col: ['#ffffff', '#ffd166'], speed: 18, life: 0.5, r: 0.5, g: 0 });
        fx.texts.push({ x: e.x, y: e.y - 5, text: 'BONK!', col: '#ffffff', life: 1 });
      } else if (e.type === 'golfHit') {
        burst(e.x, e.y, 8, { col: ['#ffffff', '#ffd166'], speed: 25, life: 0.35, r: 0.6, g: 0 });
      } else if (e.type === 'greenStart') {
        // the crater it fell in is covered over by the green
        fx.cracks = fx.cracks.filter((c) => Math.abs(c.x - e.x) > 4);
        burst(e.hx, G - 1, 20, { col: ['#7d6a4f', '#5a4630', '#8bc34a'], speed: 25, up: 25, life: 1, r: 0.7, kind: 'chunk', g: 100 });
      } else if (e.type === 'domeBump') {
        fx.dome = 1;
        burst(e.x, e.y, 6, { col: ['rgba(200,235,255,0.9)', '#ffffff'], speed: 18, life: 0.4, r: 0.5, g: 0 });
      } else if (e.type === 'dogLand') {
        burst(e.x, G - 0.5, 14, { col: ['rgba(180,150,100,0.7)'], speed: 22, up: 6, life: 0.7, r: 1.6, g: 0, kind: 'smoke' });
        fx.shake = Math.max(fx.shake, 2.5);
      } else if (e.type === 'shove') {
        burst(e.x, e.y, 8, { col: ['#ffffff', '#ffd166'], speed: 25, life: 0.4, r: 0.6, g: 0 });
      } else if (e.type === 'holed') {
        if (e.by >= 0) fx.texts.push({ x: e.x, y: G - 22, text: '+' + e.points, col: PLAYER_COLORS[e.by % PLAYER_COLORS.length].wing, life: 2.4, big: true });
        burst(e.x, G - 3, 30, { col: RAINBOW_CONFETTI, speed: 30, up: 40, life: 2, r: 0.5, g: 30, kind: 'chunk' });
      } else if (e.type === 'beamIn' || e.type === 'beamOut') {
        // a beam from space: a tiny flash high up first (look carefully), then the column
        fx.beams.push({ x: e.x, t: 0, max: e.type === 'beamIn' ? 1.6 : 1.4, out: e.type === 'beamOut' });
        if (e.type === 'beamIn') burst(e.x, 3, 6, { col: ['#ffffff', '#cfefff'], speed: 6, life: 0.35, r: 0.35, g: 0 });
      } else if (e.type === 'jayTea') {
        if (e.by >= 0 && e.points) fx.texts.push({ x: e.x, y: e.y - 6, text: '+' + e.points, col: PLAYER_COLORS[e.by % PLAYER_COLORS.length].wing, life: 1.6 });
      } else if (e.type === 'jayFacepalm') {
        fx.texts.push({ x: e.x, y: G - 18, text: 'sigh', col: '#e6ecf5', life: 1.4 });
      } else if (e.type === 'dig' || e.type === 'burrow') {
        burst(e.x, G - 0.5, 14, { col: ['#6b4f32', '#4a3522', '#8bc34a'], speed: 18, up: 22, life: 0.9, r: 0.6, kind: 'chunk', g: 110 });
      } else if (e.type === 'sausageEek') {
        fx.texts.push({ x: e.x, y: G - 6, text: 'eek!', col: '#ffe3cf', life: 0.8 });
      } else if (e.type === 'drinkHit' || e.type === 'drinkSmash') {
        const glass = e.drink !== 'can';
        burst(e.x, e.y, 14, { col: DRINK_SPLASH[e.drink] || GLASS, speed: 28, up: 20, life: 0.9, r: 0.55, g: 120 });
        if (glass) burst(e.x, e.y, 10, { col: GLASS, speed: 30, up: 25, life: 1, r: 0.4, kind: 'chunk', g: 120 });
        if (e.type === 'drinkHit') fx.texts.push({ x: e.x, y: e.y - 8, text: e.drink === 'cocktail' ? 'CHEERS!' : 'OI!', col: '#ffffff', life: 1.3 });
      } else if (e.type === 'geordieRage') {
        fx.texts.push({ x: e.x, y: G - 17, text: '#@!%', col: '#ff8a7a', life: 1 });
      } else if (e.type === 'knockedOut') {
        burst(e.x, e.y, 8, { col: ['#ffd166', '#ffffff'], speed: 18, life: 0.5, r: 0.5, g: 0 });
      } else if (e.type === 'sanchoShot') {
        // poof: he's gone, and now you're him
        burst(e.x, e.y, 30, { col: ['#5e2585', '#4a1a6b', '#ff8a1c'], speed: 30, up: 10, life: 1.2, r: 1.6, g: 0, kind: 'smoke' });
      } else if (e.type === 'sanchoOn') {
        fx.texts.push({ x: e.x, y: e.y - 9, text: 'I AM SANCHO!', col: '#ffb15c', life: 1.8 });
      } else if (e.type === 'sanchoDone' || e.type === 'sanchoDrop') {
        // the banner comes off and flutters down
        const ang = Math.atan2(e.vy, e.vx);
        fx.banners.push({ x: e.x - Math.cos(ang) * 8, y: e.y - Math.sin(ang) * 8, vx: e.vx * 0.3, vy: e.vy * 0.3 - 10, rot: ang, flip: e.vx < 0, life: 3.5 });
        if (e.type === 'sanchoDone') fx.texts.push({ x: e.x, y: e.y - 9, text: '+' + e.points, col: PLAYER_COLORS[e.id % PLAYER_COLORS.length].wing, life: 2, big: true });
      } else if (e.type === 'slimed' || e.type === 'sludgeHit') {
        burst(e.x, e.y, e.type === 'slimed' ? 22 : 6, { col: SLUDGE, speed: 26, life: 0.8, r: 0.7, g: 90, kind: 'milk' });
        if (e.type === 'slimed') fx.texts.push({ x: e.x, y: e.y - 8, text: 'SPLAT!', col: '#c98f4a', life: 1.2 });
      } else if (e.type === 'sludgeLand') {
        burst(e.x, e.y, 4, { col: SLUDGE, speed: 14, up: 10, life: 0.6, r: 0.5, g: 120, kind: 'milk' });
      } else if (e.type === 'splutter') {
        fx.texts.push({ x: e.x, y: e.y - 7, text: Math.random() < 0.5 ? '*cough*' : '*splutter*', col: '#e9dcc2', life: 1 });
        for (let i = 0; i < 3; i++) puff(e.x, e.y - 2, 'rgba(120,90,50,0.5)', 1);
      } else if (e.type === 'planeSick') {
        fx.texts.push({ x: e.x, y: e.y - 7, text: 'BLEURGH', col: SICK[0], life: 1.1 });
        burst(e.x, e.y, 26, { col: SICK, speed: 22, up: -4, life: 1, r: 0.5, g: 110, kind: 'milk' });
      } else if (e.type === 'engineClog') {
        burst(e.x, e.y, 16, { col: FLAKES, speed: 25, life: 0.9, r: 0.6, g: 50, kind: 'flake' });
        for (let i = 0; i < 3; i++) puff(e.x, e.y, 'rgba(70,60,50,0.55)', 1.3);
        fx.texts.push({ x: e.x, y: e.y - 8, text: 'CLOGGED!', col: FLAKES[0], life: 1.2 });
      } else if (e.type === 'flakeShake') {
        burst(e.x, e.y, 8, { col: FLAKES, speed: 22, up: 8, life: 0.8, r: 0.55, g: 60, kind: 'flake' });
      } else if (e.type === 'neckSwat') {
        burst(e.x, e.y, e.what === 'bullet' ? 5 : 14, { col: ['#ffffff', '#ffd166', '#f0c04a'], speed: 35, life: 0.35, r: 0.6, g: 0 });
        if (e.what !== 'bullet') { fx.texts.push({ x: e.x, y: e.y - 6, text: 'BONK!', col: '#ffd166', life: 0.9 }); fx.shake = Math.max(fx.shake, 2); }
        if (e.by >= 0) fx.bonks[e.by] = performance.now();
      } else if (e.type === 'land' || e.type === 'takeoff') {
        burst(e.x, WORLD.groundY, 6, { col: ['rgba(180,150,100,0.7)'], speed: 10, up: 4, life: 0.6, r: 1.2, g: 0, kind: 'smoke' });
      }
    }
  }

  function stepFx(w, dt) {
    sky.step(w, dt);
    for (const a of w.animals || []) {
      // the cow squirts milk from her udders as she goes, and everywhere when she's flying
      if (a.kind === 'cow') {
        const rate = a.state === 'drain' ? 140 : a.state === 'flung' || a.state === 'hooked' ? 60 : a.state === 'in' || a.state === 'out' || a.state === 'flee' ? 22 : a.state === 'eat' ? 5 : 0;
        if (Math.random() < rate * dt * 3) {
          const air = a.state === 'flung' || a.state === 'hooked';
          const ang = air ? Math.random() * Math.PI * 2 : Math.PI + (Math.random() - 0.5) * 1.4;
          const sp = air ? 40 + Math.random() * 40 : 12 + Math.random() * 18;
          fx.parts.push({ x: a.x + a.dir * 0.6, y: a.y - (air ? 6 : 0.6), vx: Math.cos(ang) * sp * (air ? 1 : a.dir), vy: Math.sin(ang) * sp - 8, life: 1, max: 1, r: 0.45, col: MILK[Math.floor(Math.random() * 3)], g: 120, kind: 'milk', spin: 0 });
        }
      }
      if (a.state === 'mad' && Math.random() < 0.25) puff(a.x + (a.dir || 1) * KINDS[a.kind].r * (a.size || 1) * 0.6, a.y - KINDS[a.kind].cy * (a.size || 1) * 1.7, 'rgba(255,255,255,0.55)', 0.6 + KINDS[a.kind].r * 0.12);
      if (a.state === 'burnt' && Math.random() < 0.35) puff(a.x, a.y - 2, 'rgba(30,28,28,0.55)', 1.4);
      if (a.state === 'flung' && Math.random() < 0.3) puff(a.x, a.y - 2, 'rgba(230,230,230,0.35)', 0.8);
    }
    // Geordie, being sick
    if (fx.vomit) {
      fx.vomit.t -= dt;
      const v = fx.vomit;
      if (v.t <= 0) fx.vomit = null;
      else if (v.t < 1.5) for (let i = 0; i < 3; i++) fx.parts.push({ x: v.x + v.dir * 0.8, y: G - 7.5, vx: v.dir * (6 + Math.random() * 10), vy: 2 + Math.random() * 6, life: 0.8, max: 0.8, r: 0.35 + Math.random() * 0.3, col: ['#a8b84a', '#c9c25a', '#8a9a3a'][Math.floor(Math.random() * 3)], g: 120, kind: 'milk', spin: 0 });
    }
    if (fx.vhs) { fx.vhs.t -= dt; if (fx.vhs.t <= 0) fx.vhs = null; }
    // the Poop Flute: notes drifting off the plane (or the pointer) and over charmed animals
    const tune = (x, y, rate) => { if (Math.random() < rate * dt) fx.parts.push({ x, y, vx: (Math.random() - 0.5) * 10, vy: -8 - Math.random() * 6, life: 1.4, max: 1.4, r: 0.55, col: FLUTE_NOTES[Math.floor(Math.random() * 3)], g: -2, kind: 'note', n: Math.floor(Math.random() * 3), spin: 0 }); };
    for (const p of w.planes) {
      if (p.fluteT > 0 && p.state === 'air') tune(p.x + 4, p.y - 4, 5);
      // sludge dripping off a plane that's covered in it
      if (p.slimeT > 0 && p.state === 'air' && Math.random() < 0.35) fx.parts.push({ x: p.x + (Math.random() - 0.5) * 8, y: p.y + 1, vx: p.vx * 0.3, vy: 4, life: 0.9, max: 0.9, r: 0.35 + Math.random() * 0.3, col: SLUDGE[Math.floor(Math.random() * 4)], g: 90, kind: 'milk', spin: 0 });
    }
    if (w.pointerFlute) tune(w.pointerFlute.x + 3, w.pointerFlute.y - 3, 5);
    for (const a of w.animals || []) if (a.state === 'charmed') tune(a.x, a.y - KINDS[a.kind].cy * (a.size || 1) * 2 - 2, 2.5);
    for (const e of w.eagles || []) if ((e.state === 'dive' || e.hp < w.cfg.eagleHp) && Math.random() < (e.state === 'dive' ? 0.5 : 0.04)) burst(e.x, e.y, 1, { col: FEATHERS, speed: 8, life: 1.6, r: 0.8, g: 10, kind: 'chunk' });
    for (const p of w.planes) {
      // covered in chicken feed: it trickles off as it flies
      if (p.flakeT > 0 && p.state === 'air') {
        // hundreds of cornflakes out of the front: they jostle each other and curve down a little
        const hx = Math.cos(p.a), hy = -Math.sin(p.a);
        for (let i = 0; i < 6; i++) {
          const sp = 70 + Math.random() * 50, sx = (Math.random() - 0.5) * 18;
          fx.parts.push({ x: p.x + hx * 6, y: p.y + hy * 6, vx: p.vx * 0.6 + hx * sp - hy * sx, vy: p.vy * 0.6 + hy * sp + hx * sx, life: 1 + Math.random() * 0.8, max: 1.8, r: 0.5 + Math.random() * 0.4,
            col: FLAKES[Math.floor(Math.random() * FLAKES.length)], g: 28, kind: 'flake', spin: Math.random() * 6, jit: 120, drag: 1.1 });
        }
      }
      if (p.scaldT > 0 && p.state === 'air' && Math.random() < 0.4) puff(p.x, p.y - 3, 'rgba(255,255,255,0.6)', 1.1);
      if (p.feedT > 0 && p.state === 'air' && Math.random() < 0.5) burst(p.x, p.y + 1, 1, { col: GRAIN, speed: 4, life: 0.8, r: 0.35, g: 60 });
      if (p.burning && p.state === 'falling') {
        burst(p.x, p.y, 2, { col: FLAME, speed: 10, life: 0.4, r: 1.1, g: -30 });
        puff(p.x, p.y, 'rgba(20,18,18,0.75)', 2.2);
      } else if (p.state === 'falling' && Math.random() < 0.7) puff(p.x, p.y, 'rgba(35,35,35,0.7)', 2);
      else if (p.state === 'air' && !p.engine && Math.random() < 0.12) puff(p.x, p.y, 'rgba(90,90,90,0.4)', 1.2);
      else if (p.state === 'air' && p.engine && p.strain > w.cfg.climbLimit * 0.55 && Math.random() < 0.25) puff(p.x - Math.cos(p.a) * 6, p.y + Math.sin(p.a) * 6, 'rgba(70,70,70,0.45)', 1.1);
    }
    if (w.spray) {
      // cornflakes out of the pointer (Auto Pilot), the way it's moving
      const sp = w.spray;
      for (let i = 0; i < 6; i++) {
        const v = 60 + Math.random() * 50, sx = (Math.random() - 0.5) * 18;
        fx.parts.push({ x: sp.x, y: sp.y, vx: sp.dx * v - sp.dy * sx, vy: sp.dy * v + sp.dx * sx, life: 1 + Math.random() * 0.8, max: 1.8, r: 0.5 + Math.random() * 0.4,
          col: FLAKES[Math.floor(Math.random() * FLAKES.length)], g: 28, kind: 'flake', spin: Math.random() * 6, jit: 120, drag: 1.1 });
      }
    }
    for (const h of fx.halves) {
      h.vy += 60 * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.spin * dt;
      if (Math.random() < 0.5) puff(h.x, h.y, 'rgba(40,40,40,0.55)', 1.4);
      if (h.y >= G - 2) {
        h.gone = true;
        burst(h.x, G - 2, 16, { col: ['#ffb347', '#ff6b35', '#ffd166', '#5a4630'], speed: 35, up: 25, life: 0.9, r: 1.2 });
        burst(h.x, G - 2, 6, { col: ['#3a3a3a', '#5a4630'], speed: 25, up: 30, life: 1.5, r: 0.9, kind: 'chunk', g: 80 });
        fx.shake = Math.max(fx.shake, 2);
      }
    }
    fx.halves = fx.halves.filter((h) => !h.gone);
    for (const b of fx.banners) {
      b.vy = Math.min(b.vy + 30 * dt, 14); b.vx *= 1 - dt * 0.8;
      b.x += b.vx * dt; b.y = Math.min(G - 1, b.y + b.vy * dt); b.life -= dt;
      b.rot += (Math.sin(b.life * 3) * 0.6 - b.rot) * dt * 2;
    }
    fx.banners = fx.banners.filter((b) => b.life > 0);
    for (const b of fx.beams) {
      b.t += dt;
      if (Math.random() < 0.6) fx.parts.push({ x: b.x + (Math.random() - 0.5) * 5, y: G - Math.random() * 15, vx: 0, vy: -6 - Math.random() * 8, life: 0.5, max: 0.5, r: 0.3, col: '#e8f7ff', g: 0, spin: 0 });
    }
    fx.beams = fx.beams.filter((b) => b.t < b.max);
    for (const a of w.animals || []) {
      // earth flying as Little Sausage digs in or out
      if (a.kind === 'sausage' && (a.state === 'emerge' || a.state === 'dig') && Math.random() < 0.3) burst(a.x, G - 0.5, 1, { col: ['#6b4f32', '#4a3522'], speed: 10, up: 12, life: 0.6, r: 0.4, kind: 'chunk', g: 90 });
    }
    for (const q of fx.parts) {
      if (q.jit) {
        // bumping into each other: never quite a straight line
        q.vx += (Math.random() - 0.5) * q.jit * dt * 6; q.vy += (Math.random() - 0.5) * q.jit * dt * 6;
        q.vx -= q.vx * q.drag * dt; q.vy -= q.vy * q.drag * dt * 0.5;
        q.spin += dt * 9;
      }
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
      if (q.grow) q.r += q.grow * dt;
      if (q.y > WORLD.groundY && (q.kind === 'blood' || q.kind === 'milk')) {
        // blood (and milk) that lands soaks into the grass
        fx.stains.push({ x: q.x, r: q.r * (1 + Math.random()), life: q.kind === 'milk' ? 4 : 10, max: q.kind === 'milk' ? 4 : 10, col: q.kind === 'milk' ? '#f4f6f8' : undefined });
        q.life = 0;
      } else if (q.y > WORLD.groundY && q.kind !== 'smoke') { q.y = WORLD.groundY; q.vy *= -0.3; q.vx *= 0.6; }
    }
    fx.parts = fx.parts.filter((q) => q.life > 0);
    for (const st of fx.stains) st.life -= dt;
    fx.stains = fx.stains.filter((st) => st.life > 0);
    if (fx.stains.length > 300) fx.stains.splice(0, fx.stains.length - 300);
    fx.rays = fx.rays.filter((r) => (r.life -= dt) > 0);
    fx.cracks = fx.cracks.filter((c) => (c.life -= dt) > 0).slice(-6);
    for (const t of fx.texts) { t.life -= dt; t.y -= 8 * dt; }
    fx.texts = fx.texts.filter((t) => t.life > 0);
    fx.shake = Math.max(0, fx.shake - dt * 8);
    fx.flash = Math.max(0, fx.flash - dt);
    fx.dome = Math.max(0, fx.dome - dt * 2.5);
  }

  let w0 = null; // the world being drawn, for the helpers below
  function draw(w, frameT) {
    w0 = w;
    // the match's width: a new one (or a window of another shape) places the play area afresh
    useWidth(w.cfg.width);
    if (view.width !== WORLD.w) resize();
    const { s, ox, oy, box } = view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (shape) ctx.clearRect(0, 0, view.w, view.h); // the frame behind shows around the box
    ctx.fillStyle = '#10202e';
    ctx.fillRect(box[0], box[1], box[2], box[3]);
    const sx = (Math.random() - 0.5) * fx.shake, sy = (Math.random() - 0.5) * fx.shake;
    ctx.setTransform(s, 0, 0, s, ox + sx * s, oy + sy * s);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, WORLD.w, WORLD.h); ctx.clip();

    // sky: Classic keeps its one sunny afternoon; the other modes turn day to night with weather
    const living = w.cfg.dayNight || w.cfg.weather;
    let light = { night: 0, dark: 0, depth: 0 };
    if (living) light = sky.drawBack(ctx, w, frameT);
    else {
      const grad = ctx.createLinearGradient(0, 0, 0, G);
      grad.addColorStop(0, '#3d7fc9'); grad.addColorStop(0.55, '#8cc3ea'); grad.addColorStop(1, '#f6e4c3');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, WORLD.w, G);
      ctx.fillStyle = 'rgba(255,248,220,0.9)';
      ctx.beginPath(); ctx.arc(WORLD.w - 58, 44, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,248,220,0.18)';
      ctx.beginPath(); ctx.arc(WORLD.w - 58, 44, 16, 0, Math.PI * 2); ctx.fill();
    }

    // hills, whitened by settled snow
    hills ||= makeHills();
    const snowy = Math.min(1, light.depth / 1.5) * 0.75;
    const hillCols = snowy ? [mixHex('#9cc5a1', '#eef3f6', snowy), mixHex('#6fa877', '#e3eaee', snowy)] : ['#9cc5a1', '#6fa877'];
    hills.forEach((pts, i) => {
      ctx.fillStyle = hillCols[i];
      ctx.beginPath(); ctx.moveTo(-10, G);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(WORLD.w + 10, G); ctx.closePath(); ctx.fill();
    });
    // trees along the field edge
    ctx.fillStyle = '#4b8653';
    const trees = treesIn();
    for (const [x, hgt] of trees) { ctx.beginPath(); ctx.ellipse(x, G - hgt * 0.7, 3.2, hgt * 0.7, 0, 0, Math.PI * 2); ctx.fill(); }

    // clouds (behind everything that flies), fainter at night
    const cl = Math.round(255 * (1 - light.night * 0.55 - light.dark * 0.35));
    const cloudCol = living ? `rgba(${cl},${cl},${Math.min(255, cl + 12)},0.85)` : undefined;
    ctx.globalAlpha = 1 - light.night * 0.4;
    for (const c of w.clouds) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s); drawCloud(ctx, c.seed, cloudCol); ctx.restore();
    }
    ctx.globalAlpha = 1;

    // balloons rise from behind the hangar, so draw them first
    for (const b of w.balloons) {
      if (b.exploded) continue;
      ctx.save(); ctx.translate(b.x, b.y - 4); ctx.rotate(Math.sin(b.phase * 0.8) * 0.06); drawBalloon(ctx, b.rocket ? 1.7 : b.burn ? 0.6 : 0); ctx.restore();
      if (b.rocket && Math.random() < 0.8) puff(b.x, b.y + 6, 'rgba(90,90,90,0.4)', 1.4);
    }

    // ground
    ctx.fillStyle = '#5c9a45';
    ctx.fillRect(0, G, WORLD.w, WORLD.h - G);
    ctx.fillStyle = '#4b833a';
    ctx.fillRect(0, G, WORLD.w, 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 4; x < WORLD.w; x += 12) ctx.fillRect(x, G + 4, 6, 0.8);

    // blood (and milk, and scorch marks) soaked into the grass
    for (const st of fx.stains) {
      ctx.globalAlpha = Math.min(1, st.life / st.max * 2) * 0.75;
      ctx.fillStyle = st.col || '#8a0f14';
      ctx.beginPath(); ctx.ellipse(st.x, G + 0.6, st.r, Math.max(0.5, st.r * 0.22), 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // where the eagle hit the ground
    for (const c of fx.cracks) drawCrack(c);
    // chicken feed scattered on the grass
    for (const f of w.patches || []) {
      if (f.kind === 'nugget') {
        // a golden, breadcrumbed chicken nugget
        const s = Math.max(0.6, Math.sqrt(f.size || 1));
        ctx.fillStyle = '#d89a3a'; ctx.strokeStyle = '#a86b22'; ctx.lineWidth = 0.25;
        ctx.beginPath(); ctx.ellipse(f.x, G - 1.1 * s, 2.2 * s, 1.2 * s, 0.1, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f0c36a'; ctx.fillRect(f.x - s, G - 1.7 * s, 0.5, 0.4); ctx.fillRect(f.x + 0.6 * s, G - 1.4 * s, 0.5, 0.4);
        continue;
      }
      if (f.kind === 'egg') {
        ctx.fillStyle = '#fbfaf5'; ctx.beginPath(); ctx.ellipse(f.x, G - 0.2, 3, 0.8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffb21f'; ctx.beginPath(); ctx.ellipse(f.x + 0.4, G - 0.5, 1, 0.6, 0, 0, Math.PI * 2); ctx.fill();
        continue;
      }
      ctx.fillStyle = '#e8c35a';
      const n = 4 + f.food * 5;
      for (let i = 0; i < n; i++) {
        const r = ((i * 7919 + f.id * 104729) % 1000) / 1000, q = ((i * 3571 + f.id * 7) % 1000) / 1000;
        ctx.fillRect(f.x + (r - 0.5) * (6 + f.food * 1.5), G - 0.4 + q * 1.4, 0.7, 0.5);
      }
    }

    // Little Sausage's tunnels, under the grass, and his hole
    for (const tn of w.tunnels || []) {
      const x0 = Math.min(tn.x0, tn.x1), x1 = Math.max(tn.x0, tn.x1);
      ctx.globalAlpha = Math.min(1, tn.t / 4) * 0.9;
      ctx.fillStyle = '#3e2c1c';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0 - 2, G + 2.6, x1 - x0 + 4, 3.4, 1.7) : ctx.rect(x0 - 2, G + 2.6, x1 - x0 + 4, 3.4); ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (const c of w.craters || []) {
      if (!c.hole) continue;
      ctx.globalAlpha = Math.min(1, c.t / 3);
      ctx.fillStyle = '#6b4f32'; ctx.beginPath(); ctx.ellipse(c.x + 3.4, G - 0.2, 2.4, 1.1, 0, Math.PI, 0); ctx.fill(); // the dug-up earth
      ctx.fillStyle = '#1f160e'; ctx.beginPath(); ctx.ellipse(c.x, G + 0.5, 2.8, 1.1, 0, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // the putting green, under everything that stands on it
    if (w.green) drawGreen(w.green, w.cfg, frameT);

    // poops, from near misses: a swirl sized by the fright, capped with snow in winter
    for (const pp of w.poops || []) drawPoop(pp, frameT, w.weather ? w.weather.snow : 0);

    // hangar
    ctx.save(); ctx.translate(HUT.x, G); drawHangar(ctx); drawWindsock(ctx, frameT, w.weather ? w.weather.wind : 0); ctx.restore();
    if (living) { sky.drawSnow(ctx, trees, HUT); sky.shadeLand(ctx, light, hills[0]); }

    // the eagle, and the rays of its blast
    for (const e of w.eagles || []) if (!e.exploded) drawTheEagle(e, w.cfg);
    for (const r of fx.rays) {
      const t = 1 - r.life / r.max, n = 20;
      ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.spin + t * 0.4);
      ctx.globalAlpha = Math.min(1, r.life / r.max * 1.6);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r.r);
      g.addColorStop(0, 'rgba(255,250,200,0.9)'); g.addColorStop(0.4, 'rgba(255,220,90,0.5)'); g.addColorStop(1, 'rgba(255,200,60,0)');
      ctx.fillStyle = g;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, len = r.r * (0.4 + 0.6 * t) * (i % 2 ? 0.75 : 1);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a - 0.07) * len, Math.sin(a - 0.07) * len); ctx.lineTo(Math.cos(a + 0.07) * len, Math.sin(a + 0.07) * len); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, r.r * 0.3 * (1 - t), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Geordie's nightclub, round him while he dances
    if (w.club) {
      ctx.save(); ctx.translate(w.club.x, G);
      drawLasers(ctx, { k: w.club.k, t: frameT, night: light.night || 0 });
      drawClub(ctx, { k: w.club.k, t: frameT, night: light.night || 0 });
      ctx.restore();
    }

    // animals (and characters), and the beams that bring JLP
    drawBeams();
    for (const a of w.animals || []) drawAnimal(a);
    if (grazing.size > 16) for (const id of grazing.keys()) if (!(w.animals || []).some((g) => g.id === id)) grazing.delete(id);
    if (flaps.size > 16) for (const id of flaps.keys()) if (!(w.animals || []).some((g) => g.id === id)) flaps.delete(id);

    // the singer
    if (w.singer) drawTheSinger(w.singer);
    // the spectators and Mr. Dog
    if (w.green) drawGolfers(w.green, frameT);

    // hooks on their ropes, which bend and swing
    for (const k of w.hooks || []) {
      if (!k) continue;
      const p = w.planes[k.owner];
      const pts = k.pts || [{ x: p.x, y: p.y }, { x: p.x + wrapDx(p.x, k.x), y: k.y }];
      const shift = p.x - pts[0].x; // the rope is drawn hanging from where the plane is drawn
      const end = pts[pts.length - 1], prev = pts[pts.length - 2];
      for (const dx of [0, -WORLD.w, WORLD.w]) {
        const ox = dx + shift;
        ctx.strokeStyle = '#6b5233'; ctx.lineWidth = 0.45; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(p.x + dx, p.y);
        // a smooth curve through the rope's knots
        for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x + ox, pts[i].y, (pts[i].x + pts[i + 1].x) / 2 + ox, (pts[i].y + pts[i + 1].y) / 2);
        ctx.lineTo(end.x + ox, end.y); ctx.stroke();
        ctx.save(); ctx.translate(end.x + ox, end.y); ctx.rotate(Math.atan2(-(end.x - prev.x), end.y - prev.y)); drawHook(ctx); ctx.restore();
      }
    }

    // sacks of chicken feed on their way down
    for (const b of w.bags || []) {
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot); ctx.scale(0.9, 0.9); ctx.translate(0, 2.6); drawFeedBag(ctx); ctx.restore();
    }
    // golf balls
    for (const b of w.balls || []) { ctx.save(); ctx.translate(b.x, b.y); drawGolfBall(ctx); ctx.restore(); }
    // Geordie's drinks, flying
    for (const d of w.drinks || []) { ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.scale(1.3, 1.3); ctx.translate(0, 1.2); drawDrink(ctx, d.kind); ctx.restore(); }
    // music floating up out of the nightclub
    for (const n of w.notes || []) {
      ctx.save(); ctx.translate(n.x, n.y); ctx.globalAlpha = Math.min(1, n.life);
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(0.6, -1.8, 2.6, 0, Math.PI * 2); ctx.fill();
      drawNote(ctx, n.kind, NEON[(n.kind + Math.floor(n.sway)) % NEON.length]);
      ctx.restore();
    }
    // the Poop Flute's sludge, flying (a darker rim first, so a stream reads as one)
    const sludge = w.sludge || [];
    ctx.globalAlpha = 0.9;
    for (const q of sludge) drawSludgeBlob(ctx, q.x, q.y, q.r * 1.25, 0);
    ctx.globalAlpha = 1;
    sludge.forEach((q, i) => drawSludgeBlob(ctx, q.x, q.y, q.r, 1 + (i % 3)));
    // the pointer's flute and neck, in Auto Pilot mode
    if (w.pointerFlute) { const f = w.pointerFlute; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(-0.5 + Math.sin(frameT * 5) * 0.08); ctx.scale(1.3, 1.3); drawFlute(ctx); ctx.restore(); }
    if (w.mouseNeck) { const m = w.mouseNeck, hd = neckHead(m, m.x, m.y, w.cfg.neckLen); if (hd.l > 1) drawNeck(ctx, m.x, m.y, hd.x, hd.y, hd.ang + m.dir * Math.PI / 2, { bend: -m.dir * 0.5 * Math.sin(Math.PI * hd.k) }); }
    ctx.globalAlpha = 1;
    // banners that have come off, fluttering down
    for (const b of fx.banners) {
      ctx.save(); ctx.globalAlpha = Math.min(1, b.life); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
      drawBanner(ctx, { t: frameT, len: 0.5, turn: !!b.flip }); ctx.restore();
    }
    // eggs from the eagle
    for (const e of w.eggs || []) {
      ctx.fillStyle = '#f7f3ea'; ctx.strokeStyle = '#cfc6b4'; ctx.lineWidth = 0.2;
      ctx.beginPath(); ctx.ellipse(e.x, e.y, 1.1, 1.45, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // hot tea slopping out of cockpits, and cups and saucers flying
    ctx.fillStyle = '#8a5a2b';
    for (const d of w.teaDrops || []) { ctx.beginPath(); ctx.ellipse(d.x, d.y, 0.45, 0.6, Math.atan2(d.vy, d.vx) + Math.PI / 2, 0, Math.PI * 2); ctx.fill(); }
    for (const c of w.cups || []) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.scale(0.55, 0.55); ctx.translate(0, 1.8); drawTeacup(ctx); ctx.restore();
    }
    // the hook on the mouse pointer (Auto Pilot)
    if (w.mouseHook && w.pointer) {
      const k = w.mouseHook, pts = k.pts, end = pts[pts.length - 1], prev = pts[pts.length - 2];
      ctx.strokeStyle = '#6b5233'; ctx.lineWidth = 0.45;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
      ctx.lineTo(end.x, end.y); ctx.stroke();
      ctx.fillStyle = '#4a4f57'; ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, 0.8, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.translate(end.x, end.y); ctx.rotate(Math.atan2(-(end.x - prev.x), end.y - prev.y)); drawHook(ctx); ctx.restore();
    }

    // bullets
    for (const b of w.bullets) {
      const col = PLAYER_COLORS[b.owner % PLAYER_COLORS.length];
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath(); ctx.arc(b.x, b.y, 1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col.body; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.arc(b.x, b.y, 1.2, 0, Math.PI * 2); ctx.stroke();
    }

    // a plane sliced in two by a cup and saucer, falling in halves
    for (const h of fx.halves) {
      const col = PLAYER_COLORS[h.id % PLAYER_COLORS.length];
      ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot);
      // keep the half on one side of the cut
      ctx.save(); ctx.rotate(h.cut);
      ctx.beginPath(); ctx.rect(-20, h.side > 0 ? 0 : -20, 40, 20); ctx.restore();
      ctx.clip();
      ctx.rotate(-h.a); if (h.facing < 0) ctx.scale(1, -1);
      drawPlane(ctx, col, { engine: false, damaged: true });
      ctx.restore();
    }

    // smoke under planes
    for (const q of fx.parts) if (q.kind === 'smoke') drawPart(q);

    // planes
    for (const p of w.planes) {
      if (p.state === 'dead' || p.exploded) continue;
      props[p.id] = (props[p.id] || 0) + (p.engine ? 0.4 + p.throttle * 0.9 : 0.02);
      const col = PLAYER_COLORS[p.id % PLAYER_COLORS.length];
      // a little cough wobble as the climb strains the engine
      const cough = p.engine && p.strain > w.cfg.climbLimit * 0.6 ? (Math.random() - 0.5) * 0.08 : 0;
      for (const dx of [0, -WORLD.w, WORLD.w]) {
        const x = p.x + dx;
        if (x < -12 || x > WORLD.w + 12) continue;
        ctx.save();
        ctx.translate(x, p.y);
        ctx.rotate(-p.a + cough);
        // each plane is drawn one way round for good (player 2 mirrored), never flipped
        // mid-flight, so it flies upside down after half a loop, as a real plane would
        if (p.spawn.facing < 0) ctx.scale(1, -1);
        if (p.podT > 0) drawPod(ctx, col, { t: frameT, throttle: p.throttle });
        else drawPlane(ctx, p.burning ? SOOTY : col, { prop: props[p.id], engine: p.engine && p.state !== 'falling', throttle: p.throttle, damaged: p.state === 'falling' });
        if (p.tool === 'ear' && w.cfg.tools.includes('ear') && !(p.podT > 0) && p.state !== 'falling') drawStrappedEar(ctx, { fill: (p.ear || 0) / w.cfg.earNotes, t: frameT });
        if (p.sanchoT > 0) {
          ctx.restore(); ctx.save();
          // the "I am Sancho" banner, trailing behind (and the right way up)
          const ang = Math.atan2(p.vy || 0, p.vx || 0.01), tx = x - Math.cos(p.a) * 6, ty = p.y + Math.sin(p.a) * 6;
          ctx.translate(tx, ty); ctx.rotate(ang);
          drawBanner(ctx, { t: frameT, turn: Math.cos(ang) < 0 });
          ctx.restore(); ctx.save(); ctx.translate(x, p.y); ctx.rotate(-p.a + cough); if (p.spawn.facing < 0) ctx.scale(1, -1);
        }
        if (p.slimeT > 0) drawSlime(ctx, p.id + 1, Math.min(1, p.slimeT / (w.cfg.slimeTime * 0.4)));
        if (p.fluteT > 0) {
          // the pilot plays the Poop Flute, swaying with it
          ctx.save(); ctx.translate(3.6, -2.9); ctx.rotate(0.35 + Math.sin(frameT * 4.5) * 0.12); ctx.scale(0.42, 0.42); drawFlute(ctx); ctx.restore();
        }
        if (p.teaT > 0) {
          // a cup of tea in the cockpit, tipped up to the pilot's lips for a sip now and then
          const since = (performance.now() - (fx.sips[p.id] || -1e9)) / 1000;
          const tip = since < 0.5 ? Math.sin((since / 0.5) * Math.PI) : 0;
          ctx.save(); ctx.translate(1 - tip * 0.9, -2.2 - tip * 0.9); ctx.rotate(-tip * 0.9); ctx.scale(0.55, 0.55);
          drawTeacup(ctx, { steam: 1, t: frameT }); ctx.restore();
        }
        ctx.restore();
      }
      // the Giraffe Neck, swinging round out of the cockpit
      if (p.neck && p.state === 'air') {
        const hd = neckHead(p.neck, p.x, p.y, w.cfg.neckLen);
        if (hd.l > 1) {
          const since = (performance.now() - (fx.bonks[p.id] || -1e9)) / 1000;
          for (const dx of [0, -WORLD.w, WORLD.w]) {
            if (p.x + dx < -40 || p.x + dx > WORLD.w + 40) continue;
            drawNeck(ctx, p.x + dx, p.y - 1.5, hd.x + dx, hd.y, hd.ang + p.neck.dir * Math.PI / 2, { bend: -p.neck.dir * 0.5 * Math.sin(Math.PI * hd.k), bonk: since < 0.2 ? 1 - since / 0.2 : 0 });
          }
        }
      }
      // off the top of the screen: a marker with the height
      if (p.y < -6) {
        const x = Math.max(6, Math.min(WORLD.w - 6, p.x));
        ctx.fillStyle = col.body;
        ctx.beginPath(); ctx.moveTo(x, 1.5); ctx.lineTo(x - 3, 6); ctx.lineTo(x + 3, 6); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(20,30,40,0.7)';
        ctx.font = '600 4.5px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(String(Math.round(-p.y)), x, 11.5);
      }
    }

    // the dome over the putting green: you can only just see it, unless something hits it
    if (w.green) drawDome(w.green, w.cfg, frameT);

    // sparks and debris on top
    for (const q of fx.parts) if (q.kind !== 'smoke') drawPart(q);

    // rain, snow, storm clouds and lightning over everything; a little night over it all
    if (living) {
      sky.drawFront(ctx, w, drawCloud);
      if (light.night > 0.01) { ctx.fillStyle = `rgba(6,12,38,${light.night * 0.18})`; ctx.fillRect(0, 0, WORLD.w, WORLD.h); }
    }

    // +1 / -1 floating up from goats
    ctx.textAlign = 'center';
    for (const t of fx.texts) {
      ctx.font = t.big ? '900 12px system-ui, sans-serif' : '800 7px system-ui, sans-serif';
      ctx.globalAlpha = Math.min(1, t.life * 1.5);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillText(t.text, t.x + 0.5, t.y + 0.5);
      ctx.fillStyle = t.col; ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    // scores along the bottom: player 1 left, player 2 right
    drawHud(w);

    // Star Wars on VHS: PLAY (or EJECT) in the corner, and the tape tracking for a moment
    if (fx.vhs) {
      const v = fx.vhs, k = 1 - v.t / v.max;
      if (k < 0.35) {
        for (let i = 0; i < 5; i++) {
          const y = (Math.random() * WORLD.h) | 0;
          ctx.fillStyle = `rgba(255,255,255,${0.08 + Math.random() * 0.12})`; ctx.fillRect(0, y, WORLD.w, 0.6 + Math.random() * 2.5);
        }
      }
      if (Math.floor(v.t * 3) % 2 === 0 || k < 0.6) {
        ctx.font = '700 7px ui-monospace, Menlo, Consolas, monospace'; ctx.textAlign = 'left';
        const x = v.id % 2 ? WORLD.w - 46 : 8;
        ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillText(v.text, x + 0.5, 14.5);
        ctx.fillStyle = '#f4f4f4'; ctx.fillText(v.text, x, 14);
      }
    }

    if (fx.flash > 0) { ctx.fillStyle = `rgba(${fx.flashCol},${Math.min(0.8, fx.flash * 2)})`; ctx.fillRect(0, 0, WORLD.w, WORLD.h); }
    ctx.restore();

    if (view.ext) drawAround(w, frameT, living, light, hillCols, cloudCol, sx, sy);
  }

  /** Around the play area, when the game fills more than it: the same sky, hills, trees and
   *  ground going on, at the same time of day and in the same weather (nothing flies there). */
  function drawAround(w, frameT, living, light, hillCols, cloudCol, sx, sy) {
    const { s, ox, oy, box, ext } = view, { x0, y0, x1, y1 } = ext;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath(); ctx.rect(box[0], box[1], box[2], box[3]); ctx.clip();
    ctx.setTransform(s, 0, 0, s, ox + sx * s, oy + sy * s);
    // a pixel over the play area's edge, so no seam shows between the two
    const e = 1 / s;
    ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.rect(e, e, WORLD.w - 2 * e, WORLD.h - 2 * e); ctx.clip('evenodd');
    if (living) sky.drawBack(ctx, w, frameT, ext);
    else {
      const grad = ctx.createLinearGradient(0, 0, 0, G);
      grad.addColorStop(0, '#3d7fc9'); grad.addColorStop(0.55, '#8cc3ea'); grad.addColorStop(1, '#f6e4c3');
      ctx.fillStyle = grad; ctx.fillRect(x0, y0, x1 - x0, G - y0);
    }
    wide.hills.forEach((pts, i) => {
      ctx.fillStyle = hillCols[i];
      ctx.beginPath(); ctx.moveTo(x0, G);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(x1, G); ctx.closePath(); ctx.fill();
    });
    ctx.fillStyle = '#4b8653';
    for (const [x, hgt] of wide.trees) { ctx.beginPath(); ctx.ellipse(x, G - hgt * 0.7, 3.2, hgt * 0.7, 0, 0, Math.PI * 2); ctx.fill(); }
    // the clouds go round every WORLD.w + 80 (see the simulation): repeat them that far apart, so
    // one leaving the play area carries on, and none jumps where it wraps
    const lap = WORLD.w + 80;
    ctx.globalAlpha = 1 - light.night * 0.4;
    for (const c of w.clouds) {
      for (let x = c.x + Math.floor((x0 - 40 - c.x) / lap) * lap; x < x1 + 40; x += lap) {
        ctx.save(); ctx.translate(x, c.y); ctx.scale(c.s, c.s); drawCloud(ctx, c.seed, cloudCol); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#5c9a45';
    ctx.fillRect(x0, G, x1 - x0, y1 - G);
    ctx.fillStyle = '#4b833a';
    ctx.fillRect(x0, G, x1 - x0, 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 4 + Math.floor((x0 - 4) / 12) * 12; x < x1; x += 12) ctx.fillRect(x, G + 4, 6, 0.8);
    if (living) {
      sky.drawSnow(ctx, wide.trees, null, x0, x1);
      sky.shadeLand(ctx, light, wide.hills[0], y1);
      if (light.night > 0.01) { ctx.fillStyle = `rgba(6,12,38,${light.night * 0.18})`; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }
    }
    ctx.restore();
  }

  /** Cornflakes stuck all over an animal or a character (r and cy: its size and middle). */
  function drawFlakesOn(a, r, cy) {
    if (!(a.flakes > 0)) return;
    const n = Math.ceil(7 * Math.min(1, a.flakes / (w0.cfg.flakeStick * 0.6)));
    const jig = a.state === 'shakeOff' ? Math.sin(performance.now() / 22) * r * 0.15 : 0;
    for (let i = 0; i < n; i++) {
      const u = ((a.id * 37 + i * 53) % 100) / 100, v = ((a.id * 11 + i * 71) % 100) / 100;
      ctx.save(); ctx.translate(a.x + (u - 0.5) * r * 1.6 + jig, a.y - (a.hop || 0) - cy * (0.6 + v * 1.1)); ctx.rotate(i * 1.9); ctx.scale(0.9, 0.75);
      drawFlake(ctx, FLAKES[i % FLAKES.length]); ctx.restore();
    }
  }

  function drawAnimal(a) {
    if (a.state === 'dead' || a.exploded) return;
    if (KINDS[a.kind].folk) {
      const k = KINDS[a.kind];
      // a character shaking off cornflakes jiggles about
      ctx.save(); if (a.state === 'shakeOff') ctx.translate(Math.sin(performance.now() / 22) * 0.6, 0);
      drawFolk(a); ctx.restore();
      drawFlakesOn(a, k.r, k.cy + (k.half || 0) * 0.5);
      return;
    }
    const soot = a.state === 'burnt', red = !!a.red && !soot;
    const flying = a.state === 'flung' || a.state === 'hooked' || a.state === 'cling' || a.state === 'flyup';
    const sz = a.size || 1;
    const cy = KINDS[a.kind].cy * sz, r = KINDS[a.kind].r * sz;
    // a scalded animal's last moments: it rears up to salute, then keels over (about its feet)
    const dir = a.dir || 1;
    const rear = a.state === 'salute' ? -dir * 0.45 : 0;
    const lying = a.state === 'keel' || a.state === 'fallen';
    const mad = a.state === 'mad';
    ctx.save();
    ctx.translate(a.x + (mad ? (Math.random() - 0.5) * 0.4 : 0), a.y - (a.hop || 0));
    if (a.state === 'charmed') ctx.rotate(Math.sin(a.phase * 1.6) * 0.16); // swaying to the flute
    else if (a.state === 'shakeOff') ctx.rotate(Math.sin(performance.now() / 22) * 0.2); // shaking off cornflakes
    else if (a.state === 'aim' || a.state === 'blast') {
      // bum up at the sky, tipped over its front feet, shaking with the effort
      const k = a.state === 'aim' ? Math.min(1, (0.8 - a.t) / 0.35) : 1, piv = dir * r * 0.6;
      if (a.state === 'blast') ctx.translate((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.3);
      ctx.translate(piv, 0); ctx.rotate(dir * (a.elev || 0) * k); ctx.translate(-piv, 0);
    } else if (rear) { ctx.translate(0, -r * Math.abs(Math.sin(rear)) * 0.6); ctx.rotate(rear); }
    else if (a.dizzy > 0 && !flying) ctx.rotate(Math.sin(performance.now() / 160) * 0.12 * Math.min(1, a.dizzy)); // swaying, dizzy
    else if (flying || a.rot) { ctx.translate(0, -cy); ctx.rotate(a.rot || 0); ctx.translate(0, cy); }
    const s = (a.kind === 'goat' ? 1.2 : 1) * sz;
    ctx.scale(dir * s, s);
    const still = a.state === 'stare' || a.state === 'flag' || a.state === 'salute' || lying;
    if (a.kind === 'goat') {
      const down = a.state === 'graze' && !a.hop ? 1 : 0;
      const head = (grazing.get(a.id) ?? 0) + (down - (grazing.get(a.id) ?? 0)) * 0.08;
      grazing.set(a.id, head);
      drawGoat(ctx, { phase: still ? 0 : a.phase, run: a.hop > 0 || flying ? 1 : 0, graze: head, soot, red });
    } else if (a.kind === 'chicken') {
      const mode = flying || a.state === 'panic' || a.state === 'blast' || mad ? 'panic' : a.state === 'peck' ? 'peck' : a.state === 'dazed' || soot || still ? 'idle' : 'walk';
      drawChicken(ctx, { phase: flying && a.state !== 'cling' ? a.phase + flap(a, 0.4) : a.phase * (a.state === 'cling' ? 3 : 1), mode: a.state === 'eat' ? 'peck' : mode, soot, red });
    } else if (a.kind === 'chick') drawChick(ctx, { phase: still ? 0 : a.phase, soot, red });
    else if (a.kind === 'cow') {
      const shocked = a.state === 'shock' || a.state === 'drain';
      // the cow turns to look straight out at you for her finale
      const front = a.state === 'chew' || a.state === 'stare' || a.state === 'flag' || a.state === 'salute';
      const mode = a.state === 'eat' ? 'eat' : front ? 'chew' : shocked || lying || a.state === 'blast' || a.state === 'aim' ? 'wide' : 'walk';
      drawCow(ctx, { phase: flying || a.state === 'flee' || mad ? a.phase + flap(a, 0.5) : a.phase, mode, soot, red, wide: a.state === 'flee' || mad });
    }
    ctx.restore();
    drawFlakesOn(a, r, cy);
    if (a.state === 'dazed' || a.dizzy > 0) {
      // seeing stars
      const t = performance.now() / 300;
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 3; i++) {
        const ang = t + (i * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.arc(a.x + Math.cos(ang) * 3, a.y - cy * 2 - 2 + Math.sin(ang) * 0.8, 0.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (a.state === 'stare') {
      // it stops, and turns to look at you
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '800 5px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('…', a.x, a.y - cy * 2 - 2);
    }
    if (a.state === 'flag' || a.state === 'salute' || lying) {
      // a little British flag: waved about, then stuck in the ground beside it
      const k = 0.35 + r * 0.1, t = performance.now() / 1000;
      ctx.save();
      if (a.state === 'flag') {
        ctx.translate(a.x + dir * r * 0.9, a.y - cy * 1.1); ctx.rotate(Math.sin(t * 7) * 0.45);
      } else ctx.translate(a.x + dir * (r + 2.5 * k), a.y);
      ctx.scale(k, k);
      drawUnionFlag(ctx, { wave: t * (a.state === 'flag' ? 9 : 3) });
      ctx.restore();
    }
  }

  /** The characters of Mr. Dog Fan Club. */
  function drawFolk(a) {
    const t = performance.now() / 1000;
    const soot = a.state === 'burnt';
    const flying = a.state === 'flung' || a.state === 'hooked';
    const cy = KINDS[a.kind].cy;
    ctx.save();
    ctx.translate(a.x, a.y);
    if (a.dizzy > 0 && !flying) ctx.rotate(Math.sin(t * 6) * 0.12 * Math.min(1, a.dizzy));
    else if (flying) { ctx.translate(0, -cy); ctx.rotate(a.rot || 0); ctx.translate(0, cy); }
    if (a.state === 'beamin' || a.state === 'beamout') {
      // shimmering in (or out) of existence
      const k = a.state === 'beamin' ? 1 - Math.max(0, a.t) / 1.6 : Math.max(0, a.t) / 1.4;
      ctx.globalAlpha = Math.max(0, Math.min(1, k * 1.3 - 0.15)) * (0.75 + Math.random() * 0.25);
    }
    ctx.scale(a.dir || 1, 1);
    if (a.kind === 'sausage') {
      // in his hole, only what's above the grass shows (unless he's in his tunnel)
      const holed = a.state === 'emerge' || a.state === 'dig' || a.state === 'peek' || a.state === 'hide';
      if (holed) { ctx.beginPath(); ctx.rect(-10, -20 - a.y + G, 20, 20 + 0.3); ctx.clip(); }
      if (a.state === 'hide') { ctx.restore(); return; }
      if (a.state === 'roll' || a.state === 'dive' || a.state === 'curl') {
        // spinning about his middle
        const mid = a.state === 'roll' || (a.curl || 0) > 0.5 ? 2.4 : SAUSAGE_MID;
        ctx.translate(0, -mid); ctx.rotate((a.rot || 0) * (a.dir || 1)); ctx.translate(0, mid);
      }
      if (a.state === 'peek' || a.state === 'emerge' || a.state === 'dig') { ctx.translate(2.6, 0); ctx.rotate(-1.25); }
      const curl = a.state === 'roll' ? 1 : a.state === 'curl' || a.state === 'dive' ? a.curl || 0 : 0;
      drawSausage(ctx, { arch: a.state === 'inch' || a.state === 'burrow' || a.state === 'dig' ? a.arch || 0 : 0, curl, t, wide: a.state === 'curl' || a.state === 'dive' || a.state === 'peek' ? 1 : 0.3, look: Math.sin(t * 2.3), soot });
    } else if (a.kind === 'jayel') {
      const mode = { look: 'look', scan: 'scan', shake: 'shake', facepalm: 'facepalm', sip: 'sip' }[a.state] || 'stand';
      const dur = { scan: 4, sip: 3.6, facepalm: 2.2, shake: 1.6 }[a.state] || 1;
      drawJayEl(ctx, { mode, t, k: Math.max(0, 1 - Math.max(0, a.t) / dur), soot });
    } else if (a.kind === 'geordie') {
      const mode = a.state === 'enter' || a.state === 'leave' ? 'walk' : { dance: 'dance', drink: 'drink', rage: 'rage', throw: 'throw', ko: 'ko', stagger: 'stagger', stumble: 'stumble', vomit: 'vomit' }[a.state] || 'stand';
      const dur = { drink: 1.6, throw: 0.7, rage: 1, stumble: 1.8 }[a.state] || 1;
      drawGeordie(ctx, { mode, t: t + a.id * 0.13, k: Math.max(0, 1 - Math.max(0, a.t) / dur), drink: a.drink, walk: a.phase, soot });
    } else if (a.kind === 'sancho') {
      const mode = a.state === 'enter' || a.state === 'leave' || a.state === 'strut' ? 'strut' : { shrug: 'shrug', offer: 'offer', ko: 'ko', ask: 'ask', play: 'play' }[a.state] || 'stand';
      const dur = { shrug: 1.8, offer: 2.2, ask: 2.4, play: SANCHO_PLAY }[a.state] || 1;
      const since = (performance.now() - (fx.plucks[a.id] || -1e9)) / 1000;
      drawSancho(ctx, { mode, t, walk: a.phase, k: Math.max(0, 1 - Math.max(0, a.t) / dur), pluck: since < 0.15 ? 1 - since / 0.15 : 0, soot });
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    const top = a.kind === 'sausage' ? 4 : cy * 2 + 2;
    if (a.state === 'dazed' || a.dizzy > 0 || a.state === 'ko') {
      // seeing stars
      const sx = a.state === 'ko' ? a.x - (a.dir || 1) * (a.kind === 'sancho' ? 14 : 11) : a.x, sy = a.state === 'ko' ? a.y - 2.5 : a.y - top;
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 3; i++) {
        const ang = t * 3.3 + (i * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.arc(sx + Math.cos(ang) * 2.4, sy + Math.sin(ang) * 0.7, 0.45, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (a.kind === 'sancho' && a.state === 'ask' && a.t < 2.2) {
      // "Are you Sancho?"
      const dir = a.dir || 1, bx = Math.max(24, Math.min(WORLD.w - 24, a.x + dir * 10)), by = a.y - 24;
      ctx.font = '700 3.6px system-ui, sans-serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText('Are you Sancho?').width + 3;
      ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.strokeStyle = '#4a1a6b'; ctx.lineWidth = 0.3;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx - tw / 2, by - 3.6, tw, 5.2, 1.4) : ctx.rect(bx - tw / 2, by - 3.6, tw, 5.2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx - dir * 3, by + 1.6); ctx.lineTo(a.x + dir * 1.5, a.y - 17.5); ctx.lineTo(bx - dir * 0.5, by + 1.6); ctx.fill();
      ctx.fillStyle = '#4a1a6b'; ctx.fillText('Are you Sancho?', bx, by);
    }
  }

  function drawBeams() {
    for (const b of fx.beams) {
      const k = b.t / b.max, a = Math.sin(Math.min(1, k) * Math.PI) * 0.55;
      const g = ctx.createLinearGradient(0, 0, 0, G);
      g.addColorStop(0, BEAM + '0)'); g.addColorStop(0.5, BEAM + a * 0.5 + ')'); g.addColorStop(1, BEAM + a + ')');
      ctx.fillStyle = g; ctx.fillRect(b.x - 3.2, 0, 6.4, G);
      ctx.fillStyle = BEAM + a * 0.8 + ')'; ctx.beginPath(); ctx.ellipse(b.x, G, 4.5, 1, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawTheEagle(e, cfg) {
    let flap = e.flapping ? Math.sin(e.phase) : 0.15, glow = 0, look = 0, beak = 0, rot = 0;
    if (e.state === 'perch') {
      // sitting up in the air, wings beating slowly, head turning this way and that
      const k = 1 - e.t / cfg.eaglePerch;
      rot = -1.05 * Math.min(1, k * 5);
      flap = 0.35 + Math.sin(e.phase) * 0.35;
      look = Math.sin(k * Math.PI * 3.2) * (k > 0.45 && k < 0.7 ? -1 : 1);
    } else if (e.state === 'hover') { glow = 1 - e.t / 1.1; flap = Math.sin(e.phase); rot = -0.5 * e.t / 1.1; }
    else if (e.state === 'squawk') { beak = 1; flap = 0.9 + Math.sin(e.phase) * 0.1; rot = -0.6; }
    else if (e.state === 'dive') { rot = Math.atan2(e.vy, Math.abs(e.vx)); flap = -0.25; }
    else if (e.state === 'dead') { rot = e.rot; flap = Math.sin(e.age * 20) * 0.6; beak = 1; }
    ctx.save(); ctx.translate(e.x, e.y); ctx.scale(e.dir * 1.15, 1.15); ctx.rotate(rot);
    drawEagle(ctx, { flap, glow, look, beak, sit: e.state === 'perch' || e.state === 'hover' || e.state === 'squawk' ? -rot : 0 });
    ctx.restore();
    if (e.state === 'dive') {
      // speed lines streaming off it
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.5;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(e.x + i * 3, e.y - 10); ctx.lineTo(e.x + i * 3 - e.vx * 0.08, e.y - 10 - e.vy * 0.12); ctx.stroke(); }
    }
  }

  function makeCrack(x, r) {
    // jagged cracks running out across the grass and down into the earth
    const lines = [];
    for (let i = 0; i < 7; i++) {
      const dir = i % 2 ? 1 : -1, pts = [[x, G]];
      let px = x, py = G;
      const len = r * (0.5 + Math.random() * 0.9), down = i < 3 ? 0.9 : 0.25;
      while (Math.abs(px - x) < len && py < WORLD.h) {
        px += dir * (2 + Math.random() * 4); py += Math.random() * 3 * down;
        pts.push([px, py]);
      }
      lines.push(pts);
    }
    return { x, r, lines, life: 45 };
  }

  function drawCrack(c) {
    ctx.globalAlpha = Math.min(1, c.life / 5);
    ctx.fillStyle = '#2b2219';
    ctx.beginPath(); ctx.ellipse(c.x, G + 0.5, c.r * 0.35, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2b2219'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const pts of c.lines) {
      ctx.lineWidth = 0.9;
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawTheSinger(s) {
    const t = s.age;
    if (s.state !== 'down') {
      ctx.save(); ctx.translate(s.x, G); ctx.scale(s.dir, 1);
      drawSinger(ctx, { t, mode: s.state === 'run' ? 'run' : 'sing' });
      ctx.restore();
      // notes drift up while she sings
      if (s.state === 'sing') {
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '700 5px system-ui, sans-serif'; ctx.textAlign = 'center';
        for (let i = 0; i < 3; i++) {
          const k = ((t * 0.6 + i / 3) % 1);
          ctx.globalAlpha = 1 - k;
          ctx.fillText(i % 2 ? '♪' : '♫', s.x + Math.sin(k * 6 + i) * 6 + (i - 1) * 4, G - 22 - k * 30);
        }
        ctx.globalAlpha = 1;
      }
      return;
    }
    // zapped: her head pops off and rolls away; a moment later she drops the mic and keels over
    const fall = Math.max(0, Math.min(1, (s.t - 0.5) * 1.6));
    ctx.save(); ctx.translate(s.x, G); ctx.scale(s.dir, 1);
    drawSinger(ctx, { t: 0, mode: 'down', head: false, fall: fall * fall });
    ctx.restore();
    // the mic on the grass
    ctx.fillStyle = '#888'; ctx.strokeStyle = '#333'; ctx.lineWidth = 0.45;
    const mx = s.x + s.dir * 3.5;
    ctx.beginPath(); ctx.moveTo(mx, G - 0.5); ctx.lineTo(mx + 1.4, G - 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(mx + 1.7, G - 0.9, 0.55, 0, Math.PI * 2); ctx.fill();
    // the head (the world moves it: it rolls, and can be hooked and thrown)
    const hd = s.head || { x: s.x, y: G - 2, rot: 0 };
    const hx = hd.x, hy = hd.y, rot = hd.rot;
    drawSingerHead(ctx, hx, hy, 0, rot);
  }

  function drawGreen(g, cfg, t) {
    const rise = Math.min(1, g.t / 1.2);
    const fade = g.t > GREEN.fade ? Math.max(0, 1 - (g.t - GREEN.fade) / (GREEN.end - GREEN.fade)) : 1;
    const R = 30 * (rise < 1 ? 1 - (1 - rise) ** 3 : 1);
    ctx.save(); ctx.globalAlpha = fade;
    // a nice mown green, in stripes
    ctx.save();
    ctx.beginPath(); ctx.ellipse(g.x, G + 0.6, R, 2.6, 0, 0, Math.PI * 2); ctx.clip();
    for (let i = -8; i < 8; i++) { ctx.fillStyle = i % 2 ? '#6fd06a' : '#5fc25a'; ctx.fillRect(g.x + i * 4, G - 3, 4, 7); }
    ctx.restore();
    ctx.fillStyle = '#7ee07a'; ctx.fillRect(g.x - R * 0.98, G - 0.3, R * 1.96, 0.6);
    // the hole, and the flag rising out of it
    ctx.fillStyle = '#1f2a1b'; ctx.beginPath(); ctx.ellipse(g.hx, G + 0.2, 1.3 * rise, 0.45, 0, 0, Math.PI * 2); ctx.fill();
    const up = g.t < GREEN.fade ? Math.min(1, g.t / 1) : Math.max(0, 1 - (g.t - GREEN.fade) / 1.2);
    ctx.save(); ctx.translate(g.hx + 0.9, G); drawPin(ctx, { h: 15 * up, t }); ctx.restore();
    if (g.ball) { ctx.save(); ctx.translate(g.ball.x, G - 0.6); drawGolfBall(ctx); ctx.restore(); }
    ctx.restore();
  }

  function drawGolfers(g, t) {
    const fade = g.t > GREEN.end - 1 ? Math.max(0, GREEN.end - g.t) : 1;
    ctx.save(); ctx.globalAlpha = fade;
    for (const sp of g.crowd) {
      if (g.t < GREEN.crowd + sp.delay) continue;
      ctx.save(); ctx.translate(sp.x, G); ctx.scale(sp.dir, 1);
      drawSpectator(ctx, { look: sp.look, walk: sp.walk, moving: sp.moving, clap: sp.clap, t });
      ctx.restore();
    }
    const d = g.dog;
    if (d.state !== 'away') {
      ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.dir, 1);
      if (d.state === 'fly') {
        // along his line of flight, with speed lines streaming off him
        ctx.translate(0, -7); ctx.rotate(Math.atan2(d.vy || 0, Math.abs(d.vx || 1))); ctx.translate(0, 7);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.4;
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-6, -7 + i * 2); ctx.lineTo(-16 - Math.random() * 4, -7 + i * 2); ctx.stroke(); }
      }
      const swing = d.state === 'putt' ? Math.sin(Math.min(1, (g.t - GREEN.putt) / 0.6) * Math.PI * 1.5 - Math.PI * 0.5) : 0;
      drawMrDog(ctx, { mode: d.state, t, swing, walk: d.walk });
      ctx.restore();
    }
    ctx.restore();
  }

  function drawDome(g, cfg, t) {
    if (g.t > GREEN.fade + 1) return;
    const R = cfg.domeR, rise = Math.min(1, g.t / 1.2);
    const a = (0.05 + fx.dome * 0.35) * rise * Math.min(1, Math.max(0, GREEN.fade + 1 - g.t));
    ctx.save();
    ctx.beginPath(); ctx.ellipse(g.x, G, R, R / 0.9, 0, Math.PI, Math.PI * 2);
    ctx.fillStyle = `rgba(200,235,255,${a * 0.5})`; ctx.fill();
    ctx.strokeStyle = `rgba(230,245,255,${a * 2})`; ctx.lineWidth = 0.4; ctx.stroke();
    // a faint shimmer runs over it
    const k = (t * 0.4) % 1;
    ctx.beginPath(); ctx.ellipse(g.x, G, R, R / 0.9, 0, Math.PI + k * Math.PI * 0.8, Math.PI + k * Math.PI * 0.8 + 0.35);
    ctx.strokeStyle = `rgba(255,255,255,${a * 3})`; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.restore();
  }

  function drawPoop(pp, t, snowing) {
    const s = 0.28 * pp.amt; // straight in proportion to how much came out
    const fade = Math.min(1, pp.t / 1.5);
    ctx.save(); ctx.globalAlpha = fade; ctx.translate(pp.x, G + 0.3);
    // three coils and a tip
    const coils = [[0, 0, 2.6, 1.15], [0.15, -1.55, 2.0, 0.95], [-0.1, -2.85, 1.35, 0.8]];
    ctx.fillStyle = '#5b3a1f';
    for (const [cx, cy, rx, ry] of coils) { ctx.beginPath(); ctx.ellipse(cx * s, cy * s, rx * s, ry * s, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(-0.8 * s, -3.2 * s); ctx.quadraticCurveTo(0.2 * s, -4.9 * s, 0.9 * s, -4.4 * s); ctx.quadraticCurveTo(0.5 * s, -3.4 * s, 0.9 * s, -3.0 * s); ctx.fill();
    ctx.fillStyle = 'rgba(150,100,60,0.55)';
    for (const [cx, cy, rx, ry] of coils) { ctx.beginPath(); ctx.ellipse((cx - rx * 0.35) * s, (cy - ry * 0.35) * s, rx * 0.35 * s, ry * 0.3 * s, -0.2, 0, Math.PI * 2); ctx.fill(); }
    if (pp.snow > 0.02) {
      // a cap of snow on top, and the slopes
      ctx.globalAlpha = fade * Math.min(1, pp.snow * 1.4);
      ctx.fillStyle = '#f7fbff';
      ctx.beginPath(); ctx.ellipse(0.1 * s, -3.4 * s, 1.5 * s, (0.6 + pp.snow * 0.5) * s, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.1 * s, -1.9 * s, 2.0 * s, 0.45 * s * pp.snow, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -0.6 * s, 2.5 * s, 0.4 * s * pp.snow, 0, Math.PI, Math.PI * 2); ctx.fill();
    }
    if (pp.snow > 0.05 || snowing > 0.3) {
      // still warm: a little steam curls up off the top
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.35 + i / 3 + pp.id * 0.13) % 1;
        ctx.globalAlpha = fade * 0.35 * Math.sin(k * Math.PI);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(Math.sin(k * 6 + i * 2 + pp.id) * 1.2 * s, -4.6 * s - k * (5 + 3 * s), (0.6 + k * 1.6) * Math.max(0.6, Math.sqrt(s)), 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawPart(q) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = q.kind === 'smoke' ? a * 0.9 : Math.min(1, a * 1.5);
    ctx.fillStyle = q.col;
    if (q.kind === 'flake') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.spin); ctx.scale(q.r * 1.6, q.r * 1.3); drawFlake(ctx, q.col); ctx.restore(); }
    else if (q.kind === 'note') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(Math.sin(q.life * 4) * 0.3); ctx.scale(q.r, q.r); drawNote(ctx, q.n, q.col); ctx.restore(); }
    else if (q.kind === 'chunk') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.spin += 0.2); ctx.fillRect(-q.r, -q.r / 2, q.r * 2, q.r); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }

  const icons = [];
  function drawHud(w) {
    icons.length = 0;
    const y = WORLD.groundY + (WORLD.h - WORLD.groundY) / 2 + 3;
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textBaseline = 'alphabetic';
    w.planes.forEach((p, i) => {
      const col = PLAYER_COLORS[i % PLAYER_COLORS.length];
      const right = i % 2 === 1;
      const slot = Math.floor(i / 2);
      const x = right ? WORLD.w - 8 - slot * 40 : 8 + slot * 40;
      ctx.textAlign = right ? 'right' : 'left';
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillText(String(p.score), x + 0.6, y + 0.6);
      ctx.fillStyle = col.wing; ctx.fillText(String(p.score), x, y);
      // throttle gauge and engine light
      const gx = right ? x - 26 : x + 18;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(gx, y - 7, 8, 2);
      ctx.fillStyle = col.body; ctx.fillRect(gx, y - 7, 8 * p.throttle, 2);
      const strain = Math.min(1, p.strain / w.cfg.climbLimit);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(gx, y - 3.5, 8, 2);
      ctx.fillStyle = strain > 0.7 ? '#ff6b35' : '#f2c14e'; ctx.fillRect(gx, y - 3.5, 8 * strain, 2);
      ctx.fillStyle = p.state === 'dead' ? '#555' : p.engine ? '#7bd389' : (Math.floor(performance.now() / 200) % 2 ? '#ff4d4d' : '#552222');
      ctx.beginPath(); ctx.arc(gx + 11, y - 3.8, 1.5, 0, Math.PI * 2); ctx.fill();
      // the tool picked
      // the tool picked (in Auto Pilot, the pointer's tool, on both)
      const tool = w.noPlayers && w.cfg.tools.length ? w.mouseTool : p.tool;
      if (tool) {
        const ix = right ? gx - 9 : gx + 15, iy = y - 9.5;
        icons.push([ix, iy]);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(ix, iy, 8, 8, 1.6) : ctx.rect(ix, iy, 8, 8); ctx.fill();
        drawToolIcon(ctx, tool, ix + 4, iy + 4, 1);
        // how full Data's Left Ear is
        if (tool === 'ear' && !w.noPlayers) {
          const mx = right ? ix - 3 : ix + 9.5, f = Math.min(1, (p.ear || 0) / w.cfg.earNotes);
          ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(mx, iy, 1.6, 8);
          ctx.fillStyle = NEON[0]; ctx.fillRect(mx, iy + 8 * (1 - f), 1.6, 8 * f);
        }
      }
    });
  }

  /** Convert CSS pixels in the canvas to a world point (for clicks). */
  const toWorld = (cx, cy) => {
    const dpr = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
    return [(cx * dpr - view.ox) / view.s, (cy * dpr - view.oy) / view.s];
  };

  /** Convert a world point to CSS pixels in the canvas (for overlays). */
  const toScreen = (x, y) => {
    const dpr = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
    return [(view.ox + x * view.s) / dpr, (view.oy + y * view.s) / dpr];
  };

  /** Is the world point on a toy box icon by the scores? `k` widens it for a finger. */
  const toolIconAt = (x, y, k = 1) => {
    return icons.some(([ix, iy]) => Math.abs(x - ix - 4) < 4 * k + 1 && Math.abs(y - iy - 4) < 4 * k + 1);
  };

  /** Keep to another shape (0: fill the canvas). */
  const setShape = (k) => { shape = k; resize(); };

  return { resize, setShape, draw, onEvents, stepFx, toScreen, toWorld, toolIconAt, skyBodyAt: (x, y, k) => sky.bodyAt(x, y, k), fx, get view() { return view; } };
}

/** A tool's little picture, centred on (x, y), about 6 units across at scale 1. */
export function drawToolIcon(ctx, kind, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (kind === 'hook') {
    ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-1.5, -3.2); ctx.quadraticCurveTo(1.6, -2, 0.4, -0.8); ctx.stroke();
    ctx.translate(0.4, -0.9); ctx.scale(1.15, 1.15);
    ctx.fillStyle = '#c9ced6'; ctx.beginPath(); ctx.arc(0, -0.6, 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c9ced6'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(0, -0.4); ctx.lineTo(0, 2.2); ctx.arc(-1.1, 2.2, 1.1, 0, Math.PI * 0.95); ctx.stroke();
  } else if (kind === 'feed') { ctx.translate(0, 2.8); ctx.scale(1.05, 1.05); drawFeedBag(ctx); }
  else if (kind === 'golf') { ctx.translate(-0.4, 3); drawCornflakeBox(ctx); }
  else if (kind === 'tea') { ctx.translate(-0.3, 2.4); ctx.scale(0.95, 0.95); drawTeacup(ctx, { steam: 1, t: performance.now() / 1000 }); }
  else if (kind === 'ear') { ctx.scale(1.25, 1.25); drawEar(ctx); }
  else if (kind === 'vhs') { ctx.scale(0.95, 0.95); drawVhs(ctx); }
  else if (kind === 'flute') drawFluteIcon(ctx, performance.now() / 1000);
  else if (kind === 'neck') drawNeckIcon(ctx);
  ctx.restore();
}

export { pitchOf };
