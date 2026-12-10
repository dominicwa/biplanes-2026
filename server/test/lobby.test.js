import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLobby, HASH_EVERY } from '../lobby.js';
import { openDb } from '../db.js';
import { createWorld, stepWorld, TICK } from '../../src/sim/world.js';
import { makePilot, think } from '../../src/ai/pilot.js';
import { makeRng } from '../../src/sim/rng.js';
import { VERSION } from '../../src/version.js';
import { NET_PROTOCOL, onlineConfig, decodeInput, encodeInput, hashWorld, restore } from '../../src/net/sync.js';

/** A pretend player: what the server sends it, and its own copy of the match, played back. */
function player(lobby, name, token = name.padEnd(20, '.')) {
  const me = { got: [], world: null, inputs: null, hashes: 0, drift: 0 };
  const conn = { send: (s) => { const m = JSON.parse(s); me.got.push(m); me.on(m); }, close: () => { me.closed = true; } };
  me.on = (m) => {
    if (m.t === 'start') { me.start = m; me.world = createWorld(onlineConfig(m.mode, m.target), { players: 2, seed: m.seed }); me.inputs = [encodeInput({}), encodeInput({})]; }
    if (m.t === 'snap') { me.world = restore(m.s, onlineConfig(me.start.mode, me.start.target)); me.inputs = m.in; }
    if (m.t === 'f' && me.world) {
      // play the stream back to the server's tick, as the game does
      const changes = [...m.c];
      while (me.world.tick < m.k) {
        const k = me.world.tick + 1;
        while (changes.length && changes[0][0] === k) { const [, s, i] = changes.shift(); me.inputs[s] = i; }
        stepWorld(me.world, me.inputs.map(decodeInput), TICK);
        if (m.h && m.h[0] === me.world.tick) { me.hashes++; if (hashWorld(me.world) !== m.h[1]) me.drift++; }
      }
    }
  };
  me.link = lobby.connect(conn);
  me.say = (msg) => me.link.message(JSON.stringify(msg));
  me.last = (t) => me.got.filter((m) => m.t === t).at(-1);
  me.say({ t: 'hello', v: VERSION, p: NET_PROTOCOL, token, name });
  return me;
}

function setup() {
  let clock = 0;
  const db = openDb(':memory:');
  const lobby = makeLobby({ db, now: () => clock });
  return { db, lobby, advance(ms) { clock += ms; lobby.pump(); } };
}

test('two pilots in the Quick Match queue for the same mode get a match; other modes wait', () => {
  const { lobby } = setup();
  const a = player(lobby, 'Ace'), b = player(lobby, 'Biggles'), c = player(lobby, 'Cobber');
  assert.equal(a.last('welcome').name, 'Ace');
  a.say({ t: 'quick', mode: 'club' });
  c.say({ t: 'quick', mode: 'classic' });
  assert.equal(a.last('wait').kind, 'quick');
  b.say({ t: 'quick', mode: 'club' });
  assert.deepEqual([a.start.me, b.start.me], [0, 1]);
  assert.deepEqual(b.start.names, ['Ace', 'Biggles']);
  assert.equal(a.start.seed, b.start.seed);
  assert.equal(c.start, undefined);
  assert.equal(lobby.stats.playing, 1);
});

test('a private match: the host gets a code, a friend joins with it, a wrong code fails', () => {
  const { lobby } = setup();
  const a = player(lobby, 'Ace'), b = player(lobby, 'Biggles');
  a.say({ t: 'host', mode: 'se', target: 5 });
  const code = a.last('wait').code;
  assert.match(code, /^[A-Z]{4}$/);
  b.say({ t: 'join', code: 'ZZZZ' === code ? 'YYYY' : 'ZZZZ' });
  assert.equal(b.last('error').code, 'nocode');
  b.say({ t: 'join', code: code.toLowerCase() });
  assert.equal(b.start.mode, 'se');
  assert.equal(b.start.target, 5);
});

test('the wrong version is turned away', () => {
  const { lobby } = setup();
  const got = [];
  const link = lobby.connect({ send: (s) => got.push(JSON.parse(s)), close: () => {} });
  link.message(JSON.stringify({ t: 'hello', v: '0.0.1', p: NET_PROTOCOL, token: 'x'.repeat(20), name: 'Old' }));
  assert.equal(got[0].code, 'version');
  assert.equal(got[0].server, VERSION);
});

test('a whole match: both players play back exactly the server game, and the result is on the scoreboard', () => {
  const { lobby, db, advance } = setup();
  const a = player(lobby, 'Ace'), b = player(lobby, 'Biggles');
  a.say({ t: 'host', mode: 'club', target: 5 });
  b.say({ t: 'join', code: a.last('wait').code });
  // the computer flies for both of them, through the network
  const rng = makeRng(5);
  const pilots = [makePilot(0, rng), makePilot(1, rng)];
  for (let i = 0; i < 20 * 60 * 60 && !a.last('over'); i++) {
    for (const [s, p] of [[0, a], [1, b]]) p.say({ t: 'in', i: encodeInput(think(pilots[s], p.world)) });
    advance(1000 / 60);
  }
  const over = a.last('over');
  assert.ok(over, 'the match ended');
  assert.equal(over.ending, 'score');
  assert.equal(Math.max(...over.scores), 5);
  for (const p of [a, b]) {
    assert.ok(p.hashes > 10, 'hashes were checked');
    assert.equal(p.drift, 0);
    assert.equal(p.world.tick, over.k);
    assert.ok(p.world.over);
    assert.deepEqual(p.world.planes.map((q) => q.score), over.scores);
  }
  assert.ok(a.world.tick >= HASH_EVERY);
  const board = db.scoreboard('club');
  assert.equal(board.top.length, 2);
  assert.equal(board.top[0].name, over.winner === 0 ? 'Ace' : 'Biggles');
  assert.equal(board.top[0].won, 1);
  assert.equal(board.recent[0].score1, over.scores[0]);
  assert.deepEqual(db.scoreboard('se').top, []);
  // a rematch, when both ask
  a.say({ t: 'again' });
  assert.equal(b.last('again').t, 'again');
  const before = a.got.filter((m) => m.t === 'start').length;
  b.say({ t: 'again' });
  assert.equal(a.got.filter((m) => m.t === 'start').length, before + 1);
});

test('leaving mid-match is a forfeit; a player who drifted gets the server world', () => {
  const { lobby, db, advance } = setup();
  const a = player(lobby, 'Ace'), b = player(lobby, 'Biggles');
  a.say({ t: 'quick', mode: 'se' }); b.say({ t: 'quick', mode: 'se' });
  for (let i = 0; i < 120; i++) { a.say({ t: 'in', i: [1, 1, i % 50 === 0 ? 1 : 0, 0, 0] }); advance(1000 / 60); }
  // knock b's world off course; its next hash check fails, and it asks for the server's
  b.world.planes[0].x += 0.001;
  for (let i = 0; i < 70; i++) advance(1000 / 60);
  assert.ok(b.drift >= 1);
  b.say({ t: 'desync' });
  assert.ok(b.last('snap'));
  const drift = b.drift;
  for (let i = 0; i < 130; i++) advance(1000 / 60);
  assert.equal(b.drift, drift, 'back in step');
  assert.equal(a.drift, 0);
  b.link.close();
  assert.equal(a.last('gone').t, 'gone');
  assert.equal(a.last('over').ending, 'left');
  assert.equal(a.last('over').winner, 0);
  assert.equal(db.scoreboard().recent[0].ending, 'left');
  assert.equal(lobby.stats.playing, 0);
});

test('the scoreboard counts by name, whatever the case, as last spelt', () => {
  const db = openDb(':memory:');
  const m = (a, b, winner, at) => db.pilot('a' + a, a) || db.pilot('b' + b, b) || db.record({ mode: 'classic', target: 5, startedAt: at - 1000, pilots: [{ id: 'a' + a, name: a }, { id: 'b' + b, name: b }], scores: [winner === 0 ? 5 : 2, winner === 1 ? 5 : 2], winner, ending: 'score' }, at);
  m('ace', 'Biggles', 0, 1000);
  m('Biggles', 'ACE', 1, 2000);
  m('Ace', 'Cobber', 1, 3000);
  const { top } = db.scoreboard('classic');
  assert.deepEqual(top.map((r) => [r.name, r.won, r.lost, r.played]), [['Ace', 2, 1, 3], ['Cobber', 1, 0, 1], ['Biggles', 0, 2, 2]]);
});
