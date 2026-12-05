// Vector art for Geordie's nightclub (a truss of lights with a mirror ball, a flashing dance
// floor, a crowd, two bouncers, the DJ at the decks and lasers), the music notes that float up
// out of it, Data's Left Ear strapped to a plane, and the pod racer from Star Wars on VHS.
// World units; the club stands on y = 0, centred on x = 0.

import { drawSpectator } from './golfers.js';
import { drawEar } from './folk.js';

const TAU = Math.PI * 2;
function ellipse(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); }
function limb(ctx, col, w, pts) {
  ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); ctx.stroke();
}
export const NEON = ['#ff2bd6', '#2bf5ff', '#b6ff3b', '#ffd23f'];
// where everyone stands, either side of Geordie (who dances in the middle)
const CROWD = [-20, -16.5, -13, -9.5, 7, 10.5];
const BOUNCERS = [-27, 27];
const DJ = 17;

/** The lasers, sweeping up into the sky from the DJ's booth (drawn behind everything). */
export function drawLasers(ctx, { k = 1, t = 0, night = 0 } = {}) {
  if (k <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + Math.sin(t * (0.9 + i * 0.17) + i * 1.7) * 0.9;
    const x0 = DJ + (i - 2.5) * 0.5, y0 = -9.5;
    const col = NEON[i % 3];
    ctx.globalAlpha = k * (0.4 + 0.6 * night) * (0.28 + 0.2 * Math.max(0, Math.sin(t * 8.4 + i)));
    ctx.strokeStyle = col; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(a) * 140, y0 + Math.sin(a) * 140); ctx.stroke();
    ctx.globalAlpha *= 0.35; ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}

/** The club itself: truss, mirror ball, floor, crowd, DJ and bouncers. `k` fades it in. */
export function drawClub(ctx, { k = 1, t = 0, night = 0 } = {}) {
  if (k <= 0) return;
  const beat = t * 2.1 * TAU; // about 126 beats a minute
  const on = Math.floor(t * 2.1 * 2); // changes every half beat
  ctx.save();
  ctx.globalAlpha = k;
  ctx.lineCap = 'round';
  // the truss: two poles and a bar across, with lamps
  ctx.strokeStyle = '#3a3d45'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-23, 0); ctx.lineTo(-23, -25); ctx.lineTo(23, -25); ctx.lineTo(23, 0); ctx.stroke();
  ctx.strokeStyle = '#555963'; ctx.lineWidth = 0.18;
  for (let x = -22; x < 23; x += 3) { ctx.beginPath(); ctx.moveTo(x, -24.6); ctx.lineTo(x + 1.5, -25.4); ctx.lineTo(x + 3, -24.6); ctx.stroke(); }
  for (let i = 0; i < 6; i++) {
    const x = -18 + i * 7.2, col = NEON[(i + on) % NEON.length];
    // a cone of light down onto the floor
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k * (0.1 + 0.12 * night);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - 0.4, -24.3); ctx.lineTo(x + 0.4, -24.3); ctx.lineTo(x + 4 * Math.sin(beat / 4 + i), 0); ctx.lineTo(x - 4 + 4 * Math.sin(beat / 4 + i), 0); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#26282e'; ctx.fillRect(x - 0.7, -24.6, 1.4, 1.3);
    ctx.fillStyle = col; ctx.fillRect(x - 0.5, -23.5, 1, 0.4);
  }
  // the mirror ball, turning
  limb(ctx, '#3a3d45', 0.15, [[0, -25], [0, -21.5]]);
  ctx.fillStyle = '#c9d2de'; ellipse(ctx, 0, -20, 1.6, 1.6); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) { const a = t * 2 + i * 1.05, x = Math.cos(a) * 1.1; if (Math.sin(a) > 0) ctx.fillRect(x - 0.2, -20.6 + (i % 3) * 0.5, 0.4, 0.4); }
  // the dance floor, flashing
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = NEON[(i * 3 + on) % NEON.length];
    ctx.globalAlpha = k * (0.45 + 0.35 * ((i + on) % 2));
    ctx.fillRect(-21 + i * 3, -0.15, 2.8, 0.9);
  }
  ctx.globalAlpha = k;
  // the crowd, jumping about
  CROWD.forEach((x, i) => {
    const jump = Math.abs(Math.sin(beat / 2 + i * 0.7)) * 0.9;
    ctx.save(); ctx.translate(x, -jump); ctx.scale(i % 2 ? -0.92 : 0.92, 0.92);
    drawSpectator(ctx, { look: i * 37 + 11, clap: 1, t: t + i });
    // a hand in the air
    limb(ctx, '#2b2d33', 0.7, [[0, -8.8], [-0.9, -11], [-0.6 - jump * 0.5, -13.2]]);
    ctx.restore();
  });
  // the DJ behind the decks: headphones, one hand on a record, one in the air
  ctx.save(); ctx.translate(DJ, 0);
  const nod = Math.sin(beat) * 0.12;
  limb(ctx, '#1d1f25', 1.1, [[0, -5.2], [0, -9.4]]);
  ctx.save(); ctx.translate(0.1, -11); ctx.rotate(nod);
  ctx.fillStyle = '#8d5a3b'; ellipse(ctx, 0, 0, 1.3, 1.45); ctx.fill();
  ctx.fillStyle = '#16171b'; ctx.beginPath(); ctx.arc(0, -0.2, 1.4, Math.PI, TAU); ctx.fill();
  ctx.strokeStyle = '#e9e9ef'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.arc(0, -0.2, 1.65, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
  ctx.fillStyle = '#e9e9ef'; ellipse(ctx, -0.9, 0.1, 0.5, 0.7); ctx.fill();
  ctx.fillStyle = '#16171b'; ctx.fillRect(0.3, -0.55, 1.1, 0.4); // shades
  ctx.restore();
  limb(ctx, '#1d1f25', 0.8, [[0, -9], [1.3, -11], [1.1 + Math.sin(beat) * 0.3, -13.2]]);
  limb(ctx, '#1d1f25', 0.8, [[0, -9], [-1.2, -7.6], [-2.2, -6.6]]);
  // the booth and the decks
  ctx.fillStyle = '#20222a'; ctx.fillRect(-3.8, -6.2, 7.6, 6.2);
  ctx.fillStyle = NEON[on % NEON.length]; ctx.fillRect(-3.8, -6.2, 7.6, 0.35);
  ctx.fillStyle = '#3c3f48'; ctx.fillRect(-3.4, -6.9, 6.8, 0.7);
  ctx.fillStyle = '#0d0d10'; ellipse(ctx, -1.8, -7, 1.3, 0.3); ctx.fill(); ellipse(ctx, 1.8, -7, 1.3, 0.3); ctx.fill();
  ctx.restore();
  // the bouncers: big, bald, arms folded, not impressed
  for (const x of BOUNCERS) {
    ctx.save(); ctx.translate(x, 0); ctx.scale(x < 0 ? 1 : -1, 1);
    limb(ctx, '#121317', 1.5, [[0, -6], [-0.4, -3], [-0.5, 0]]); limb(ctx, '#121317', 1.5, [[0, -6], [0.5, -3], [0.6, 0]]);
    ctx.fillStyle = '#121317';
    ctx.beginPath(); ctx.moveTo(-2, -5.6); ctx.lineTo(-2.3, -11.2); ctx.quadraticCurveTo(0, -12.2, 2.3, -11.2); ctx.lineTo(2, -5.6); ctx.closePath(); ctx.fill();
    limb(ctx, '#2a2c33', 1, [[-1.8, -10.4], [1.6, -9.2], [-1, -8.6]]);
    ctx.fillStyle = '#6b4a35'; ellipse(ctx, 0.2, -13.2, 1.5, 1.6); ctx.fill();
    ctx.fillStyle = '#0d0d10'; ctx.fillRect(0.4, -13.7, 1.4, 0.45);
    ctx.fillStyle = '#e9e9ef'; ctx.fillRect(-1.6, -10.6, 0.9, 0.3); // an earpiece wire
    ctx.restore();
  }
  ctx.restore();
}

/** A music note, about 4 tall, standing on (0, 0): `kind` 0 a quaver, 1 two joined, 2 a crotchet. */
export function drawNote(ctx, kind = 0, col = NEON[0]) {
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 0.35; ctx.lineCap = 'round';
  const head = (x, y) => { ellipse(ctx, x, y, 0.85, 0.62, -0.4); ctx.fill(); };
  if (kind === 1) {
    head(-1, 0); head(1.2, -0.5);
    ctx.beginPath(); ctx.moveTo(-0.2, -0.2); ctx.lineTo(-0.2, -3.8); ctx.moveTo(2, -0.7); ctx.lineTo(2, -4.3); ctx.stroke();
    ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(-0.2, -3.6); ctx.lineTo(2, -4.1); ctx.stroke();
  } else {
    head(0, 0);
    ctx.beginPath(); ctx.moveTo(0.78, -0.2); ctx.lineTo(0.78, -3.8); ctx.stroke();
    if (kind === 0) { ctx.beginPath(); ctx.moveTo(0.78, -3.8); ctx.quadraticCurveTo(2.2, -2.8, 1.7, -1.4); ctx.stroke(); }
  }
}

/** Data's Left Ear, strapped to the side of a plane (in the plane's own frame), filling up. */
export function drawStrappedEar(ctx, { fill = 0, t = 0 } = {}) {
  ctx.save(); ctx.translate(-3.2, 0.9); ctx.rotate(0.15);
  if (fill > 0) {
    // it glows as it fills with music
    ctx.fillStyle = `rgba(255,43,214,${0.15 + fill * 0.4 + Math.sin(t * 6) * 0.05})`;
    ellipse(ctx, 0, 0, 2.4 + fill * 0.8, 2.7 + fill * 0.8); ctx.fill();
  }
  ctx.scale(0.85, 0.85); drawEar(ctx);
  ctx.restore();
  // the straps round the fuselage
  ctx.strokeStyle = '#3a2a1c'; ctx.lineWidth = 0.4;
  for (const x of [-4.4, -2.1]) { ctx.beginPath(); ctx.moveTo(x, -1.4); ctx.lineTo(x + 0.15, 1.8); ctx.stroke(); }
}

/**
 * The pod racer a plane becomes with Star Wars on VHS: a long, low capsule with a glass
 * canopy, an intake glowing at the front, fins at the back and a jet of blue-white fire.
 * Facing +x, centred on (0, 0) like the plane. `col` is the player's colours.
 */
export function drawPod(ctx, col, { t = 0, throttle = 1 } = {}) {
  ctx.lineJoin = 'round';
  // the jet out of the back
  const flick = 0.75 + Math.random() * 0.25, len = (6 + throttle * 10) * flick;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(120,200,255,0.55)';
  ctx.beginPath(); ctx.moveTo(-7.4, -1.3); ctx.quadraticCurveTo(-7.4 - len * 0.6, -1.1, -7.4 - len, 0); ctx.quadraticCurveTo(-7.4 - len * 0.6, 1.1, -7.4, 1.3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(235,250,255,0.9)';
  ctx.beginPath(); ctx.moveTo(-7.4, -0.6); ctx.quadraticCurveTo(-7.4 - len * 0.35, -0.4, -7.4 - len * 0.55, 0); ctx.quadraticCurveTo(-7.4 - len * 0.35, 0.4, -7.4, 0.6); ctx.closePath(); ctx.fill();
  ctx.restore();
  // fins
  ctx.fillStyle = col.trim;
  ctx.beginPath(); ctx.moveTo(-4.5, -1.4); ctx.lineTo(-7.8, -4.2); ctx.lineTo(-6.6, -1.2); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-4.5, 1.4); ctx.lineTo(-7.8, 3.6); ctx.lineTo(-6.6, 1.2); ctx.closePath(); ctx.fill();
  // the hull: a long teardrop in silver, with a stripe in the player's colour
  const hull = ctx.createLinearGradient(0, -2, 0, 2);
  hull.addColorStop(0, '#f2f5f9'); hull.addColorStop(0.5, '#b9c2cf'); hull.addColorStop(1, '#6d7787');
  ctx.fillStyle = hull; ctx.strokeStyle = '#3b4250'; ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.moveTo(7.8, 0); ctx.bezierCurveTo(6.4, -2.4, -2, -2.3, -7.4, -1.4); ctx.lineTo(-7.4, 1.4); ctx.bezierCurveTo(-2, 2.3, 6.4, 2.4, 7.8, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col.body; ctx.beginPath(); ctx.moveTo(7, 0.15); ctx.bezierCurveTo(4, 0.9, -3, 1.2, -7.3, 0.7); ctx.lineTo(-7.3, 0.15); ctx.bezierCurveTo(-3, 0.6, 4, 0.35, 7, 0.15); ctx.closePath(); ctx.fill();
  // the intake at the nose, glowing
  ctx.fillStyle = '#20252e'; ellipse(ctx, 6.9, 0, 0.7, 1.05); ctx.fill();
  ctx.fillStyle = `rgba(255,140,60,${0.6 + Math.sin(t * 30) * 0.2})`; ellipse(ctx, 7.1, 0, 0.35, 0.65); ctx.fill();
  // the canopy, and the pilot under it
  ctx.fillStyle = '#4a3326'; ellipse(ctx, 0.4, -1.9, 0.85, 0.85); ctx.fill();
  ctx.fillStyle = 'rgba(140,210,255,0.55)'; ctx.strokeStyle = '#3b4250'; ctx.lineWidth = 0.25;
  ctx.beginPath(); ctx.moveTo(-1.6, -1.5); ctx.quadraticCurveTo(-0.5, -3.6, 2.6, -1.6); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-0.4, -2.7, 1.2, 0.25);
  // running lights
  ctx.fillStyle = Math.floor(t * 6) % 2 ? col.wing : '#ffffff'; ellipse(ctx, -6.9, -0.9, 0.3, 0.3); ctx.fill();
}
