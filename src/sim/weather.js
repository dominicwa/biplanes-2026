// Sky and weather (Animal Mayhem and Mr. Dog Fan Club). Spells of clear sky, rain, storm and snow follow
// one another at random, each easing in slowly. Storms bring thunder and lightning, which
// can burn anything it touches, and at the height of a big storm a singer runs out onto
// the field to sing to it. The wind blows the rain, the snow and the hook about.
// Deterministic: every choice comes from the world's rng.

import { WORLD } from '../config.js';
import { burn } from './animals.js';
import * as M from './dmath.js';

const G = WORLD.groundY;

/** Where in the day we are: 0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk. */
export function timeOfDay(w) {
  const { cfg } = w;
  if (!cfg.dayNight) return cfg.dayStart;
  return ((((w.t + (w.dayShift || 0)) / Math.max(1, cfg.dayLength)) + cfg.dayStart) % 1 + 1) % 1;
}

const SPELLS = {
  clear: { len: [35, 80], next: [['rain', 0.45], ['snow', 0.25], ['clear', 0.3]], target: { rain: 0, snow: 0, dark: 0, storm: 0, wind: 0.3 } },
  rain: { len: [25, 50], next: [['storm', 0.6], ['clear', 0.4]], target: { rain: 0.55, snow: 0, dark: 0.35, storm: 0, wind: 0.55 } },
  storm: { len: [40, 65], next: [['rain', 0.6], ['clear', 0.4]], target: { rain: 1, snow: 0, dark: 0.85, storm: 1, wind: 1 } },
  snow: { len: [35, 70], next: [['clear', 0.7], ['rain', 0.3]], target: { rain: 0, snow: 0.75, dark: 0.2, storm: 0, wind: 0.35 } },
};

export function makeWeather(t = 30) {
  return { kind: 'clear', t, rain: 0, snow: 0, dark: 0, storm: 0, wind: 0, windTarget: 0, windT: 0, boltT: 4, sang: false };
}

function pick(rng, options) {
  let r = rng();
  for (const [k, p] of options) { if ((r -= p) <= 0) return k; }
  return options[options.length - 1][0];
}

/** A jagged bolt from the top of the sky, down to the ground or across the sky. */
function makeBolt(rng, x0, toGround) {
  const pts = [[x0, -4]];
  let x = x0, y = -4;
  const end = toGround ? G : rng.range(50, 120);
  const lean = rng.range(-1, 1) * (toGround ? 4 : 14);
  while (y < end) {
    y = Math.min(end, y + rng.range(6, 13));
    x += lean + rng.range(-7, 7);
    pts.push([x, y]);
  }
  return pts;
}

const segDist = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return M.hypot(px - (ax + dx * t), py - (ay + dy * t));
};

function strike(w, x0, toGround, burnPlane, aim) {
  const { rng } = w;
  const pts = makeBolt(rng, x0, toGround);
  if (aim != null) {
    // a bolt with someone's name on it ends exactly on them
    const last = pts[pts.length - 1];
    const shift = aim - last[0];
    pts.forEach((p, i) => { p[0] += shift * (i / (pts.length - 1)); });
  }
  const gx = pts[pts.length - 1][0];
  w.events.push({ type: 'lightning', pts, ground: toGround, x: gx });
  w.events.push({ type: 'thunder', x: gx, delay: toGround ? 0.05 : rng.range(0.3, 1.4), big: toGround });
  const near = (x, y, r) => pts.some((p, i) => i > 0 && segDist(x, y, pts[i - 1], p) < r);
  for (const p of w.planes) if (p.state !== 'dead' && near(p.x, p.y, 6)) burnPlane(p, 'lightning');
  if (toGround) {
    for (const a of w.animals) if (Math.abs(a.x - gx) < 14 && a.y > G - 30) burn(w, a);
    const s = w.singer;
    if (s && s.state !== 'down' && Math.abs(s.x - gx) < 14) zapSinger(w, s);
  } else {
    for (const a of w.animals) { if (near(a.x, a.y - 3, 6)) burn(w, a); }
  }
}

/** The head: up, down, a little bounce, then it rolls to a stop. */
function stepHead(hd, dt) {
  if (hd.y < G - 2 || hd.vy < 0) {
    hd.vy += 150 * dt;
    hd.x += hd.vx * dt; hd.y += hd.vy * dt;
    if (hd.y >= G - 2) { hd.y = G - 2; hd.vy = hd.vy > 40 ? -hd.vy * 0.3 : 0; }
  } else {
    hd.vx *= M.exp(-0.8 * dt);
    hd.x += hd.vx * dt;
  }
  hd.x = Math.max(2, Math.min(WORLD.w - 2, hd.x));
  hd.rot += hd.vx * dt / 2;
}

export function zapSinger(w, s) {
  s.state = 'down'; s.t = 0;
  s.headVx = (w.rng() < 0.5 ? -1 : 1) * w.rng.range(14, 22);
  // her head pops off and rolls away (and a hook can scoop it up: see hook.js)
  s.head = { x: s.x, y: G - 16, vx: s.headVx, vy: -55, rot: 0, held: false };
  w.events.push({ type: 'singerZapped', x: s.x, y: G - 16, dir: Math.sign(s.headVx) });
}

export function stepWeather(w, dt, { burnPlane }) {
  const { cfg, rng } = w;
  const wx = w.weather;
  if (!cfg.weather) {
    // ease back to a clear sky if the weather is switched off
    for (const k of ['rain', 'snow', 'dark', 'storm']) wx[k] = Math.max(0, wx[k] - dt / 4);
    wx.wind += (0 - wx.wind) * Math.min(1, dt);
    w.singer = null;
    return;
  }
  wx.t -= dt;
  if (wx.t <= 0) {
    wx.kind = pick(rng, SPELLS[wx.kind].next);
    const [a, b] = SPELLS[wx.kind].len;
    wx.t = rng.range(a, b);
    wx.sang = false;
    w.events.push({ type: 'weather', kind: wx.kind });
  }
  const target = SPELLS[wx.kind].target;
  const ease = Math.min(1, dt / 9);
  for (const k of ['rain', 'snow', 'dark', 'storm']) wx[k] += (target[k] - wx[k]) * ease;
  // the wind shifts every few seconds
  wx.windT -= dt;
  if (wx.windT <= 0) {
    wx.windT = rng.range(3, 9);
    wx.windTarget = rng.range(-1, 1) * cfg.windMax * target.wind;
  }
  wx.wind += (wx.windTarget - wx.wind) * Math.min(1, dt * 0.5);

  // thunder and lightning
  if (wx.storm > 0.5) {
    wx.boltT -= dt * wx.storm;
    if (wx.boltT <= 0) {
      wx.boltT = rng.range(2.5, 8);
      strike(w, rng.range(10, WORLD.w - 10), rng() < 0.4, burnPlane);
    }
  }
  if (wx.storm > 0.2 && rng() < dt * 0.12 * wx.storm) w.events.push({ type: 'thunder', x: rng.range(0, WORLD.w), delay: 0, big: false, far: true });

  // the singer
  const s = w.singer;
  if (!s && cfg.singer && wx.kind === 'storm' && wx.storm > 0.85 && !wx.sang && wx.t > 18) {
    wx.sang = true;
    const left = rng() < 0.5;
    w.singer = { x: left ? -8 : WORLD.w + 8, y: G, dir: left ? 1 : -1, tx: left ? rng.range(70, 110) : rng.range(WORLD.w - 110, WORLD.w - 70), state: 'run', t: 0, age: 0 };
    w.events.push({ type: 'singerOn' });
  }
  if (s) {
    s.age += dt;
    if (s.state === 'run') {
      s.x += s.dir * 30 * dt;
      if ((s.tx - s.x) * s.dir <= 0) { s.state = 'sing'; s.t = rng.range(10, 15); }
    } else if (s.state === 'sing') {
      s.t -= dt;
      if (s.t <= 0) strike(w, s.x + rng.range(-40, 40), true, burnPlane, s.x);
    } else if (s.state === 'down') {
      s.t += dt;
      const hd = s.head;
      // dropped if the hook holding it is gone (its plane went down)
      if (hd && hd.held && ![...(w.hooks || []), w.mouseHook].some((k) => k && k.carry && k.carry.type === 'head')) hd.held = false;
      if (hd && !hd.held) stepHead(hd, dt);
      // she goes once her head has come to rest (not while someone's swinging it about)
      if (s.t > 9 && (!hd || (!hd.held && hd.y >= G - 2.01))) { w.singer = null; w.events.push({ type: 'singerGone' }); }
    }
  }
}
