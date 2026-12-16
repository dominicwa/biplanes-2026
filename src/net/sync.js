// Online play, the part the game and the server share. Both run the same deterministic
// simulation from the same seed and the same stream of inputs (the server decides which input
// lands on which tick), so all that crosses the network is inputs. Now and then the server sends
// a hash of its world; if a player's world has drifted (a browser's Math.sin can differ in the
// last bit), the server sends its whole world and the player carries on from that.

import { modeById, WIDTHS } from '../config.js';
import { makeRng } from '../sim/rng.js';

/** The protocol version: the game and the server must agree on it (and on VERSION). */
export const NET_PROTOCOL = 4;
/** Game lengths an online match can have (no Endless online: a match has to end to score). */
export const ONLINE_TARGETS = [5, 10, 15];
export const ONLINE_TARGET = 10;
/** A pilot's name: letters, numbers, spaces and a little punctuation, up to this long. */
export const NAME_MAX = 16;

/** The config of an online match: the mode's preset, as it comes, to the agreed game length. */
export function onlineConfig(mode, target, width) {
  const cfg = modeById(mode).config();
  cfg.targetScore = ONLINE_TARGETS.includes(target) ? target : ONLINE_TARGET;
  // the server's width for its matches (WIDTHS); one that sends none plays the original 320
  cfg.width = Number.isInteger(width) && width >= WIDTHS.min && width <= WIDTHS.max ? width : WIDTHS.min;
  cfg.singer = true;
  return cfg;
}

export function cleanName(s) {
  const n = String(s ?? '').replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  return n || 'Pilot';
}

/** An input record as a short array: [turn, throttle, fire, alt, cycle], to two decimals. */
export function encodeInput(i) {
  const r = (v) => Math.round(Math.max(-1, Math.min(1, +v || 0)) * 100) / 100;
  return [r(i.turn), Math.max(0, r(i.throttle)), i.fire ? 1 : 0, i.alt ? 1 : 0, Math.sign(+i.cycle || 0)];
}
export function decodeInput(a) {
  if (!Array.isArray(a)) return { turn: 0, throttle: 0, fire: false, alt: false, cycle: 0 };
  return encodeInput({ turn: a[0], throttle: a[1], fire: a[2], alt: a[3], cycle: a[4] }).reduce((o, v, k) => {
    o[['turn', 'throttle', 'fire', 'alt', 'cycle'][k]] = k === 2 || k === 3 ? !!v : v;
    return o;
  }, {});
}

const SKIP = new Set(['cfg', 'rng', 'events', 'pokes']);

/**
 * The whole world as a string: everything but the config (both sides build it from the mode),
 * with the random generator's state, numbers JSON can't hold, and objects the world holds in two
 * places (a giraffe's neck remembers what it hit) kept as references.
 */
export function snapshot(w) {
  const seen = new Map();
  const enc = (v, path) => {
    if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : { $n: Object.is(v, -0) ? '-0' : String(v) };
    if (v === undefined) return { $u: 1 };
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return { $r: seen.get(v) };
    seen.set(v, path);
    if (Array.isArray(v)) return v.map((x, i) => enc(x, [...path, i]));
    const o = {};
    for (const k of Object.keys(v)) if (!(path.length === 0 && SKIP.has(k))) o[k] = enc(v[k], [...path, k]);
    return o;
  };
  const o = enc(w, []);
  o.$rng = w.rng.state();
  return JSON.stringify(o);
}

/** A world back from `snapshot()`, playing with `cfg`. */
export function restore(str, cfg) {
  const root = JSON.parse(str);
  const refs = [];
  const dec = (v, holder, key) => {
    if (v === null || typeof v !== 'object') return v;
    if ('$n' in v) return Number(v.$n);
    if ('$u' in v) return undefined;
    if ('$r' in v) { refs.push([holder, key, v.$r]); return null; }
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = dec(v[i], v, i); return v; }
    for (const k of Object.keys(v)) v[k] = dec(v[k], v, k);
    return v;
  };
  dec(root, null, null);
  for (const [holder, key, path] of refs) holder[key] = path.reduce((o, k) => o[k], root);
  const seed = root.$rng;
  delete root.$rng;
  return Object.assign(root, { cfg, rng: makeRng(seed), events: [], pokes: [] });
}

/** A 32-bit hash of the world (FNV-1a over its snapshot), to check two worlds agree. */
export function hashWorld(w) {
  const s = snapshot(w);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
