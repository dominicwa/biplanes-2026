// Bundles the simulation for the Pilot Server (src/net/engine.js → one script for goja, the
// JavaScript engine inside the Go server), and copies the built game in for it to serve.
// Usage: node scripts/build-sim.js   (npm run build first, for the game)
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { existsSync, copyFileSync, mkdirSync, cpSync } from 'node:fs';

const root = fileURLToPath(new URL('..', import.meta.url));
await build({
  entryPoints: [root + 'src/net/engine.js'],
  bundle: true, format: 'iife', target: 'es2015', minify: false,
  outfile: root + 'pilot-server/internal/sim/sim.js',
  logLevel: 'warning',
});
console.log('pilot-server/internal/sim/sim.js');
// the game, for the server to serve (and to point at itself)
mkdirSync(root + 'pilot-server/web/game', { recursive: true });
if (existsSync(root + 'dist/index.html')) {
  copyFileSync(root + 'dist/index.html', root + 'pilot-server/web/game/index.html');
  if (existsSync(root + 'dist/icons')) cpSync(root + 'dist/icons', root + 'pilot-server/web/game/icons', { recursive: true });
  if (existsSync(root + 'dist/manifest.webmanifest')) copyFileSync(root + 'dist/manifest.webmanifest', root + 'pilot-server/web/game/manifest.webmanifest');
  console.log('pilot-server/web/game/ (from dist/)');
} else console.log('no dist/: the server will not serve the game (npm run build first)');
