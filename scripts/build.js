// Builds dist/index.html: one self-contained file with the CSS and JS inlined.
// Also copies the manifest and icon so the hosted game can be installed.
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';

const root = fileURLToPath(new URL('..', import.meta.url));
mkdirSync(root + 'dist', { recursive: true });

const js = await build({
  entryPoints: [root + 'src/main.js'],
  bundle: true, minify: true, format: 'iife', target: 'es2020', write: false,
});
const css = await build({ entryPoints: [root + 'src/style.css'], bundle: true, minify: true, write: false });

const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
let html = readFileSync(root + 'index.html', 'utf8')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css.outputFiles[0].text}</style>`)
  .replace(/<script type="module" src="src\/main.js"><\/script>/, () => `<script>${code}</script>`);
writeFileSync(root + 'dist/index.html', html);
for (const f of ['manifest.webmanifest', 'icon.svg']) copyFileSync(root + f, root + 'dist/' + f);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(1)} KB`);
