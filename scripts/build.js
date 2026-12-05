// Builds dist/index.html: one self-contained file with the CSS and JS inlined.
// Also copies the manifest and icons so the hosted game can be installed to a home screen.
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';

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
  .replace(/<script type="module" src="src\/main.js"><\/script>/, () => `<script>${code}</script>`)
  // the favicon goes inline so the single file shows it anywhere
  .replace('href="icons/favicon.png"', () => `href="data:image/png;base64,${readFileSync(root + 'icons/favicon.png').toString('base64')}"`)
  // online play: the server the game connects to, if this build has one (BIPLANES_SERVER, for
  // example https://biplanes.example.com). The server adds its own when it serves the game.
  .replace('</head>', () => (process.env.BIPLANES_SERVER ? `<meta name="biplanes-server" content="${process.env.BIPLANES_SERVER.replace(/[^\w:/.\-]/g, '')}">\n</head>` : '</head>'));
writeFileSync(root + 'dist/index.html', html);
mkdirSync(root + 'dist/icons', { recursive: true });
copyFileSync(root + 'manifest.webmanifest', root + 'dist/manifest.webmanifest');
for (const f of readdirSync(root + 'icons')) copyFileSync(root + 'icons/' + f, root + 'dist/icons/' + f);
console.log(`dist/index.html  ${(html.length / 1024).toFixed(1)} KB${process.env.BIPLANES_SERVER ? `, online play at ${process.env.BIPLANES_SERVER}` : ''}`);
