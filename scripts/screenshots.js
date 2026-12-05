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

// Animal Mayhem: goats on the runway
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

// Mr. Dog Fan Club: Mr. Dog putts in Little Sausage's hole, Jay El sips the falling tea, and a Sancho flies over
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p.addStyleTag({ content: '.bp-pause { display: none !important; }' });
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByText('No Players').click();
  await p.waitForTimeout(300);
  await p.evaluate(() => {
    const w = window.biplanes.world, G = 182;
    for (const k of ['sausageEvery', 'jayelEvery', 'geordieEvery', 'sanchoEvery']) w.cfg[k] = [999, 999];
    w.cfg.balloons = false; w.balloons.length = 0; w.animals.length = 0; w.craters.length = 0;
    const put = (kind, x, extra) => w.animals.push({ id: w.nextAnimalId++, kind, x, y: G, dir: 1, vx: 0, vy: 0, t: 99, phase: 0, hop: 0, rot: 0, hp: 1, say: 0, speed: 8, life: 99, ...extra });
    w.craters.push({ id: 9003, x: 95, r: 12, t: 40, hole: true });
    w.balls.push({ id: 9004, owner: 0, x: 95, y: G - 0.7, vx: 0, vy: 10, life: 5 });
    for (const q of w.planes) Object.assign(q, { state: 'air', y: 60, a: q.spawn.facing < 0 ? Math.PI : 0, vx: 60 * q.spawn.facing, vy: 0, engine: true, strain: 0 });
  });
  await p.waitForFunction(() => { const g = window.biplanes.world.green; return g && g.t > 7.75; }, null, { timeout: 30000, polling: 20 });
  await p.evaluate(() => {
    const w = window.biplanes.world, q = w.planes[0], G = 182;
    w.animals.length = 0;
    const put = (kind, x, extra) => w.animals.push({ id: w.nextAnimalId++, kind, x, y: G, dir: 1, vx: 0, vy: 0, t: 99, phase: 0, hop: 0, rot: 0, hp: 1, say: 0, speed: 8, life: 99, ...extra });
    put('sausage', 150, { state: 'pause', dir: -1 });
    put('jayel', 228, { state: 'sip', t: 30, dir: -1 });
    put('sancho', 250, { state: 'shrug', t: 30, dir: -1 });
    put('geordie', 275, { state: 'dance', t: 30, dir: -1, drink: 'cocktail' });
    Object.assign(q, { state: 'air', x: 175, y: 70, a: 0.15, vx: 70, vy: -10, engine: true, sanchoT: 4, teaT: 3, sipT: 1, spillT: 0.1, thrustK: 1.21 });
    Object.assign(w.planes[1], { state: 'air', x: 285, y: 45, a: Math.PI - 0.1, vx: -60, vy: -6, engine: true, strain: 0 });
  });
  await p.waitForTimeout(500);
  await p.screenshot({ path: out + 'fan-club.png' });
  await ctx.close();
}

// Animal Mayhem: a storm at night, with the singer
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
  await p.getByRole('button', { name: 'Back' }).click();
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByRole('button', { name: 'Settings', exact: true }).click();
  await p.waitForTimeout(200);
  await p.screenshot({ path: out + 'settings-club.jpg', quality: 85 });
  await ctx.close();
}

// How to Play in Mr. Dog Fan Club, and the end of a game
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByRole('button', { name: /How to Play/ }).click();
  await p.waitForTimeout(200);
  await p.screenshot({ path: out + 'howto.jpg', quality: 85 });
  await ctx.close();
}
{
  const [ctx, p] = await page({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByText('No Players').click();
  await p.waitForTimeout(4000);
  await p.keyboard.press('Escape');
  await p.evaluate(() => {
    // a made-up game to show off the scoreboard
    const w = window.biplanes.world, T = w.t;
    w.planes[0].score = 6; w.planes[1].score = 10;
    w.scoreLog.push([T * 0.15, 1, 0], [T * 0.3, 1, 2], [T * 0.45, 3, 3], [T * 0.6, 4, 5], [T * 0.75, 5, 8], [T * 0.9, 6, 10]);
    Object.assign(w.stats[0], { kills: 4, struck: 1, sliced: 2, teas: 5, sancho: 3 });
    Object.assign(w.stats[1], { kills: 1, balloons: 2, holes: 1, jayTea: 2 });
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
