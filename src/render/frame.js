// What goes around the game when a Pilot Server port fixes it to a shape: a picture drawn here
// (barnyard doors, an arcade cabinet, a window, a handheld games machine), a colour, a gradient
// or a picture from an address. It's drawn on a canvas of its own behind the game's, once each
// time the window changes size.

const TAU = Math.PI * 2;

/** `frame`: { kind, colours: [top, bottom], image } (see net/page.js). */
export function makeFrame(canvas, frame) {
  const ctx = canvas.getContext('2d');
  let img = null, last = null;
  if (frame.kind === 'image' && frame.image) {
    img = new Image();
    img.onload = () => last && draw(last);
    img.src = frame.image;
  }

  /** `view`: the game's (its canvas size in pixels and the box it covers). */
  function draw(view) {
    last = view;
    if (canvas.width !== view.w || canvas.height !== view.h) { canvas.width = view.w; canvas.height = view.h; }
    const W = view.w, H = view.h, [bx, by, bw, bh] = view.box;
    const u = Math.min(W, H) / 100;
    const b = { x: bx, y: by, w: bw, h: bh, l: bx, t: by, r: W - bx - bw, btm: H - by - bh };
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    (PAINT[frame.kind] || PAINT.colour)(ctx, W, H, b, u, frame, img);
  }
  return { draw };
}

const rrect = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); };
// a band of thickness t around the box, its corners rounded
function band(ctx, b, t, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (ctx.roundRect) { ctx.roundRect(b.x - t, b.y - t, b.w + 2 * t, b.h + 2 * t, r); ctx.rect(b.x + b.w, b.y, -b.w, b.h); }
  else { ctx.rect(b.x - t, b.y - t, b.w + 2 * t, b.h + 2 * t); ctx.rect(b.x + b.w, b.y, -b.w, b.h); }
  ctx.fill('evenodd');
}
// the margins around the box big enough to put something in: [x, y, w, h] each
const margins = (W, H, b, min) => [[0, 0, b.l, H], [b.x + b.w, 0, b.r, H], [0, 0, W, b.t], [0, b.y + b.h, W, b.btm]]
  .filter(([, , w, h], i) => (i < 2 ? w : h) >= min);
// a steady wobble per index, for planks and the like (no Math.random: the same each time)
const wob = (i) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;

const PAINT = {
  colour(ctx, W, H, b, u, f) { ctx.fillStyle = f.colours[0]; ctx.fillRect(0, 0, W, H); },

  gradient(ctx, W, H, b, u, f) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, f.colours[0]); g.addColorStop(1, f.colours[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },

  // a picture of the port's own, covering the window (its colour until it loads, or if it can't)
  image(ctx, W, H, b, u, f, img) {
    ctx.fillStyle = f.colours[0]; ctx.fillRect(0, 0, W, H);
    if (!img?.complete || !img.naturalWidth) return;
    const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  },

  // barnyard doors: red boards, white trim round the doorway, and a door with its cross brace
  // in each margin
  barn(ctx, W, H, b, u) {
    ctx.fillStyle = '#8e2b22'; ctx.fillRect(0, 0, W, H);
    const pw = 7 * u;
    for (let i = 0, x = 0; x < W; i++, x += pw) {
      ctx.fillStyle = `rgba(${wob(i) < 0.5 ? '0,0,0' : '255,220,200'},${0.04 + wob(i + 7) * 0.08})`;
      ctx.fillRect(x, 0, pw, H);
      ctx.fillStyle = 'rgba(40,8,6,0.55)'; ctx.fillRect(x, 0, Math.max(1, 0.35 * u), H);
      // a knot or two
      ctx.fillStyle = 'rgba(60,14,10,0.35)';
      ctx.beginPath(); ctx.ellipse(x + pw * (0.3 + wob(i + 3) * 0.4), H * wob(i + 5), 0.5 * u, 1.1 * u, 0, 0, TAU); ctx.fill();
    }
    const trim = '#efe6d6', t = 2.4 * u;
    for (const [x, y, w, h] of margins(W, H, b, 9 * u)) {
      const p = 2.2 * u, X = x + p, Y = y + p, Wd = w - 2 * p, Hd = h - 2 * p;
      ctx.strokeStyle = trim; ctx.lineWidth = t; ctx.lineJoin = 'miter';
      ctx.strokeRect(X + t / 2, Y + t / 2, Wd - t, Hd - t);
      ctx.beginPath(); ctx.moveTo(X + t, Y + t); ctx.lineTo(X + Wd - t, Y + Hd - t); ctx.moveTo(X + Wd - t, Y + t); ctx.lineTo(X + t, Y + Hd - t); ctx.stroke();
    }
    // the doorway: trim, and a shadow inside it
    band(ctx, b, t * 1.4, 0, trim);
    band(ctx, b, t * 0.3, 0, 'rgba(0,0,0,0.35)');
  },

  // an arcade cabinet: dark sides with neon stripes, a marquee above, a bezel round the screen,
  // and a stick and buttons below (or beside, if there's no room below)
  arcade(ctx, W, H, b, u) {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#120a24'); g.addColorStop(0.5, '#1d1236'); g.addColorStop(1, '#120a24');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // neon stripes up the sides
    ctx.save(); ctx.lineCap = 'round';
    for (const [x, , w] of margins(W, H, b, 6 * u).filter(([, , w, h]) => h === H)) {
      [['#ff3fa4', 0.3], ['#3fd8ff', 0.62]].forEach(([c, k]) => {
        ctx.strokeStyle = c; ctx.lineWidth = 1.2 * u; ctx.shadowColor = c; ctx.shadowBlur = 3 * u;
        ctx.beginPath(); ctx.moveTo(x + w * k - 3 * u, H); ctx.lineTo(x + w * k + 3 * u, 0); ctx.stroke();
      });
    }
    ctx.restore();
    // the marquee, lit
    if (b.t >= 8 * u) {
      const m = { x: b.x - 2 * u, y: 1.5 * u, w: b.w + 4 * u, h: b.t - 4.5 * u };
      const mg = ctx.createLinearGradient(0, m.y, 0, m.y + m.h);
      mg.addColorStop(0, '#ffd166'); mg.addColorStop(1, '#ff7b3a');
      rrect(ctx, m.x, m.y, m.w, m.h, 1.5 * u); ctx.fillStyle = mg; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(m.x + m.w * (i + 0.5) / 12, m.y + m.h / 2, Math.min(m.h * 0.18, u), 0, TAU); ctx.fill(); }
    }
    // the bezel, with a glint
    band(ctx, b, 3.2 * u, 2 * u, '#2a2a33');
    band(ctx, b, 0.8 * u, 0.8 * u, '#0b0b10');
    // the controls
    const stick = (x, y, r) => {
      ctx.fillStyle = '#0b0b10'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.9, r * 1.1, r * 0.45, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#888'; ctx.fillRect(x - r * 0.15, y - r * 0.2, r * 0.3, r * 1.1);
      const bg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.6, r * 0.1, x, y - r * 0.3, r);
      bg.addColorStop(0, '#ff8a8a'); bg.addColorStop(1, '#c21f2f');
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(x, y - r * 0.3, r * 0.6, 0, TAU); ctx.fill();
    };
    const buttons = (x, y, r) => ['#3fd8ff', '#ffd166', '#ff3fa4'].forEach((c, i) => {
      const bx = x + (i - 1) * r * 2.6, byy = y - (i === 1 ? r * 0.6 : 0);
      ctx.fillStyle = '#0b0b10'; ctx.beginPath(); ctx.arc(bx, byy + r * 0.25, r, 0, TAU); ctx.fill();
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(bx, byy, r * 0.85, 0, TAU); ctx.fill();
    });
    if (b.btm >= 10 * u) {
      const y = b.y + b.h + b.btm / 2, r = Math.min(b.btm * 0.22, 4 * u);
      stick(b.x + b.w * 0.3, y, r * 1.2); buttons(b.x + b.w * 0.68, y, r * 0.8);
    } else if (b.l >= 12 * u) {
      const r = Math.min(b.l * 0.16, 4 * u);
      stick(b.l / 2, H * 0.72, r * 1.2); buttons(b.x + b.w + b.r / 2, H * 0.72, Math.min(r * 0.8, b.r / 9));
    }
  },

  // through a window: striped wallpaper, a painted frame and sill, curtains either side
  window(ctx, W, H, b, u) {
    ctx.fillStyle = '#e9dcc0'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#dccba6';
    for (let x = 0; x < W; x += 6 * u) ctx.fillRect(x, 0, 2.2 * u, H);
    ctx.fillStyle = 'rgba(160,110,80,0.18)';
    for (let x = 3 * u; x < W; x += 6 * u) for (let y = (x / u) % 12 * u; y < H; y += 12 * u) { ctx.beginPath(); ctx.arc(x + 1.1 * u, y, 0.6 * u, 0, TAU); ctx.fill(); }
    const t = 3 * u;
    // the shadow the frame casts, then the frame and the sill
    ctx.fillStyle = 'rgba(60,40,20,0.25)'; ctx.fillRect(b.x - t + u, b.y - t + u, b.w + 2 * t, b.h + 2 * t);
    band(ctx, b, t, 0, '#f6f3ec');
    band(ctx, b, 0.6 * u, 0, '#cfc8b8');
    const sy = b.y + b.h + t * 0.6;
    ctx.fillStyle = 'rgba(60,40,20,0.25)'; ctx.fillRect(b.x - t - 2 * u, sy + 2.6 * u, b.w + 2 * t + 4 * u, 1.2 * u);
    ctx.fillStyle = '#ece6d8'; ctx.fillRect(b.x - t - 2 * u, sy, b.w + 2 * t + 4 * u, 2.6 * u);
    // the rod, and the curtains hanging from it, drawn back to the sides
    const ry = Math.max(1.2 * u, b.y - t - 2.5 * u);
    ctx.fillStyle = '#6b4a2b'; ctx.fillRect(0, ry - 0.6 * u, W, 1.2 * u);
    const cw = Math.min(Math.max(b.l, 4 * u) + t + 2 * u, W * 0.3);
    for (const left of [true, false]) {
      const x0 = left ? 0 : W - cw;
      const g = ctx.createLinearGradient(x0, 0, x0 + cw, 0);
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, i % 2 ? '#7d1f2a' : '#b23a48');
      ctx.fillStyle = g;
      ctx.beginPath();
      if (left) { ctx.moveTo(0, ry); ctx.lineTo(cw, ry); ctx.quadraticCurveTo(cw * 0.55, H * 0.55, cw * 0.8, H); ctx.lineTo(0, H); }
      else { ctx.moveTo(W, ry); ctx.lineTo(W - cw, ry); ctx.quadraticCurveTo(W - cw * 0.55, H * 0.55, W - cw * 0.8, H); ctx.lineTo(W, H); }
      ctx.closePath(); ctx.fill();
      // the tie-back
      ctx.fillStyle = '#e8c15a'; ctx.fillRect(left ? 0 : W - cw * 0.62, H * 0.58, cw * 0.62, 1.1 * u);
    }
  },

  // a handheld games machine: plastic all round, a dark bezel with a power light, a d-pad and
  // two buttons (beside the screen, or below it when there's room there instead)
  handheld(ctx, W, H, b, u) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#3aa39b'); g.addColorStop(1, '#22786f');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    band(ctx, b, 4.2 * u, 3 * u, '#262a31');
    band(ctx, b, 0.5 * u, 0.5 * u, '#111317');
    // the power light
    ctx.fillStyle = '#ff4d4d'; ctx.shadowColor = '#ff4d4d'; ctx.shadowBlur = 1.5 * u;
    ctx.beginPath(); ctx.arc(b.x - 2.1 * u, b.y + Math.min(b.h * 0.2, 8 * u), 0.8 * u, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    const dpad = (x, y, s) => {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x, y, s * 1.25, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1d1f24';
      rrect(ctx, x - s, y - s / 3, s * 2, s * 2 / 3, s * 0.12); ctx.fill();
      rrect(ctx, x - s / 3, y - s, s * 2 / 3, s * 2, s * 0.12); ctx.fill();
    };
    const pair = (x, y, r) => [[-1, 1], [1, -1]].forEach(([dx, dy]) => {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(x + dx * r * 1.3, y + dy * r * 0.7 + r * 0.2, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#b8235a'; ctx.beginPath(); ctx.arc(x + dx * r * 1.3, y + dy * r * 0.7, r, 0, TAU); ctx.fill();
    });
    const pills = (x, y, s) => [-1, 1].forEach((d) => { ctx.fillStyle = '#1d1f24'; rrect(ctx, x + d * s * 1.6 - s, y - s * 0.3, s * 2, s * 0.6, s * 0.3); ctx.fill(); });
    const grille = (x, y, s) => { ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = s * 0.18; ctx.lineCap = 'round'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x + i * s * 0.6, y); ctx.lineTo(x + i * s * 0.6 - s, y + s * 1.4); ctx.stroke(); } };
    const side = Math.min(b.l, b.r);
    if (side >= 14 * u) {
      const s = Math.min(side * 0.22, 7 * u), y = H * 0.55;
      dpad(b.l / 2, y, s); pair(W - b.r / 2, y, s * 0.55);
      pills(b.l / 2, H * 0.85, s * 0.35); grille(W - b.r / 2, H * 0.8, s * 0.5);
    } else if (b.btm >= 14 * u) {
      const s = Math.min(b.btm * 0.25, 7 * u), y = b.y + b.h + b.btm / 2;
      dpad(b.x + b.w * 0.2, y, s); pair(b.x + b.w * 0.8, y, s * 0.55);
      pills(W / 2, y + s * 0.4, s * 0.35);
    }
  },
};
