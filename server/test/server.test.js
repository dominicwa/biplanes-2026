import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../index.js';
import { VERSION } from '../../src/version.js';
import { NET_PROTOCOL } from '../../src/net/sync.js';

test('the server package has the game version', () => {
  assert.equal(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version, VERSION);
});

test('over real sockets: a private match, the scoreboard over HTTP, and the game served with its server', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bp-'));
  writeFileSync(join(dir, 'index.html'), '<html><head><title>x</title></head><body></body></html>');
  const server = await startServer({ port: 0, dbPath: join(dir, 'db', 'test.db'), staticDir: dir, log: () => {} });
  const base = `127.0.0.1:${server.port}`;
  try {
    const open = async (name) => {
      const ws = new WebSocket(`ws://${base}/ws`);
      const got = [];
      const waiters = [];
      ws.onmessage = (e) => { const m = JSON.parse(e.data); got.push(m); for (const w of [...waiters]) if (w.t === m.t) { waiters.splice(waiters.indexOf(w), 1); w.ok(m); } };
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      const say = (m) => ws.send(JSON.stringify(m));
      const wait = (t) => got.find((m) => m.t === t) ? Promise.resolve(got.find((m) => m.t === t)) : new Promise((ok) => waiters.push({ t, ok }));
      say({ t: 'hello', v: VERSION, p: NET_PROTOCOL, token: name.padEnd(24, '-'), name });
      await wait('welcome');
      return { ws, say, wait, got };
    };
    const a = await open('Ace'), b = await open('Biggles');
    a.say({ t: 'host', mode: 'classic', target: 5 });
    const { code } = await a.wait('wait');
    b.say({ t: 'join', code });
    const [sa, sb] = await Promise.all([a.wait('start'), b.wait('start')]);
    assert.equal(sa.seed, sb.seed);
    await a.wait('f');
    a.ws.close();
    const over = await b.wait('over');
    assert.equal(over.ending, 'left');
    assert.equal(over.winner, 1);
    const board = await (await fetch(`http://${base}/api/scoreboard?mode=classic`)).json();
    assert.equal(board.top[0].name, 'Biggles');
    assert.equal((await fetch(`http://${base}/api/scoreboard?mode=nope`)).status, 400);
    const status = await (await fetch(`http://${base}/api/status`)).json();
    assert.equal(status.version, VERSION);
    const page = await (await fetch(`http://${base}/`)).text();
    assert.match(page, /<meta name="biplanes-server" content="">/);
    b.ws.close();
  } finally {
    await server.close();
  }
});
