// Vector art for Animal Mayhem (and the toys): chickens, chicks, the cow, the eagle, the
// singer and the hook. All in world units, facing +x, standing on y = 0 unless noted.
// `soot` draws a creature burnt black.

const TAU = Math.PI * 2;
const SOOT = { a: '#1b1715', b: '#2a2420', c: '#121010', d: '#3a322c' };

function ellipse(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); }
/** A palette scalded red (but for the parts in `keep`), or as it was. */
function reddened(red, pal, keep = []) {
  if (!red) return pal;
  const out = {};
  for (const k in pal) out[k] = keep.includes(k) ? pal[k] : scaldColour(pal[k]);
  return out;
}

function line(ctx, pts) { ctx.beginPath(); ctx.moveTo(...pts[0]); for (const p of pts.slice(1)) ctx.lineTo(...p); }

/** A plump barn hen. mode: 'walk' | 'peck' | 'panic' | 'idle'. */
export function drawChicken(ctx, { phase = 0, mode = 'walk', soot = false, red = false } = {}) {
  const c = soot ? { body: SOOT.a, wing: SOOT.b, comb: SOOT.c, beak: SOOT.d, leg: SOOT.c, tail: SOOT.b } :
    reddened(red, { body: '#c0703a', wing: '#9c5228', comb: '#d7261e', beak: '#f2b232', leg: '#e2a13a', tail: '#5b3a1e' });
  const waddle = mode === 'walk' || mode === 'panic' ? Math.sin(phase) : 0;
  const peck = mode === 'peck' ? Math.max(0, Math.sin(phase)) : 0;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // legs
  ctx.strokeStyle = c.leg; ctx.lineWidth = 0.4;
  line(ctx, [[-0.4, -1.6], [-0.4 + waddle * 0.5, 0]]); ctx.stroke();
  line(ctx, [[0.5, -1.6], [0.5 - waddle * 0.5, 0]]); ctx.stroke();
  ctx.save();
  ctx.translate(0, -2.6 + Math.abs(waddle) * 0.25);
  ctx.rotate(peck * 0.6 + (mode === 'panic' ? -0.15 : 0));
  // tail
  ctx.fillStyle = c.tail;
  line(ctx, [[-1.6, -0.4], [-3, -2.4], [-2.2, -0.2]]); ctx.closePath(); ctx.fill();
  // body
  ctx.fillStyle = c.body; ellipse(ctx, 0, 0, 2.3, 1.6); ctx.fill();
  // wing: tucked, or flapping madly in a panic
  ctx.fillStyle = c.wing;
  if (mode === 'panic') {
    const f = Math.sin(phase * 3);
    ctx.save(); ctx.translate(-0.2, -0.5); ctx.rotate(-0.6 - f * 0.9);
    ellipse(ctx, -1.2, 0, 1.8, 0.7); ctx.fill(); ctx.restore();
  } else { ellipse(ctx, -0.3, 0.1, 1.4, 0.9, 0.2); ctx.fill(); }
  // head, cocked about
  const cock = mode === 'idle' || mode === 'walk' ? Math.sin(phase * 0.5) * 0.25 : 0;
  ctx.save(); ctx.translate(1.7, -1.4); ctx.rotate(cock);
  ctx.fillStyle = c.body; ellipse(ctx, 0, 0, 0.95, 0.9); ctx.fill();
  ctx.fillStyle = c.comb;
  ellipse(ctx, -0.1, -0.95, 0.55, 0.35); ctx.fill();
  ellipse(ctx, 0.7, 0.75, 0.25, 0.4); ctx.fill(); // wattle
  ctx.fillStyle = c.beak;
  line(ctx, [[0.8, -0.25], [1.7, mode === 'panic' ? -0.5 : 0.05], [0.8, 0.25]]); ctx.closePath(); ctx.fill();
  if (mode === 'panic') { line(ctx, [[0.8, 0.15], [1.6, 0.55], [0.8, 0.35]]); ctx.closePath(); ctx.fill(); }
  if (!soot) { ctx.fillStyle = '#1b1715'; ellipse(ctx, 0.35, -0.2, 0.2, 0.2); ctx.fill(); }
  ctx.restore();
  ctx.restore();
}

/** A very small, very cute yellow chick. */
export function drawChick(ctx, { phase = 0, soot = false, red = false } = {}) {
  const c = reddened(red, { leg: '#e88a1a', body: '#ffd93b', beak: '#f08a1c', wing: '#f6c624' });
  const hop = Math.abs(Math.sin(phase)) * 0.2;
  ctx.strokeStyle = soot ? SOOT.c : c.leg; ctx.lineWidth = 0.22; ctx.lineCap = 'round';
  line(ctx, [[-0.25, -0.5], [-0.25, 0]]); ctx.stroke();
  line(ctx, [[0.25, -0.5], [0.25, 0]]); ctx.stroke();
  ctx.fillStyle = soot ? SOOT.a : c.body;
  ellipse(ctx, 0, -1.1 - hop, 0.95, 0.75); ctx.fill();
  ellipse(ctx, 0.75, -1.75 - hop, 0.6, 0.58); ctx.fill();
  ctx.fillStyle = soot ? SOOT.d : c.beak;
  line(ctx, [[1.25, -1.85 - hop], [1.75, -1.7 - hop], [1.25, -1.55 - hop]]); ctx.closePath(); ctx.fill();
  if (!soot) { ctx.fillStyle = '#1b1715'; ellipse(ctx, 0.95, -1.9 - hop, 0.13, 0.13); ctx.fill(); }
  ctx.fillStyle = soot ? SOOT.b : c.wing;
  ellipse(ctx, -0.2, -1.05 - hop, 0.5, 0.32, 0.3); ctx.fill();
}

/**
 * A big fat cow, udders dragging along the ground. mode: 'walk' | 'eat' | 'chew'
 * ('chew' turns her head to look straight out at you, chewing, entirely unimpressed).
 */
export function drawCow(ctx, { phase = 0, mode = 'walk', soot = false, wide = false, red = false, udder = 1 } = {}) {
  const c = soot ? { hide: SOOT.a, patch: SOOT.c, pink: SOOT.d, hoof: SOOT.c, horn: SOOT.b, eye: SOOT.c } :
    reddened(red, { hide: '#f4f1ea', patch: '#26221f', pink: '#eda3a8', hoof: '#3b302a', horn: '#e7dcc0', eye: '#1b1715' }, ['eye', 'hoof']);
  const swing = mode === 'walk' ? Math.sin(phase * 0.8) * 0.35 : 0;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // legs
  const leg = (x, a, col) => {
    ctx.strokeStyle = col; ctx.lineWidth = 1.5;
    line(ctx, [[x, -6], [x + Math.sin(a) * 6, -6 + Math.cos(a) * 5.6]]); ctx.stroke();
    ctx.strokeStyle = c.hoof; ctx.lineWidth = 1.5;
    line(ctx, [[x + Math.sin(a) * 6, -0.9 + Math.cos(a) * 0.1], [x + Math.sin(a) * 6, -0.1]]); ctx.stroke();
  };
  leg(-5.6, -swing, '#d9d3c6'); leg(5, swing, '#d9d3c6');
  // big belly and back
  ctx.fillStyle = c.hide; ctx.strokeStyle = soot ? SOOT.c : '#b9b2a4'; ctx.lineWidth = 0.35;
  ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-8, -13, 16, 8.6, 4) : ctx.rect(-8, -13, 16, 8.6); ctx.fill(); ctx.stroke();
  ellipse(ctx, 0, -6.2, 7.6, 2.6); ctx.fill();
  // patches
  ctx.fillStyle = c.patch;
  ellipse(ctx, -3.5, -10.6, 2.6, 1.8, 0.3); ctx.fill();
  ellipse(ctx, 2.8, -8, 2.2, 1.6, -0.4); ctx.fill();
  ellipse(ctx, -6.4, -7.2, 1.1, 1.4); ctx.fill();
  // udders, dragging on the grass
  ctx.fillStyle = c.pink;
  ctx.save(); ctx.translate(0.6, -0.4); ctx.scale(udder, udder); ctx.translate(-0.6, 0.4); // `udder` makes them bigger (art for the arcade)
  ellipse(ctx, 0.6, -2.6, 2.6, 2.4); ctx.fill();
  for (const x of [-0.9, 0.4, 1.7]) { ellipse(ctx, x, -0.35, 0.45, 0.6); ctx.fill(); }
  ctx.restore();
  // tail
  ctx.strokeStyle = c.hide; ctx.lineWidth = 0.6;
  line(ctx, [[-7.8, -12], [-9.2 + Math.sin(phase * 0.7) * 0.6, -7.5]]); ctx.stroke();
  ctx.fillStyle = c.patch; ellipse(ctx, -9.2 + Math.sin(phase * 0.7) * 0.6, -7.2, 0.5, 0.8); ctx.fill();
  // near legs
  leg(-4.2, swing, c.hide); leg(6.4, -swing, c.hide);

  // head
  if (mode === 'chew' || mode === 'wide') {
    // turned to face you: wide pink muzzle, half-shut eyes, jaw going round and round
    const chew = mode === 'wide' ? 0 : Math.sin(phase * 2) * 0.35;
    ctx.save(); ctx.translate(8.6, -12);
    ctx.fillStyle = c.horn;
    line(ctx, [[-2.4, -3.2], [-3.4, -4.6], [-1.8, -3.6]]); ctx.fill();
    line(ctx, [[2.4, -3.2], [3.4, -4.6], [1.8, -3.6]]); ctx.fill();
    ctx.fillStyle = c.hide;
    ellipse(ctx, -3.2, -2.2, 1.6, 0.7, -0.4); ctx.fill(); ellipse(ctx, 3.2, -2.2, 1.6, 0.7, 0.4); ctx.fill();
    ellipse(ctx, 0, -0.8, 2.7, 3.2); ctx.fill();
    ctx.fillStyle = c.patch; ellipse(ctx, -1.6, -3.1, 1, 0.8); ctx.fill();
    ctx.fillStyle = c.pink; ellipse(ctx, chew, 2.2, 2.6, 1.6); ctx.fill();
    ctx.fillStyle = c.eye;
    ellipse(ctx, -0.8 + chew * 0.6, 2.1, 0.3, 0.35); ctx.fill(); ellipse(ctx, 0.8 + chew * 0.6, 2.1, 0.3, 0.35); ctx.fill();
    if (!soot && mode === 'wide') {
      // eyes like saucers, mouth hanging open
      for (const x of [-1.25, 1.25]) {
        ctx.fillStyle = '#fff'; ellipse(ctx, x, -1.3, 1.25, 1.35); ctx.fill();
        ctx.strokeStyle = '#3b302a'; ctx.lineWidth = 0.15; ctx.stroke();
        ctx.fillStyle = '#1b1715'; ellipse(ctx, x, -1.2, 0.28, 0.28); ctx.fill();
      }
      ctx.fillStyle = '#5a1f28'; ellipse(ctx, 0, 3.1, 0.8, 0.6); ctx.fill();
    } else if (!soot) {
      // the "meh": eyes half-closed under heavy flat lids
      for (const x of [-1.15, 1.15]) {
        ctx.fillStyle = '#fff'; ellipse(ctx, x, -1, 0.75, 0.62); ctx.fill();
        ctx.fillStyle = '#1b1715'; ellipse(ctx, x, -0.78, 0.36, 0.36); ctx.fill();
        ctx.fillStyle = c.hide; ctx.fillRect(x - 0.85, -1.7, 1.7, 0.78);
        ctx.strokeStyle = '#3b302a'; ctx.lineWidth = 0.22; line(ctx, [[x - 0.8, -0.92], [x + 0.8, -0.92]]); ctx.stroke();
      }
      ctx.strokeStyle = '#8a4b52'; ctx.lineWidth = 0.25;
      line(ctx, [[-1 + chew, 3.2], [1 + chew, 3.2]]); ctx.stroke();
    }
    ctx.restore();
  } else {
    const down = mode === 'eat' ? 1 : 0;
    ctx.save(); ctx.translate(7.4, -11.5 + down * 2); ctx.rotate(down * 1.05 + swing * 0.1);
    ctx.fillStyle = c.hide;
    ctx.beginPath(); ctx.moveTo(-1.6, -1.8); ctx.lineTo(3.4, -1.2); ctx.quadraticCurveTo(5.2, 0.2, 4.3, 1.8); ctx.lineTo(0, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = c.pink; ellipse(ctx, 4.2, 0.9, 1.3, 1.1); ctx.fill();
    ctx.fillStyle = c.horn; line(ctx, [[0.2, -1.6], [-0.4, -3.4], [0.9, -1.7]]); ctx.fill();
    ctx.fillStyle = c.hide; ellipse(ctx, -0.6, -0.6, 1.4, 0.6, 0.5); ctx.fill();
    if (wide && !soot) { ctx.fillStyle = '#fff'; ellipse(ctx, 1.6, -0.6, 0.9, 0.9); ctx.fill(); ctx.fillStyle = c.eye; ellipse(ctx, 1.9, -0.6, 0.22, 0.22); ctx.fill(); }
    else { ctx.fillStyle = c.eye; ellipse(ctx, 1.6, -0.5, 0.3, 0.3); ctx.fill(); }
    ctx.restore();
  }
}

/**
 * The mighty eagle, centred on its body, facing +x. `flap` is the wing angle from
 * -1 (down) to 1 (up); 0.15 is a glide. `look` turns its head (-1 looks right back over
 * its shoulder) and `beak` opens it for a squawk.
 */
// `sit` is how far it is tipped up (radians, nose up): the legs slide down the body to the tail
// end and hang towards the ground.
export function drawEagle(ctx, { flap = 0.15, soot = false, glow = 0, look = 0, beak = 0, sit = 0 } = {}) {
  const c = soot ? { body: SOOT.a, wing: SOOT.b, tip: SOOT.c, head: SOOT.d, beak: SOOT.c } :
    { body: '#5b3a1e', wing: '#6e4724', tip: '#3a2412', head: '#f5f1e6', beak: '#f2b232' };
  if (glow > 0) {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 30);
    g.addColorStop(0, `rgba(255,236,140,${0.7 * glow})`); g.addColorStop(1, 'rgba(255,236,140,0)');
    ctx.fillStyle = g; ellipse(ctx, 0, 0, 30, 30); ctx.fill();
  }
  const wing = (shade, back) => {
    ctx.save();
    ctx.translate(back ? 1.5 : -0.5, -1);
    ctx.scale(1, flap * (back ? 0.85 : 1) || 0.05);
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.moveTo(-3.5, 0); ctx.lineTo(3.5, 0);
    ctx.quadraticCurveTo(7.5, -9, 4.5, -19);
    // fingered primaries fanning back from the tip
    for (let i = 0; i < 5; i++) {
      const a = -1.25 - i * 0.16, r = 6.5 - i * 0.4;
      const bx = 4.2 - i * 2.4, by = -18.5 + i * 1.3;
      ctx.lineTo(bx + Math.cos(a) * r * 0.25, by + Math.sin(a) * r * 0.5);
      ctx.lineTo(bx - 1.6, by + 1.2);
    }
    ctx.quadraticCurveTo(-9, -7, -3.5, 0);
    ctx.fill();
    // covert feathers: a paler band along the leading edge
    ctx.fillStyle = soot ? SOOT.d : 'rgba(255,240,210,0.13)';
    ctx.beginPath(); ctx.moveTo(3.5, 0); ctx.quadraticCurveTo(7.5, -9, 4.5, -19); ctx.quadraticCurveTo(4, -9, 0, -1); ctx.fill();
    ctx.restore();
  };
  wing(c.tip, true);
  // tail
  ctx.fillStyle = soot ? SOOT.b : '#f5f1e6';
  ctx.beginPath(); ctx.moveTo(-6, -0.6); ctx.lineTo(-11.5, -2); ctx.lineTo(-11.5, 1.8); ctx.lineTo(-6, 1); ctx.fill();
  // body
  ctx.fillStyle = c.body; ellipse(ctx, -1, 0, 6.5, 2.6, -0.05); ctx.fill();
  // talons: tucked under in flight; sitting up, they hang down from the lower body
  const k = Math.max(0, Math.min(1, sit / 1.05));
  ctx.save();
  ctx.translate(-3.6 * k, 2.2 - 0.2 * k); ctx.rotate(sit);
  if (k > 0) { ctx.fillStyle = c.body; ellipse(ctx, 0, 0.5 * k, 1.3, 1.4 * k + 0.2); ctx.fill(); }
  ctx.strokeStyle = c.beak; ctx.lineWidth = 0.5;
  if (k > 0.3) { for (const dx of [-0.5, 0.6]) { line(ctx, [[dx, 1.2], [dx, 3.2], [dx + 1, 3.8]]); ctx.stroke(); line(ctx, [[dx, 3.2], [dx - 0.7, 3.8]]); ctx.stroke(); } }
  else { line(ctx, [[0, 0], [-1, 1.4], [0, 2]]); ctx.stroke(); }
  ctx.restore();
  // white head and hooked beak, turned to look about
  ctx.fillStyle = c.head; ellipse(ctx, 4.4, -0.8, 1.8, 1.8); ctx.fill();
  ctx.save();
  ctx.translate(4.4, -0.8);
  if (look < 0) { ctx.scale(-1, 1); ctx.rotate(-0.3 + look * 0.2); } else ctx.rotate(-look * 0.6);
  ctx.translate(-4.4, 0.8);
  ctx.fillStyle = c.head; ellipse(ctx, 6.2, -1.4, 2.6, 2.1); ctx.fill();
  ctx.fillStyle = c.beak;
  if (beak > 0) {
    // squawking: the lower beak drops open
    ctx.fillStyle = '#7a1f1f'; ctx.beginPath(); ctx.moveTo(7.9, -0.9); ctx.lineTo(10.2, -0.6 + beak * 1.4); ctx.lineTo(7.8, 0); ctx.fill();
    ctx.fillStyle = c.beak;
    ctx.beginPath(); ctx.moveTo(7.8, -0.4); ctx.lineTo(9.6, 0.4 + beak * 1.6); ctx.lineTo(7.8, 0.4); ctx.fill();
    ctx.save(); ctx.translate(7.9, -0.9); ctx.rotate(-beak * 0.35); ctx.translate(-7.9, 0.9);
  }
  ctx.beginPath(); ctx.moveTo(7.9, -1.9); ctx.quadraticCurveTo(10.6, -1.6, 9.7, 0.6); ctx.lineTo(8.8, -0.3); ctx.lineTo(7.8, -0.2); ctx.fill();
  if (beak > 0) ctx.restore();
  if (!soot) {
    ctx.fillStyle = '#1b1715'; ellipse(ctx, 7, -2, 0.42, 0.42); ctx.fill();
    // a fierce brow
    ctx.strokeStyle = '#6b5a3a'; ctx.lineWidth = 0.4; line(ctx, [[6, -2.9], [7.9, -2.3]]); ctx.stroke();
  }
  ctx.restore();
  wing(c.wing, false);
}

/**
 * The storm singer: an invented diva in a vast violet gown, a towering feather headdress
 * and a silver ruff, microphone in hand. mode: 'run' | 'sing' | 'down'. `t` drives the
 * dancing. Without `head`, she's lost it.
 */
export function drawSinger(ctx, { t = 0, mode = 'sing', head = true, fall = 0 } = {}) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.save();
  if (mode === 'down') { ctx.translate(-fall * 3, 0); ctx.rotate(-fall * Math.PI / 2); }
  const sway = mode === 'sing' ? Math.sin(t * 7) * 0.25 + Math.sin(t * 2.3) * 0.15 : mode === 'run' ? Math.sin(t * 14) * 0.08 : 0;
  const bob = mode === 'sing' ? Math.abs(Math.sin(t * 5)) * 0.8 : mode === 'run' ? Math.abs(Math.sin(t * 14)) * 0.6 : 0;
  ctx.translate(0, -bob);
  ctx.rotate(sway * 0.3);
  // gown: a great flaring bell of violet with a ragged, sequinned hem
  const flare = 1 + Math.sin(t * 9) * 0.08;
  ctx.fillStyle = '#5a2a86';
  ctx.beginPath(); ctx.moveTo(-1.4, -10);
  ctx.quadraticCurveTo(-5 * flare, -4, -6.5 * flare, 0);
  for (let i = 0; i <= 8; i++) ctx.lineTo(-6.5 * flare + i * 13 * flare / 8, i % 2 ? -0.8 : 0.2);
  ctx.quadraticCurveTo(5 * flare, -4, 1.4, -10); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(210,200,255,0.8)';
  for (let i = 0; i < 9; i++) { const x = Math.sin(i * 2.1 + t) * 4, y = -1 - (i % 4) * 2.1; ctx.fillRect(x, y, 0.35, 0.35); }
  // bodice and silver ruff
  ctx.fillStyle = '#3d1a63'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-1.5, -13.5, 3, 4.2, 1) : ctx.rect(-1.5, -13.5, 3, 4.2); ctx.fill();
  ctx.fillStyle = '#d9dce6';
  for (let i = -2; i <= 2; i++) { ellipse(ctx, i * 0.9, -13.6, 0.8, 0.6); ctx.fill(); }
  // arms: flung at the sky, waving wildly; one holds the microphone
  const armA = mode === 'sing' ? -2.2 + Math.sin(t * 6.3) * 0.9 : mode === 'run' ? -0.4 + Math.sin(t * 14) * 0.5 : 0.3;
  const armB = mode === 'sing' ? -1 + Math.sin(t * 4.1 + 1) * 1.2 : mode === 'run' ? 0.6 - Math.sin(t * 14) * 0.5 : 0.6;
  const arm = (sx, a, mic) => {
    const ex = sx + Math.sin(a) * 2.6, ey = -12.8 - Math.cos(a) * 2.6;
    const hx = ex + Math.sin(a * 1.3) * 2.4, hy = ey - Math.cos(a * 1.3) * 2.4;
    ctx.strokeStyle = '#5a2a86'; ctx.lineWidth = 1.1; line(ctx, [[sx, -12.8], [ex, ey]]); ctx.stroke();
    ctx.strokeStyle = '#e9c3a5'; ctx.lineWidth = 0.7; line(ctx, [[ex, ey], [hx, hy]]); ctx.stroke();
    // long floaty sleeve
    ctx.fillStyle = 'rgba(160,110,220,0.55)';
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.quadraticCurveTo(ex - 2, ey + 2.5, ex - 0.5, ey + 4 + Math.sin(t * 8) * 0.6); ctx.lineTo(ex + 0.6, ey + 0.4); ctx.fill();
    if (mic && mode !== 'down') {
      ctx.strokeStyle = '#333'; ctx.lineWidth = 0.45; line(ctx, [[hx, hy], [hx + 0.6, hy - 1.3]]); ctx.stroke();
      ctx.fillStyle = '#888'; ellipse(ctx, hx + 0.7, hy - 1.6, 0.55, 0.55); ctx.fill();
    }
  };
  arm(-1.2, armB, false);
  arm(1.2, -armA, true);
  if (head) drawSingerHead(ctx, 0, -16.2, t);
  ctx.restore();
}

/** Her head (it may come off). Centred on (x, y). */
export function drawSingerHead(ctx, x, y, t = 0, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  // towering headdress of teal and gold feathers
  for (let i = -3; i <= 3; i++) {
    ctx.save(); ctx.rotate(i * 0.22 + Math.sin(t * 5 + i) * 0.05);
    ctx.fillStyle = i % 2 ? '#2bb3a3' : '#e8b93a';
    ellipse(ctx, 0, -4.2, 0.7, 3); ctx.fill();
    ctx.restore();
  }
  // long dark hair
  ctx.fillStyle = '#2a1a14'; ellipse(ctx, -0.6, 0.6, 2, 2.6); ctx.fill();
  // face
  ctx.fillStyle = '#e9c3a5'; ellipse(ctx, 0.3, 0, 1.6, 1.9); ctx.fill();
  ctx.fillStyle = '#1b1715'; ellipse(ctx, 0.9, -0.4, 0.22, 0.28); ctx.fill();
  // mouth: wide open, singing
  ctx.fillStyle = '#7a1f2b'; ellipse(ctx, 1.1, 0.9, 0.45, 0.35 + Math.abs(Math.sin(t * 6)) * 0.3); ctx.fill();
  ctx.restore();
}

/** The hook: a heavy iron J, hanging from (0, 0). */
/** A sack of chicken feed, its base at the origin. Open, it's spilling. */
export function drawFeedBag(ctx, { open = false } = {}) {
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#d9c38f'; ctx.strokeStyle = '#8a7346'; ctx.lineWidth = 0.3;
  ctx.beginPath();
  ctx.moveTo(-2.2, 0); ctx.quadraticCurveTo(-2.8, -2.5, -1.8, -4.4);
  ctx.lineTo(-1.1, -5.2); ctx.lineTo(1.1, -5.2); ctx.lineTo(1.8, -4.4);
  ctx.quadraticCurveTo(2.8, -2.5, 2.2, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  // a tie round the neck, and a red hen on the front
  ctx.strokeStyle = '#a0522d'; ctx.lineWidth = 0.35; line(ctx, [[-1.5, -4.3], [1.5, -4.3]]); ctx.stroke();
  ctx.fillStyle = '#c0392b'; ellipse(ctx, 0, -2.1, 0.9, 0.7); ctx.fill(); ellipse(ctx, 0.75, -2.8, 0.4, 0.4); ctx.fill();
  if (open) {
    ctx.fillStyle = '#e8c35a';
    for (let i = 0; i < 6; i++) { ellipse(ctx, -0.6 + (i % 3) * 0.6, -5.4 - Math.floor(i / 3) * 0.5, 0.3, 0.25); ctx.fill(); }
  }
}

export function drawHook(ctx) {
  ctx.strokeStyle = '#4a4f57'; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -0.4); ctx.lineTo(0, 2.2); ctx.arc(-1.1, 2.2, 1.1, 0, Math.PI * 0.95); ctx.stroke();
  ctx.fillStyle = '#4a4f57'; ellipse(ctx, 0, -0.6, 0.55, 0.55); ctx.fill();
}

/** A china teacup on its saucer, about 6 units wide, sitting on (0, 0). `steam` from 0 to 1. */
export function drawTeacup(ctx, { steam = 0, t = 0, saucer = true } = {}) {
  ctx.lineJoin = 'round';
  // saucer
  ctx.fillStyle = '#f4f1ea'; ctx.strokeStyle = '#7d8fb3'; ctx.lineWidth = 0.25;
  if (saucer) { ellipse(ctx, 0, -0.35, 3.1, 0.55); ctx.fill(); ctx.stroke(); }
  // cup, with a blue band and a handle
  ctx.fillStyle = '#fbfaf6';
  ctx.beginPath(); ctx.moveTo(-1.9, -3); ctx.lineTo(1.9, -3); ctx.quadraticCurveTo(1.8, -0.6, 0, -0.55); ctx.quadraticCurveTo(-1.8, -0.6, -1.9, -3); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#3d5a99'; ctx.lineWidth = 0.3; line(ctx, [[-1.75, -2.4], [1.75, -2.4]]); ctx.stroke();
  ctx.strokeStyle = '#7d8fb3'; ctx.lineWidth = 0.35; ctx.beginPath(); ctx.arc(2.15, -2, 0.6, -Math.PI / 2, Math.PI / 2); ctx.stroke();
  // the tea
  ctx.fillStyle = '#8a5a2b'; ellipse(ctx, 0, -3, 1.85, 0.35); ctx.fill();
  if (steam > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${0.55 * steam})`; ctx.lineWidth = 0.3; ctx.lineCap = 'round';
    for (const dx of [-0.7, 0.6]) {
      ctx.beginPath(); ctx.moveTo(dx, -3.4);
      for (let i = 1; i <= 4; i++) ctx.lineTo(dx + Math.sin(t * 4 + i + dx * 3) * 0.4, -3.4 - i * 0.8);
      ctx.stroke();
    }
  }
}

/** A little British flag on a stick, about 6 units wide; `wave` ripples it. Hold point at (0, 0). */
export function drawUnionFlag(ctx, { wave = 0 } = {}) {
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 0.35; line(ctx, [[0, 0], [0, -9]]); ctx.stroke();
  const W = 6, H = 3.6, x0 = 0.2, y0 = -9;
  const yAt = (u) => Math.sin(u * 3 + wave) * 0.35 * u;
  // draw in strips so the flag ripples
  const N = 12;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x0 + u0 * W, y0 + yAt(u0)); ctx.lineTo(x0 + u1 * W + 0.02, y0 + yAt(u1));
    ctx.lineTo(x0 + u1 * W + 0.02, y0 + H + yAt(u1)); ctx.lineTo(x0 + u0 * W, y0 + H + yAt(u0)); ctx.closePath();
    ctx.clip();
    ctx.translate(0, yAt((u0 + u1) / 2));
    // blue field, white saltire, red saltire, white cross, red cross
    ctx.fillStyle = '#1f3a8a'; ctx.fillRect(x0, y0, W, H);
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 0.75; line(ctx, [[x0, y0], [x0 + W, y0 + H]]); ctx.stroke(); line(ctx, [[x0 + W, y0], [x0, y0 + H]]); ctx.stroke();
    ctx.strokeStyle = '#c8102e'; ctx.lineWidth = 0.3; line(ctx, [[x0, y0], [x0 + W, y0 + H]]); ctx.stroke(); line(ctx, [[x0 + W, y0], [x0, y0 + H]]); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2; line(ctx, [[x0 + W / 2, y0], [x0 + W / 2, y0 + H]]); ctx.stroke(); line(ctx, [[x0, y0 + H / 2], [x0 + W, y0 + H / 2]]); ctx.stroke();
    ctx.strokeStyle = '#c8102e'; ctx.lineWidth = 0.7; line(ctx, [[x0 + W / 2, y0], [x0 + W / 2, y0 + H]]); ctx.stroke(); line(ctx, [[x0, y0 + H / 2], [x0 + W, y0 + H / 2]]); ctx.stroke();
    ctx.restore();
  }
}

/** Skin scalded red: any colour, pushed towards a sore, sunburnt red (keeps it light or dark). */
export function scaldColour(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const l = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
  const mix = (a, t) => Math.round(a + (t - a) * 0.7);
  return `rgb(${mix(r, 150 + l * 105)},${mix(g, 30 + l * 70)},${mix(b, 30 + l * 50)})`;
}
