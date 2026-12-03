// Draws the app icons in icons/ from the game's own biplane art (run when the plane art changes).
// Needs playwright: a global install (NODE_PATH=$(npm root -g)) or a local one.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const lib = await build({
  stdin: { contents: "import { drawPlane, PLAYER_COLORS } from './src/render/shapes.js'; window.art = { drawPlane, PLAYER_COLORS };", resolveDir: root },
  bundle: true, format: 'iife', write: false,
});

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent('<canvas id="c"></canvas>');
await page.addScriptTag({ content: lib.outputFiles[0].text });

// size → file; `round` gives the favicon its own rounded corners (iOS and Android round the others)
const icons = [
  [180, 'apple-touch-icon.png', false],
  [192, 'icon-192.png', false],
  [512, 'icon-512.png', false],
  [64, 'favicon.png', true],
];
for (const [size, file, round] of icons) {
  const data = await page.evaluate(([size, round]) => {
    const c = document.getElementById('c');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    if (round) {
      const r = size * 0.2;
      ctx.beginPath();
      ctx.moveTo(r, 0); ctx.arcTo(size, 0, size, size, r); ctx.arcTo(size, size, 0, size, r);
      ctx.arcTo(0, size, 0, 0, r); ctx.arcTo(0, 0, size, 0, r); ctx.closePath(); ctx.clip();
    }
    const sky = ctx.createLinearGradient(0, 0, 0, size);
    sky.addColorStop(0, '#3d7fc9'); sky.addColorStop(1, '#8cc3ea');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, size, size);
    // the red plane, climbing a little, filling most of the square
    ctx.translate(size * 0.5, size * 0.53);
    const s = size / (round ? 17.5 : 20);
    ctx.scale(s, s);
    ctx.rotate(-0.28);
    ctx.translate(1.4, 0);
    window.art.drawPlane(ctx, window.art.PLAYER_COLORS[0], { prop: 0.6, engine: false });
    ctx.restore();
    return c.toDataURL('image/png');
  }, [size, round]);
  writeFileSync(root + 'icons/' + file, Buffer.from(data.split(',')[1], 'base64'));
}
await browser.close();
console.log('icons in icons/');
