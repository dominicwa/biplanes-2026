// Art for the two newer Animal Mayhem toys: the Poop Flute (the flute, its sludge, a plane
// covered in it) and the Giraffe Neck (the neck and its head). Original vector art, drawn in
// code like the rest.

const ellipse = (ctx, x, y, rx, ry, rot = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };

/** Brown sludge, darkest first. */
export const SLUDGE = ['#4a2f17', '#5e3b1c', '#6f4722', '#7d5530'];
/** The flute's music (a little dreamy): violet and gold. */
export const FLUTE_NOTES = ['#c9a7ff', '#ffd98a', '#e7c6ff'];
const GIRAFFE = { coat: '#f0c04a', dark: '#c98f2a', patch: '#9a5b25', muzzle: '#e8d3a6', mane: '#8a4f20' };

/** The Poop Flute: a wooden pipe, about 7 long along x, mouthpiece at the left. */
export function drawFlute(ctx) {
  ctx.fillStyle = '#7a4a22'; ctx.strokeStyle = '#4e2c12'; ctx.lineWidth = 0.18;
  // the pipe, flaring a little at the bell
  ctx.beginPath(); ctx.moveTo(-3.4, -0.45); ctx.lineTo(2.6, -0.5); ctx.quadraticCurveTo(3.4, -0.9, 3.6, -0.95); ctx.lineTo(3.6, 0.95); ctx.quadraticCurveTo(3.4, 0.9, 2.6, 0.5); ctx.lineTo(-3.4, 0.45); ctx.closePath(); ctx.fill(); ctx.stroke();
  // the mouthpiece and its window
  ctx.fillStyle = '#5e3416'; ctx.beginPath(); ctx.moveTo(-3.6, -0.5); ctx.lineTo(-2.6, -0.5); ctx.lineTo(-2.6, 0.5); ctx.lineTo(-3.9, 0.3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2b170a'; ctx.fillRect(-2.4, -0.45, 0.5, 0.3);
  // a lighter grain stripe and the finger holes
  ctx.fillStyle = 'rgba(255,220,160,0.3)'; ctx.fillRect(-2.4, -0.38, 4.8, 0.16);
  ctx.fillStyle = '#2b170a';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-1.1 + i * 0.75, 0, 0.17, 0, Math.PI * 2); ctx.fill(); }
}

/** A blob of sludge, radius r. */
export function drawSludgeBlob(ctx, x, y, r, i = 0) {
  ctx.fillStyle = SLUDGE[i % SLUDGE.length];
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

/** Sludge stuck all over a plane (in the plane's own frame), `k` how fresh it is (0 to 1). */
export function drawSlime(ctx, seed, k = 1) {
  const spots = [[-3.5, -1, 1.3], [0.5, -2.2, 1.1], [3.2, 0.2, 1.2], [-1, 1.2, 1], [1.8, -1, 0.9], [-5, 0.3, 0.8], [4.8, -1.8, 0.7]];
  ctx.globalAlpha = 0.5 + 0.5 * k;
  spots.forEach(([x, y, r], i) => {
    const j = ((seed * 7 + i * 13) % 5) / 10;
    ctx.fillStyle = SLUDGE[(i + seed) % SLUDGE.length];
    ellipse(ctx, x + j, y, r * (0.7 + 0.3 * k), r * 0.75 * (0.7 + 0.3 * k), i); ctx.fill();
    // a drip hanging off it
    if (i % 2 === 0) { ctx.beginPath(); ctx.moveTo(x - 0.3, y); ctx.lineTo(x + 0.3, y); ctx.lineTo(x + j * 0.4, y + r + 0.8 * k); ctx.closePath(); ctx.fill(); }
  });
  ctx.fillStyle = 'rgba(255,240,200,0.35)';
  ellipse(ctx, 0.2, -2.5, 0.35, 0.2); ctx.fill();
  ctx.globalAlpha = 1;
}

/** The giraffe's head, looking along +x, about 6 long; `bonk` squashes it as it hits something. */
export function drawGiraffeHead(ctx, { bonk = 0 } = {}) {
  const g = GIRAFFE;
  ctx.save(); ctx.scale(1 - bonk * 0.18, 1 + bonk * 0.12);
  // ossicones (the two little horns), and an ear
  ctx.strokeStyle = g.dark; ctx.lineWidth = 0.45; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-1.2, -1.2); ctx.lineTo(-1.6, -3); ctx.moveTo(-0.3, -1.3); ctx.lineTo(-0.5, -3.1); ctx.stroke();
  ctx.fillStyle = g.mane; for (const x of [-1.6, -0.5]) { ctx.beginPath(); ctx.arc(x, -3.1, 0.42, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = g.coat; ellipse(ctx, -2.3, -1, 1.1, 0.42, -0.5); ctx.fill();
  // the long face
  ctx.fillStyle = g.coat; ctx.strokeStyle = g.dark; ctx.lineWidth = 0.15;
  ctx.beginPath(); ctx.moveTo(-2, -1.1); ctx.bezierCurveTo(-0.5, -1.9, 2.5, -1.2, 3.6, -0.4); ctx.bezierCurveTo(4.1, 0.2, 3.8, 1.1, 3, 1.1); ctx.bezierCurveTo(1.5, 1.2, -1, 1.5, -2, 0.9); ctx.closePath(); ctx.fill(); ctx.stroke();
  // patches
  ctx.fillStyle = g.patch;
  for (const [x, y, r] of [[-1.1, 0.2, 0.45], [0.3, -0.8, 0.35], [0.4, 0.5, 0.3]]) { ellipse(ctx, x, y, r, r * 0.8, 0.4); ctx.fill(); }
  // muzzle, nostril, mouth
  ctx.fillStyle = g.muzzle; ellipse(ctx, 3, 0.3, 1, 0.8, 0.2); ctx.fill();
  ctx.fillStyle = '#5a3a1a'; ellipse(ctx, 3.5, -0.1, 0.18, 0.12, 0.4); ctx.fill();
  ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 0.15; ctx.beginPath(); ctx.moveTo(2.6, 0.85); ctx.quadraticCurveTo(3.2, 1, 3.7, 0.7); ctx.stroke();
  // a big, slightly bewildered eye with long lashes
  ctx.fillStyle = '#ffffff'; ellipse(ctx, 0.9, -0.6, 0.48, 0.42); ctx.fill();
  ctx.fillStyle = '#20140a'; ctx.beginPath(); ctx.arc(1.05, -0.55, 0.24, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#20140a'; ctx.lineWidth = 0.12;
  ctx.beginPath(); for (const a of [-2.2, -1.7, -1.2]) { ctx.moveTo(0.9 + Math.cos(a) * 0.45, -0.6 + Math.sin(a) * 0.42); ctx.lineTo(0.9 + Math.cos(a) * 0.85, -0.6 + Math.sin(a) * 0.8); } ctx.stroke();
  ctx.restore();
}

/**
 * The neck, from (x0, y0) (the cockpit) out to the head at (hx, hy), bowed by `bend` (it lags
 * behind as it swings), the head on the end turned to `ang`.
 */
export function drawNeck(ctx, x0, y0, hx, hy, ang, { bend = 0, bonk = 0 } = {}) {
  const g = GIRAFFE;
  const dx = hx - x0, dy = hy - y0, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const cx = (x0 + hx) / 2 + nx * bend * len * 0.35, cy = (y0 + hy) / 2 + ny * bend * len * 0.35;
  const at = (t) => [(1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * hx, (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * hy];
  ctx.lineCap = 'round';
  // outline, coat, then the mane along one side
  ctx.strokeStyle = g.dark; ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, hx, hy); ctx.stroke();
  ctx.strokeStyle = g.coat; ctx.lineWidth = 2.7; ctx.stroke();
  // patches along it
  ctx.fillStyle = g.patch;
  const n = Math.max(2, Math.round(len / 3));
  for (let i = 1; i < n; i++) {
    const t = i / n, [px, py] = at(t), side = i % 2 ? 0.55 : -0.5;
    ellipse(ctx, px + nx * side, py + ny * side, 0.7, 0.55, i); ctx.fill();
  }
  ctx.strokeStyle = g.mane; ctx.lineWidth = 0.55;
  ctx.beginPath();
  for (let i = 0; i <= 12; i++) { const [px, py] = at(i / 12); const o = 1.45; if (i) ctx.lineTo(px - nx * o, py - ny * o); else ctx.moveTo(px - nx * o, py - ny * o); }
  ctx.stroke();
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
  if (Math.cos(ang) < 0) ctx.scale(1, -1); // the head stays the right way up
  ctx.scale(1.5, 1.5); ctx.translate(1, 0);
  drawGiraffeHead(ctx, { bonk });
  ctx.restore();
}

/** The toy box icons: the flute with a note, and the giraffe's head. */
export function drawFluteIcon(ctx, t = 0) {
  ctx.save(); ctx.rotate(-0.55); ctx.scale(0.8, 0.8); drawFlute(ctx); ctx.restore();
  ctx.fillStyle = SLUDGE[2]; ctx.beginPath(); ctx.arc(2.1, 2.2, 0.75, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1.5, 2.6, 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = FLUTE_NOTES[0]; ctx.strokeStyle = FLUTE_NOTES[0]; ctx.lineWidth = 0.25;
  ctx.beginPath(); ctx.ellipse(-2, -0.6 + Math.sin(t * 3) * 0.2, 0.45, 0.32, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-1.6, -0.7); ctx.lineTo(-1.6, -2.6); ctx.stroke();
}
export function drawNeckIcon(ctx) {
  ctx.save(); ctx.translate(-2.6, 3.2);
  ctx.strokeStyle = GIRAFFE.dark; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-0.4, -2.5, 1.2, -4.2); ctx.stroke();
  ctx.strokeStyle = GIRAFFE.coat; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = GIRAFFE.patch; ellipse(ctx, -0.1, -1.4, 0.35, 0.3); ctx.fill(); ellipse(ctx, 0.5, -3.1, 0.3, 0.25); ctx.fill();
  ctx.translate(1.6, -4.4); ctx.rotate(0.25); ctx.scale(0.62, 0.62); drawGiraffeHead(ctx);
  ctx.restore();
}
