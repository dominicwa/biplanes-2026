// The game as a Pilot Server package: its simulation for the server (src/net/engine.js, bundled
// for goja, the JavaScript engine inside the server), the built game for the server to serve,
// and a manifest saying what it is. Writes it unpacked to dist/games/<kind>/<version>/ (point
// the server's PILOT_GAMES at dist/games) and zipped to dist/<kind>-<version>.pilot.zip, which
// a server installs from a release.
// Usage: npm run package   (builds the game first)
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { zip } from './ziplib.js';
import { gameHtml } from './build.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const { NET_PROTOCOL } = await import(root + 'src/net/sync.js');
const kind = 'biplanes-2026';

const sim = await build({
  entryPoints: [root + 'src/net/engine.js'],
  bundle: true, format: 'iife', target: 'es2015', minify: false, write: false, logLevel: 'warning',
});
if (!existsSync(root + 'dist/icons')) throw new Error('no dist/icons: npm run build first');
// the game with online play (dist/index.html, for GitHub Pages, is local play only)
const html = await gameHtml({ online: true });

const manifest = {
  format: 1, // the package format the Pilot Server reads
  kind, title: 'Biplanes 2026', version, protocol: NET_PROTOCOL,
  sim: 'sim.js', web: 'web', icon: 'icons/icon-192.png',
  // the <meta> the server puts in the page it serves, so the game finds its way back
  serverMeta: 'biplanes-server',
  players: 2,
  // what the server calls its players online and its matches in play, for this game
  labels: { online: 'Pilots Online', matches: 'Matches in the Air' },
  // pictures the server's arcade page can use as its background (drawn by npm run art)
  gallery: 'gallery',
};
const files = [
  ['manifest.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n')],
  ['sim.js', Buffer.from(sim.outputFiles[0].text)],
  ['web/index.html', Buffer.from(html)],
  ['web/manifest.webmanifest', readFileSync(root + 'dist/manifest.webmanifest')],
  ...readdirSync(root + 'dist/icons').map((f) => ['web/icons/' + f, readFileSync(root + 'dist/icons/' + f)]),
  ...readdirSync(root + 'art').filter((f) => f.endsWith('.webp')).map((f) => ['gallery/' + f, readFileSync(root + 'art/' + f)]),
];
const dir = `dist/games/${kind}/${version}/`;
for (const [name, data] of files) {
  mkdirSync(root + dir + name.replace(/[^/]*$/, ''), { recursive: true });
  writeFileSync(root + dir + name, data);
}
const out = `dist/${kind}-${version}.pilot.zip`;
const z = zip(files);
writeFileSync(root + out, z);
console.log(`${dir}\n${out}  ${(z.length / 1024).toFixed(1)} KB`);
