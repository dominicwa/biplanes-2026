// The end of the game. Everything on screen explodes in every colour; a giant biplane of
// the winner's roars across the screen trailing smoke until the smoke fills it; behind the
// smoke is the scoreboard (who won, a trophy, the final score, a graph of the score and
// some awards); then a giant mighty eagle swoops down and the gust blows the smoke away.
// The buttons at the bottom stay under the smoke a few seconds longer.
// Looks only: it reads the finished world and draws over everything on its own canvas.

import { WORLD } from '../config.js';
import { drawPlane, drawGoat, drawBalloon, PLAYER_COLORS } from './shapes.js';
import { dogHead } from './golfers.js';
import { drawSausage, drawJayEl, drawSancho, drawEar, drawVhs } from './folk.js';
import { drawFluteIcon, drawNeckIcon } from './toys.js';
import { drawChicken, drawCow, drawEagle, drawSinger, drawSingerHead, drawFeedBag, drawTeacup } from './critters.js';

const RAINBOW = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c', '#52a675', '#f15bb5', '#00bbf9', '#fee440'];
const T = { boom: 1.6, plane: 1.7, flight: 2.6, eagle: 5, swoop: 1.3, fog: 7.6, unlock: 9.6 };
const rnd = (a, b) => a + Math.random() * (b - a);

export function makeFinale(root, { onSound = () => {} } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bp-finale hidden';
  root.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let st = null;

  /**
   * Start the show for a finished world. `info.awards` decides whether there are awards;
   * `info.names` names the pilots (online), or they're PLAYER 1 and PLAYER 2.
   */
  function start(w, info = {}) {
    const winner = w.winner;
    const booms = [];
    const things = [...w.planes.filter((p) => p.state !== 'dead'), ...w.animals, ...w.balloons, ...w.eagles];
    for (const o of things) booms.push({ o, t: rnd(0.05, T.boom), x: o.x, y: o.y - (o.balloon ? 4 : 2) });
    // and some fireworks in the sky for good measure
    for (let i = 0; i < 8; i++) booms.push({ o: null, t: rnd(0.1, T.boom + 0.4), x: rnd(30, 290), y: rnd(25, 120) });
    booms.sort((a, b) => a.t - b.t);
    const flyers = winner >= 0 ? [winner] : w.planes.map((p) => p.id);
    const names = w.planes.map((p) => (info.names?.[p.id] || `Player ${p.id + 1}`).toUpperCase());
    st = {
      w, t: 0, winner, booms, parts: [], puffs: [], flash: 0, shake: 0, flyers, unlocked: false, sounds: {},
      awards: info.awards ? awards(w, Math.random, names) : null, floor: info.floor,
      engraving: ['goat', 'chicken', 'cow', 'eagle', 'barbara'][Math.floor(Math.random() * 5)],
      final: w.planes.map((p) => p.score), log: w.scoreLog || [], names,
    };
    canvas.classList.remove('hidden');
  }

  function stop() { st = null; canvas.classList.add('hidden'); }

  /** Where each giant plane is at time t (world units), and which way it's heading. */
  function flight(id, t) {
    const k = Math.max(0, Math.min(1, (t - T.plane) / T.flight));
    const left = id % 2 === 0;
    const x0 = left ? -90 : WORLD.w + 90, x1 = left ? WORLD.w + 90 : -90;
    const y0 = WORLD.h + 70, y1 = -70;
    // a gentle curve, climbing all the way
    const x = x0 + (x1 - x0) * k, y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 25;
    return { x, y, k, a: Math.atan2(-(y1 - y0) + Math.cos(k * Math.PI) * -25 * Math.PI, (x1 - x0)) };
  }

  function step(dt) {
    if (!st) return false;
    const s = st;
    s.t += dt;
    const once = (key, fn) => { if (!s.sounds[key]) { s.sounds[key] = true; fn(); } };
    // everything blows up, in every colour
    for (const b of s.booms) {
      if (b.done || b.t > s.t) continue;
      b.done = true;
      if (b.o) b.o.exploded = true;
      const cols = [RAINBOW[Math.floor(Math.random() * RAINBOW.length)], RAINBOW[Math.floor(Math.random() * RAINBOW.length)], '#ffffff'];
      const n = b.o ? 60 : 80;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = rnd(15, b.o ? 70 : 55);
        s.parts.push({ x: b.x, y: b.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 10, life: rnd(0.8, 1.8), max: 1.8, r: rnd(0.5, 1.4), col: cols[i % 3] });
      }
      s.flash = Math.max(s.flash, 0.25); s.shake = Math.max(s.shake, b.o ? 5 : 3);
      onSound({ type: 'crash', x: b.x });
    }
    // the giant planes, trailing smoke that fills the screen
    for (const id of s.flyers) {
      const f = flight(id, s.t);
      if (f.k > 0 && f.k < 1) {
        once('plane' + id, () => onSound({ type: 'finalePlane', x: WORLD.w / 2 }));
        const back = { x: f.x - Math.cos(f.a) * 40, y: f.y + Math.sin(f.a) * 40 };
        for (let i = 0; i < 5; i++) {
          // the trail billows out sideways until it fills the screen
          const off = rnd(-40, 40), out = Math.sign(off || 1) * rnd(20, 70);
          const nx = Math.sin(f.a), ny = Math.cos(f.a);
          s.puffs.push({ x: back.x + nx * off, y: back.y + ny * off, r: rnd(8, 16), grow: rnd(18, 30), max: rnd(45, 70), vx: nx * out, vy: ny * out, a: 0.96, shade: Math.floor(rnd(214, 246)) });
        }
      }
    }
    // the eagle swoops down through the middle, and its gust blows the smoke away
    const ek = (s.t - T.eagle) / T.swoop;
    if (ek > 0 && ek < 1) {
      once('eagle', () => onSound({ type: 'eagle', x: WORLD.w / 2 }));
      once('gust', () => onSound({ type: 'finaleGust', x: WORLD.w / 2 }));
      const ey = -60 + ek * (WORLD.h + 140);
      for (const p of s.puffs) {
        const dy = Math.abs(p.y - ey);
        if (dy > 70) continue;
        const low = p.y > WORLD.h - 42 ? 0.06 : 1; // the buttons stay covered for now
        const side = p.x >= WORLD.w / 2 ? 1 : -1;
        p.vx += side * 900 * (1 - dy / 70) * low * dt;
        p.vy += (p.y - ey) * 2 * low * dt;
      }
    }
    for (const p of s.puffs) {
      p.r = Math.min(p.max, p.r + p.grow * dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 1 - Math.min(1, 0.6 * dt); p.vy *= 1 - Math.min(1, 0.6 * dt);
      if (s.t > T.fog) p.a = Math.max(0, p.a - dt / (T.unlock - T.fog));
    }
    s.puffs = s.puffs.filter((p) => p.a > 0.01 && p.x > -120 && p.x < WORLD.w + 120 && p.y > -120 && p.y < WORLD.h + 120);
    for (const q of s.parts) { q.vy += 30 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.99; q.life -= dt; }
    s.parts = s.parts.filter((q) => q.life > 0);
    s.flash = Math.max(0, s.flash - dt); s.shake = Math.max(0, s.shake - dt * 6);
    if (!s.unlocked && s.t >= T.unlock) { s.unlocked = true; return true; }
    return false;
  }

  function draw() {
    if (!st) return;
    const s = st;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const sc = Math.min(W / WORLD.w, H / WORLD.h);
    const ox = (W - WORLD.w * sc) / 2, oy = (H - WORLD.h * sc) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const shx = (Math.random() - 0.5) * s.shake, shy = (Math.random() - 0.5) * s.shake;
    ctx.setTransform(sc, 0, 0, sc, ox + shx * sc, oy + shy * sc);

    // the scoreboard waits behind the smoke
    if (s.t > T.plane + 1.7) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (s.t - T.plane - 1.7) / 0.5);
      // a solid backdrop over the whole screen, so nothing of the game shows through
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const bd = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.75);
      bd.addColorStop(0, '#1c3043'); bd.addColorStop(1, '#0c1722');
      ctx.fillStyle = bd; ctx.fillRect(0, 0, W, H);
      ctx.restore();
      // where the buttons start, in world units, so the scoreboard fits above them
      const px = s.floor ? s.floor() : null;
      scoreboard(s, px != null ? (px * dpr - oy) / sc - 3 : 172);
      ctx.restore();
    }
    // fireworks
    for (const q of s.parts) {
      ctx.globalAlpha = Math.min(1, q.life / q.max * 2);
      ctx.fillStyle = q.col;
      ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // smoke
    for (const p of s.puffs) {
      ctx.fillStyle = `rgba(${p.shade},${p.shade},${p.shade + 4},${p.a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    // the giant planes
    for (const id of s.flyers) {
      const f = flight(id, s.t);
      if (f.k <= 0 || f.k >= 1) continue;
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(-f.a); ctx.scale(7, 7);
      if (id % 2 === 1) ctx.scale(1, -1);
      drawPlane(ctx, PLAYER_COLORS[id % PLAYER_COLORS.length], { prop: s.t * 40, engine: true, throttle: 1 });
      ctx.restore();
    }
    // the giant eagle
    const ek = (s.t - T.eagle) / T.swoop;
    if (ek > 0 && ek < 1) {
      ctx.save(); ctx.translate(WORLD.w / 2 + Math.sin(ek * Math.PI) * 30, -60 + ek * (WORLD.h + 140));
      ctx.rotate(Math.PI / 2 - 0.25); ctx.scale(6, 6);
      drawEagle(ctx, { flap: Math.sin(s.t * 14), beak: 1 });
      ctx.restore();
    }
    if (s.flash > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.6, s.flash * 2)})`; ctx.fillRect(0, 0, W, H);
    }
  }

  // ----- the scoreboard -----

  function text(str, x, y, size, col, align = 'center', weight = 800) {
    ctx.font = `${weight} ${size}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillText(str, x + size * 0.06, y + size * 0.06);
    ctx.fillStyle = col; ctx.fillText(str, x, y);
  }

  function scoreboard(s, floor = 172) {
    const col = (id) => PLAYER_COLORS[id % PLAYER_COLORS.length].wing;
    const gw = 132, gx = WORLD.w / 2 - gw / 2 + 6;
    // the title block (trophy, who won, the score) is 34 tall, from top + 9
    const titleBlock = (top) => {
      const title = s.winner >= 0 ? `${s.names[s.winner]} WON!` : "IT'S A DRAW!";
      trophy(s, 100, top + 26);
      // a long name online: smaller, to fit
      text(title, 190, top + 22, title.length > 13 ? (15 * 13) / title.length : 15, s.winner >= 0 ? col(s.winner) : '#f6efdc');
      ctx.font = '900 13px system-ui, sans-serif';
      const parts = s.final.map(String);
      const wid = parts.map((p) => ctx.measureText(p).width);
      const sep = ' – ';
      const sepW = ctx.measureText(sep).width;
      let x = 190 - (wid.reduce((a, b) => a + b, 0) + sepW * (parts.length - 1)) / 2;
      parts.forEach((p, i) => {
        text(p, x, top + 40, 13, col(i), 'left', 900); x += wid[i];
        if (i < parts.length - 1) { text(sep, x, top + 40, 13, '#f6efdc', 'left', 900); x += sepW; }
      });
    };
    if (!s.awards || !s.awards.length) {
      titleBlock(22);
      graph(s, gx, 72, gw, 70);
      return;
    }
    // With achievements the page is full. Measure each block, then share out the room left
    // above the buttons (`floor`) so the gaps between the blocks, and above the top one,
    // are all the same.
    const n = s.awards.length, step = Math.min(78, (WORLD.w - 16) / n), cw = step - 8;
    const linesOf = (str, size, lh) => Math.round(wrapped(str, 0, 0, cw, size, '', 800, lh, false) / lh);
    const titleLines = Math.max(...s.awards.map((a) => linesOf(a.title, 5, 5.8)));
    const noteLines = Math.max(...s.awards.map((a) => (a.vs ? 1 : linesOf(a.note || '', 4, 4.8))));
    const gh = 24;
    const titleH = 34, graphH = gh + 6;
    // heading (4), a little gap (8), the badge (22), then its words
    const achH = 4 + 8 + 22 + 6 + titleLines * 5.8 + 8.6 + noteLines * 4.8 - 2;
    const gap = Math.max(4, Math.min(18, (floor - titleH - graphH - achH) / 4));
    let y = gap;
    titleBlock(y - 9); y += titleH + gap;
    graph(s, gx, y, gw, gh); y += graphH + gap;
    spaced('SPECIAL ACHIEVEMENTS', WORLD.w / 2, y + 4, 5, '#f2c14e');
    const cy = y + 4 + 8 + 11;
    s.awards.forEach((a, i) => award(a, WORLD.w / 2 + (i - (n - 1) / 2) * step, cy, cw, titleLines));
  }

  /** Letter-spaced capitals, centred. */
  function spaced(str, x, y, size, col) {
    ctx.font = `800 ${size}px system-ui, sans-serif`;
    const gap = size * 0.28;
    const ws = [...str].map((c) => ctx.measureText(c).width);
    let cx = x - (ws.reduce((a, b) => a + b, 0) + gap * (ws.length - 1)) / 2;
    [...str].forEach((c, i) => { text(c, cx, y, size, col, 'left', 800); cx += ws[i] + gap; });
  }

  /** Words wrapped to `w` wide, centred on x, line by line from y. Returns the next y. */
  function wrapped(str, x, y, w, size, col, weight, lh = size * 1.2, draw = true) {
    ctx.font = `${weight} ${size}px system-ui, sans-serif`;
    const lines = [];
    let line = '';
    for (const word of str.split(' ')) {
      const t = line ? line + ' ' + word : word;
      if (line && ctx.measureText(t).width > w) { lines.push(line); line = word; } else line = t;
    }
    lines.push(line);
    if (draw) lines.forEach((l, i) => text(l, x, y + i * lh, size, col, 'center', weight));
    return y + lines.length * lh;
  }

  function trophy(s, x, y) {
    ctx.save(); ctx.translate(x, y);
    const gold = ctx.createLinearGradient(-14, 0, 14, 0);
    gold.addColorStop(0, '#b8860b'); gold.addColorStop(0.45, '#ffe48a'); gold.addColorStop(1, '#c8961e');
    ctx.fillStyle = gold; ctx.strokeStyle = '#8a6410'; ctx.lineWidth = 0.6;
    // handles
    ctx.lineWidth = 2.2; ctx.strokeStyle = '#d4a52a';
    ctx.beginPath(); ctx.arc(-12, -9, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(12, -9, 5, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    // cup, stem and base
    ctx.beginPath(); ctx.moveTo(-13, -17); ctx.lineTo(13, -17); ctx.quadraticCurveTo(13, 2, 0, 5); ctx.quadraticCurveTo(-13, 2, -13, -17); ctx.fill();
    ctx.fillRect(-2, 4, 4, 7); ctx.fillRect(-9, 11, 18, 3); ctx.fillRect(-11, 14, 22, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(-10, -16, 3, 12);
    // the engraving: a dark gold silhouette
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, -7, 8.5, 8, 0, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#c99a2e'; ctx.fillRect(-10, -16, 20, 20);
    ctx.globalAlpha = 0.85;
    engrave(s.engraving);
    ctx.restore();
    ctx.restore();
  }

  function engrave(kind) {
    // draw it, then turn it all one dark gold
    const g = document.createElement('canvas'); g.width = 128; g.height = 128;
    const c = g.getContext('2d');
    c.translate(64, 64);
    if (kind === 'goat') { c.translate(0, 34); c.scale(7, 7); drawGoat(c, { phase: 0.7 }); }
    else if (kind === 'chicken') { c.translate(0, 40); c.scale(12, 12); drawChicken(c, { mode: 'idle' }); }
    else if (kind === 'cow') { c.translate(-8, 40); c.scale(4, 4); drawCow(c, { mode: 'chew' }); }
    else if (kind === 'eagle') { c.scale(2.6, 2.6); drawEagle(c, { flap: 0.8 }); }
    else { c.translate(0, 52); c.scale(4.6, 4.6); drawSinger(c, { t: 0.35, mode: 'sing' }); }
    c.globalCompositeOperation = 'source-in';
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#6b4a08'; c.fillRect(0, 0, 128, 128);
    ctx.drawImage(g, -8, -15, 16, 16);
  }

  function graph(s, x, y, w, hgt) {
    const log = s.log.length ? s.log : [[0, 0, 0]];
    const tEnd = Math.max(1, log[log.length - 1][0]);
    const max = Math.max(1, ...log.flatMap((r) => r.slice(1)));
    ctx.strokeStyle = 'rgba(246,239,220,0.35)'; ctx.lineWidth = 0.4;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + hgt); ctx.lineTo(x + w, y + hgt); ctx.stroke();
    text('SCORE', x - 2, y + 4, 4, 'rgba(246,239,220,0.6)', 'right', 700);
    text('TIME', x + w, y + hgt + 5, 4, 'rgba(246,239,220,0.6)', 'right', 700);
    for (let id = 0; id < s.final.length; id++) {
      ctx.strokeStyle = PLAYER_COLORS[id % PLAYER_COLORS.length].body; ctx.lineWidth = 1.4; ctx.lineJoin = 'round';
      ctx.beginPath();
      let prev = 0;
      log.forEach(([t, ...sc], i) => {
        const px = x + Math.min(1, t / tEnd) * w, v = sc[id] ?? 0;
        if (i === 0) ctx.moveTo(px, y + hgt - (v / max) * hgt);
        else { ctx.lineTo(px, y + hgt - (prev / max) * hgt); ctx.lineTo(px, y + hgt - (v / max) * hgt); }
        prev = v;
      });
      ctx.lineTo(x + w, y + hgt - (prev / max) * hgt);
      ctx.stroke();
    }
  }

  // a rosette: ribbon tails behind a gold medal with the picture in the middle
  function award(a, x, y, w, lines = 1) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = a.ribbon;
    for (const side of [-1, 1]) {
      ctx.save(); ctx.rotate(side * 0.28);
      ctx.beginPath(); ctx.moveTo(-3.2, 0); ctx.lineTo(3.2, 0); ctx.lineTo(3.2, 15); ctx.lineTo(0, 12.6); ctx.lineTo(-3.2, 15); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(-3.2, 0, 1.2, 14.2);
      ctx.fillStyle = a.ribbon;
      ctx.restore();
    }
    // the scalloped gold rim
    ctx.fillStyle = '#d4a52a';
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const ang = (i / 48) * Math.PI * 2, r = i % 2 ? 10 : 10.9;
      ctx[i ? 'lineTo' : 'moveTo'](Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.fill();
    ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#26384a'; ctx.beginPath(); ctx.arc(0, 0, 7.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 7.6, 0, Math.PI * 2); ctx.clip();
    badge(a.badge);
    ctx.restore();
    // its name, who won it, and the details
    const mine = Math.round(wrapped(a.title, 0, 0, w, 5, '', 800, 5.8, false) / 5.8);
    let ty = wrapped(a.title, x, y + 21 + (lines - mine) * 5.8, w, 5, '#f2c14e', 800, 5.8);
    text(a.who, x, ty + 2.2, 6, a.col, 'center', 900);
    ty += 8.6;
    if (a.vs) {
      // the closest each came, theirs first and the others' fainter: "34m vs 23m"
      ctx.font = '600 4px system-ui, sans-serif'; const mw = ctx.measureText(a.note + ' ').width;
      ctx.font = '600 3.6px system-ui, sans-serif'; const vw = ctx.measureText(a.vs).width;
      const x0 = x - (mw + vw) / 2;
      text(a.note, x0, ty, 4, 'rgba(246,239,220,0.8)', 'left', 600);
      text(a.vs, x0 + mw, ty, 3.6, 'rgba(246,239,220,0.45)', 'left', 600);
    } else if (a.note) wrapped(a.note, x, ty, w, 4, 'rgba(246,239,220,0.8)', 600, 4.8);
  }

  function badge(kind) {
    if (kind === 'killer') {
      ctx.translate(0, 5.5); ctx.scale(1, 1); drawGoat(ctx, { phase: 0.4 });
      ctx.fillStyle = '#c1121f';
      for (const [bx, by, br] of [[-2, -5, 1.4], [1.5, -7, 1], [3, -4, 0.8], [-3.5, -2, 0.7]]) { ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); }
    } else if (kind === 'eagle') { ctx.scale(0.58, 0.58); drawEagle(ctx, { flap: 0.8 }); }
    else if (kind === 'cow') { ctx.translate(-8.6 * 1.1, 12 * 1.1 + 1.5); ctx.scale(1.1, 1.1); drawCow(ctx, { mode: 'chew', phase: 0 }); }
    else if (kind === 'head') { ctx.scale(1.35, 1.35); drawSingerHead(ctx, 0, 1.6, 0.2, 0.15); }
    else if (kind === 'feed') { ctx.translate(0, 4); ctx.scale(1.4, 1.4); drawFeedBag(ctx, { open: true }); }
    else if (kind === 'balloon') { ctx.translate(0, -1); ctx.scale(0.75, 0.75); drawBalloon(ctx, 0.5); }
    else if (kind === 'tea') { ctx.translate(0, 3); ctx.scale(1.55, 1.55); drawTeacup(ctx, { steam: 1, t: 1.3 }); }
    else if (kind === 'dog') { ctx.translate(-1, 0.3); ctx.scale(2.1, 2.1); dogHead(ctx, 0, 1); }
    else if (kind === 'sausage') { ctx.translate(0, 2.5); ctx.scale(1.6, 1.6); drawSausage(ctx, { arch: 0.5, wide: 1 }); ctx.fillStyle = '#c1121f'; ctx.beginPath(); ctx.arc(-3.5, -4, 0.9, 0, Math.PI * 2); ctx.fill(); }
    else if (kind === 'jayel') { ctx.translate(0, 7); ctx.scale(0.95, 0.95); drawJayEl(ctx, { mode: 'sip', t: 1, k: 0.5 }); }
    else if (kind === 'ear') { ctx.translate(0, 0.5); ctx.scale(2.2, 2.2); drawEar(ctx); }
    else if (kind === 'vhs') { ctx.scale(1.6, 1.6); drawVhs(ctx); }
    else if (kind === 'flute') { ctx.scale(1.9, 1.9); drawFluteIcon(ctx, 0.4); }
    else if (kind === 'neck') { ctx.scale(1.9, 1.9); drawNeckIcon(ctx); }
    else if (kind === 'sancho') { ctx.translate(0, 7.5); ctx.scale(0.85, 0.85); drawSancho(ctx, { mode: 'offer', k: 0.5 }); }
    else if (kind === 'cup') {
      ctx.translate(0, 3.2); ctx.rotate(-0.25); ctx.scale(1.5, 1.5); drawTeacup(ctx, { steam: 1, t: 0.5 });
      // the cut it made
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.25;
      ctx.beginPath(); ctx.moveTo(-4, -4.5); ctx.lineTo(4, -1.5); ctx.stroke();
    } else if (kind === 'lightning') {
      ctx.fillStyle = 'rgba(255,236,140,0.25)'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe066'; ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 0.3;
      ctx.beginPath(); ctx.moveTo(1.5, -6.5); ctx.lineTo(-2.5, 0.5); ctx.lineTo(0, 0.5); ctx.lineTo(-1.5, 6.5); ctx.lineTo(3, -1); ctx.lineTo(0.4, -1); ctx.lineTo(2.2, -6.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  return { start, stop, step, draw, get active() { return !!st; } };
}

/** The funny awards, from what the world counted (w.stats): up to four, picked at random. */
export function awards(w, rand = Math.random, names = []) {
  const st = w.stats || [];
  const name = (i) => names[i] || `PLAYER ${i + 1}`;
  const colOf = (i) => (i >= 0 ? PLAYER_COLORS[i % PLAYER_COLORS.length].wing : '#f6efdc');
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const best = (score) => {
    let top = -1, val = 0, tie = false;
    st.forEach((s, i) => {
      const v = score(s);
      if (v == null) return;
      if (top < 0 || v > val) { top = i; val = v; tie = false; } else if (v === val) tie = true;
    });
    return { i: top, v: val, tie };
  };
  // the winner of a "most of" award: someone, everyone (a tie) or nobody
  const most = (b, extra) => {
    const won = b.i >= 0 && b.v > 0;
    return { won, who: won ? (b.tie ? 'EVERYONE' : name(b.i)) : 'NOBODY', col: colOf(won && !b.tie ? b.i : -1), ...extra };
  };
  const metres = (d) => `${Math.round(d * 0.5)}m`; // a plane's about 12 units nose to tail
  const all = [];
  // Mr. Dog Fan Club has its own usual awards (the farmyard ones are for Animal Mayhem)
  const club = !!(w.cfg && (w.cfg.sausage || w.cfg.jayel || w.cfg.geordie || w.cfg.sancho));

  const k = best((s) => s.kills);
  all.push(club
    ? most(k, { badge: 'sausage', ribbon: '#b5121b', title: 'Brutal Sausage Killer', note: plural(k.v, 'Little Sausage Shot', 'Little Sausages Shot'), extra: true })
    : most(k, { badge: 'killer', ribbon: '#b5121b', title: 'Brutal Animal Killer', note: plural(k.v, 'Murder', 'Murders') }));

  // the eagle: whoever never went as close to one as the other did
  const e = best((s) => (Number.isFinite(s.eagleMin) ? s.eagleMin : null));
  const others = st.map((s, i) => i).filter((i) => i !== e.i && Number.isFinite(st[i].eagleMin));
  if (!club) all.push({
    won: e.i >= 0 && !e.tie, badge: 'eagle', ribbon: '#7a4f24', title: 'Admiration of Mighty Eagle',
    who: e.i >= 0 && !e.tie ? name(e.i) : 'NOBODY', col: colOf(e.i >= 0 && !e.tie ? e.i : -1),
    note: e.i >= 0 ? `Closest ${metres(e.v)}` : 'No Eagles Came',
    vs: others.length ? 'vs ' + others.map((i) => metres(st[i].eagleMin)).join(', ') : '',
  });

  const m = best((s) => s.milk);
  const ms = st[m.i] || { cows: [], milk: 0 };
  if (!club) all.push(most(m, { badge: 'cow', ribbon: '#3d7cc9', title: 'Udder Madness', note: `${plural(ms.cows.length, 'Cow', 'Cows')} Milked, ${plural(ms.milk, 'Litre', 'Litres')} of Milk` }));

  const hd = best((s) => s.head);
  all.push(most(hd, { badge: 'head', ribbon: '#7b3fa0', title: 'Did You Really Just Do That?', note: "Hooked Barbara's Head!", extra: true }));

  const f = best((s) => s.fed);
  const victim = f.i >= 0 && st.length === 2 ? name(1 - f.i) : 'the Others';
  all.push(most(f, { badge: 'feed', ribbon: '#d9a441', title: 'I Put Feed On You', note: `${plural(f.v, 'Chicken Feed', 'Chicken Feeds')} Dropped on ${f.tie ? 'Each Other' : victim}`, extra: true }));

  const b = best((s) => s.balloons);
  all.push(most(b, { badge: 'balloon', ribbon: '#e76f51', title: 'Full of Hot Air', note: plural(b.v, 'Crash into a Hot Air Balloon', 'Crashes into Hot Air Balloons'), extra: true }));

  const l = best((s) => s.struck);
  all.push(most(l, { badge: 'lightning', ribbon: '#3a6fd8', title: 'Struck By The Gods', note: l.v > 1 ? `Struck by Lightning ${l.v} Times` : 'Struck by Lightning', extra: true }));

  const c = best((s) => s.sliced);
  all.push(most(c, { badge: 'cup', ribbon: '#2f4f8f', title: 'Slice of Cup and Saucer', note: `Sliced ${plural(c.v, 'Plane', 'Planes')} to Pieces`, extra: true }));

  const tc = best((s) => s.teas);
  all.push(most(tc, { badge: 'tea', ribbon: '#8a5a2b', title: "I've Seen Everything", note: plural(tc.v, 'Cup of Tea', 'Cups of Tea'), extra: true }));

  const hl = best((s) => s.holes);
  const where = club ? "Little Sausage's Hole" : "the Eagle's Crater";
  all.push(most(hl, { badge: 'dog', ribbon: '#2e7d32', title: "Mr Dog's Breakfast", note: hl.v > 1 ? `${hl.v} Golf Balls in ${where}` : `Got a Golf Ball in ${where}`, extra: true }));

  const sa = best((s) => s.sancho || 0);
  all.push(most(sa, { badge: 'sancho', ribbon: '#5e2585', title: 'I Am Sancho', note: sa.v > 1 ? `Was Sancho ${sa.v} Times` : 'Was Sancho', extra: !club }));

  const jt = best((s) => s.jayTea || 0);
  all.push(most(jt, { badge: 'jayel', ribbon: '#b3191f', title: 'Make It So', note: `${plural(jt.v, 'Cup of Tea', 'Cups of Tea')} for JLP`, extra: !club }));

  const ea = best((s) => s.ears || 0);
  all.push(most(ea, { badge: 'ear', ribbon: '#ff2bd6', title: 'All Ears', note: ea.v > 1 ? `Filled Data's Left Ear ${ea.v} Times` : "Filled Data's Left Ear", extra: true }));

  const po = best((s) => s.pods || 0);
  all.push(most(po, { badge: 'vhs', ribbon: '#3a3d45', title: 'Be Kind, Rewind', note: `Played Star Wars ${plural(po.v, 'Time', 'Times')}`, extra: true }));

  const sl = best((s) => s.slimes || 0);
  all.push(most(sl, { badge: 'flute', ribbon: '#6f4722', title: 'Brown Symphony', note: plural(sl.v, 'Plane Covered in Sludge', 'Planes Covered in Sludge'), extra: true }));

  const sw = best((s) => s.swats || 0);
  all.push(most(sw, { badge: 'neck', ribbon: '#c98f2a', title: 'Rubberneck', note: `Clobbered ${plural(sw.v, 'Thing', 'Things')} with a Giraffe`, extra: true }));

  // won awards first, in a random order; then, if there are few, some of the usual three
  const shuffle = (xs) => { for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; } return xs; };
  const picked = shuffle(all.filter((a) => a.won)).slice(0, 4);
  for (const a of shuffle(all.filter((x) => !x.won && !x.extra))) if (picked.length < 3) picked.push(a);
  return picked;
}
