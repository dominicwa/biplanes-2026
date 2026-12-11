import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { build } from 'esbuild';
import { VERSION } from '../src/version.js';
import { NET_PROTOCOL } from '../src/net/sync.js';

// The package's sim.js, as scripts/package.js bundles it, runs on its own in a bare engine
// (no browser, no Node) and says what the Pilot Server needs.
test('the Pilot Server package: sim.js stands alone', async () => {
  const out = await build({ entryPoints: [new URL('../src/net/engine.js', import.meta.url).pathname], bundle: true, format: 'iife', target: 'es2015', write: false, logLevel: 'silent' });
  const ctx = vm.createContext({});
  vm.runInContext(out.outputFiles[0].text, ctx);
  const ps = ctx.PilotSim;
  assert.equal(ps.version, VERSION);
  assert.equal(ps.protocol, NET_PROTOCOL);
  for (const f of ['create', 'step', 'state', 'hash', 'snapshot', 'stats', 'input', 'cleanName']) assert.equal(typeof ps[f], 'function', f);
  const w = ps.create('classic', 10, 7);
  for (let i = 0; i < 240; i++) ps.step(w, [0, 1, 1, 0, 0], [0.5, 1, 0, 0, 0]);
  assert.equal(ps.state(w).tick, 240);
});
