// Geordie's nightclub, and Data's Left Ear (Mr. Dog Fan Club).
//
// Wherever Geordie Clubber stops to dance, a nightclub springs up round him: a crowd, two
// bouncers, a DJ at the decks and lasers (the renderer draws all that from `w.club`). Music
// notes float up out of it into the sky. A plane with Data's Left Ear strapped to its side
// (the toy picked in the toy box) catches any note it flies through, and they fill the ear:
// fill it right up and that's worth points.
//
// Part of the deterministic simulation: every random choice comes from the world's rng.

import { WORLD } from '../config.js';
import { CLUBBING } from './folk.js';
import * as M from './dmath.js';

const G = WORLD.groundY;
const wrapDx = (a, b) => {
  let d = b - a;
  if (d > WORLD.w / 2) d -= WORLD.w;
  if (d < -WORLD.w / 2) d += WORLD.w;
  return d;
};

/** Where on a plane the ear is strapped (just below the wings, behind the pilot). */
export function earAt(p) {
  const c = M.cos(p.a), s = -M.sin(p.a), f = p.spawn ? p.spawn.facing : 1;
  // where render/club.js draws it, in the plane's own frame
  const bx = -3.2, by = 0.9 * (f < 0 ? -1 : 1);
  return { x: p.x + bx * c - by * s, y: p.y + bx * s + by * c };
}

/**
 * The nightclub, the notes and the ear. `score(w, id, pts)` scores through the world's rules.
 */
export function stepClub(w, dt, { score }) {
  const { cfg, rng } = w;
  w.notes ||= [];
  // the club is up while Geordie is dancing (or drinking, or angry) at it
  const g = w.animals.find((a) => a.kind === 'geordie' && CLUBBING.has(a.state));
  if (g) {
    if (!w.club || w.club.gone) { w.club = { x: g.x, k: 0, t: 0, noteT: 0.6, gone: false }; w.events.push({ type: 'clubOpen', x: g.x }); }
    w.club.on = true;
  } else if (w.club) w.club.on = false;
  const c = w.club;
  if (c) {
    c.t += dt;
    c.k = Math.max(0, Math.min(1, c.k + (c.on ? dt / 1.2 : -dt / 0.9)));
    if (!c.on && c.k <= 0) { w.club = null; w.events.push({ type: 'clubClose', x: c.x }); }
    else if (c.k > 0.6) {
      // music floating up out of it
      c.noteT -= dt;
      if (c.noteT <= 0) {
        c.noteT = rng.range(cfg.clubNotes[0], cfg.clubNotes[1]);
        w.notes.push({ x: c.x + rng.range(-16, 16), y: G - 14, vy: -cfg.noteRise * rng.range(0.8, 1.2), sway: rng() * 6, kind: Math.floor(rng() * 3), life: cfg.noteLife });
      }
    }
  }
  if (!w.notes.length) return;
  const ears = w.planes.filter((p) => p.tool === 'ear' && cfg.tools.includes('ear') && (p.state === 'air' || p.state === 'ground'));
  for (const n of w.notes) {
    n.life -= dt; n.sway += dt * 2.4;
    n.y += n.vy * dt;
    n.x += (M.cos(n.sway) * 7 + w.weather.wind * 0.35) * dt;
    if (cfg.wrap) n.x = ((n.x % WORLD.w) + WORLD.w) % WORLD.w;
    for (const p of ears) {
      const e = earAt(p);
      if (M.hypot(wrapDx(e.x, n.x), n.y - e.y) > cfg.earReach) continue;
      n.gone = true;
      p.ear = (p.ear || 0) + 1;
      w.events.push({ type: 'earNote', id: p.id, x: n.x, y: n.y, n: p.ear, of: cfg.earNotes, kind: n.kind });
      if (p.ear >= cfg.earNotes) {
        p.ear = 0;
        w.events.push({ type: 'earFull', id: p.id, x: p.x, y: p.y, points: cfg.earPoints });
        score(w, p.id, cfg.earPoints);
      }
      break;
    }
  }
  w.notes = w.notes.filter((n) => !n.gone && n.life > 0 && n.y > -20);
}
