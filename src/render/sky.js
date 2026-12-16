// The sky for Animal Mayhem and Mr. Dog Fan Club: the day turning to night and back (sun, moon,
// twinkling stars), and the weather on top (rain, snow that settles, storm clouds that
// hide the planes, and lightning). Looks only: the simulation decides when it rains and
// where lightning strikes; this decides how it looks. Math.random is fine in here.

import { WORLD } from '../config.js';
import { timeOfDay } from '../sim/weather.js';

const G = WORLD.groundY;
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgb = (c, a = 1) => `rgba(${c.map((v) => Math.round(v)).join(',')},${a})`;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// [time of day, top, middle, horizon]
const SKY = [
  [0, '#060b1f', '#111d3d', '#1e2b4d'],
  [0.2, '#0f1a3d', '#2c3566', '#4a4470'],
  [0.25, '#2f4a8c', '#c97c8a', '#f6b27a'],
  [0.32, '#3d7fc9', '#8cc3ea', '#f6e4c3'],
  [0.68, '#3d7fc9', '#8cc3ea', '#f6e4c3'],
  [0.75, '#3a3f86', '#de7f66', '#f7bd78'],
  [0.8, '#1a2350', '#3b3466', '#5b4566'],
  [1, '#060b1f', '#111d3d', '#1e2b4d'],
].map(([t, ...c]) => [t, c.map(hex)]);
const STORM = ['#2c333d', '#48505b', '#5e6570'].map(hex);

function skyAt(phase) {
  let i = 0;
  while (i < SKY.length - 2 && phase > SKY[i + 1][0]) i++;
  const [t0, a] = SKY[i], [t1, b] = SKY[i + 1];
  const t = (phase - t0) / (t1 - t0 || 1);
  return a.map((c, k) => mix(c, b[k], t));
}

/** 1 in the dead of night, 0 in full day. */
export const nightOf = (phase) => (phase < 0.5 ? 1 - smooth(0.2, 0.3, phase) : smooth(0.7, 0.8, phase));

export function makeSky() {
  // x as a share of the width, so the stars cover a play area of any width
  const stars = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.random() * 130, r: 0.25 + Math.random() * 0.45, tw: 1 + Math.random() * 3, ph: Math.random() * 6 }));
  const storm = Array.from({ length: 9 }, (_, i) => ({ x: i * 40 + Math.random() * 20, y: 8 + Math.random() * 70, s: 1.4 + Math.random() * 1.4, seed: 1 + Math.floor(Math.random() * 1e6) }));
  const st = { rain: [], snow: [], bolts: [], depth: 0, splash: [] };

  /** Advance rain, snow, settled snow and bolts. */
  function step(w, dt) {
    const wx = w.weather;
    const wind = wx ? wx.wind : 0;
    // rain: streaks that lean with the wind
    const wantRain = Math.round((wx ? wx.rain : 0) * 260);
    while (st.rain.length < wantRain) st.rain.push({ x: Math.random() * (WORLD.w + 60) - 30, y: -Math.random() * WORLD.h, v: 170 + Math.random() * 70, l: 3 + Math.random() * 4 });
    if (st.rain.length > wantRain) st.rain.length = wantRain;
    for (const d of st.rain) {
      d.x += wind * 1.6 * dt; d.y += d.v * dt;
      if (d.y > G + Math.random() * 4) {
        if (Math.random() < 0.3) st.splash.push({ x: d.x, life: 0.25 });
        d.y = -10 - Math.random() * 30; d.x = Math.random() * (WORLD.w + 60) - 30 - wind;
      }
    }
    st.splash = st.splash.filter((s) => (s.life -= dt) > 0);
    // snow: drifting flakes
    const wantSnow = Math.round((wx ? wx.snow : 0) * 240);
    while (st.snow.length < wantSnow) st.snow.push({ x: Math.random() * WORLD.w, y: -Math.random() * WORLD.h, v: 12 + Math.random() * 14, r: 0.35 + Math.random() * 0.7, ph: Math.random() * 6 });
    if (st.snow.length > wantSnow) st.snow.length = wantSnow;
    for (const f of st.snow) {
      f.ph += dt * 1.5;
      f.x += (wind * 0.8 + Math.sin(f.ph) * 4) * dt; f.y += f.v * dt;
      f.x = ((f.x % WORLD.w) + WORLD.w) % WORLD.w;
      if (f.y > G) { f.y = -4; f.x = Math.random() * WORLD.w; }
    }
    // snow settles while it snows hard, and melts away when it stops (faster in the rain)
    if (wx && wx.snow > 0.3) st.depth = Math.min(3, st.depth + dt * wx.snow * 0.06);
    else st.depth = Math.max(0, st.depth - dt * (wx && wx.rain > 0.2 ? 0.12 : 0.04));
    for (const c of storm) { c.x += (wind * 0.5 + 2) * dt; if (c.x > WORLD.w + 40) c.x -= WORLD.w + 80; if (c.x < -40) c.x += WORLD.w + 80; }
    st.bolts = st.bolts.filter((b) => (b.life -= dt) > 0);
  }

  function addBolt(e) {
    // forks branch off the main bolt here and there
    const forks = [];
    e.pts.forEach((p, i) => {
      if (i === 0 || i === e.pts.length - 1 || Math.random() > 0.35) return;
      let [x, y] = p;
      const f = [[x, y]], dir = Math.random() < 0.5 ? -1 : 1;
      for (let k = 0; k < 3 + Math.random() * 3; k++) { x += dir * (3 + Math.random() * 6); y += 3 + Math.random() * 6; f.push([x, y]); }
      forks.push(f);
    });
    st.bolts.push({ pts: e.pts, forks, life: 0.45, max: 0.45 });
  }

  const bodies = []; // where the sun and moon were last drawn, for clicks

  /** Sky, stars, sun and moon. Returns how dark it is, for the rest of the scene. */
  /** The sky. `ext` (world units) is the area to cover when it's more than the play area: around
   *  it when the game fills the window, where the stars repeat. */
  function drawBack(ctx, w, frameT, ext = null) {
    const wx = w.weather || { dark: 0 };
    const phase = timeOfDay(w);
    const night = w.cfg.dayNight ? nightOf(phase) : 0;
    let [top, mid, low] = skyAt(phase);
    const d = wx.dark * 0.85;
    top = mix(top, STORM[0], d); mid = mix(mid, STORM[1], d); low = mix(low, STORM[2], d);
    const sky = ctx.createLinearGradient(0, 0, 0, G);
    sky.addColorStop(0, rgb(top)); sky.addColorStop(0.55, rgb(mid)); sky.addColorStop(1, rgb(low));
    ctx.fillStyle = sky;
    if (ext) ctx.fillRect(ext.x0, ext.y0, ext.x1 - ext.x0, G - ext.y0); else ctx.fillRect(0, 0, WORLD.w, G);
    // stars, twinkling, hidden by cloud
    const sa = night * (1 - wx.dark * 0.95);
    if (sa > 0.01) {
      const tiles = [];
      if (ext) {
        for (let dx = Math.floor(ext.x0 / WORLD.w) * WORLD.w; dx < ext.x1; dx += WORLD.w) {
          for (let dy = 0; dy > ext.y0 - 130; dy -= 130) tiles.push([dx, dy]);
        }
      } else tiles.push([0, 0]);
      for (const [dx, dy] of tiles) {
        for (const s of stars) {
          ctx.globalAlpha = sa * (0.55 + 0.45 * Math.sin(frameT * s.tw + s.ph));
          ctx.fillStyle = '#fff8e8';
          ctx.beginPath(); ctx.arc(s.x * WORLD.w + dx, s.y + dy, s.r, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    // sun and moon on opposite sides of the sky; they set behind the hills
    const th = (phase - 0.25) * Math.PI * 2;
    const clear = 1 - wx.dark * 0.8;
    const centre = WORLD.w / 2, reach = centre + 15;
    const sx = centre - reach * Math.cos(th), sy = 172 - 142 * Math.sin(th);
    bodies.length = 0;
    if (sy < 190) {
      const low = smooth(150, 40, sy);
      const col = mix(hex('#ffb35c'), hex('#fff8dc'), low);
      ctx.fillStyle = rgb(col, 0.9 * clear); ctx.beginPath(); ctx.arc(sx, sy, 9 + (1 - low) * 2, 0, Math.PI * 2); ctx.fill();
      if (sy < 150) bodies.push([sx, sy, 17]); // the glow counts too
      ctx.fillStyle = rgb(col, 0.18 * clear); ctx.beginPath(); ctx.arc(sx, sy, 17, 0, Math.PI * 2); ctx.fill();
    }
    const mx = centre - reach * Math.cos(th + Math.PI), my = 172 - 125 * Math.sin(th + Math.PI);
    if (my < 190) {
      ctx.fillStyle = `rgba(240,240,225,${0.95 * clear})`; ctx.beginPath(); ctx.arc(mx, my, 6.5, 0, Math.PI * 2); ctx.fill();
      if (my < 150) bodies.push([mx, my, 12]);
      // a crescent: bite out of it with the sky colour
      ctx.fillStyle = rgb(mix(top, mid, 0.5), 0.9 * clear); ctx.beginPath(); ctx.arc(mx + 2.6, my - 1.2, 5.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(240,240,225,${0.1 * clear})`; ctx.beginPath(); ctx.arc(mx, my, 13, 0, Math.PI * 2); ctx.fill();
    }
    return { night, dark: wx.dark, depth: st.depth };
  }

  /** Shade the landscape for night and storm, from the hills down. */
  function shadeLand(ctx, light, ridge, bottom = WORLD.h) {
    const a = light.night * 0.55 + light.dark * 0.3;
    if (a < 0.01) return;
    // follow the line of the far hills, so the sky above them isn't shaded
    ctx.fillStyle = `rgba(6,12,38,${a})`;
    ctx.beginPath(); ctx.moveTo(ridge[0][0], bottom);
    for (const [x, y] of ridge) ctx.lineTo(x, y);
    ctx.lineTo(ridge[ridge.length - 1][0], bottom); ctx.closePath(); ctx.fill();
  }

  /** Settled snow on the ground, the trees and the hangar roof. */
  function drawSnow(ctx, trees, hut, x0 = 0, x1 = WORLD.w) {
    const d = st.depth;
    if (d < 0.05) return;
    ctx.fillStyle = 'rgba(246,249,252,0.95)';
    x0 = Math.floor(x0 / 4) * 4;
    ctx.beginPath(); ctx.moveTo(x0, G + 1);
    for (let x = x0; x <= x1 + 4; x += 4) ctx.lineTo(x, G - d * (0.55 + 0.25 * Math.sin(x * 0.37)));
    ctx.lineTo(x1 + 4, G + 1); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = Math.min(1, d / 1.2);
    for (const [x, hgt] of trees) { ctx.beginPath(); ctx.ellipse(x, G - hgt * 1.25, 2.4, 1 + d * 0.3, 0, Math.PI, 0); ctx.fill(); }
    if (!hut) { ctx.globalAlpha = 1; return; }
    ctx.beginPath();
    ctx.moveTo(hut.x - 13.5, G - 10.5);
    ctx.quadraticCurveTo(hut.x, G - 23 - d * 0.8, hut.x + 13.5, G - 10.5);
    ctx.quadraticCurveTo(hut.x, G - 21, hut.x - 13.5, G - 10.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** Rain, snow, storm clouds over everything, and lightning. */
  function drawFront(ctx, w, drawCloudShape) {
    const wx = w.weather || { wind: 0, dark: 0 };
    if (st.rain.length) {
      ctx.strokeStyle = 'rgba(205,218,238,0.55)'; ctx.lineWidth = 0.35;
      ctx.beginPath();
      const lean = wx.wind * 1.6;
      for (const d of st.rain) { ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - lean * d.l / d.v, d.y - d.l); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(220,230,245,0.6)';
      for (const s of st.splash) ctx.fillRect(s.x - 0.6, G - 0.6, 1.2, 0.5);
    }
    if (st.snow.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (const f of st.snow) { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill(); }
    }
    // storm clouds roll in low and thick enough to hide a plane
    const sa = Math.max(0, (wx.dark - 0.3) / 0.6);
    if (sa > 0) {
      for (const c of storm) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s * 0.8);
        ctx.globalAlpha = Math.min(0.82, sa * 0.82);
        drawCloudShape(ctx, c.seed, '#3b424d');
        ctx.globalAlpha = Math.min(0.5, sa * 0.5);
        ctx.translate(1.5, 2); drawCloudShape(ctx, c.seed + 7, '#2a3038');
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    for (const b of st.bolts) {
      const a = b.life / b.max;
      const flick = Math.random() < 0.25 ? 0.3 : 1;
      const path = (pts) => { ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.stroke(); };
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(180,200,255,${0.35 * a * flick})`; ctx.lineWidth = 4; path(b.pts);
      ctx.strokeStyle = `rgba(255,255,255,${a * flick})`; ctx.lineWidth = 1.1; path(b.pts);
      ctx.lineWidth = 0.5; b.forks.forEach(path);
    }
  }

  /** Is (x, y) on the sun or the moon, as last drawn? */
  const bodyAt = (x, y, k = 1) => bodies.some(([bx, by, r]) => Math.hypot(x - bx, y - by) < r * k);
  return { step, addBolt, drawBack, shadeLand, drawSnow, drawFront, bodyAt, get depth() { return st.depth; } };
}
