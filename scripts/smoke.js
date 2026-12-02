// Headless check: open the built game, play a little, screenshot desktop and phone.
// Fails on any page error. Screenshots go to shots/.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
// playwright isn't a dependency: use a global install (NODE_PATH=$(npm root -g)) or add it locally
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync } from 'node:fs';

const root = fileURLToPath(new URL('..', import.meta.url));
mkdirSync(root + 'shots', { recursive: true });
const url = pathToFileURL(root + 'dist/index.html').href;
const browser = await chromium.launch();
const errors = [];

async function run(name, ctxOpts, fn) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}: ${m.text()}`); });
  await page.goto(url);
  await page.waitForTimeout(500);
  await fn(page);
  await ctx.close();
}

await run('desktop', { viewport: { width: 1280, height: 800 } }, async (page) => {
  await page.screenshot({ path: root + 'shots/menu.png' });
  await page.getByText('1 player vs computer').click();
  await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyA'); await page.waitForTimeout(150); await page.keyboard.up('KeyA');
  await page.waitForTimeout(1200);
  await page.keyboard.down('KeyD'); await page.waitForTimeout(120); await page.keyboard.up('KeyD');
  await page.keyboard.press('Space');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: root + 'shots/play.png' });
  const st = await page.evaluate(() => window.biplanes.world.planes.map((p) => ({ state: p.state, x: Math.round(p.x), y: Math.round(p.y), engine: p.engine })));
  console.log('planes', JSON.stringify(st));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await page.screenshot({ path: root + 'shots/pause.png' });
  await page.keyboard.press('Backquote');
  await page.waitForTimeout(200);
  await page.screenshot({ path: root + 'shots/tuning.png' });
});

await run('phone', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, async (page) => {
  await page.screenshot({ path: root + 'shots/phone-menu.png' });
  await page.getByText('1 player vs computer').tap();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: root + 'shots/phone-play.png' });
});

await run('demo', { viewport: { width: 1920, height: 1080 } }, async (page) => {
  await page.getByText('Watch the computer').click();
  await page.waitForTimeout(9000);
  await page.screenshot({ path: root + 'shots/demo-1080p.png' });
});

await browser.close();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log('smoke ok');
