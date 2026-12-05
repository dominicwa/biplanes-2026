// All the art is drawn here as vector paths, in world units.

export const PLAYER_COLORS = [
  { body: '#d64545', trim: '#7a1f1f', wing: '#f3e6c8', name: 'Red' },
  { body: '#3b73c4', trim: '#1c3763', wing: '#e8eef5', name: 'Blue' },
  { body: '#e0a526', trim: '#7d5710', wing: '#f6efdc', name: 'Gold' },
  { body: '#3f9a5c', trim: '#1d4d2c', wing: '#e9f1e6', name: 'Green' },
];

/** A biplane in side view, nose pointing +x, centred on its middle. */
export function drawPlane(ctx, col, { prop = 0, engine = true, throttle = 0, damaged = false } = {}) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.5;
  ctx.strokeStyle = col.trim;

  // tailplane and fin
  ctx.fillStyle = col.body;
  ctx.beginPath();
  ctx.moveTo(-6.2, -0.4); ctx.lineTo(-8.6, -4); ctx.lineTo(-9.4, -4); ctx.lineTo(-9, 0.6); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = col.wing;
  ctx.beginPath(); ctx.ellipse(-7.6, 0.4, 2.2, 0.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

  // lower wing
  ctx.fillStyle = col.wing;
  roundRect(ctx, -2.6, 1.6, 6.4, 1.2, 0.6); ctx.fill(); ctx.stroke();

  // fuselage
  ctx.fillStyle = col.body;
  ctx.beginPath();
  ctx.moveTo(5.2, -1.4);
  ctx.quadraticCurveTo(6.4, 0, 5.2, 1.5);
  ctx.lineTo(-1, 1.7);
  ctx.quadraticCurveTo(-5, 1.4, -9, 0.6);
  ctx.lineTo(-8.8, -0.6);
  ctx.quadraticCurveTo(-4, -1.6, 0, -1.6);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // cowling
  ctx.fillStyle = col.trim;
  ctx.beginPath(); ctx.moveTo(4, -1.5); ctx.quadraticCurveTo(6.4, 0, 4, 1.55); ctx.lineTo(3.4, 1.5); ctx.lineTo(3.4, -1.5); ctx.fill();
  // stripe
  ctx.fillStyle = col.wing;
  ctx.fillRect(-5, -0.9, 0.9, 2.1);

  // pilot
  ctx.fillStyle = '#4a3326';
  ctx.beginPath(); ctx.arc(-0.6, -2.3, 1.05, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f1f1f1';
  ctx.beginPath(); ctx.moveTo(-1.4, -1.6); ctx.lineTo(-3.6, -1.9 + Math.sin(prop * 0.3) * 0.4); ctx.lineTo(-1.3, -1.1); ctx.fill();

  // struts
  ctx.strokeStyle = col.trim;
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(-1.8, -4.1); ctx.lineTo(-1.4, 1.7);
  ctx.moveTo(2.6, -4.1); ctx.lineTo(2.9, 1.7);
  ctx.stroke();

  // upper wing
  ctx.lineWidth = 0.5;
  ctx.fillStyle = col.wing;
  roundRect(ctx, -3.4, -5, 7.6, 1.3, 0.65); ctx.fill(); ctx.stroke();
  ctx.fillStyle = col.body;
  ctx.beginPath(); ctx.arc(0.4, -4.35, 0.45, 0, Math.PI * 2); ctx.fill();

  // undercarriage
  ctx.strokeStyle = '#2a2a2a';
  ctx.beginPath(); ctx.moveTo(1.4, 1.6); ctx.lineTo(1.9, 3.2); ctx.moveTo(3, 1.5); ctx.lineTo(2.2, 3.2); ctx.stroke();
  ctx.fillStyle = '#2a2a2a';
  ctx.beginPath(); ctx.arc(2, 3.3, 0.85, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#9a9a9a';
  ctx.beginPath(); ctx.arc(2, 3.3, 0.3, 0, Math.PI * 2); ctx.fill();

  // propeller
  ctx.fillStyle = '#5a4630';
  ctx.beginPath(); ctx.arc(6.1, 0, 0.45, 0, Math.PI * 2); ctx.fill();
  if (engine && throttle > 0.02) {
    ctx.fillStyle = 'rgba(235,235,235,0.35)';
    ctx.beginPath(); ctx.ellipse(6.3, 0, 0.5, 3.6, 0, 0, Math.PI * 2); ctx.fill();
    const b = Math.cos(prop) * 3.4;
    ctx.strokeStyle = 'rgba(70,55,40,0.6)';
    ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.moveTo(6.3, -b); ctx.lineTo(6.3, b); ctx.stroke();
  } else {
    const b = Math.cos(prop) * 3.4;
    ctx.strokeStyle = '#5a4630';
    ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(6.3, -b); ctx.lineTo(6.3, b); ctx.stroke();
  }
  if (damaged) {
    ctx.fillStyle = 'rgba(30,30,30,0.5)';
    ctx.beginPath(); ctx.arc(-2, 0, 1.4, 0, Math.PI * 2); ctx.fill();
  }
}

export function roundRect(ctx, x, y, w, hgt, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + hgt, r);
  ctx.arcTo(x + w, y + hgt, x, y + hgt, r);
  ctx.arcTo(x, y + hgt, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** The hangar that sits mid-field (its base centre at 0,0, 26 wide, 18 tall). */
export function drawHangar(ctx) {
  // walls
  ctx.fillStyle = '#b98b5a';
  ctx.fillRect(-12, -11, 24, 11);
  ctx.strokeStyle = 'rgba(90,60,30,0.45)';
  ctx.lineWidth = 0.35;
  ctx.beginPath();
  for (let x = -10; x < 12; x += 2.4) { ctx.moveTo(x, -11); ctx.lineTo(x, 0); }
  ctx.stroke();
  // curved roof
  ctx.fillStyle = '#b5413a';
  ctx.beginPath();
  ctx.moveTo(-13.5, -10.5);
  ctx.quadraticCurveTo(0, -23, 13.5, -10.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,20,20,0.5)';
  ctx.lineWidth = 0.4;
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    const x = -13.5 + 27 * t;
    const y = (1 - t) * (1 - t) * -10.5 + 2 * (1 - t) * t * -23 + t * t * -10.5;
    ctx.moveTo(x, y); ctx.lineTo(x * 0.92, -10.5);
  }
  ctx.stroke();
  // big doors
  ctx.fillStyle = '#5b3d22';
  ctx.fillRect(-6, -8.5, 12, 8.5);
  ctx.strokeStyle = '#e8d3a6';
  ctx.lineWidth = 0.45;
  ctx.beginPath();
  ctx.moveTo(0, -8.5); ctx.lineTo(0, 0);
  ctx.moveTo(-6, -8.5); ctx.lineTo(0, 0); ctx.moveTo(6, -8.5); ctx.lineTo(0, 0);
  ctx.stroke();
  // windsock
  ctx.strokeStyle = '#555'; ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.moveTo(11, -11); ctx.lineTo(11, -21); ctx.stroke();
}

export function drawWindsock(ctx, t, wind = 0) {
  const wave = Math.sin(t * (3 + Math.abs(wind) * 0.3)) * (0.6 + Math.abs(wind) * 0.03);
  ctx.save();
  if (wind < -2) { ctx.translate(22, 0); ctx.scale(-1, 1); }
  ctx.fillStyle = '#ef7d2d';
  ctx.beginPath();
  ctx.moveTo(11, -21); ctx.lineTo(16.5, -20 + wave); ctx.lineTo(16.5, -19 + wave); ctx.lineTo(11, -18.8);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(13, -20.6 + wave * 0.4, 1, 1.6);
  ctx.restore();
}

const BALLOON_STRIPES = ['#f2c14e', '#e4572e', '#f7f3e3', '#e4572e', '#f2c14e'];

/** Hot-air balloon, centred on its envelope. */
export function drawBalloon(ctx, flame = 0) {
  // ropes and basket
  ctx.strokeStyle = '#6b5233'; ctx.lineWidth = 0.3;
  ctx.beginPath(); ctx.moveTo(-3, 2.6); ctx.lineTo(-1.2, 7); ctx.moveTo(3, 2.6); ctx.lineTo(1.2, 7); ctx.stroke();
  if (flame > 0) {
    // the burner, roaring up into the envelope
    const f = flame * (0.85 + Math.random() * 0.3);
    ctx.fillStyle = 'rgba(255,170,60,0.85)';
    ctx.beginPath(); ctx.moveTo(-0.9, 7); ctx.quadraticCurveTo(-0.8 * f, 7 - 2.5 * f, 0, 7 - 4.2 * f); ctx.quadraticCurveTo(0.8 * f, 7 - 2.5 * f, 0.9, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,170,0.9)';
    ctx.beginPath(); ctx.moveTo(-0.4, 7); ctx.quadraticCurveTo(-0.3, 7 - 1.4 * f, 0, 7 - 2.4 * f); ctx.quadraticCurveTo(0.3, 7 - 1.4 * f, 0.4, 7); ctx.fill();
  }
  ctx.fillStyle = '#8a6239';
  ctx.fillRect(-1.5, 7, 3, 2.2);
  // envelope
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.bezierCurveTo(-7, 0, -6.5, -8, 0, -8);
  ctx.bezierCurveTo(6.5, -8, 7, 0, 0, 4);
  ctx.closePath();
  ctx.clip();
  BALLOON_STRIPES.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(-7 + i * 2.8, -9, 2.8, 14); });
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.ellipse(-2, -4, 1.6, 3, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Puffy cloud made of overlapping circles; `seed` keeps each cloud's shape stable. */
export function drawCloud(ctx, seed, col = 'rgba(255,255,255,0.85)') {
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = col;
  ctx.beginPath();
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * 4.2 + r() * 2;
    const y = -r() * 4;
    const rad = 3.5 + r() * 3.5;
    ctx.moveTo(x + rad, y);
    ctx.arc(x, y, rad, 0, Math.PI * 2);
  }
  ctx.fill();
}

/**
 * A little white bearded goat, facing +x, standing on y = 0. `run` (0..1) swings the
 * legs with `phase`; `graze` (0..1) lowers the head to the grass.
 */
export function drawGoat(ctx, { phase = 0, run = 0, graze = 0, soot = false, red = false } = {}) {
  const k = (col) => (soot ? (col === '#2b2620' ? '#121010' : '#1f1a17') : red && col !== '#2b2620' ? scald(col) : col);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // legs: front and back pairs swing against each other when running
  const swing = Math.sin(phase) * 0.6 * run;
  ctx.strokeStyle = k('#cfc9bd'); ctx.lineWidth = 0.75;
  const leg = (x, a) => { ctx.beginPath(); ctx.moveTo(x, -3.2); ctx.lineTo(x + Math.sin(a) * 3, -3.2 + Math.cos(a) * 3.2); ctx.stroke(); };
  leg(-2.1, swing); leg(2.1, -swing);
  ctx.strokeStyle = k('#f4f1ea');
  leg(-1.4, -swing * 0.8); leg(2.7, swing * 0.8);
  // body
  ctx.fillStyle = k('#f7f5ef'); ctx.strokeStyle = k('#b9b2a4'); ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.ellipse(0.2, -4.2, 3.4, 1.9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // tail: a perky tuft
  ctx.beginPath(); ctx.moveTo(-3, -5.2); ctx.quadraticCurveTo(-4.2, -6.6, -3.6, -7); ctx.quadraticCurveTo(-3.4, -6, -2.4, -5.4); ctx.fill(); ctx.stroke();
  // neck and head, tipped down to graze
  ctx.save();
  ctx.translate(2.6 + graze * 0.5, -4.6 + graze * 0.9);
  ctx.rotate(graze * 1.45 - run * 0.15);
  ctx.beginPath(); ctx.moveTo(-1.4, 1); ctx.lineTo(-0.6, -0.6); ctx.lineTo(0.2, -1.8); ctx.lineTo(1.6, -1.3); ctx.lineTo(0.9, 1.4); ctx.closePath(); ctx.fill();
  // horns sweep back
  ctx.strokeStyle = k('#8d8272'); ctx.lineWidth = 0.55;
  ctx.beginPath(); ctx.moveTo(0.7, -2.4); ctx.quadraticCurveTo(-0.2, -4, -1.2, -3.4); ctx.stroke();
  // head
  ctx.fillStyle = k('#f7f5ef'); ctx.strokeStyle = k('#b9b2a4'); ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.moveTo(0.2, -2.6); ctx.quadraticCurveTo(1.6, -3, 2.9, -1.6); ctx.quadraticCurveTo(3.1, -1, 2.5, -0.9); ctx.lineTo(1, -0.9); ctx.quadraticCurveTo(0, -1.3, 0.2, -2.6); ctx.fill(); ctx.stroke();
  // ear
  ctx.beginPath(); ctx.moveTo(0.6, -2); ctx.lineTo(-0.7, -1.4); ctx.lineTo(0.5, -1.4); ctx.closePath(); ctx.fill(); ctx.stroke();
  // beard
  ctx.fillStyle = k('#e7e1d3');
  ctx.beginPath(); ctx.moveTo(1.6, -1); ctx.lineTo(2.3, -1); ctx.lineTo(1.7, 0.7); ctx.closePath(); ctx.fill();
  // eye and nose
  ctx.fillStyle = k('#2b2620');
  ctx.beginPath(); ctx.arc(1.35, -2.05, 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k('#c99a8f');
  ctx.beginPath(); ctx.arc(2.75, -1.35, 0.25, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Scalded skin: a colour pushed towards a sore red (same as scaldColour in critters.js). */
function scald(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  const mix = (a, t) => Math.round(a + (t - a) * 0.7);
  return `rgb(${mix(r, 150 + l * 105)},${mix(g, 30 + l * 70)},${mix(b, 30 + l * 50)})`;
}
