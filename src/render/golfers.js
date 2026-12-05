// Vector art for Golf in Cornflakes: Mr. Dog, the spectators, the flag, the ball and the
// cornflakes. World units, facing +x, standing on y = 0 unless noted.

const TAU = Math.PI * 2;
function ellipse(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); }
function line(ctx, pts) { ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); }
function limb(ctx, col, w, pts) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; line(ctx, pts); ctx.stroke(); }

const SUIT = '#17181c', SUIT_HI = '#2a2c33';

/** Mr. Dog's head: a scruffy tan dog with floppy ears and very dark sunglasses. Centre (0, 0). */
export function dogHead(ctx, t = 0, grin = 0) {
  const flop = Math.sin(t * 3) * 0.15;
  // the far ear
  ctx.fillStyle = '#6b4226'; ellipse(ctx, -1.1, 0.6, 0.8, 1.9, 0.35 + flop); ctx.fill();
  // head and muzzle
  ctx.fillStyle = '#c98f55'; ellipse(ctx, 0, 0, 1.9, 1.75); ctx.fill();
  ctx.fillStyle = '#e8c49a'; ellipse(ctx, 1.6, 0.6, 1.35, 0.9, 0.1); ctx.fill();
  // nose and mouth
  ctx.fillStyle = '#1b1715'; ellipse(ctx, 2.85, 0.25, 0.45, 0.35); ctx.fill();
  ctx.strokeStyle = '#1b1715'; ctx.lineWidth = 0.18; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(2.8, 0.6); ctx.quadraticCurveTo(2.3, 1.3 + grin * 0.3, 1.4, 1.05); ctx.stroke();
  if (grin > 0) { ctx.fillStyle = '#e46a7a'; ellipse(ctx, 2.05, 1.35, 0.35, 0.45 * grin); ctx.fill(); }
  // sunglasses: a black bar with a glint
  ctx.fillStyle = '#0b0b0d';
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-0.2, -0.95, 2.6, 0.85, 0.25) : ctx.rect(-0.2, -0.95, 2.6, 0.85); ctx.fill();
  ctx.strokeStyle = '#0b0b0d'; ctx.lineWidth = 0.2; line(ctx, [[-0.2, -0.6], [-1.5, -0.4]]); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(1.6, -0.85, 0.35, 0.18);
  // a tuft on top, and the near ear
  ctx.fillStyle = '#a8703e'; ellipse(ctx, -0.4, -1.65, 0.7, 0.35, -0.3); ctx.fill();
  ctx.fillStyle = '#7a4c2c'; ellipse(ctx, -0.6, 0.7, 0.75, 1.95, 0.2 - flop); ctx.fill();
}

/** A putter, from the grip at (0, 0) down `len`, angled `a` from straight down (+ = forward). */
function putter(ctx, a, len = 7) {
  ctx.save(); ctx.rotate(-a);
  limb(ctx, '#b9bec7', 0.3, [[0, 0], [0, len]]);
  ctx.fillStyle = '#1b1715'; ctx.fillRect(-0.18, -0.2, 0.36, 1.4);
  ctx.fillStyle = '#d9dde3'; ctx.fillRect(-0.3, len - 0.3, 1.6, 0.55);
  ctx.restore();
}

/**
 * Mr. Dog: a golfer with a dog's face, in a black suit and sunglasses. About 14 units tall.
 * mode: 'fly' (head first, like a superhero, putter in hand) | 'stand' | 'putt' | 'cheer' | 'walk'
 * | 'sit' (sitting on a ledge at y = 0, legs hanging over it, looking cool).
 * `swing` is the putter swing from -1 (back) to 1 (through).
 */
export function drawMrDog(ctx, { mode = 'stand', t = 0, swing = 0, walk = 0 } = {}) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (mode === 'fly') {
    // lying along the line of flight: fist out in front, tie and jacket flapping behind
    ctx.translate(0, -3); ctx.rotate(Math.PI / 2 - 0.08);
    ctx.translate(0, 7);
  }
  if (mode === 'sit') ctx.translate(0, 6.2); // the seat, not the feet, at (0, 0)
  const step = mode === 'walk' ? Math.sin(walk) : 0;
  // legs
  const hip = [0, -6.2];
  if (mode === 'sit') {
    // thighs along the ledge, shins hanging over it, swinging idly
    const sw = Math.sin(t * 2.2) * 0.4;
    limb(ctx, SUIT, 1.3, [hip, [2.4, -6.1], [2.5 + sw * 0.6, -2.4]]);
    limb(ctx, SUIT_HI, 1.3, [hip, [2.7, -6.3], [3.1 - sw * 0.6, -2.6]]);
    ctx.fillStyle = '#0b0b0d'; ellipse(ctx, 2.9 + sw * 0.6, -2, 0.9, 0.35); ctx.fill(); ellipse(ctx, 3.5 - sw * 0.6, -2.2, 0.9, 0.35); ctx.fill();
  } else if (mode === 'fly') {
    limb(ctx, SUIT, 1.3, [hip, [-0.4 + Math.sin(t * 9) * 0.3, -3], [-0.6, 0]]);
    limb(ctx, SUIT_HI, 1.3, [hip, [0.5, -3.2], [0.3 + Math.sin(t * 9 + 1) * 0.3, -0.2]]);
  } else {
    limb(ctx, SUIT, 1.3, [hip, [-0.5 - step * 1.3, -3], [-0.7 - step * 1.8, 0]]);
    limb(ctx, SUIT_HI, 1.3, [hip, [0.6 + step * 1.3, -3], [0.8 + step * 1.8, 0]]);
  }
  ctx.fillStyle = '#0b0b0d';
  if (mode !== 'fly' && mode !== 'sit') { ellipse(ctx, -0.4 - step * 1.8, -0.3, 0.9, 0.35); ctx.fill(); ellipse(ctx, 1.1 + step * 1.8, -0.3, 0.9, 0.35); ctx.fill(); }
  // body: jacket, white shirt, thin black tie
  ctx.fillStyle = SUIT;
  ctx.beginPath(); ctx.moveTo(-1.5, -6); ctx.lineTo(-1.6, -10.8); ctx.quadraticCurveTo(0, -11.8, 1.6, -10.8); ctx.lineTo(1.5, -6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f4f0'; ctx.beginPath(); ctx.moveTo(0.1, -10.9); ctx.lineTo(1.3, -10.6); ctx.lineTo(0.7, -8.2); ctx.closePath(); ctx.fill();
  const flap = mode === 'fly' ? Math.sin(t * 14) * 0.5 : 0;
  limb(ctx, '#0b0b0d', 0.4, [[0.75, -10.5], [0.8 + flap * 0.3, -8.6 + flap]]);
  // jacket tails flapping when he flies
  if (mode === 'fly') { ctx.fillStyle = SUIT_HI; ctx.beginPath(); ctx.moveTo(-1.5, -6.4); ctx.lineTo(-2.6 - flap, -4.6); ctx.lineTo(-0.6, -6); ctx.fill(); }
  // arms
  const sh = [0.2, -10.4];
  let grip = null;
  if (mode === 'sit') {
    // leaning back on one hand, the other resting on a knee
    limb(ctx, SUIT, 1, [sh, [-1.2, -8.4], [-2.2, -6.4]]);
    ctx.fillStyle = '#c98f55'; ellipse(ctx, -2.3, -6.2, 0.55, 0.55); ctx.fill();
    limb(ctx, SUIT_HI, 1, [sh, [1.5, -8.6], [2.3, -6.8]]);
    ctx.fillStyle = '#c98f55'; ellipse(ctx, 2.4, -6.6, 0.55, 0.55); ctx.fill();
  } else if (mode === 'fly') {
    limb(ctx, SUIT_HI, 1, [sh, [0.6, -13.5], [0.8, -16.4]]); // fist first
    ctx.fillStyle = '#c98f55'; ellipse(ctx, 0.8, -16.8, 0.65, 0.65); ctx.fill();
    grip = [-0.8, -9.2];
    limb(ctx, SUIT, 1, [sh, [-0.8, -9.8], grip]);
  } else if (mode === 'cheer') {
    limb(ctx, SUIT_HI, 1, [sh, [1.2, -12.8], [1.4 + Math.sin(t * 10) * 0.4, -15]]);
    ctx.fillStyle = '#c98f55'; ellipse(ctx, 1.5 + Math.sin(t * 10) * 0.4, -15.3, 0.6, 0.6); ctx.fill();
    grip = [-1, -7.6];
    limb(ctx, SUIT, 1, [sh, [-0.6, -8.8], grip]);
  } else if (mode === 'putt' || mode === 'stand') {
    // both hands together on the grip in front
    grip = [1.4 + swing * 0.8, -6.8];
    limb(ctx, SUIT, 1, [sh, [1.6, -8.6], grip]);
    limb(ctx, SUIT_HI, 1, [sh, [1.1, -8.8], grip]);
  } else {
    grip = [0.6 - step, -6.6];
    limb(ctx, SUIT, 1, [sh, [0.4 - step * 0.6, -8.4], grip]);
  }
  if (grip) {
    ctx.save(); ctx.translate(...grip);
    const a = mode === 'fly' ? Math.PI - 0.15 : mode === 'putt' || mode === 'stand' ? 0.15 + swing * 0.5 : mode === 'cheer' ? -0.4 : 0.25;
    putter(ctx, a, mode === 'putt' || mode === 'stand' ? 6.4 : 7);
    ctx.fillStyle = '#c98f55'; ellipse(ctx, 0, 0, 0.55, 0.55); ctx.fill();
    ctx.restore();
  }
  // head
  ctx.save(); ctx.translate(0.6, -12.9);
  if (mode === 'putt' || mode === 'stand') ctx.rotate(0.35); // eye on the ball
  if (mode === 'sit') ctx.rotate(-0.12); // chin up
  dogHead(ctx, t, mode === 'cheer' ? 1 : 0);
  ctx.restore();
  ctx.restore();
}

/** One of the spectators: `look` picks their clothes, hair and hat. About 12 units tall. */
export function drawSpectator(ctx, { look = 0, walk = 0, moving = false, clap = 0, t = 0 } = {}) {
  const pick = (xs, k) => xs[Math.floor(look / k) % xs.length];
  const skin = pick(['#f1c9a5', '#d9a47a', '#a8714a', '#7a4b2e', '#f6d8c0'], 1);
  const top = pick(['#e76f51', '#2a9d8f', '#e9c46a', '#8ab17d', '#6a4c93', '#f4a261', '#3a86ff', '#f15bb5'], 5);
  const legs = pick(['#3d405b', '#6b705c', '#264653', '#7f5539', '#adb5bd'], 40);
  const hair = pick(['#2b2118', '#6f4e37', '#d4a373', '#c0c0c0', '#a63d1f'], 200);
  const hat = pick(['none', 'cap', 'flat', 'none', 'bobble', 'none'], 7);
  const skirt = look % 3 === 0;
  const step = moving ? Math.sin(walk) : 0;
  const bob = moving ? Math.abs(Math.sin(walk)) * 0.3 : 0;
  ctx.save(); ctx.translate(0, -bob);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  limb(ctx, legs, 1.1, [[0, -5.2], [-0.3 - step * 1.4, -2.6], [-0.4 - step * 1.6, 0]]);
  limb(ctx, legs, 1.1, [[0, -5.2], [0.4 + step * 1.4, -2.6], [0.5 + step * 1.6, 0]]);
  ctx.fillStyle = '#3b302a'; ellipse(ctx, -0.2 - step * 1.6, -0.25, 0.7, 0.3); ctx.fill(); ellipse(ctx, 0.8 + step * 1.6, -0.25, 0.7, 0.3); ctx.fill();
  ctx.fillStyle = top;
  ctx.beginPath(); ctx.moveTo(-1.2, -5); ctx.lineTo(-1.3, -9.2); ctx.quadraticCurveTo(0, -10, 1.3, -9.2); ctx.lineTo(1.2, -5); ctx.closePath(); ctx.fill();
  if (skirt) { ctx.fillStyle = legs; ctx.beginPath(); ctx.moveTo(-1.3, -5.4); ctx.lineTo(-1.9, -3); ctx.lineTo(1.9, -3); ctx.lineTo(1.3, -5.4); ctx.fill(); }
  // arms: swinging, folded, or clapping
  const sh = [0, -8.8];
  if (clap) {
    const k = Math.abs(Math.sin(t * 16 + look));
    const hx = 2 + k * 0.6;
    limb(ctx, top, 0.8, [sh, [1.4, -7.6], [hx, -8.6 - k * 0.3]]);
    limb(ctx, top, 0.8, [sh, [1.6, -7.2], [hx + 0.2 + k * 0.9, -8.5]]);
    ctx.fillStyle = skin; ellipse(ctx, hx, -8.7, 0.45, 0.45); ctx.fill(); ellipse(ctx, hx + 0.3 + k * 0.9, -8.6, 0.45, 0.45); ctx.fill();
  } else {
    limb(ctx, top, 0.8, [sh, [0.3 + step * 1.2, -6.8], [0.4 + step * 1.6, -5.2]]);
    ctx.fillStyle = skin; ellipse(ctx, 0.4 + step * 1.6, -5, 0.42, 0.42); ctx.fill();
  }
  // head
  ctx.fillStyle = skin; ellipse(ctx, 0.2, -11, 1.35, 1.45); ctx.fill();
  ctx.fillStyle = '#1b1715'; ellipse(ctx, 0.95, -11.2, 0.17, 0.17); ctx.fill();
  if (clap) { ctx.strokeStyle = '#1b1715'; ctx.lineWidth = 0.18; ctx.beginPath(); ctx.arc(0.9, -10.6, 0.4, 0.2, 2.4); ctx.stroke(); }
  ctx.fillStyle = hair;
  if (hat === 'none') { ctx.beginPath(); ctx.arc(0, -11.3, 1.45, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); ellipse(ctx, -0.9, -10.8, 0.6, 0.9); ctx.fill(); }
  else if (hat === 'cap') { ctx.fillStyle = top; ctx.beginPath(); ctx.arc(0.1, -11.6, 1.4, Math.PI, 0); ctx.fill(); ctx.fillRect(0.6, -11.8, 1.6, 0.35); }
  else if (hat === 'flat') { ctx.fillStyle = '#8a7f6c'; ctx.beginPath(); ctx.ellipse(0.3, -12.1, 1.7, 0.7, 0.05, Math.PI, 0); ctx.fill(); ctx.fillRect(0.6, -12.2, 1.5, 0.4); }
  else { ctx.fillStyle = '#d62828'; ctx.beginPath(); ctx.arc(0.1, -11.8, 1.4, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#ffffff'; ellipse(ctx, 0.1, -13.3, 0.5, 0.5); ctx.fill(); ctx.fillRect(-1.3, -11.9, 2.8, 0.4); }
  ctx.restore();
}

/** The flag in the hole: a pole `h` high (so it can rise out of the ground), flag fluttering. */
export function drawPin(ctx, { h = 14, t = 0 } = {}) {
  limb(ctx, '#f4f4f0', 0.35, [[0, 0], [0, -h]]);
  if (h < 3) return;
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.moveTo(0.1, -h);
  for (let i = 0; i <= 6; i++) ctx.lineTo(0.1 + i * 0.7, -h + Math.sin(t * 8 + i * 0.9) * 0.25 * (i / 6));
  ctx.lineTo(0.1 + 4.2, -h + 2.6 + Math.sin(t * 8 + 6) * 0.25);
  for (let i = 6; i >= 0; i--) ctx.lineTo(0.1 + i * 0.7, -h + 2.6 + Math.sin(t * 8 + i * 0.9) * 0.25 * (i / 6));
  ctx.closePath(); ctx.fill();
}

/** A golf ball, radius about 0.7, centred on (0, 0). */
export function drawGolfBall(ctx) {
  ctx.fillStyle = '#fbfbf8'; ellipse(ctx, 0, 0, 0.7, 0.7); ctx.fill();
  ctx.fillStyle = 'rgba(150,150,160,0.5)';
  for (const [x, y] of [[-0.2, -0.15], [0.25, 0.05], [-0.05, 0.3], [0.2, -0.35]]) { ellipse(ctx, x, y, 0.1, 0.1); ctx.fill(); }
}

/** One cornflake: a little curled golden chip, about 1 unit across. */
export function drawFlake(ctx, col = '#f2c14e') {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(-0.5, 0.1); ctx.quadraticCurveTo(-0.3, -0.5, 0.2, -0.4); ctx.quadraticCurveTo(0.6, -0.1, 0.4, 0.3); ctx.quadraticCurveTo(0, 0.5, -0.5, 0.1); ctx.fill();
}

/** A box of cornflakes with a golf ball on top (the tool's picture). About 6 wide, on (0, 0). */
export function drawCornflakeBox(ctx) {
  ctx.fillStyle = '#f2c14e'; ctx.strokeStyle = '#b5832a'; ctx.lineWidth = 0.25;
  ctx.beginPath(); ctx.rect(-2.2, -6, 4.4, 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#e63946'; ctx.fillRect(-2.2, -6, 4.4, 1.2);
  ctx.fillStyle = '#ffffff'; ellipse(ctx, 0, -2.8, 1.3, 1.1); ctx.fill();
  ctx.save(); ctx.translate(0, -2.8);
  for (const [x, y, r] of [[-0.5, -0.2, 0.4], [0.4, 0.1, -0.6], [0, 0.4, 1.4], [0.3, -0.4, 2.2]]) { ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(0.7, 0.7); drawFlake(ctx, '#e8a93a'); ctx.restore(); }
  ctx.restore();
  ctx.save(); ctx.translate(1.8, -6.6); ctx.scale(1.1, 1.1); drawGolfBall(ctx); ctx.restore();
}
