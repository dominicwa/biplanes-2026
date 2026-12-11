// Builds dist/index.html: one self-contained file with the CSS and JS inlined, for local play
// (GitHub Pages, the release zip). Online play is only in the copy a Pilot Server serves, so
// this build swaps src/net/online.js for src/net/offline.js and none of the online code goes
// in. scripts/package.js builds the online one with gameHtml({ online: true }).
// Also copies the manifest and icons so the hosted game can be installed to a home screen.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';

const root = fileURLToPath(new URL('..', import.meta.url));

/** The game as one HTML file; with `online: false`, without the online code. */
export async function gameHtml({ online = false } = {}) {
  const offline = {
    name: 'offline',
    setup(b) { b.onResolve({ filter: /\/net\/online\.js$/ }, () => ({ path: root + 'src/net/offline.js' })); },
  };
  const js = await build({
    entryPoints: [root + 'src/main.js'],
    bundle: true, minify: true, format: 'iife', target: 'es2020', write: false,
    plugins: online ? [] : [offline],
  });
  const css = await build({ entryPoints: [root + 'src/style.css'], bundle: true, minify: true, write: false });
  const code = js.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  return readFileSync(root + 'index.html', 'utf8')
    .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css.outputFiles[0].text}</style>`)
    .replace(/<script type="module" src="src\/main.js"><\/script>/, () => `<script>${code}</script>`)
    // the favicon goes inline so the single file shows it anywhere
    .replace('href="icons/favicon.png"', () => `href="data:image/png;base64,${readFileSync(root + 'icons/favicon.png').toString('base64')}"`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  mkdirSync(root + 'dist', { recursive: true });
  const html = await gameHtml();
  writeFileSync(root + 'dist/index.html', html);
  mkdirSync(root + 'dist/icons', { recursive: true });
  copyFileSync(root + 'manifest.webmanifest', root + 'dist/manifest.webmanifest');
  for (const f of readdirSync(root + 'icons')) copyFileSync(root + 'icons/' + f, root + 'dist/icons/' + f);
  console.log(`dist/index.html  ${(html.length / 1024).toFixed(1)} KB, local play only`);
}
