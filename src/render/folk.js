// Vector art for Mr. Dog Fan Club: Little Sausage, JLP, Geordie Clubber, Sancho, the
// drinks Geordie throws, the "I am Sancho" banner, and the pilot who walks the Classic title
// box. World units, facing +x, standing on y = 0 unless noted. `soot` draws one burnt black.

import { drawTeacup } from './critters.js';

const TAU = Math.PI * 2;
function ellipse(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); }
function line(ctx, pts) { ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); }
function limb(ctx, col, w, pts) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; line(ctx, pts); ctx.stroke(); }
const SOOT = '#1b1715';

// ---- Little Sausage ----

/**
 * The points along Little Sausage, tail (u = 0) to nose (u = 1), about 7 long, lying on
 * y = 0. `arch` humps his middle up (inching along), `curl` (0 to 1) rolls him into a ring
 * (to spring, or to roll), `bend` curves him like a banana.
 */
function sausagePath({ arch = 0, curl = 0, bend = 0 } = {}) {
  const pts = [], L = 7, R = L / (TAU * 0.86), n = 16;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    // straight, humped or bent
    let x = (u - 0.5) * L * (1 - arch * 0.18), y = -1.1 - Math.sin(u * Math.PI) * (arch * 2.4 + bend * 1.2);
    // ...or curled round into a ring sitting on the ground
    if (curl > 0) {
      const a = Math.PI / 2 + (u - 0.5) * TAU * 0.86;
      const cx = Math.cos(a) * R, cy = -R - 1.1 + Math.sin(a) * R;
      x += (cx - x) * curl; y += (cy - y) * curl;
    }
    pts.push([x, y]);
  }
  return pts;
}

/**
 * Little Sausage: a sausage, crispy at the ends, with two tiny scared eyes near his nose.
 * Centred on x = 0, lying on y = 0. `look` (-1 to 1) moves his eyes; `wide` opens them wider.
 */
export function drawSausage(ctx, { arch = 0, curl = 0, bend = 0, t = 0, wide = 0, soot = false, look = 0 } = {}) {
  const pts = sausagePath({ arch, curl, bend });
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const stroke = (col, w, a = 0, b = pts.length - 1, dy = 0) => {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
    for (let i = a; i <= b; i++) (i === a ? ctx.moveTo : ctx.lineTo).call(ctx, pts[i][0], pts[i][1] + dy);
    ctx.stroke();
  };
  // crispy ends, the body, and a shine along the top
  stroke(soot ? SOOT : '#6e3416', 2.3);
  stroke(soot ? '#2a2420' : '#b8673a', 2.3, 2, pts.length - 3);
  if (!soot) stroke('rgba(255,214,170,0.55)', 0.45, 3, pts.length - 5, -0.65);
  if (soot) return;
  // the eyes, near the nose, and a little worried mouth
  const [nx, ny] = pts[pts.length - 2], [px, py] = pts[pts.length - 4];
  const ang = Math.atan2(ny - py, nx - px);
  ctx.save(); ctx.translate(nx, ny); ctx.rotate(ang);
  const shake = Math.sin(t * 40) * 0.05, r = 0.34 + wide * 0.12;
  for (const ex of [-0.45, 0.25]) {
    ctx.fillStyle = '#fffdf6'; ellipse(ctx, ex + shake, -0.45, r, r * 1.1); ctx.fill();
    ctx.fillStyle = '#1b1715'; ellipse(ctx, ex + shake + look * 0.12, -0.45, 0.14, 0.15); ctx.fill();
  }
  ctx.strokeStyle = '#4a1f0c'; ctx.lineWidth = 0.14;
  ctx.beginPath(); ctx.ellipse(0, 0.45, 0.2, 0.14 + wide * 0.1, 0, 0, TAU); ctx.stroke();
  // eyebrows, raised in fright
  ctx.beginPath(); ctx.moveTo(-0.75, -1); ctx.lineTo(-0.3, -1.15 - wide * 0.15); ctx.moveTo(0.05, -1.15 - wide * 0.15); ctx.lineTo(0.5, -1); ctx.stroke();
  ctx.restore();
}

/** Where Little Sausage's middle is, for spinning him about it. */
export const SAUSAGE_MID = 1.1;

// ---- JLP ----

const JAY = { skin: '#e2b48d', skinHi: '#f3d0ad', red: '#b3191f', black: '#141418', gold: '#e6b84a' };

/** A pocket instrument: a little grey box that flips open, lights blinking. Held at (0, 0). */
export function drawScanner(ctx, { open = 1, t = 0 } = {}) {
  ctx.fillStyle = '#3c3f46'; ctx.fillRect(-0.9, -0.5, 1.8, 1.1);
  ctx.fillStyle = '#8d939c'; ctx.fillRect(-0.85, -0.5 - 0.9 * open, 1.7, 0.9 * open);
  if (open > 0.5) {
    const on = Math.floor(t * 6) % 3;
    ['#5ee06a', '#f2c14e', '#e85d75'].forEach((c, i) => { ctx.fillStyle = i === on ? c : 'rgba(255,255,255,0.25)'; ctx.fillRect(-0.6 + i * 0.45, -1.1, 0.3, 0.25); });
    ctx.fillStyle = '#7fd4ff'; ctx.fillRect(-0.6, -0.4, 1.2, 0.35);
  }
}

/**
 * JLP: a very cool, very sophisticated bald man in a futuristic uniform (red top, black
 * shoulders and trousers, a gold badge on his left chest). About 13.5 tall.
 * mode: 'stand' | 'look' (hands behind his back, looking about) | 'scan' (pocket instrument
 * out) | 'shake' (looks out at you, shaking his head) | 'facepalm' | 'sip' (cup and saucer).
 * `k` is how far into the pose he is (0 to 1), for getting things out and putting them back.
 */
export function drawJayEl(ctx, { mode = 'stand', t = 0, k = 1, walk = 0, moving = false, soot = false } = {}) {
  const c = soot ? { skin: SOOT, skinHi: SOOT, red: '#2a2420', black: '#121010', gold: '#3a322c' } : JAY;
  const step = moving ? Math.sin(walk) : 0;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // legs (black), boots
  limb(ctx, c.black, 1.15, [[0, -6], [-0.4 - step * 1.3, -3], [-0.5 - step * 1.6, 0]]);
  limb(ctx, '#202026', 1.15, [[0, -6], [0.45 + step * 1.3, -3], [0.55 + step * 1.6, 0]]);
  ctx.fillStyle = '#0b0b0d'; ellipse(ctx, -0.2 - step * 1.6, -0.3, 0.85, 0.35); ctx.fill(); ellipse(ctx, 0.9 + step * 1.6, -0.3, 0.85, 0.35); ctx.fill();
  // body: red tunic, black yoke over the shoulders and round the neck, black belt
  ctx.fillStyle = c.red;
  ctx.beginPath(); ctx.moveTo(-1.45, -5.6); ctx.lineTo(-1.6, -10.6); ctx.quadraticCurveTo(0, -11.4, 1.6, -10.6); ctx.lineTo(1.45, -5.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.black;
  ctx.beginPath(); ctx.moveTo(-1.6, -10.6); ctx.quadraticCurveTo(0, -11.4, 1.6, -10.6); ctx.lineTo(1.55, -9.4); ctx.quadraticCurveTo(0, -9.9, -1.55, -9.4); ctx.closePath(); ctx.fill();
  ctx.fillRect(-1.48, -6.1, 2.96, 0.55);
  // the badge, on his left (our right, as he faces out)
  ctx.fillStyle = c.gold;
  ctx.beginPath(); ctx.moveTo(0.85, -9.35); ctx.lineTo(1.25, -8.55); ctx.lineTo(0.85, -8.75); ctx.lineTo(0.45, -8.55); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0.85, -8.85, 0.5, 0.32, 0, 0, TAU); ctx.strokeStyle = c.gold; ctx.lineWidth = 0.12; ctx.stroke();
  // arms
  const sh = [0.1, -10.2];
  const hand = (x, y) => { ctx.fillStyle = c.skin; ellipse(ctx, x, y, 0.48, 0.48); ctx.fill(); };
  let head = 0, face = false;
  if (mode === 'look') {
    // hands clasped behind his back, surveying the field
    limb(ctx, c.red, 0.95, [sh, [-0.9, -8.3], [-1.3, -6.6]]);
    head = Math.sin(t * 0.9) * 0.35;
  } else if (mode === 'scan') {
    // the instrument, up from his belt and held out in front, then back again
    const up = Math.min(1, k * 4, (1 - k) * 4);
    const hx = 1.2 + up * 1.4, hy = -6.3 - up * 2.6;
    limb(ctx, c.red, 0.95, [sh, [-0.6, -8.4], [-0.9, -6.6]]); hand(-0.9, -6.5);
    limb(ctx, c.red, 0.95, [sh, [0.8 + up * 0.6, -8.4], [hx, hy]]);
    ctx.save(); ctx.translate(hx + 0.3, hy - 0.3); ctx.scale(0.8, 0.8); drawScanner(ctx, { open: up, t }); ctx.restore();
    hand(hx, hy);
    head = 0.25 * up;
  } else if (mode === 'facepalm') {
    // he looks out at you, and puts his hand over his face in despair
    face = true;
    limb(ctx, c.red, 0.95, [sh, [-0.6, -8.4], [-0.9, -6.6]]); hand(-0.9, -6.5);
    limb(ctx, c.red, 0.95, [sh, [1.6, -9.6], [0.9, -12.3]]);
  } else if (mode === 'shake') {
    face = true;
    limb(ctx, c.red, 0.95, [sh, [-0.6, -8.4], [-0.9, -6.6]]); hand(-0.9, -6.5);
    limb(ctx, c.red, 0.95, [sh, [0.7, -8.4], [0.9, -6.6]]); hand(0.9, -6.5);
    head = Math.sin(t * 9) * 0.3;
  } else if (mode === 'sip') {
    // a saucer in one hand, the cup up to his lips
    const lift = Math.max(0, Math.sin(t * 1.6)) * Math.min(1, k * 5, (1 - k) * 5);
    limb(ctx, c.red, 0.95, [sh, [1.1, -8.2], [2, -7.6]]); hand(2, -7.6);
    ctx.fillStyle = '#f4f1e8'; ellipse(ctx, 2.3, -7.9, 1.1, 0.25); ctx.fill();
    const cx = 2.3 - lift * 0.5, cy = -8.1 - lift * 3.6;
    limb(ctx, c.red, 0.95, [sh, [1.4, -9.2 - lift], [cx - 0.2, cy + 0.6]]);
    ctx.save(); ctx.translate(cx, cy + 0.3); ctx.rotate(-lift * 0.5); ctx.scale(0.32, 0.32); drawTeacup(ctx, { steam: lift < 0.5 ? 1 : 0, t, saucer: false }); ctx.restore();
    hand(cx - 0.2, cy + 0.6);
    head = -0.1 * lift;
  } else {
    limb(ctx, c.red, 0.95, [sh, [-0.4 - step, -8.4], [-0.6 - step * 1.2, -6.6]]); hand(-0.6 - step * 1.2, -6.5);
    limb(ctx, c.red, 0.95, [sh, [0.6 + step, -8.4], [0.8 + step * 1.2, -6.6]]); hand(0.8 + step * 1.2, -6.5);
  }
  // head: bald, shiny, very composed
  ctx.save(); ctx.translate(0.3, -12.3); ctx.rotate(head * (face ? 0.4 : 1));
  ctx.fillStyle = c.skin; ellipse(ctx, 0, 0, 1.45, 1.6); ctx.fill();
  if (!soot) { ctx.fillStyle = c.skinHi; ellipse(ctx, -0.35, -0.85, 0.55, 0.3, -0.4); ctx.fill(); }
  ctx.fillStyle = c.skin; ellipse(ctx, -1.25, 0.15, 0.3, 0.45); ctx.fill(); // ear
  if (!soot) {
    ctx.fillStyle = '#1b1715'; ctx.strokeStyle = '#1b1715'; ctx.lineWidth = 0.15;
    if (face) {
      // straight out at you: two eyes, a firm mouth
      ellipse(ctx, -0.4, -0.1, 0.13, 0.13); ctx.fill(); ellipse(ctx, 0.45, -0.1, 0.13, 0.13); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.35, 0.75); ctx.lineTo(0.4, 0.75); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.7, -0.45); ctx.lineTo(-0.15, -0.35); ctx.moveTo(0.2, -0.35); ctx.lineTo(0.75, -0.45); ctx.stroke();
    } else {
      ellipse(ctx, 0.75, -0.15, 0.13, 0.13); ctx.fill();
      ctx.beginPath(); ctx.moveTo(0.5, -0.45); ctx.lineTo(1.05, -0.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1.4, -0.05); ctx.lineTo(1.65, 0.3); ctx.lineTo(1.35, 0.4); ctx.stroke(); // nose
      ctx.beginPath(); ctx.moveTo(0.75, 0.85); ctx.lineTo(1.2, 0.8); ctx.stroke();
    }
  }
  ctx.restore();
  if (mode === 'facepalm') {
    // the palm over his eyes, fingers up over his head
    ctx.fillStyle = c.skin; ellipse(ctx, 0.75, -12.4, 0.75, 0.6, -0.3); ctx.fill();
    ctx.strokeStyle = soot ? SOOT : '#c99a75'; ctx.lineWidth = 0.1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0.4 + i * 0.25, -12.9); ctx.lineTo(0.3 + i * 0.25, -13.5); ctx.stroke(); }
  }
  ctx.restore();
}

// ---- Geordie Clubber ----

const GEO = { skin: '#efc3a0', hair: '#3a2a1e', top: '#f1f1ea', stain: 'rgba(170,140,60,0.35)', legs: '#2d3a55', stripe: '#e9e9e9', shoe: '#f6f6f6', scar: '#c86b6b', angry: '#e0574a' };

/** One of Geordie's drinks (cans, these days; a pint or a cocktail with a little umbrella too). Bottom at (0, 0). */
export function drawDrink(ctx, kind = 'can', { full = 1 } = {}) {
  if (kind === 'can') {
    ctx.fillStyle = '#c9cdd3'; ctx.fillRect(-0.55, -1.8, 1.1, 1.8);
    ctx.fillStyle = '#c62f2f'; ctx.fillRect(-0.55, -1.4, 1.1, 0.9);
    ctx.fillStyle = '#f4e04d'; ctx.fillRect(-0.3, -1.15, 0.6, 0.3);
  } else if (kind === 'pint') {
    ctx.fillStyle = 'rgba(220,235,240,0.55)';
    ctx.beginPath(); ctx.moveTo(-0.75, -2.6); ctx.lineTo(0.75, -2.6); ctx.lineTo(0.55, 0); ctx.lineTo(-0.55, 0); ctx.closePath(); ctx.fill();
    const top = -2.4 * full;
    ctx.fillStyle = '#d9921f';
    ctx.beginPath(); ctx.moveTo(-0.55 - 0.18 * full, top); ctx.lineTo(0.55 + 0.18 * full, top); ctx.lineTo(0.5, -0.1); ctx.lineTo(-0.5, -0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fbf3dc'; ctx.fillRect(-0.7, top - 0.35, 1.4, 0.4);
  } else {
    // a cocktail glass, something pink in it, and a tiny umbrella
    ctx.strokeStyle = 'rgba(230,240,245,0.9)'; ctx.lineWidth = 0.15;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -1.2); ctx.moveTo(-0.6, 0); ctx.lineTo(0.6, 0); ctx.stroke();
    ctx.fillStyle = '#ff6fa8';
    ctx.beginPath(); ctx.moveTo(-1, -2.4); ctx.lineTo(1, -2.4); ctx.lineTo(0, -1.2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8b5a2b'; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(0.3, -2.2); ctx.lineTo(0.8, -3.4); ctx.stroke();
    ctx.fillStyle = '#3bb8e8'; ctx.beginPath(); ctx.moveTo(0.1, -3.2); ctx.quadraticCurveTo(0.8, -4.1, 1.5, -3.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe14d'; ellipse(ctx, -0.4, -2.55, 0.25, 0.25); ctx.fill();
  }
}

/**
 * Geordie Clubber: young, rough, scruffy, scarred, in a vest and trackies. About 12.5 tall.
 * mode: 'dance' | 'drink' (drink up to his mouth) | 'rage' (red in the face) | 'throw'
 * (arm right back, then over) | 'walk' | 'stagger' (all over the place) | 'stumble' (over he
 * goes, flat on his face) | 'vomit' (bent double) | 'ko' (flat out on the grass) | 'stand'.
 * `drink` is what he's holding ('can', 'pint', 'cocktail' or null); `k` how far into the move.
 */
export function drawGeordie(ctx, { mode = 'dance', t = 0, k = 0, drink = 'can', walk = 0, soot = false } = {}) {
  const c = soot ? Object.fromEntries(Object.keys(GEO).map((x) => [x, x === 'stain' ? 'rgba(0,0,0,0)' : SOOT])) : GEO;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (mode === 'ko') { ctx.translate(-6, -0.7); ctx.rotate(-Math.PI / 2); ctx.translate(0, 6); }
  if (mode === 'stagger') ctx.rotate(Math.sin(t * 2.3) * 0.2 + Math.sin(t * 5.1) * 0.06);
  if (mode === 'stumble') {
    // a lurch, then down flat on his face (pivoting on his feet)
    const fall = Math.min(1, k * 2.4);
    ctx.translate(fall * 0.8, -fall * 0.6); ctx.rotate(fall * fall * Math.PI / 2 * 0.97);
  }
  const beat = mode === 'dance' ? t * 2.1 * TAU : 0; // about 126 beats a minute
  const bounce = mode === 'dance' ? Math.abs(Math.sin(beat / 2)) * 0.7 : 0;
  const step = mode === 'walk' || mode === 'stagger' ? Math.sin(walk) * (mode === 'stagger' ? 0.7 : 1) : mode === 'dance' ? Math.sin(beat / 2) * 0.5 : 0;
  ctx.translate(0, bounce * 0.5);
  // legs: trackies with a stripe, white trainers; knees going on the beat
  const knee = mode === 'dance' ? bounce : 0;
  limb(ctx, c.legs, 1.1, [[0, -5.4], [-0.4 - step + knee * 0.6, -2.7], [-0.5 - step * 1.4, 0 - bounce * 0.5]]);
  limb(ctx, c.legs, 1.1, [[0, -5.4], [0.5 + step + knee * 0.6, -2.7], [0.6 + step * 1.4, 0 - bounce * 0.5]]);
  limb(ctx, c.stripe, 0.18, [[0.4, -5.2], [0.8 + step + knee * 0.6, -2.8]]);
  ctx.fillStyle = c.shoe; ellipse(ctx, -0.2 - step * 1.4, -0.3 - bounce * 0.5, 0.85, 0.38); ctx.fill(); ellipse(ctx, 0.95 + step * 1.4, -0.3 - bounce * 0.5, 0.85, 0.38); ctx.fill();
  // a grubby vest
  const sway = mode === 'dance' ? Math.sin(beat / 2) * 0.25 : 0;
  ctx.save(); ctx.rotate(sway * 0.3);
  // bent double, heaving, when he's being sick
  if (mode === 'vomit') { ctx.translate(0, -5.4); ctx.rotate(1.05 + Math.max(0, Math.sin(t * 7)) * 0.12); ctx.translate(0, 5.4); }
  ctx.fillStyle = c.top;
  ctx.beginPath(); ctx.moveTo(-1.3, -5.2); ctx.lineTo(-1.4, -9.4); ctx.lineTo(-0.6, -9.8); ctx.quadraticCurveTo(0, -9.2, 0.6, -9.8); ctx.lineTo(1.4, -9.4); ctx.lineTo(1.3, -5.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.stain; ellipse(ctx, 0.4, -7, 0.6, 0.45); ctx.fill(); ellipse(ctx, -0.5, -6, 0.35, 0.3); ctx.fill();
  // arms (bare): pumping the air, drinking, raging or throwing
  const sh = [0, -9.1], sh2 = [0.2, -9.1];
  const hand = (x, y) => { ctx.fillStyle = c.skin; ellipse(ctx, x, y, 0.45, 0.45); ctx.fill(); };
  const holding = (x, y, rot = 0) => { if (!drink) return; ctx.save(); ctx.translate(x, y + 0.9); ctx.rotate(rot); ctx.scale(0.8, 0.8); drawDrink(ctx, drink, { full: 1 - k * 0.6 }); ctx.restore(); };
  if (mode === 'dance') {
    // one hand pumping the air on the beat, the drink held up in the other
    const pump = Math.abs(Math.sin(beat));
    limb(ctx, c.skin, 0.85, [sh, [-1.3, -10.6 - pump], [-1.2, -12.6 - pump * 1.4]]); hand(-1.2, -12.8 - pump * 1.4);
    limb(ctx, c.skin, 0.85, [sh2, [1.6, -8.4], [2.3, -9.6]]); holding(2.3, -10.1); hand(2.3, -9.6);
  } else if (mode === 'drink') {
    const up = Math.min(1, k * 3, (1 - k) * 3);
    limb(ctx, c.skin, 0.85, [sh, [-0.8, -7.6], [-0.4, -5.8]]); hand(-0.4, -5.7);
    const hx = 2.2 - up * 0.2, hy = -8.6 - up * 2.2;
    limb(ctx, c.skin, 0.85, [sh2, [1.8, -8.2 - up], [hx, hy]]); holding(hx + 0.1, hy - 0.4, -up * 0.9); hand(hx, hy);
  } else if (mode === 'rage') {
    // fists clenched and shaking, red in the face
    const sh8 = Math.sin(t * 40) * 0.25;
    limb(ctx, c.skin, 0.85, [sh, [-1.5, -8], [-1.1 + sh8, -9.6]]); hand(-1.1 + sh8, -9.8);
    limb(ctx, c.skin, 0.85, [sh2, [1.6, -8], [1.3 - sh8, -9.6]]); holding(1.3 - sh8, -10.1); hand(1.3 - sh8, -9.8);
  } else if (mode === 'throw') {
    // wound right back, then whipped over the top
    const a = k < 0.5 ? -2.4 * (k / 0.5) : -2.4 + 3.6 * Math.min(1, (k - 0.5) / 0.2);
    const hx = sh2[0] + Math.sin(-a) * -3.2, hy = sh2[1] - Math.cos(a) * 3.2;
    limb(ctx, c.skin, 0.85, [sh, [-0.8, -7.6], [-0.4, -5.8]]); hand(-0.4, -5.7);
    limb(ctx, c.skin, 0.85, [sh2, [(sh2[0] + hx) / 2, (sh2[1] + hy) / 2 - 0.3], [hx, hy]]);
    if (k < 0.62) holding(hx, hy - 0.4, a);
    hand(hx, hy);
  } else if (mode === 'stagger' || mode === 'stumble') {
    // arms out for balance, can still in hand
    const fl = Math.sin(t * 3.1) * 0.6;
    limb(ctx, c.skin, 0.85, [sh, [-1.6, -8.4 + fl], [-2.6, -8 - fl]]); hand(-2.6, -8 - fl);
    limb(ctx, c.skin, 0.85, [sh2, [1.8, -8.2 - fl], [2.7, -8.6 + fl]]); if (mode === 'stagger') holding(2.7, -9.1 + fl, 0.4); hand(2.7, -8.6 + fl);
  } else if (mode === 'vomit') {
    // one hand on his knee, the other on his belly
    limb(ctx, c.skin, 0.85, [sh, [0.6, -7.4], [1.1, -5.8]]); hand(1.1, -5.7);
    limb(ctx, c.skin, 0.85, [sh2, [1.4, -8], [0.9, -6.6]]); hand(0.9, -6.5);
  } else {
    limb(ctx, c.skin, 0.85, [sh, [-0.4 - step, -7.4], [-0.6 - step * 1.2, -5.8]]); hand(-0.6 - step * 1.2, -5.7);
    limb(ctx, c.skin, 0.85, [sh2, [0.6 + step, -7.4], [0.8 + step * 1.2, -5.8]]); hand(0.8 + step * 1.2, -5.7);
  }
  // head: buzz-cut scruff, stubble, a couple of scars; red when he's angry
  const nod = mode === 'dance' ? Math.sin(beat) * 0.18 : mode === 'drink' ? -Math.min(1, k * 3, (1 - k) * 3) * 0.5 : 0;
  ctx.save(); ctx.translate(0.3, -11); ctx.rotate(nod);
  ctx.fillStyle = mode === 'rage' && !soot ? c.angry : mode === 'vomit' && !soot ? '#c7d39a' : c.skin; ellipse(ctx, 0, 0, 1.35, 1.5); ctx.fill();
  if (!soot) {
    ctx.fillStyle = 'rgba(60,45,35,0.35)'; ellipse(ctx, 0.5, 0.75, 0.9, 0.55); ctx.fill(); // stubble
    ctx.fillStyle = c.hair;
    ctx.beginPath(); ctx.arc(-0.1, -0.25, 1.4, Math.PI * 1.02, Math.PI * 1.95); ctx.fill();
    for (let i = 0; i < 5; i++) { ctx.fillRect(-1.2 + i * 0.5, -1.65 - (i % 2) * 0.25, 0.3, 0.5); }
    ctx.fillStyle = '#1b1715'; ellipse(ctx, 0.75, -0.15, 0.13, 0.13); ctx.fill();
    ctx.strokeStyle = '#1b1715'; ctx.lineWidth = 0.15;
    ctx.beginPath(); ctx.moveTo(0.45, mode === 'rage' ? -0.35 : -0.5); ctx.lineTo(1.05, mode === 'rage' ? -0.6 : -0.5); ctx.stroke();
    ctx.beginPath();
    if (mode === 'rage') { ctx.moveTo(0.6, 0.85); ctx.lineTo(1.2, 0.65); } else { ctx.moveTo(0.6, 0.7); ctx.quadraticCurveTo(0.95, 0.95, 1.25, 0.65); }
    ctx.stroke();
    // scars
    ctx.strokeStyle = c.scar; ctx.lineWidth = 0.13;
    ctx.beginPath(); ctx.moveTo(-0.2, -0.4); ctx.lineTo(0.15, 0.5); ctx.moveTo(-0.3, 0); ctx.lineTo(0.15, -0.05); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.9, 0.2); ctx.lineTo(1.2, 0.0); ctx.stroke();
  }
  ctx.fillStyle = c.skin; ellipse(ctx, -1.15, 0.1, 0.3, 0.45); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.restore();
}

// ---- Sancho ----

const SAN = { skin: '#c98f62', suit: '#4a1a6b', suitHi: '#5e2585', shirt: '#ff8a1c', hair: '#141012', shoe: '#1b1715' };

/** An acoustic guitar: body centred on (0, 0), neck up along -y. About 8 long. */
export function drawGuitar(ctx, { soot = false } = {}) {
  const wood = soot ? SOOT : '#c8843a', edge = soot ? SOOT : '#6e3f16', neck = soot ? SOOT : '#5a3414';
  ctx.fillStyle = neck; ctx.fillRect(-0.28, -6.9, 0.56, 4.6);
  ctx.fillStyle = soot ? SOOT : '#2a1a0e'; ctx.beginPath(); ctx.moveTo(-0.42, -6.8); ctx.lineTo(0.42, -6.8); ctx.lineTo(0.5, -8); ctx.lineTo(-0.5, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = wood; ctx.strokeStyle = edge; ctx.lineWidth = 0.18;
  ctx.beginPath(); ctx.ellipse(0, 0.2, 1.55, 1.35, 0, 0, TAU); ctx.ellipse(0, -1.75, 1.15, 1.05, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, 0.2, 1.55, 1.35, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, -1.75, 1.15, 1.05, 0, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  if (soot) return;
  ctx.fillStyle = '#1b120a'; ellipse(ctx, 0, -1.25, 0.45, 0.45); ctx.fill();
  ctx.fillStyle = '#3a220e'; ctx.fillRect(-0.55, 0.55, 1.1, 0.25);
  ctx.strokeStyle = 'rgba(245,235,215,0.8)'; ctx.lineWidth = 0.05;
  for (const x of [-0.18, -0.06, 0.06, 0.18]) { ctx.beginPath(); ctx.moveTo(x, 0.65); ctx.lineTo(x, -7.6); ctx.stroke(); }
}

/**
 * Sancho: tall, with a very thin face and a pointy nose, in a deep purple suit and a bright
 * orange shirt, a guitar on his back. About 16 tall.
 * mode: 'strut' (long legs thrust out, nose in the air) | 'shrug' | 'offer' (one hand held
 * out to you) | 'ask' (pointing out at you) | 'play' (the guitar round the front, plucking
 * away; `k` runs 0 to 1 over the whole thing, `pluck` is 1 on a note) | 'stand' | 'ko'.
 * `walk` drives the strut.
 */
export function drawSancho(ctx, { mode = 'strut', t = 0, walk = 0, k = 1, pluck = 0, soot = false } = {}) {
  const c = soot ? Object.fromEntries(Object.keys(SAN).map((x) => [x, SOOT])) : SAN;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (mode === 'ko') { ctx.translate(-7, -0.7); ctx.rotate(-Math.PI / 2); ctx.translate(0, 7); }
  // the guitar: on his back, or swung round to the front to play (and back again)
  const round = mode === 'play' ? Math.min(1, k / 0.12, (1 - k) / 0.1) : 0;
  const ease = round * round * (3 - 2 * round);
  const back = { x: -1.95, y: -9.6, a: 0.32 }, front = { x: 0.6, y: -9.2, a: Math.PI / 2 - 0.32 };
  const gx = back.x + (front.x - back.x) * ease, gy = back.y + (front.y - back.y) * ease, ga = back.a + (front.a - back.a) * ease;
  const guitar = () => { ctx.save(); ctx.translate(gx, gy); ctx.rotate(ga); ctx.scale(0.95, 0.95); drawGuitar(ctx, { soot }); ctx.restore(); };
  if (ease < 0.5 && mode !== 'ko') guitar();
  const s = mode === 'strut' ? Math.sin(walk) : 0;
  // each stride: the front leg kicked right out, nearly straight
  const kick = (ph) => {
    const a = Math.sin(ph);
    const knee = [a * 1.6, -4.2 + Math.max(0, a) * 1.1];
    const foot = [a * 3.4 + Math.max(0, a) * 1.2, -Math.max(0, a) * 1.9];
    return [[0, -8], knee, foot];
  };
  const L1 = mode === 'strut' ? kick(walk) : [[0, -8], [-0.4, -4], [-0.6, 0]];
  const L2 = mode === 'strut' ? kick(walk + Math.PI) : [[0, -8], [0.5, -4], [0.7, 0]];
  const bob = mode === 'strut' ? Math.abs(s) * 0.4 : 0;
  ctx.translate(0, -bob * 0.6);
  limb(ctx, c.suit, 1.1, L1); limb(ctx, c.suitHi, 1.1, L2);
  ctx.fillStyle = c.shoe;
  for (const L of [L1, L2]) { const [fx, fy] = L[2]; ellipse(ctx, fx + 0.5, fy - 0.25, 0.95, 0.32, mode === 'strut' ? -0.25 : 0); ctx.fill(); }
  // jacket, and the orange shirt in a deep V
  const shrug = mode === 'shrug' ? Math.min(1, k * 4, (1 - k) * 4) : 0;
  ctx.fillStyle = c.suit;
  ctx.beginPath(); ctx.moveTo(-1.35, -7.6); ctx.lineTo(-1.5, -13.2 - shrug * 0.6); ctx.quadraticCurveTo(0, -13.9 - shrug * 0.6, 1.5, -13.2 - shrug * 0.6); ctx.lineTo(1.35, -7.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.shirt;
  ctx.beginPath(); ctx.moveTo(-0.55, -13.5 - shrug * 0.6); ctx.lineTo(0.75, -13.5 - shrug * 0.6); ctx.lineTo(0.15, -10.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.suitHi; ctx.fillRect(-1.38, -8.1, 2.76, 0.5);
  // the guitar's strap, across his chest
  if (!soot && mode !== 'ko') limb(ctx, '#3a220e', 0.28, [[-1.2, -13.1 - shrug * 0.6], [1.3, -8.4]]);
  // arms
  const sh = [0.1, -12.9 - shrug * 0.6];
  const hand = (x, y) => { ctx.fillStyle = c.skin; ellipse(ctx, x, y, 0.45, 0.45); ctx.fill(); };
  if (mode === 'shrug') {
    // palms up and out, shoulders up
    limb(ctx, c.suit, 0.95, [sh, [-1.6, -11], [-2.6 - shrug * 0.4, -11.2 - shrug * 0.5]]); hand(-2.7 - shrug * 0.4, -11.3 - shrug * 0.5);
    limb(ctx, c.suitHi, 0.95, [sh, [1.6, -11], [2.6 + shrug * 0.4, -11.2 - shrug * 0.5]]); hand(2.7 + shrug * 0.4, -11.3 - shrug * 0.5);
  } else if (mode === 'offer') {
    // one hand held right out to you, as if he's holding something up
    const out = Math.min(1, k * 4, (1 - k) * 4);
    limb(ctx, c.suit, 0.95, [sh, [-0.6, -10.4], [-0.8, -8.6]]); hand(-0.8, -8.5);
    limb(ctx, c.suitHi, 0.95, [sh, [1.5 + out * 0.8, -11.6 - out * 0.4], [2.4 + out * 1.8, -12 - out * 0.8]]);
    ctx.fillStyle = c.skin; ellipse(ctx, 2.6 + out * 1.8, -12.2 - out * 0.8, 0.6, 0.32, -0.2); ctx.fill();
  } else if (mode === 'ask') {
    // pointing right out at you: "are you Sancho?"
    const out = Math.min(1, k * 5, (1 - k) * 5);
    limb(ctx, c.suit, 0.95, [sh, [-0.6, -10.4], [-0.8, -8.6]]); hand(-0.8, -8.5);
    const hx = 1.2 + out * 2.6, hy = -11.4 - out * 0.9;
    limb(ctx, c.suitHi, 0.95, [sh, [0.9 + out * 1.1, -11.2 - out * 0.3], [hx, hy]]); hand(hx, hy);
    limb(ctx, c.skin, 0.3, [[hx, hy], [hx + 1.1 * out, hy - 0.2 * out]]);
  } else if (mode === 'play') {
    // one hand on the neck, the other plucking at the sound hole
    const nx = gx + Math.sin(ga) * 4.6, ny = gy - Math.cos(ga) * 4.6;
    const px = gx + Math.sin(ga) * 1.2 + 0.1, py = gy - Math.cos(ga) * 1.2 + 0.2 - pluck * 0.5;
    const neckHand = [sh[0] + (nx - sh[0]) * ease, -8.6 + (ny + 8.6) * ease];
    const pickHand = [sh[0] + 0.9 + (px - sh[0] - 0.9) * ease, -8.6 + (py + 8.6) * ease];
    limb(ctx, c.suit, 0.95, [sh, [(sh[0] + neckHand[0]) / 2 + 0.4, -10.6], neckHand]);
    if (ease >= 0.5) guitar();
    hand(...neckHand);
    limb(ctx, c.suitHi, 0.95, [sh, [-0.4, -10.2], pickHand]); hand(...pickHand);
  } else {
    // swinging with the strut
    limb(ctx, c.suit, 0.95, [sh, [-0.6 - s * 1.2, -10.4], [-0.9 - s * 1.8, -8.6]]); hand(-0.9 - s * 1.8, -8.5);
    limb(ctx, c.suitHi, 0.95, [sh, [0.6 + s * 1.2, -10.4], [0.9 + s * 1.8, -8.6]]); hand(0.9 + s * 1.8, -8.5);
  }
  // head: long and thin, slicked hair, a thin moustache, pointy nose (in the air when he struts)
  const tilt = mode === 'strut' ? -0.38 : mode === 'shrug' ? 0.3 * shrug : mode === 'play' ? 0.22 * ease + Math.sin(t * 3) * 0.05 * ease : mode === 'ask' ? -0.12 : 0;
  ctx.save(); ctx.translate(0.25, -15.2 - shrug * 0.2 + (mode === 'shrug' ? shrug * 0.5 : 0)); ctx.rotate(tilt);
  ctx.fillStyle = c.skin; ellipse(ctx, 0, 0, 1.05, 1.9); ctx.fill();
  ctx.fillStyle = c.hair; ctx.beginPath(); ctx.ellipse(-0.15, -0.8, 1.1, 1.2, 0, Math.PI * 1.05, Math.PI * 1.98); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-1.1, -1); ctx.quadraticCurveTo(-1.3, 0.2, -0.9, 0.6); ctx.lineTo(-0.8, -0.8); ctx.fill();
  if (!soot) {
    // nose
    ctx.fillStyle = c.skin; ctx.beginPath(); ctx.moveTo(0.85, -0.5); ctx.lineTo(2.1, 0.25); ctx.lineTo(0.85, 0.45); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1b1715'; ellipse(ctx, 0.55, -0.45, 0.13, 0.15); ctx.fill();
    ctx.strokeStyle = '#1b1715'; ctx.lineWidth = 0.14;
    ctx.beginPath(); ctx.moveTo(0.25, -0.85); ctx.lineTo(0.9, -0.8); ctx.stroke();
    ctx.lineWidth = 0.22; ctx.beginPath(); ctx.moveTo(0.4, 0.7); ctx.quadraticCurveTo(0.85, 0.55, 1.2, 0.8); ctx.stroke(); // moustache
    if (mode === 'shrug') { ctx.lineWidth = 0.14; ctx.beginPath(); ctx.arc(0.75, 1.15, 0.22, 0, Math.PI); ctx.stroke(); }
    if (mode === 'ask') { ctx.lineWidth = 0.14; ctx.beginPath(); ctx.moveTo(0.2, -1.15); ctx.quadraticCurveTo(0.6, -1.45, 1, -1.05); ctx.stroke(); }
  }
  ctx.restore();
  ctx.restore();
}

/**
 * The "I am Sancho" banner on its rope, trailing from (0, 0) to the left (-x), flapping.
 * `len` is the rope, `w` the banner's length.
 */
export function drawBanner(ctx, { t = 0, len = 6, w = 26, h = 5.2, turn = false } = {}) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#efe6cc'; ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-len, -h / 2 + 0.5); ctx.moveTo(0, 0); ctx.lineTo(-len, h / 2 - 0.5); ctx.stroke();
  const n = 10, wav = (i) => Math.sin(t * 9 - i * 0.8) * 0.7 * (i / n);
  ctx.fillStyle = '#fff4dc'; ctx.strokeStyle = '#c75b12'; ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) ctx.lineTo(-len - (i / n) * w, -h / 2 + wav(i));
  for (let i = n; i >= 0; i--) ctx.lineTo(-len - (i / n) * w, h / 2 + wav(i));
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5e2585'; ctx.font = `800 ${h * 0.62}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.translate(-len - w / 2, wav(n / 2) + 0.15); if (turn) ctx.rotate(Math.PI); ctx.fillText('I am Sancho', 0, 0); ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

// ---- the toys that are coming soon (for their tiles) ----

/** An ear, rather pale. About 4 tall, centred. */
export function drawEar(ctx) {
  ctx.fillStyle = '#e9dcc2'; ctx.strokeStyle = '#b8a27c'; ctx.lineWidth = 0.2;
  ctx.beginPath(); ctx.moveTo(-0.6, 2); ctx.bezierCurveTo(-1.8, 1.2, -1.9, -1.6, -0.3, -2.1); ctx.bezierCurveTo(1.4, -2.5, 2, -0.6, 1, 0.4); ctx.bezierCurveTo(0.5, 0.9, 0.6, 1.6, 0.1, 2.1); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-0.6, 1); ctx.bezierCurveTo(-1, -0.4, -0.6, -1.4, 0.3, -1.3); ctx.bezierCurveTo(1, -1.2, 0.9, -0.3, 0.4, 0.1); ctx.stroke();
  ctx.fillStyle = '#c8b48f'; ellipse(ctx, 0, 0.3, 0.35, 0.45); ctx.fill();
}

/** A video cassette with a hand-written label. About 6 wide, centred. */
export function drawVhs(ctx) {
  ctx.fillStyle = '#1d1d21'; ctx.fillRect(-3, -1.8, 6, 3.6);
  ctx.fillStyle = '#f4f1e6'; ctx.fillRect(-2.6, -1.5, 5.2, 1.2);
  ctx.fillStyle = '#2b2b30'; ctx.fillRect(-1.9, 0.1, 3.8, 1.2);
  ctx.fillStyle = '#6b6b72'; ellipse(ctx, -1.1, 0.7, 0.45, 0.45); ctx.fill(); ellipse(ctx, 1.1, 0.7, 0.45, 0.45); ctx.fill();
  // scribbled on the label: three stars and a line
  ctx.fillStyle = '#20202a'; ctx.font = '700 0.8px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('★ ★ ★', 0, -0.75);
  ctx.strokeStyle = '#3d5a99'; ctx.lineWidth = 0.12; ctx.beginPath(); ctx.moveTo(-1.8, -0.55); ctx.lineTo(1.8, -0.55); ctx.stroke();
}

// ---- the Classic title box ----

/**
 * A pilot in a leather flying helmet, goggles up, with a long white scarf. About 12 tall.
 * mode: 'walk' | 'idle' | 'chute' (hanging from a parachute, arms up on the cords).
 */
export function drawPilot(ctx, { mode = 'walk', walk = 0, t = 0 } = {}) {
  const skin = '#efc3a0', leather = '#7a4a24', jacket = '#5e3a1c', trousers = '#b59c6b', boot = '#2b1d12';
  const step = mode === 'walk' ? Math.sin(walk) : 0;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (mode === 'chute') {
    // the canopy, swaying above
    ctx.save(); ctx.translate(0, -15); ctx.rotate(Math.sin(t * 2) * 0.08);
    ctx.strokeStyle = '#d8d2c0'; ctx.lineWidth = 0.15;
    for (const x of [-5.5, -2, 2, 5.5]) { ctx.beginPath(); ctx.moveTo(x, -5); ctx.lineTo(x * 0.12, 5.5); ctx.stroke(); }
    ctx.fillStyle = '#f4efe3'; ctx.beginPath(); ctx.ellipse(0, -5, 6.2, 3.6, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d64545'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, -5); ctx.ellipse(0, -5, 6.2, 3.6, 0, Math.PI + i * 1.1, Math.PI + i * 1.1 + 0.5); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  limb(ctx, trousers, 1.1, [[0, -5.4], [-0.4 - step * 1.3, -2.7], [-0.5 - step * 1.6, -0.2]]);
  limb(ctx, trousers, 1.1, [[0, -5.4], [0.5 + step * 1.3, -2.7], [0.6 + step * 1.6, -0.2]]);
  ctx.fillStyle = boot; ellipse(ctx, -0.2 - step * 1.6, -0.35, 0.85, 0.42); ctx.fill(); ellipse(ctx, 0.9 + step * 1.6, -0.35, 0.85, 0.42); ctx.fill();
  ctx.fillStyle = jacket;
  ctx.beginPath(); ctx.moveTo(-1.4, -5); ctx.lineTo(-1.5, -9.4); ctx.quadraticCurveTo(0, -10.2, 1.5, -9.4); ctx.lineTo(1.4, -5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#d9c7a3'; ctx.fillRect(-1.45, -5.4, 2.9, 0.4);
  const sh = [0.1, -9];
  if (mode === 'chute') {
    limb(ctx, jacket, 0.9, [sh, [-1.2, -11], [-1.1, -13]]); limb(ctx, jacket, 0.9, [sh, [1.3, -11], [1.2, -13]]);
  } else {
    limb(ctx, jacket, 0.9, [sh, [-0.4 - step * 1.1, -7.2], [-0.6 - step * 1.4, -5.6]]);
    limb(ctx, jacket, 0.9, [sh, [0.6 + step * 1.1, -7.2], [0.8 + step * 1.4, -5.6]]);
  }
  // the scarf, streaming out behind
  const fl = Math.sin(t * 7) * 0.4;
  ctx.fillStyle = '#fbf8ef';
  ctx.beginPath(); ctx.moveTo(-0.9, -9.6); ctx.quadraticCurveTo(-3, -9.6 + fl, -4.6, -8.6 + fl * 1.5); ctx.lineTo(-4.4, -8 + fl * 1.5); ctx.quadraticCurveTo(-2.8, -8.8 + fl, -0.8, -8.9); ctx.closePath(); ctx.fill();
  ctx.fillRect(-1.3, -9.9, 2.6, 0.9);
  // head, helmet and goggles
  ctx.save(); ctx.translate(0.3, -11.2);
  ctx.fillStyle = skin; ellipse(ctx, 0, 0, 1.35, 1.5); ctx.fill();
  ctx.fillStyle = leather; ctx.beginPath(); ctx.arc(-0.1, -0.1, 1.5, Math.PI * 0.92, Math.PI * 2.02); ctx.fill();
  ellipse(ctx, -0.6, 0.5, 0.6, 0.9); ctx.fill();
  ctx.fillStyle = '#9fb7c4'; ctx.strokeStyle = '#3b2a1a'; ctx.lineWidth = 0.22;
  ellipse(ctx, 0.2, -1.15, 0.5, 0.38); ctx.fill(); ctx.stroke(); ellipse(ctx, 1, -1.05, 0.45, 0.36); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#1b1715'; ellipse(ctx, 0.8, -0.05, 0.13, 0.13); ctx.fill();
  ctx.strokeStyle = '#1b1715'; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(0.7, 0.75); ctx.quadraticCurveTo(1, 0.95, 1.25, 0.7); ctx.stroke();
  ctx.restore();
  ctx.restore();
}
