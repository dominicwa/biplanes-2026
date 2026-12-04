// Draws Barbara (the storm singer) as an SVG for the README: docs/barbara.svg.
// It runs the game's own drawing code against a little canvas stand-in that writes SVG paths.
// Run with: node scripts/barbara.js
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drawSinger } from '../src/render/critters.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const r2 = (v) => Math.round(v * 100) / 100;

/** Just enough of CanvasRenderingContext2D to record paths as SVG. */
function svgContext() {
  let m = [1, 0, 0, 1, 0, 0];
  let d = '';
  const stack = [];
  const out = [];
  const st = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', globalAlpha: 1 };
  const mul = (n) => { const [a, b, c, dd, e, f] = m; m = [a * n[0] + c * n[1], b * n[0] + dd * n[1], a * n[2] + c * n[3], b * n[2] + dd * n[3], a * n[4] + c * n[5] + e, b * n[4] + dd * n[5] + f]; };
  const pt = (x, y) => `${r2(m[0] * x + m[2] * y + m[4])} ${r2(m[1] * x + m[3] * y + m[5])}`;
  const curve = (cx, cy, fx) => { const steps = 28; for (let i = 0; i <= steps; i++) { const [x, y] = fx(i / steps); d += (i === 0 && cx ? 'L' : i === 0 ? 'M' : 'L') + pt(x, y); } };
  const scaleOf = () => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
  const paint = (s) => (typeof s === 'string' ? s : s && s.stops ? s.stops[0] : '#000');
  const ctx = {
    get fillStyle() { return st.fillStyle; }, set fillStyle(v) { st.fillStyle = v; },
    get strokeStyle() { return st.strokeStyle; }, set strokeStyle(v) { st.strokeStyle = v; },
    get lineWidth() { return st.lineWidth; }, set lineWidth(v) { st.lineWidth = v; },
    get lineCap() { return st.lineCap; }, set lineCap(v) { st.lineCap = v; },
    get lineJoin() { return st.lineJoin; }, set lineJoin(v) { st.lineJoin = v; },
    get globalAlpha() { return st.globalAlpha; }, set globalAlpha(v) { st.globalAlpha = v; },
    save() { stack.push({ m: [...m], ...st }); },
    restore() { const s = stack.pop(); if (s) { m = s.m; Object.assign(st, s); } },
    translate(x, y) { mul([1, 0, 0, 1, x, y]); },
    scale(x, y) { mul([x, 0, 0, y, 0, 0]); },
    rotate(a) { mul([Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]); },
    beginPath() { d = ''; },
    moveTo(x, y) { d += 'M' + pt(x, y); },
    lineTo(x, y) { d += (d ? 'L' : 'M') + pt(x, y); },
    quadraticCurveTo(cx, cy, x, y) { d += 'Q' + pt(cx, cy) + ' ' + pt(x, y); },
    bezierCurveTo(a, b, c, e, x, y) { d += 'C' + pt(a, b) + ' ' + pt(c, e) + ' ' + pt(x, y); },
    closePath() { d += 'Z'; },
    rect(x, y, w, h) { d += 'M' + pt(x, y) + 'L' + pt(x + w, y) + 'L' + pt(x + w, y + h) + 'L' + pt(x, y + h) + 'Z'; },
    roundRect(x, y, w, h) { this.rect(x, y, w, h); },
    arc(x, y, r, a0, a1, ccw) { const span = ccw ? a0 - a1 : a1 - a0; curve(d, 0, (t) => { const a = a0 + (ccw ? -1 : 1) * span * t; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }); },
    ellipse(x, y, rx, ry, rot, a0, a1) { curve(d, 0, (t) => { const a = a0 + (a1 - a0) * t, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry; return [x + ex * Math.cos(rot) - ey * Math.sin(rot), y + ex * Math.sin(rot) + ey * Math.cos(rot)]; }); },
    fill() { out.push(`<path d="${d}" fill="${paint(st.fillStyle)}"${st.globalAlpha < 1 ? ` fill-opacity="${st.globalAlpha}"` : ''}/>`); },
    stroke() { out.push(`<path d="${d}" fill="none" stroke="${paint(st.strokeStyle)}" stroke-width="${r2(st.lineWidth * scaleOf())}" stroke-linecap="${st.lineCap}" stroke-linejoin="${st.lineJoin}"/>`); },
    fillRect(x, y, w, h) { const keep = d; d = ''; this.rect(x, y, w, h); this.fill(); d = keep; },
    clip() {},
    createLinearGradient() { const g = { stops: [], addColorStop(_, c) { g.stops.push(c); } }; return g; },
    createRadialGradient() { return this.createLinearGradient(); },
  };
  return { ctx, out };
}

// Barbara, mid-song, arms to the sky, 10 units to the pixel's worth of detail
const { ctx, out } = svgContext();
ctx.translate(112, 222); ctx.scale(9, 9);
drawSinger(ctx, { t: 0.35, mode: 'sing' });

// the bolt comes down right behind her
const bolt = [[196, -18], [160, 42], [188, 66], [140, 128], [172, 146], [128, 226]].map(([x, y]) => `${x},${y}`).join(' ');
const glow = [[22, 'rgba(170,190,255,0.25)'], [9, 'rgba(210,220,255,0.85)'], [3.5, '#ffffff']]
  .map(([w, c]) => `<polyline points="${bolt}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -20 240 250" width="240" height="250">
<title>Barbara, the Mysterious Meteorologist who sings to the Weather Gods</title>
${glow}
${out.join('\n')}
<text x="42" y="100" font-family="Georgia, 'Times New Roman', serif" font-size="58" font-weight="700" fill="#f2c14e" stroke="#7a5a10" stroke-width="1.5">?</text>
</svg>
`;
mkdirSync(root + 'docs', { recursive: true });
writeFileSync(root + 'docs/barbara.svg', svg);
console.log('docs/barbara.svg', svg.length, 'bytes');
