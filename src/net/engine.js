// The simulation as the Pilot Server runs it. scripts/package.js bundles this file (and the
// simulation it imports) into the package's sim.js, for goja, the JavaScript engine inside the Go server,
// which calls `PilotSim.*`. The server runs every online match with exactly the code the game
// plays back, so both agree to the last bit (see sync.js).

import { MODES, WIDTHS } from '../config.js';
import { createWorld, stepWorld, TICK } from '../sim/world.js';
import { VERSION } from '../version.js';
import { NET_PROTOCOL, ONLINE_TARGETS, ONLINE_TARGET, NAME_MAX, onlineConfig, cleanName, encodeInput, decodeInput, snapshot, hashWorld } from './sync.js';

globalThis.PilotSim = {
  version: VERSION,
  protocol: NET_PROTOCOL,
  tick: TICK,
  targets: ONLINE_TARGETS,
  defaultTarget: ONLINE_TARGET,
  nameMax: NAME_MAX,
  modes: MODES.map((m) => m.id),
  /** How wide a match's play area can be: the server picks one and sends it in its start message. */
  widths: WIDTHS,
  cleanName,
  /** An input as the stream carries it (any junk becomes a sensible input). */
  input: (a) => encodeInput(decodeInput(a)),
  /** A new match: the world, playing `mode` to `target`, `width` wide (none: 320). */
  create: (mode, target, seed, width) => createWorld(onlineConfig(mode, target, width), { players: 2, seed }),
  /** One tick, with each plane's input (as arrays). Returns the tick, negative once it's over. */
  step: (w, a, b) => { stepWorld(w, [decodeInput(a), decodeInput(b)], TICK); return w.over ? -w.tick : w.tick; },
  /** Where the match is: tick, over, winner, scores, target. */
  state: (w) => ({ tick: w.tick, over: w.over, winner: w.winner, scores: w.planes.map((p) => p.score), target: w.cfg.targetScore }),
  /** What each pilot did, for the match log (Infinity, which JSON can't hold, becomes null). */
  stats: (w) => JSON.parse(JSON.stringify(w.stats.map((s) => ({ ...s, cows: s.cows.length })), (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? null : v))),
  hash: hashWorld,
  snapshot,
};
