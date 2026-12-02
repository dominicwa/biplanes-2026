// Draws a world onto a canvas at any size. The world is 320×200 units and is
// scaled to fit, so it stays sharp at any resolution.

import { WORLD } from '../config.js';
import { HUT, pitchOf } from '../sim/plane.js';
import { drawPlane, drawHangar, drawWindsock, drawBalloon, drawCloud, PLAYER_COLORS } from './shapes.js';

export function makeRenderer(canvas, { maxDpr = 3 } = {}) {
  const ctx = canvas.getContext('2d');
  const fx = { parts: [], shake: 0, flash: 0 };
  const props = [];
  let view = { s: 1, ox: 0, oy: 0, w: 0, h: 0 };
  let hills = null;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const r = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width * dpr)), hgt = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
    const s = Math.min(w / WORLD.w, hgt / WORLD.h);
    view = { s, ox: (w - WORLD.w * s) / 2, oy: (hgt - WORLD.h * s) / 2, w, h: hgt };
  }

  function makeHills() {
    const layer = (base, amp, seed, freq) => {
      const pts = [];
      for (let x = -10; x <= WORLD.w + 10; x += 4) {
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
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 0), life: (opts.life || 1) * (0.6 + Math.random() * 0.6),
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
      if (e.type === 'crash') {
        burst(e.x, e.y, 26, { col: ['#ffb347', '#ff6b35', '#ffd166', '#5a4630'], speed: 45, up: 25, life: 1.1, r: 1.4 });
        burst(e.x, e.y, 10, { col: ['#3a3a3a', '#5a4630'], speed: 30, up: 40, life: 1.8, r: 1, kind: 'chunk', g: 80 });
        for (let i = 0; i < 8; i++) puff(e.x + (Math.random() - 0.5) * 8, e.y - Math.random() * 4, 'rgba(50,50,50,0.6)', 3);
        fx.shake = Math.max(fx.shake, 3);
      } else if (e.type === 'hit') {
        burst(e.x, e.y, 10, { col: ['#ffd166', '#ffffff'], speed: 35, life: 0.4, r: 0.8, g: 0 });
        fx.flash = 0.08;
      } else if (e.type === 'pop') {
        burst(e.x, e.y - 3, 18, { col: ['#f2c14e', '#e4572e', '#f7f3e3'], speed: 30, life: 1.4, r: 1.3, kind: 'chunk', g: 50 });
      } else if (e.type === 'thud') {
        burst(e.x, e.y, 4, { col: ['#a0845c', '#7d6a4f'], speed: 14, up: 12, life: 0.5, r: 0.7, g: 60 });
      } else if (e.type === 'engineCut') {
        for (let i = 0; i < 4; i++) puff(e.x, e.y, 'rgba(40,40,40,0.65)', 2);
      } else if (e.type === 'engineStart') {
        for (let i = 0; i < 3; i++) puff(e.x, e.y, 'rgba(230,230,230,0.8)', 1.6);
      } else if (e.type === 'land' || e.type === 'takeoff') {
        burst(e.x, WORLD.groundY, 6, { col: ['rgba(180,150,100,0.7)'], speed: 10, up: 4, life: 0.6, r: 1.2, g: 0, kind: 'smoke' });
      }
    }
  }

  function stepFx(w, dt) {
    for (const p of w.planes) {
      if (p.state === 'falling' && Math.random() < 0.7) puff(p.x, p.y, 'rgba(35,35,35,0.7)', 2);
      else if (p.state === 'air' && !p.engine && Math.random() < 0.12) puff(p.x, p.y, 'rgba(90,90,90,0.4)', 1.2);
      else if (p.state === 'air' && p.engine && p.strain > w.cfg.climbLimit * 0.55 && Math.random() < 0.25) puff(p.x - Math.cos(p.a) * 6, p.y + Math.sin(p.a) * 6, 'rgba(70,70,70,0.45)', 1.1);
    }
    for (const q of fx.parts) {
      q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
      if (q.grow) q.r += q.grow * dt;
      if (q.y > WORLD.groundY && q.kind !== 'smoke') { q.y = WORLD.groundY; q.vy *= -0.3; q.vx *= 0.6; }
    }
    fx.parts = fx.parts.filter((q) => q.life > 0);
    fx.shake = Math.max(0, fx.shake - dt * 8);
    fx.flash = Math.max(0, fx.flash - dt);
  }

  function draw(w, frameT) {
    const { s, ox, oy } = view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#10202e';
    ctx.fillRect(0, 0, view.w, view.h);
    const sx = (Math.random() - 0.5) * fx.shake, sy = (Math.random() - 0.5) * fx.shake;
    ctx.setTransform(s, 0, 0, s, ox + sx * s, oy + sy * s);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, WORLD.w, WORLD.h); ctx.clip();

    // sky
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD.groundY);
    sky.addColorStop(0, '#3d7fc9'); sky.addColorStop(0.55, '#8cc3ea'); sky.addColorStop(1, '#f6e4c3');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, WORLD.w, WORLD.groundY);
    // sun
    ctx.fillStyle = 'rgba(255,248,220,0.9)';
    ctx.beginPath(); ctx.arc(262, 44, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,220,0.18)';
    ctx.beginPath(); ctx.arc(262, 44, 16, 0, Math.PI * 2); ctx.fill();

    // hills
    hills ||= makeHills();
    const hillCols = ['#9cc5a1', '#6fa877'];
    hills.forEach((pts, i) => {
      ctx.fillStyle = hillCols[i];
      ctx.beginPath(); ctx.moveTo(-10, WORLD.groundY);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(WORLD.w + 10, WORLD.groundY); ctx.closePath(); ctx.fill();
    });
    // trees along the field edge
    ctx.fillStyle = '#4b8653';
    for (let x = 6; x < WORLD.w; x += 23) {
      if (Math.abs(x - HUT.x) < 26) continue;
      const hgt = 5 + ((x * 7) % 5);
      ctx.beginPath(); ctx.ellipse(x, WORLD.groundY - hgt * 0.7, 3.2, hgt * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }

    // clouds (behind everything that flies)
    for (const c of w.clouds) {
      ctx.save(); ctx.translate(c.x, c.y); ctx.scale(c.s, c.s); drawCloud(ctx, c.seed); ctx.restore();
    }

    // balloons rise from behind the hangar, so draw them first
    for (const b of w.balloons) {
      ctx.save(); ctx.translate(b.x, b.y - 4); ctx.rotate(Math.sin(b.phase * 0.8) * 0.06); drawBalloon(ctx); ctx.restore();
    }

    // ground
    ctx.fillStyle = '#5c9a45';
    ctx.fillRect(0, WORLD.groundY, WORLD.w, WORLD.h - WORLD.groundY);
    ctx.fillStyle = '#4b833a';
    ctx.fillRect(0, WORLD.groundY, WORLD.w, 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let x = 4; x < WORLD.w; x += 12) ctx.fillRect(x, WORLD.groundY + 4, 6, 0.8);

    // hangar
    ctx.save(); ctx.translate(HUT.x, WORLD.groundY); drawHangar(ctx); drawWindsock(ctx, frameT); ctx.restore();

    // bullets
    for (const b of w.bullets) {
      const col = PLAYER_COLORS[b.owner % PLAYER_COLORS.length];
      ctx.fillStyle = '#fff7d6';
      ctx.beginPath(); ctx.arc(b.x, b.y, 1, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col.body; ctx.lineWidth = 0.5;
      ctx.beginPath(); ctx.arc(b.x, b.y, 1.2, 0, Math.PI * 2); ctx.stroke();
    }

    // smoke under planes
    for (const q of fx.parts) if (q.kind === 'smoke') drawPart(q);

    // planes
    for (const p of w.planes) {
      if (p.state === 'dead') continue;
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
        drawPlane(ctx, col, { prop: props[p.id], engine: p.engine && p.state !== 'falling', throttle: p.throttle, damaged: p.state === 'falling' });
        ctx.restore();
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

    // sparks and debris on top
    for (const q of fx.parts) if (q.kind !== 'smoke') drawPart(q);

    // scores along the bottom: player 1 left, player 2 right
    drawHud(w);

    if (fx.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${fx.flash * 2})`; ctx.fillRect(0, 0, WORLD.w, WORLD.h); }
    ctx.restore();
  }

  function drawPart(q) {
    const a = Math.max(0, q.life / q.max);
    ctx.globalAlpha = q.kind === 'smoke' ? a * 0.9 : Math.min(1, a * 1.5);
    ctx.fillStyle = q.col;
    if (q.kind === 'chunk') { ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.spin += 0.2); ctx.fillRect(-q.r, -q.r / 2, q.r * 2, q.r); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }

  function drawHud(w) {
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
    });
    if (w.winner >= 0) {
      ctx.textAlign = 'center';
      ctx.font = '800 16px system-ui, sans-serif';
      const col = PLAYER_COLORS[w.winner % PLAYER_COLORS.length];
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillText(`${col.name} wins!`, WORLD.w / 2 + 1, 81);
      ctx.fillStyle = col.wing; ctx.fillText(`${col.name} wins!`, WORLD.w / 2, 80);
    }
  }

  /** Convert a world point to CSS pixels in the canvas (for overlays). */
  const toScreen = (x, y) => {
    const dpr = canvas.width / Math.max(1, canvas.getBoundingClientRect().width);
    return [(view.ox + x * view.s) / dpr, (view.oy + y * view.s) / dpr];
  };

  return { resize, draw, onEvents, stepFx, toScreen, get view() { return view; } };
}

export { pitchOf };
