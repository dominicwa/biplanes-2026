// The end of the game. Everything on screen explodes in every colour; a giant biplane of
// the winner's roars across the screen trailing smoke until the smoke fills it; behind the
// smoke is the scoreboard (who won, a trophy, the final score, a graph of the score and
// some awards); then a giant mighty eagle swoops down and the gust blows the smoke away.
// The buttons at the bottom stay under the smoke a few seconds longer.
// Looks only: it reads the finished world and draws over everything on its own canvas.

import { WORLD } from '../config.js';
import { drawPlane, drawGoat, PLAYER_COLORS } from './shapes.js';
import { drawChicken, drawCow, drawEagle, drawSinger } from './critters.js';

const RAINBOW = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93', '#ff924c', '#52a675', '#f15bb5', '#00bbf9', '#fee440'];
const T = { boom: 1.6, plane: 1.7, flight: 2.6, eagle: 5, swoop: 1.3, fog: 7.6, unlock: 9.6 };
const rnd = (a, b) => a + Math.random() * (b - a);

export function makeFinale(root, { onSound = () => {} } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bp-finale hidden';
  root.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let st = null;

  /** Start the show for a finished world. `info.awards` decides whether there are awards. */
  function start(w, info = {}) {
    const winner = w.winner;
    const booms = [];
    const things = [...w.planes.filter((p) => p.state !== 'dead'), ...w.animals, ...w.balloons, ...w.eagles];
    for (const o of things) booms.push({ o, t: rnd(0.05, T.boom), x: o.x, y: o.y - (o.balloon ? 4 : 2) });
    // and some fireworks in the sky for good measure
    for (let i = 0; i < 8; i++) booms.push({ o: null, t: rnd(0.1, T.boom + 0.4), x: rnd(30, 290), y: rnd(25, 120) });
    booms.sort((a, b) => a.t - b.t);
    const flyers = winner >= 0 ? [winner] : w.planes.map((p) => p.id);
    st = {
      w, t: 0, winner, booms, parts: [], puffs: [], flash: 0, shake: 0, flyers, unlocked: false, sounds: {},
      awards: info.awards ? awards(w) : null,
      engraving: ['goat', 'chicken', 'cow', 'eagle', 'barbara'][Math.floor(Math.random() * 5)],
      final: w.planes.map((p) => p.score), log: w.scoreLog || [], names: w.planes.map((p) => `PLAYER ${p.id + 1}`),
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
      // a dark backdrop, fading out just above the buttons
      const bd = ctx.createLinearGradient(0, WORLD.h - 30, 0, WORLD.h - 14);
      bd.addColorStop(0, 'rgba(14,24,36,0.94)'); bd.addColorStop(1, 'rgba(14,24,36,0)');
      ctx.fillStyle = 'rgba(14,24,36,0.94)';
      ctx.fillRect(-200, -200, WORLD.w + 400, WORLD.h + 170);
      ctx.fillStyle = bd; ctx.fillRect(-200, WORLD.h - 30, WORLD.w + 400, 16);
      scoreboard(s);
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

  function scoreboard(s) {
    const col = (id) => PLAYER_COLORS[id % PLAYER_COLORS.length].wing;
    const top = s.awards ? 10 : 26;
    // who won, beside the trophy
    const title = s.winner >= 0 ? `${s.names[s.winner]} WON` : "IT'S A DRAW";
    trophy(s, 92, top + 26);
    text(title, 186, top + 22, 15, s.winner >= 0 ? col(s.winner) : '#f6efdc');
    // the final score
    ctx.font = '900 13px system-ui, sans-serif';
    const parts = s.final.map(String);
    const wid = parts.map((p) => ctx.measureText(p).width);
    const sep = ' – ';
    const sepW = ctx.measureText(sep).width;
    let x = 186 - (wid.reduce((a, b) => a + b, 0) + sepW * (parts.length - 1)) / 2;
    parts.forEach((p, i) => {
      text(p, x, top + 40, 13, col(i), 'left', 900); x += wid[i];
      if (i < parts.length - 1) { text(sep, x, top + 40, 13, '#f6efdc', 'left', 900); x += sepW; }
    });
    graph(s, 120, top + 48, 132, s.awards ? 38 : 70);
    if (s.awards) s.awards.forEach((a, i) => award(a, 46, top + 104 + i * 16));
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

  function award(a, x, y) {
    // the badge, then the award
    ctx.save(); ctx.translate(x, y - 2.5);
    ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#26384a'; ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 5.6, 0, Math.PI * 2); ctx.clip();
    if (a.badge === 'killer') {
      ctx.translate(0, 4); ctx.scale(0.75, 0.75); drawGoat(ctx, { phase: 0.4 });
      ctx.fillStyle = '#c1121f';
      for (const [bx, by, br] of [[-2, -5, 1.4], [1.5, -7, 1], [3, -4, 0.8], [-3.5, -2, 0.7]]) { ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); }
    } else if (a.badge === 'eagle') { ctx.scale(0.42, 0.42); drawEagle(ctx, { flap: 0.8 }); }
    else { ctx.translate(-8.6 * 0.85, 12 * 0.85 + 1); ctx.scale(0.85, 0.85); drawCow(ctx, { mode: 'chew', phase: 0 }); }
    ctx.restore();
    text(a.title + ':', x + 10, y, 6, '#f2c14e', 'left', 800);
    ctx.font = '800 6px system-ui, sans-serif';
    const tw = ctx.measureText(a.title + ': ').width;
    text(a.who, x + 10 + tw, y, 6, a.col, 'left', 800);
    if (a.note) {
      const ww = ctx.measureText(a.who + ' ').width;
      text(a.note, x + 10 + tw + ww, y, 5, 'rgba(246,239,220,0.75)', 'left', 600);
    }
  }

  return { start, stop, step, draw, get active() { return !!st; } };
}

/** The funny awards, from what the world counted (w.stats). */
function awards(w) {
  const st = w.stats || [];
  const name = (i) => `PLAYER ${i + 1}`;
  const colOf = (i) => (i >= 0 ? PLAYER_COLORS[i % PLAYER_COLORS.length].wing : '#f6efdc');
  const best = (score) => {
    let top = -1, val = 0, tie = false;
    st.forEach((s, i) => {
      const v = score(s);
      if (v == null) return;
      if (top < 0 || v > val) { top = i; val = v; tie = false; } else if (v === val) tie = true;
    });
    return { i: top, v: val, tie };
  };
  const out = [];
  const k = best((s) => s.kills);
  out.push({
    badge: 'killer', title: 'Brutal Animal Killer',
    who: k.v > 0 ? (k.tie ? 'EVERYONE' : name(k.i)) : 'NOBODY', col: colOf(k.v > 0 && !k.tie ? k.i : -1),
    note: `(${k.v} Murder${k.v === 1 ? '' : 's'})`,
  });
  const e = best((s) => (s.eagleT > 0.5 ? s.eagleDist / s.eagleT : null));
  out.push({
    badge: 'eagle', title: 'Admiration of Mighty Eagle',
    who: e.i >= 0 && !e.tie ? name(e.i) : 'NOBODY', col: colOf(e.i >= 0 && !e.tie ? e.i : -1),
    note: e.i < 0 ? '(no eagles came)' : '',
  });
  const m = best((s) => s.milk);
  const ms = st[m.i] || { cows: [], milk: 0 };
  out.push({
    badge: 'cow', title: 'Udder Madness',
    who: m.v > 0 ? (m.tie ? 'EVERYONE' : name(m.i)) : 'NOBODY', col: colOf(m.v > 0 && !m.tie ? m.i : -1),
    note: `(${ms.cows.length} Cow${ms.cows.length === 1 ? '' : 's'} Milked, ${ms.milk} Litres of Milk)`,
  });
  return out;
}
