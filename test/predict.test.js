import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, stepWorld, TICK } from '../src/sim/world.js';
import { makePilot, think } from '../src/ai/pilot.js';
import { makeRng } from '../src/sim/rng.js';
import { makePlayback } from '../src/net/client.js';
import { onlineConfig, encodeInput, decodeInput, snapshot, restore, hashWorld } from '../src/net/sync.js';

// A server like the Pilot Server (inputs land on the tick they were meant for, or the next one),
// a line that takes `delay` frames each way, and a player whose game predicts: the shown world
// must come out the same as the server's, played on with what each pilot last did.
for (const [mode, delay, direct] of [['classic', 8, false], ['se', 14, false], ['club', 3, false], ['se', 8, true]]) {
  test(`prediction: ${mode}, ${delay} frames each way${direct ? ', their controls also straight to us' : ''}, ends up where the server is`, () => {
    const start = { mode, target: 10, seed: 77, me: 1, names: ['A', 'B'] };
    const cfg = onlineConfig(mode, 10);
    const server = createWorld(cfg, { players: 2, seed: 77 });
    const queue = [[], []], inputs = [encodeInput({}), encodeInput({})];
    const toServer = [], toPlayer = [];
    let frame = 0, early = null;
    const net = { rtt: 0, input: (i, k) => toServer.push({ at: frame + delay, s: 1, i, k }), desync() { throw new Error('drifted'); } };
    const pb = makePlayback(start, net);
    const rng = makeRng(5);
    const pilots = [makePilot(0, rng), makePilot(1, rng)];
    for (frame = 0; frame < 1500; frame++) {
      const live = frame < 1300; // then both let go, so the end can be checked
      // their pilot, at the server (sent only on change, landing at once)
      const theirs = live ? encodeInput(think(pilots[0], server)) : encodeInput({});
      // like a player who plays ahead of the server too (by the trip there and back), and
      // whose controls come straight to us at once as well
      const at = direct ? server.tick + 1 + 4 * delay + 4 : server.tick + 1;
      if (!queue[0].length || queue[0][queue[0].length - 1][1].some((v, j) => v !== theirs[j])) queue[0].push([at, theirs]);
      if (direct) pb.direct(at, theirs);
      while (toServer.length && toServer[0].at <= frame) { const m = toServer.shift(); early = m.k - (server.tick + 1); queue[1].push([Math.max(m.k, server.tick + 1), m.i]); }
      // the server plays two ticks a frame (120 Hz at 60 frames a second)
      const changes = [];
      for (let n = 0; n < 2; n++) {
        const k = server.tick + 1;
        for (const s of [0, 1]) {
          let i = inputs[s];
          while (queue[s].length && queue[s][0][0] <= k) i = queue[s].shift()[1];
          if (i.some((v, j) => v !== inputs[s][j])) { inputs[s] = i; changes.push([k, s, i]); }
        }
        stepWorld(server, inputs.map(decodeInput), TICK);
      }
      const f = { k: server.tick, c: changes };
      if (server.tick % 120 === 0) f.h = [server.tick, hashWorld(server)];
      if (early != null) { f.e = [null, early]; early = null; }
      toPlayer.push({ at: frame + delay, f });
      while (toPlayer.length && toPlayer[0].at <= frame) pb.feed(toPlayer.shift().f);
      // our pilot, flying the predicted world
      const mine = live ? think(pilots[1], pb.world) : {};
      pb.step(1 / 60, mine, () => {});
      assert.ok(pb.lag >= 0 && pb.lag <= 240, `ahead ${pb.lag}`);
      if (server.over) break;
    }
    // the line empties, and we catch up with all the server said
    for (const m of toPlayer) pb.feed(m.f);
    pb.step(1 / 60, {}, () => {});
    assert.ok(pb.rollbacks > 0, 'the prediction was never put right');
    assert.equal(pb.drifts, 0);
    // straight from them, their plane is hardly ever put right
    if (direct) assert.ok(pb.fixes.max < 1, `put right by up to ${pb.fixes.max}`);
    // the server, played on to where we are with what each pilot last did, is what we show
    const w = pb.world, end = restore(snapshot(server), cfg);
    const last = [inputs[0], encodeInput({})];
    while (end.tick < w.tick) stepWorld(end, last.map(decodeInput), TICK);
    assert.equal(end.tick, w.tick);
    assert.equal(hashWorld(w), hashWorld(end));
  });
}
