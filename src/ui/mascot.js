// A random animal that wanders about on top of the title menu, thinking out loud now and
// then. Sometimes it slips off the edge and splats at the bottom of the screen; it's back
// the next time the title menu opens. Looks only (Math.random is fine out here).

import { h } from './dom.js';
import { drawGoat } from '../render/shapes.js';
import { drawChicken, drawCow, drawEagle } from '../render/critters.js';

const THOUGHTS = [
  'Classic mode sucks. If only there was some kind of 2026 Special Edition mode.',
  "Who wants to play like it's 1989? Not me... I'd rather there were more goats.",
  "The miracle of AI has made all this possible. I never in my lifetime thought I'd see a mighty eagle nose diving a frolicking goat.",
  'Chickens were made for nuggets.',
  "Barbara? I've heard rumours. They say she sings to the Weather Gods.",
  "No Players? Sounds like a waste of my time. I'd probably get bored and start clicking on things.",
];

// per kind: walking speed (world units/s), half its length and its height (units)
const KINDS = {
  goat: { speed: 9, half: 5, tall: 11 },
  chicken: { speed: 6, half: 3, tall: 6 },
  cow: { speed: 5, half: 9, tall: 18 },
  eagle: { speed: 4, half: 4, tall: 14 },
};
const BLOOD = ['#c1121f', '#9d0208', '#e5383b', '#7a0010'];

export function makeMascot(overlay, box, { onSplat = () => {} } = {}) {
  const canvas = h('canvas', { class: 'bp-mascot', 'aria-hidden': 'true' });
  const bubble = h('div', { class: 'bp-bubble hidden' });
  overlay.append(canvas, bubble);
  const ctx = canvas.getContext('2d');
  let raf = 0, last = 0, a = null, parts = [], stains = [], thinkT = 0, sayT = 0, lastThought = -1;

  function reset() {
    const kinds = Object.keys(KINDS);
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    a = { kind, x: 0.3 + Math.random() * 0.4, dir: Math.random() < 0.5 ? 1 : -1, state: 'walk', t: 1 + Math.random() * 3, phase: 0, y: 0, vy: 0, vx: 0, rot: 0 };
    parts = []; stains = [];
    thinkT = 2 + Math.random() * 3; sayT = 0;
    bubble.classList.add('hidden');
  }

  function think() {
    let i;
    do i = Math.floor(Math.random() * THOUGHTS.length); while (i === lastThought && THOUGHTS.length > 1);
    lastThought = i;
    // the last two words stay together, so no line ends up with one word on its own
    bubble.textContent = THOUGHTS[i].replace(/ (\S+)$/, '\u00a0$1');
    bubble.classList.remove('hidden');
    sayT = 6 + THOUGHTS[i].length / 16;
  }

  function step(dt, top, left, width, unit, bottom) {
    if (!a) return;
    const k = KINDS[a.kind];
    const edge = (k.half * unit) / width; // keep its feet on the box
    if (a.state === 'walk' || a.state === 'idle') {
      a.t -= dt;
      if (a.state === 'walk') {
        a.x += a.dir * k.speed * unit * dt / width;
        a.phase += dt * 10;
        if (a.x < edge || a.x > 1 - edge) {
          // at the edge: mostly it turns round, but now and then it goes over
          if (Math.random() < 0.22) { a.state = 'slip'; a.t = 0.7; }
          else { a.dir = a.x < 0.5 ? 1 : -1; a.x = Math.max(edge, Math.min(1 - edge, a.x)); }
        }
      }
      if (a.t <= 0) {
        a.state = a.state === 'walk' ? 'idle' : 'walk';
        a.t = a.state === 'walk' ? 2 + Math.random() * 4 : 1 + Math.random() * 2.5;
        if (a.state === 'walk' && Math.random() < 0.4) a.dir = -a.dir;
      }
    } else if (a.state === 'slip') {
      // teetering on the edge, then over it goes
      a.t -= dt;
      a.rot = a.dir * Math.sin((0.7 - a.t) * 18) * 0.25 + a.dir * (0.7 - a.t) * 0.6;
      if (a.t <= 0) { a.state = 'fall'; a.vx = a.dir * 40; a.vy = -60; bubble.classList.add('hidden'); }
    } else if (a.state === 'fall') {
      a.vy += 900 * dt;
      a.y += a.vy * dt;
      a.x += a.vx * dt / width;
      a.rot += a.dir * dt * 6;
      if (top + a.y >= bottom - 2) {
        a.state = 'gone';
        const x = left + a.x * width, y = bottom - 2;
        for (let i = 0; i < 70; i++) {
          const ang = Math.random() * Math.PI, sp = (60 + Math.random() * 240) * unit / 3;
          parts.push({ x, y, vx: Math.cos(ang) * sp, vy: -Math.sin(ang) * sp, life: 1 + Math.random(), r: (0.6 + Math.random() * 1.4) * unit / 2, col: BLOOD[i % 4] });
        }
        stains.push({ x, w: (10 + Math.random() * 8) * unit, life: 6 });
        onSplat(a.kind);
      }
    }
    // thought bubbles now and then, while it's calm
    if (a.state === 'walk' || a.state === 'idle') {
      if (sayT > 0) { sayT -= dt; if (sayT <= 0) { bubble.classList.add('hidden'); thinkT = 5 + Math.random() * 7; } }
      else if ((thinkT -= dt) <= 0) think();
    }
    for (const p of parts) {
      p.vy += 700 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.y > bottom) { p.y = bottom; p.vy = 0; p.vx *= 0.5; }
    }
    parts = parts.filter((p) => p.life > 0);
    for (const s of stains) s.life -= dt;
    stains = stains.filter((s) => s.life > 0);
  }

  function draw(top, left, width, unit, bottom) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of stains) {
      ctx.globalAlpha = Math.min(1, s.life) * 0.8; ctx.fillStyle = '#8a0f14';
      ctx.beginPath(); ctx.ellipse(s.x, bottom - 1, s.w / 2, s.w / 10, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of parts) { ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
    if (!a || a.state === 'gone') return;
    const k = KINDS[a.kind];
    const x = left + a.x * width, y = top + a.y;
    ctx.save();
    ctx.translate(x, y);
    // turn about its middle when it teeters and tumbles
    ctx.translate(0, -k.tall * unit / 2); ctx.rotate(a.rot); ctx.translate(0, k.tall * unit / 2);
    ctx.scale(unit * a.dir, unit);
    const walking = a.state === 'walk';
    if (a.kind === 'goat') { ctx.scale(1.2, 1.2); drawGoat(ctx, { phase: a.phase, run: walking ? 0.5 : 0 }); }
    else if (a.kind === 'chicken') drawChicken(ctx, { phase: a.phase, mode: a.state === 'fall' ? 'panic' : walking ? 'walk' : 'peck' });
    else if (a.kind === 'cow') drawCow(ctx, { phase: a.phase, mode: walking ? 'walk' : 'chew', wide: a.state === 'fall' || a.state === 'slip' });
    else {
      // the eagle, sitting up, looking about
      ctx.translate(0, -7); ctx.rotate(a.state === 'fall' ? 0 : -1.1);
      drawEagle(ctx, { sit: a.state === 'fall' ? 0 : 1.1, flap: a.state === 'fall' ? Math.sin(a.phase += 0.5) : 0.08, look: walking ? 0 : Math.sin(performance.now() / 500) });
    }
    ctx.restore();
    // the bubble floats above its head
    if (!bubble.classList.contains('hidden')) {
      const bw = bubble.offsetWidth;
      const bx = Math.max(8, Math.min(canvas.clientWidth - bw - 8, x - bw * 0.3));
      bubble.style.left = bx + 'px';
      bubble.style.top = Math.max(4, y - k.tall * unit - bubble.offsetHeight - 18) + 'px';
      bubble.style.setProperty('--tail', Math.max(14, Math.min(bw - 14, x - bx)) + 'px');
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const o = overlay.getBoundingClientRect(), b = box.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.round(o.width * dpr), H = Math.round(o.height * dpr);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const unit = Math.max(1.8, Math.min(3.2, o.width / 300));
    const top = b.top - o.top, left = b.left - o.left + 10, width = b.width - 20;
    step(dt, top, left, width, unit, o.height);
    draw(top, left, width, unit, o.height);
  }

  return {
    start() {
      if (raf) return;
      reset();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      cancelAnimationFrame(raf); raf = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      bubble.classList.add('hidden');
    },
  };
}
