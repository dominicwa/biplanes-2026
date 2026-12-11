// Packs the built game into dist/biplanes-2026-v<version>.zip for a release.
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { zip } from './ziplib.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const folder = `biplanes-2026-v${version}/`;
const files = [
  ['index.html', 'dist/index.html'],
  ['manifest.webmanifest', 'dist/manifest.webmanifest'],
  ...['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'favicon.png'].map((f) => ['icons/' + f, 'dist/icons/' + f]),
  ['README.md', 'README.md'],
].map(([name, path]) => [folder + name, readFileSync(root + path)]);

const out = `dist/biplanes-2026-v${version}.zip`;
const z = zip(files);
writeFileSync(root + out, z);
console.log(`${out}  ${(z.length / 1024).toFixed(1)} KB`);
