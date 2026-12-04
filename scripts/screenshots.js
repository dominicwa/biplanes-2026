// Takes the screenshots in docs/screenshots/ from the built game (run before every release).
// Needs playwright: a global install (NODE_PATH=$(npm root -g)) or a local one.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const out = root + 'docs/screenshots/';
mkdirSync(out, { recursive: true });
const url = pathToFileURL(root + 'dist/index.html').href;
const browser = await chromium.launch();

async function page(opts) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  // same flight every time: a fixed seed for the match, and Math.random for the effects
  await p.addInitScript(() => {
    let s = 7;
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    Date.now = () => 1;
  });
  await p.goto(url);
  await p.waitForTimeout(400);
  return [ctx, p];
}

// gameplay: two computer pilots mid-dogfight
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p.addStyleTag({ content: '.bp-pause { display: none !important; }' });
  await p.getByText('No Players').click();
  await p.waitForFunction(() => {
    const w = window.biplanes.world;
    const air = w.planes.filter((q) => q.state === 'air' && q.y > 30 && q.y < 150);
    return w.t > 6 && air.length === 2 && w.bullets.length > 0;
  }, null, { timeout: 60000, polling: 50 });
  await p.screenshot({ path: out + 'gameplay.png' });
  await ctx.close();
}

// 2026 Special Edition: goats on the runway
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p.addStyleTag({ content: '.bp-pause { display: none !important; }' });
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByText('No Players').click();
  await p.waitForFunction(() => window.biplanes.world.animals.filter((g) => g.kind === 'goat' && g.state === 'graze').length >= 2, null, { timeout: 90000, polling: 50 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: out + 'goats.png' });
  await ctx.close();
}

// 2026 Special Edition: a storm at night, with the singer
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p.addStyleTag({ content: '.bp-pause { display: none !important; }' });
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByText('No Players').click();
  await p.waitForTimeout(300);
  await p.evaluate(() => {
    const w = window.biplanes.world;
    w.cfg.dayStart = (1 - (w.t / w.cfg.dayLength) % 1 + 0.95) % 1;
    Object.assign(w.weather, { kind: 'storm', t: 60, storm: 1, rain: 1, dark: 0.85, wind: 14, windTarget: 14, sang: false, boltT: 3 });
  });
  await p.waitForFunction(() => { const s = window.biplanes.world.singer; return s && s.state === 'sing' && s.age > 4; }, null, { timeout: 60000, polling: 50 });
  await p.screenshot({ path: out + 'storm.png' });
  await ctx.close();
}

// title menu, settings, advanced settings
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await p.screenshot({ path: out + 'menu.jpg', quality: 85 });
  await p.getByRole('button', { name: 'Settings', exact: true }).click();
  await p.waitForTimeout(200);
  await p.screenshot({ path: out + 'settings.jpg', quality: 85 });
  await p.getByRole('button', { name: 'Advanced...' }).click();
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + 'advanced.jpg', quality: 85 });
  await p.getByRole('button', { name: 'Close' }).click();
  await p.getByRole('button', { name: 'Back' }).click();
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByRole('button', { name: 'Settings', exact: true }).click();
  await p.waitForTimeout(200);
  await p.screenshot({ path: out + 'settings-se.jpg', quality: 85 });
  await ctx.close();
}

// How to Play in 2026 SE, and the end of a game
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByRole('button', { name: /How to Play/ }).click();
  await p.waitForTimeout(200);
  await p.screenshot({ path: out + 'howto.jpg', quality: 85 });
  await ctx.close();
}
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByText('No Players').click();
  await p.waitForTimeout(4000);
  await p.keyboard.press('Escape');
  await p.evaluate(() => {
    // a made-up game to show off the scoreboard
    const w = window.biplanes.world, T = w.t;
    w.planes[0].score = 6; w.planes[1].score = 10;
    w.scoreLog.push([T * 0.15, 1, 0], [T * 0.3, 1, 2], [T * 0.45, 3, 3], [T * 0.6, 4, 5], [T * 0.75, 5, 8], [T * 0.9, 6, 10]);
    Object.assign(w.stats[0], { kills: 7, eagleT: 10, eagleDist: 900, eagleMin: 68, fed: 3, struck: 1 });
    Object.assign(w.stats[1], { kills: 3, eagleT: 10, eagleDist: 500, eagleMin: 46, milk: 26, cows: [1, 2], head: 1, balloons: 2 });
  });
  await p.getByRole('button', { name: 'End Game' }).click();
  await p.waitForTimeout(11000);
  await p.screenshot({ path: out + 'gameover.png' });
  await ctx.close();
}

// phone, landscape, with touch controls
{
  const [ctx, p] = await page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await p.getByText('One Player').tap();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out + 'phone.png' });
  await ctx.close();
}

await browser.close();
console.log('screenshots in docs/screenshots/');
