// A random animal that wanders about on top of the title menu, thinking out loud now and
// then. Sometimes it slips off the edge and splats at the bottom of the screen; it's back
// the next time the title menu opens. Looks only (Math.random is fine out here).
//
// Sometimes it's Mr. Dog instead: he flies down out of the sky and either sits on the top of
// the box, legs over the edge, looking cool, then flies off; or he hits a golf ball off the
// side of the screen, which comes round the other side and hits him in the head, and he
// coughs up some cornflakes.

import { h } from './dom.js';
import { drawGoat } from '../render/shapes.js';
import { drawChicken, drawCow, drawEagle } from '../render/critters.js';
import { drawMrDog, drawGolfBall, drawFlake } from '../render/golfers.js';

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
  dog: { speed: 0, half: 3, tall: 15 },
};
// Mr. Dog is drawn bigger than the game's scale, to stand up to the animals on the box
const DOG_SIZE = 1.6;
const DOG_THOUGHTS = [
  'Cornflakes. Golf. Sunglasses. In that order.',
  "Don't ask about the eagle's crater.",
  'Fore.',
];
const FLAKES = ['#f2c14e', '#e8a93a', '#f7d27a', '#d9962b'];
const BLOOD = ['#c1121f', '#9d0208', '#e5383b', '#7a0010'];

export function makeMascot(overlay, box, { onSplat = () => {}, onSound = () => {} } = {}) {
  const canvas = h('canvas', { class: 'bp-mascot', 'aria-hidden': 'true' });
  const bubble = h('div', { class: 'bp-bubble hidden' });
  overlay.append(canvas, bubble);
  const ctx = canvas.getContext('2d');
  let raf = 0, last = 0, a = null, parts = [], stains = [], thinkT = 0, sayT = 0, lastThought = -1, ball = null, goneT = 0;

  /** A new visitor: `force` ({ kind, script }) picks it, from the console. */
  function reset(force = {}) {
    const kinds = Object.keys(KINDS);
    const kind = force.kind || kinds[Math.floor(Math.random() * kinds.length)];
    a = { kind, x: 0.3 + Math.random() * 0.4, dir: Math.random() < 0.5 ? 1 : -1, state: 'walk', t: 1 + Math.random() * 3, phase: 0, y: 0, vy: 0, vx: 0, rot: 0 };
    parts = []; stains = []; ball = null;
    if (kind === 'dog') {
      // Mr. Dog: sit and look cool, or the golf ball that comes back round
      const golf = force.script ? force.script === 'golf' : Math.random() < 0.5, dir = Math.random() < 0.5 ? 1 : -1;
      Object.assign(a, { script: golf ? 'golf' : 'sit', dir: golf ? dir : -dir, x: golf ? (dir > 0 ? 0.82 : 0.18) : 0.2 + Math.random() * 0.6, state: 'flyin', t: 1.4 });
      a.from = a.x - a.dir * 0.9;
    }
    thinkT = 2 + Math.random() * 3; sayT = 0;
    bubble.classList.add('hidden');
  }

  function think() {
    const list = a.kind === 'dog' ? DOG_THOUGHTS : THOUGHTS;
    let i;
    do i = Math.floor(Math.random() * list.length); while (i === lastThought && list.length > 1);
    lastThought = i;
    bubble.textContent = list[i];
    bubble.classList.remove('hidden');
    sayT = 6 + list[i].length / 16;
  }

  /** Mr. Dog's visit, one state after another. */
  function stepDog(dt, top, left, width, unit, bottom) {
    unit *= DOG_SIZE;
    a.t -= dt;
    a.phase += dt;
    const W = canvas.clientWidth;
    const headX = left + a.x * width + a.dir * 0.6 * unit, headY = top - 12.9 * unit;
    if (a.state === 'flyin') {
      if (a.t <= 0) {
        a.state = a.script === 'sit' ? 'sit' : 'address'; a.t = a.script === 'sit' ? 9 : 1;
        if (a.script === 'sit') thinkT = 1.2;
        onSound('dogLand');
      }
    } else if (a.state === 'sit') {
      if (sayT > 0) { sayT -= dt; if (sayT <= 0) bubble.classList.add('hidden'); }
      else if (thinkT > 0 && (thinkT -= dt) <= 0) think();
      if (a.t <= 0 && sayT <= 0) { a.state = 'flyoff'; a.t = 1.2; bubble.classList.add('hidden'); onSound('dogFly'); }
    } else if (a.state === 'address') {
      if (a.t <= 0) { a.state = 'swing'; a.t = 0.6; }
    } else if (a.state === 'swing') {
      if (a.t <= 0.25 && !ball) {
        // and away it goes, off the side of the screen
        ball = { x: left + a.x * width + a.dir * 3 * unit, y: top - 0.7 * unit, vx: a.dir * 1100, vy: -140, out: false, t: 0 };
        onSound('putt');
      }
      if (a.t <= 0) { a.state = 'watch'; a.t = 99; }
    } else if (a.state === 'dazed') {
      // seeing stars, and coughing up cornflakes
      a.rot = Math.sin(a.phase * 9) * 0.12 * Math.min(1, a.t);
      a.coughT -= dt;
      if (a.coughT <= 0 && a.coughs > 0) {
        a.coughs--; a.coughT = 0.45;
        onSound('dogCough');
        const mx = headX + a.dir * 2.4 * unit, my = headY + 0.6 * unit;
        for (let i = 0; i < 14; i++) {
          parts.push({ x: mx, y: my, vx: a.dir * (80 + Math.random() * 160) * unit / 3, vy: (-60 - Math.random() * 120) * unit / 3, life: 1.2 + Math.random(), r: unit * (0.5 + Math.random() * 0.4), col: FLAKES[i % 4], flake: true, spin: Math.random() * 6 });
        }
      }
      if (a.t <= 0) { a.state = 'flyoff'; a.t = 1.2; a.rot = 0; onSound('dogFly'); }
    } else if (a.state === 'flyoff') {
      if (a.t <= 0) { a.state = 'gone'; goneT = 2.5; }
    } else if (a.state === 'gone' && (goneT -= dt) <= 0) reset();

    if (ball) {
      ball.t += dt;
      if (!ball.out) {
        ball.vy += 300 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        if (ball.x < -30 || ball.x > W + 30) {
          // round the world it goes, and back in on the other side, straight at his head
          ball.out = true; ball.t = 0;
          ball.x = ball.vx > 0 ? -20 : W + 20; ball.y = headY - 40 * unit;
          const k = 1 / 0.7;
          ball.vx = (headX - ball.x) * k; ball.vy = (headY - ball.y) * k;
        }
      } else if (ball.t > 0.8) {
        if (!ball.hit) {
          ball.x += ball.vx * dt; ball.y += ball.vy * dt;
          if (Math.hypot(ball.x - headX, ball.y - headY) < 2.5 * unit || (ball.x - headX) * Math.sign(ball.vx) > 0) {
            ball.hit = true; ball.vx = -ball.vx * 0.25; ball.vy = -220;
            a.state = 'dazed'; a.t = 2.6; a.coughT = 0.7; a.coughs = 3;
            onSound('dogBonk');
          }
        } else {
          ball.vy += 700 * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
          if (ball.y > bottom + 20) ball = null;
        }
      }
    }
  }

  function step(dt, top, left, width, unit, bottom) {
    if (!a) return;
    stepParts(dt, bottom);
    if (a.kind === 'dog') { stepDog(dt, top, left, width, unit, bottom); return; }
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
  }

  function stepParts(dt, bottom) {
    for (const p of parts) {
      p.vy += (p.flake ? 350 : 700) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      if (p.flake) p.spin += dt * 8;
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
    for (const p of parts) {
      if (p.flake) { ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 2); ctx.translate(p.x, p.y); ctx.rotate(p.spin); ctx.scale(p.r * 1.6, p.r * 1.3); drawFlake(ctx, p.col); ctx.restore(); continue; }
      ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    if (ball) { ctx.save(); ctx.translate(ball.x, ball.y); ctx.scale(unit * 1.2, unit * 1.2); drawGolfBall(ctx); ctx.restore(); }
    if (!a || a.state === 'gone') return;
    if (a.kind === 'dog') { drawDog(top, left, width, unit); return; }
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

  function drawDog(top, left, width, unit) {
    unit *= DOG_SIZE;
    let x = left + a.x * width, y = top;
    const H = canvas.clientHeight;
    let rot = 0, mode = 'stand', swing = 0;
    if (a.state === 'flyin') {
      // down out of the sky in a long swoop, head first
      const k = 1 - Math.max(0, a.t) / 1.4, e = 1 - (1 - k) * (1 - k);
      const fx = left + a.from * width, fy = -20 * unit;
      x = fx + (x - fx) * e; y = fy + (top - fy) * e - Math.sin(k * Math.PI) * 6 * unit;
      mode = 'fly';
      rot = Math.atan2((top - fy) * 2 * (1 - k), Math.abs(x - fx) * 2 * (1 - k) + 1) * 0.9;
    } else if (a.state === 'flyoff') {
      const k = 1 - Math.max(0, a.t) / 1.2;
      y = top - k * k * (top + 30 * unit) - 2 * unit; mode = 'fly'; rot = -Math.PI / 2;
    } else if (a.state === 'sit') mode = 'sit';
    else if (a.state === 'swing') { mode = 'putt'; const k = 1 - a.t / 0.6; swing = k < 0.6 ? -2.4 * (k / 0.6) : -2.4 + 4.6 * Math.min(1, (k - 0.6) / 0.15); }
    else if (a.state === 'dazed') rot = a.rot;
    if (y > H + 40) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(unit * a.dir, unit);
    if (mode === 'fly') { ctx.translate(0, -7); ctx.rotate(rot); ctx.translate(0, 7); } else if (rot) ctx.rotate(rot);
    drawMrDog(ctx, { mode, t: performance.now() / 1000, swing });
    ctx.restore();
    if (a.state === 'dazed') {
      // stars round his head
      const t = performance.now() / 250;
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 3; i++) {
        const ang = t + (i * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.arc(x + a.dir * 0.6 * unit + Math.cos(ang) * 3.5 * unit, y - 15.5 * unit + Math.sin(ang) * unit, 0.6 * unit, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (!bubble.classList.contains('hidden')) {
      const bw = bubble.offsetWidth;
      const bx = Math.max(8, Math.min(canvas.clientWidth - bw - 8, x - bw * 0.3));
      bubble.style.left = bx + 'px';
      bubble.style.top = Math.max(4, y - 16 * unit - bubble.offsetHeight - 18) + 'px';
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
    /** Bring on a particular visitor now (for the console: biplanes.menu.mascot('dog', 'golf')). */
    show(kind, script) { if (raf) reset({ kind, script }); },
    stop() {
      cancelAnimationFrame(raf); raf = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      bubble.classList.add('hidden');
    },
  };
}
