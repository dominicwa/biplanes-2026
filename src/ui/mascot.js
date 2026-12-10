// A visitor from the chosen mode wanders about on top of the title menu, thinking out loud
// now and then, and a new one comes along when the mode changes. Looks only (Math.random is
// fine out here).
//
// Classic: a pilot. Now and then he walks off the edge, and his parachute opens.
// Animal Mayhem: a goat, a chicken, the cow or the eagle. Sometimes it slips off the edge and
// splats at the bottom of the screen; it's back the next time the title menu opens.
// Mr. Dog Fan Club: Mr. Dog, Little Sausage or JLP. Mr. Dog flies down out of the sky and
// either sits on the top of the box, legs over the edge, looking cool, then flies off; or he
// hits a golf ball off the side of the screen, which comes round the other side and hits him
// in the head, and he coughs up some cornflakes. Little Sausage wriggles and rolls about, and
// sometimes rolls right off. JLP beams down onto the box, looks about, despairs of you,
// and beams back up.

import { h } from './dom.js';
import { drawGoat } from '../render/shapes.js';
import { drawChicken, drawCow, drawEagle } from '../render/critters.js';
import { drawMrDog, drawGolfBall, drawFlake } from '../render/golfers.js';
import { drawPilot, drawSausage, drawJayEl } from '../render/folk.js';

const THOUGHTS = {
  pilot: [
    'Classic mode sucks. If only there was some kind of Animal Mayhem mode.',
    "Who wants to play like it's 1989? Not me... I'd rather there were goats.",
    "Auto Pilot? Sounds like a waste of my time. I'd probably get bored and start clicking on things.",
  ],
  animal: [
    "The miracle of AI has made all this possible. I never in my lifetime thought I'd see a mighty eagle nose diving a frolicking goat.",
    "Barbara? I've heard rumours. They say she sings to the Weather Gods.",
    "Auto Pilot? Sounds like a waste of my time. I'd probably get bored and start clicking on things.",
  ],
  dog: [
    'Cornflakes. Golf. Sunglasses. In that order.',
    'Little Sausage keeps digging holes in my green.',
    'Fore.',
  ],
  sausage: [
    "I'm a little sausage... la la la.",
    'By the powers of Diavalon!',
    'My ends are cooked and crispy.',
    "I know what you're thinking... am I a porky, or a beefy?",
  ],
  jayel: [
    "I've seen everything.",
    'Yet another Biplanes remake you say? Make it so!',
    "Is that a Cornish Pasty on your head? Or are you a Klingbon?",
    'There are FOUR lights!',
  ],
};
const thoughtsFor = (kind) => THOUGHTS[kind] || THOUGHTS.animal;

/** Who can visit the title box in each mode. */
const VISITORS = { classic: ['pilot'], se: ['goat', 'chicken', 'cow', 'eagle'], club: ['dog', 'sausage', 'jayel'] };

// per kind: walking speed (world units/s), half its length and its height (units), and how
// much bigger than the game's own scale it's drawn (to stand up to the others on the box)
const KINDS = {
  goat: { speed: 9, half: 5, tall: 11 },
  chicken: { speed: 6, half: 3, tall: 6 },
  cow: { speed: 5, half: 9, tall: 18 },
  eagle: { speed: 4, half: 4, tall: 14 },
  dog: { speed: 0, half: 3, tall: 15 },
  pilot: { speed: 6, half: 2.5, tall: 12, size: 1.4 },
  sausage: { speed: 5, half: 3.6, tall: 3.5, size: 1.8 },
  jayel: { speed: 0, half: 2, tall: 13.5, size: 1.6 },
};
// Mr. Dog is drawn bigger than the game's scale, to stand up to the animals on the box
const DOG_SIZE = 1.6;
const FLAKES = ['#f2c14e', '#e8a93a', '#f7d27a', '#d9962b'];
const BLOOD = ['#c1121f', '#9d0208', '#e5383b', '#7a0010'];

/** Short screens, like phones on their side (the same as the title screen's compact layout in style.css). */
export const SMALL_SCREEN = '(max-height: 500px)';

export function makeMascot(overlay, box, { onSplat = () => {}, onSound = () => {} } = {}) {
  const canvas = h('canvas', { class: 'bp-mascot', 'aria-hidden': 'true' });
  const bubble = h('div', { class: 'bp-bubble hidden' });
  overlay.append(canvas, bubble);
  const ctx = canvas.getContext('2d');
  // small screens: the title box fills the screen, so the visitor walks along the bottom instead,
  // in front of the box (and turns round at the edges rather than falling off them)
  const small = matchMedia(SMALL_SCREEN);
  let raf = 0, last = 0, a = null, parts = [], stains = [], thinkT = 0, sayT = 0, lastThought = -1, ball = null, goneT = 0, modeId = 'classic';

  /** A new visitor: `force` ({ kind, script }) picks it, from the console. */
  function reset(force = {}) {
    const kinds = VISITORS[modeId] || VISITORS.classic;
    let kind = force.kind;
    if (!kind) { do kind = kinds[Math.floor(Math.random() * kinds.length)]; while (kinds.length > 1 && a && kind === a.kind && Math.random() < 0.7); }
    a = { kind, x: 0.3 + Math.random() * 0.4, dir: Math.random() < 0.5 ? 1 : -1, state: 'walk', t: 1 + Math.random() * 3, phase: 0, y: 0, vy: 0, vx: 0, rot: 0 };
    parts = []; stains = []; ball = null;
    if (kind === 'dog') {
      // Mr. Dog: sit and look cool, or the golf ball that comes back round
      const golf = force.script ? force.script === 'golf' : Math.random() < 0.5, dir = Math.random() < 0.5 ? 1 : -1;
      Object.assign(a, { script: golf ? 'golf' : 'sit', dir: golf ? dir : -dir, x: golf ? (dir > 0 ? 0.82 : 0.18) : 0.2 + Math.random() * 0.6, state: 'flyin', t: 1.4 });
      a.from = a.x - a.dir * 0.9;
    }
    if (kind === 'jayel') Object.assign(a, { state: 'beamin', t: 1.6, stay: 12 + Math.random() * 6 });
    thinkT = 2 + Math.random() * 3; sayT = 0;
    bubble.classList.add('hidden');
  }

  function think() {
    const list = thoughtsFor(a.kind);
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

  /** JLP's visit: beam in, look about (and think), despair of you, beam out. */
  function stepJay(dt) {
    a.t -= dt; a.phase += dt; a.stay -= dt;
    if (a.state === 'beamin') { if (a.t <= 0) { a.state = 'look'; a.t = 2; thinkT = 1; } return; }
    if (a.state === 'beamout') { if (a.t <= 0) { a.state = 'gone'; goneT = 2; } return; }
    if (a.state === 'gone') { if ((goneT -= dt) <= 0) reset(); return; }
    if (sayT > 0) { sayT -= dt; if (sayT <= 0) { bubble.classList.add('hidden'); thinkT = 3 + Math.random() * 4; } }
    else if (a.state === 'look' && (thinkT -= dt) <= 0) think();
    if (a.t > 0) return;
    if (a.stay <= 0 && sayT <= 0) { a.state = 'beamout'; a.t = 1.4; bubble.classList.add('hidden'); onSound('beamOut'); return; }
    if (a.state === 'shake') { a.state = 'facepalm'; a.t = 2.2; onSound('jayFacepalm'); return; }
    if (a.state !== 'look' || sayT > 0) { a.state = 'look'; a.t = 2 + Math.random() * 2; return; }
    const r = Math.random();
    if (r < 0.4) { a.state = 'scan'; a.t = 4; onSound('jayScan'); }
    else if (r < 0.8) { a.state = 'shake'; a.t = 1.6; }
    else { a.dir = -a.dir; a.t = 2; }
  }

  function step(dt, top, left, width, unit, bottom) {
    if (!a) return;
    stepParts(dt, bottom);
    if (a.kind === 'dog') { stepDog(dt, top, left, width, unit, bottom); return; }
    if (a.kind === 'jayel') { stepJay(dt); return; }
    const k = KINDS[a.kind];
    unit *= k.size || 1;
    const edge = (k.half * unit) / width; // keep its feet on the box
    if (a.state === 'walk' || a.state === 'idle') {
      a.t -= dt;
      if (a.state === 'walk') {
        // Little Sausage inches along (moving as his hump comes down), or rolls
        const inch = a.kind === 'sausage' ? (a.roll ? 3 : Math.max(0, -Math.cos(a.phase * 0.6)) * 1.8) : 1;
        a.x += a.dir * k.speed * inch * unit * dt / width;
        a.phase += dt * 10;
        if (a.roll) a.rot += a.dir * k.speed * 3 * dt / 1.3;
        if (a.x < edge || a.x > 1 - edge) {
          // at the edge: mostly it turns round, but now and then it goes over
          if (Math.random() < 0.22 && !small.matches) { a.state = 'slip'; a.t = 0.7; }
          else { a.dir = a.x < 0.5 ? 1 : -1; a.x = Math.max(edge, Math.min(1 - edge, a.x)); }
        }
      }
      if (a.t <= 0) {
        a.state = a.state === 'walk' ? 'idle' : 'walk';
        a.t = a.state === 'walk' ? 2 + Math.random() * 4 : 1 + Math.random() * 2.5;
        if (a.state === 'walk' && Math.random() < 0.4) a.dir = -a.dir;
        a.roll = a.kind === 'sausage' && a.state === 'walk' && Math.random() < 0.4;
        if (!a.roll) a.rot = 0;
      }
    } else if (a.state === 'slip') {
      // teetering on the edge, then over it goes
      a.t -= dt;
      a.rot = a.dir * Math.sin((0.7 - a.t) * 18) * 0.25 + a.dir * (0.7 - a.t) * 0.6;
      if (a.t <= 0) { a.state = 'fall'; a.vx = a.dir * 40; a.vy = -60; bubble.classList.add('hidden'); }
    } else if (a.state === 'fall' && a.kind === 'pilot' && a.vy > 40) {
      // the pilot pulls his ripcord
      a.state = 'chute'; a.rot = 0; a.vy = 40; onSound('chute');
    } else if (a.state === 'chute') {
      a.vy += (55 - a.vy) * dt * 3; a.y += a.vy * dt; a.x += a.dir * 12 * dt / width;
      if (top + a.y >= bottom + 40) { a.state = 'gone'; goneT = 2.5; }
    } else if (a.state === 'gone' && (a.kind === 'pilot' || a.kind === 'sausage')) {
      if ((goneT -= dt) <= 0) reset();
    } else if (a.state === 'fall') {
      a.vy += 900 * dt;
      a.y += a.vy * dt;
      a.x += a.vx * dt / width;
      a.rot += a.dir * dt * 6;
      if (top + a.y >= bottom - 2 && a.kind === 'sausage') {
        // he bounces, and wriggles off into the ground
        if (!a.bounced) { a.bounced = true; a.vy = -a.vy * 0.45; a.y = bottom - 2 - top; onSound('sausageLand'); }
        else { a.state = 'gone'; goneT = 3; onSound('dig'); const x = left + a.x * width; for (let i = 0; i < 18; i++) parts.push({ x, y: bottom - 2, vx: (Math.random() - 0.5) * 90, vy: -40 - Math.random() * 80, life: 0.8, r: unit * 0.5, col: ['#6b4f32', '#4a3522'][i % 2] }); }
      } else if (top + a.y >= bottom - 2) {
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
    unit *= k.size || 1;
    const x = left + a.x * width, y = top + a.y;
    if (a.kind === 'jayel') { drawJay(x, y, unit); return; }
    ctx.save();
    ctx.translate(x, y);
    // turn about its middle when it teeters and tumbles
    ctx.translate(0, -k.tall * unit / 2); ctx.rotate(a.rot); ctx.translate(0, k.tall * unit / 2);
    ctx.scale(unit * a.dir, unit);
    const walking = a.state === 'walk';
    const t = performance.now() / 1000;
    if (a.kind === 'pilot') drawPilot(ctx, { mode: a.state === 'chute' ? 'chute' : walking ? 'walk' : 'idle', walk: a.phase * 0.9, t });
    else if (a.kind === 'sausage') drawSausage(ctx, { arch: walking && !a.roll ? (Math.sin(a.phase * 0.6) + 1) / 2 : 0, curl: a.roll || a.state === 'fall' ? 1 : 0, t, wide: a.state === 'slip' || a.state === 'fall' ? 1 : 0.3, look: Math.sin(t * 2) });
    else if (a.kind === 'goat') { ctx.scale(1.2, 1.2); drawGoat(ctx, { phase: a.phase, run: walking ? 0.5 : 0 }); }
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

  function drawJay(x, y, unit) {
    const t = performance.now() / 1000;
    const dur = { scan: 4, facepalm: 2.2, shake: 1.6 }[a.state] || 1;
    let alpha = 1;
    if (a.state === 'beamin' || a.state === 'beamout') {
      const k = a.state === 'beamin' ? 1 - Math.max(0, a.t) / 1.6 : Math.max(0, a.t) / 1.4;
      alpha = Math.max(0, Math.min(1, k * 1.3 - 0.15)) * (0.75 + Math.random() * 0.25);
      // the beam, from the very top of the screen down to the box
      const b = Math.sin(Math.min(1, 1 - Math.max(0, a.t) / (a.state === 'beamin' ? 1.6 : 1.4)) * Math.PI) * 0.5;
      const g = ctx.createLinearGradient(0, 0, 0, y);
      g.addColorStop(0, 'rgba(190,230,255,0)'); g.addColorStop(1, `rgba(190,230,255,${b})`);
      ctx.fillStyle = g; ctx.fillRect(x - 3 * unit, 0, 6 * unit, y);
      ctx.fillStyle = '#eef9ff';
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + (Math.random() - 0.5) * 5 * unit, y - Math.random() * 14 * unit, unit * 0.3, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(unit * a.dir, unit);
    drawJayEl(ctx, { mode: a.state === 'beamin' || a.state === 'beamout' ? 'stand' : a.state, t, k: 1 - Math.max(0, a.t) / dur });
    ctx.restore();
    if (!bubble.classList.contains('hidden')) {
      const bw = bubble.offsetWidth;
      const bx = Math.max(8, Math.min(canvas.clientWidth - bw - 8, x - bw * 0.3));
      bubble.style.left = bx + 'px';
      bubble.style.top = Math.max(4, y - 14 * unit - bubble.offsetHeight - 18) + 'px';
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
    const low = small.matches;
    const top = low ? o.height - 4 : b.top - o.top, left = low ? 10 : b.left - o.left + 10, width = low ? o.width - 20 : b.width - 20;
    step(dt, top, left, width, unit, o.height);
    draw(top, left, width, unit, o.height);
  }

  return {
    /** Start on the title menu, with a visitor from mode `id`. */
    start(id = modeId) {
      if (raf) { if (id !== modeId) { modeId = id; reset(); } return; }
      modeId = id;
      reset();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    /** The mode changed: someone from the new one comes along instead. */
    mode(id) { if (id === modeId) return; modeId = id; if (raf) { parts = []; reset(); } },
    /** Bring on a particular visitor now (for the console: biplanes.menu.mascot('dog', 'golf')). */
    show(kind, script) { if (raf) reset({ kind, script }); },
    stop() {
      cancelAnimationFrame(raf); raf = 0;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      bubble.classList.add('hidden');
    },
  };
}
