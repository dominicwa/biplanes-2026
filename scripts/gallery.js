// Ten staged screenshots of the built game for this release, in docs/gallery/v<version>/:
// Classic and 2026 Special Edition, through the day and night, in all weathers, with the
// animals and the toolbox. For picking README pictures from. Run before every release.
// Needs playwright: a global install (NODE_PATH=$(npm root -g)) or a local one.
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(root + 'package.json', 'utf8'));
const out = `${root}docs/gallery/v${version}/`;
mkdirSync(out, { recursive: true });
const url = pathToFileURL(root + 'dist/index.html').href;
const browser = await chromium.launch();

/** A No Players game in Classic or 2026 SE, with Math.random seeded so the effects repeat. */
async function game(se) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    let s = 11;
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  });
  await p.goto(url);
  await p.waitForTimeout(300);
  await p.addStyleTag({ content: '.bp-pause, .bp-modetag { display: none !important; }' });
  if (se) await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByText('No Players').click();
  await p.waitForTimeout(300);
  return [ctx, p];
}

/** Set the time of day (0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk) and the weather now. */
const sky = (p, when, kind = 'clear') => p.evaluate(([when, kind]) => {
  const w = window.biplanes.world;
  w.cfg.dayStart = (((when - w.t / w.cfg.dayLength) % 1) + 1) % 1;
  const looks = {
    clear: { rain: 0, snow: 0, dark: 0, storm: 0, wind: 4 },
    rain: { rain: 0.55, snow: 0, dark: 0.35, storm: 0, wind: 10 },
    storm: { rain: 1, snow: 0, dark: 0.85, storm: 1, wind: 14 },
    snow: { rain: 0, snow: 0.75, dark: 0.2, storm: 0, wind: 6 },
  }[kind];
  Object.assign(w.weather, { kind, t: 90, sang: true, ...looks, windTarget: looks.wind });
}, [when, kind]);

/** Put things in the world (animals standing about, the planes where we want them). */
const stage = (p, fn, arg) => p.evaluate(fn, arg);
const shot = async (p, name) => { await p.screenshot({ path: out + name + '.jpg', type: 'jpeg', quality: 88 }); console.log('  ' + name); };

// 1. Classic: a dogfight over the hangar
{
  const [ctx, p] = await game(false);
  await p.waitForFunction(() => { const w = window.biplanes.world; return w.t > 5 && w.planes.every((q) => q.state === 'air' && q.y > 40 && q.y < 140) && w.bullets.length > 1; }, null, { timeout: 90000, polling: 30 });
  await shot(p, '01-classic-dogfight');
  await ctx.close();
}

// 2. Classic: hot air balloons drifting up
{
  const [ctx, p] = await game(false);
  await stage(p, () => { window.biplanes.world.nextBalloon = 0; });
  await p.waitForFunction(() => { const w = window.biplanes.world; return w.balloons.some((b) => b.y < 120) && w.planes.every((q) => q.state === 'air'); }, null, { timeout: 90000, polling: 30 });
  await shot(p, '02-classic-balloons');
  await ctx.close();
}

// 3. 2026 SE: dawn, goats on the runway, the cow unimpressed
{
  const [ctx, p] = await game(true);
  await sky(p, 0.265);
  await stage(p, () => {
    const w = window.biplanes.world, G = 182;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.animals = w.animals.filter((a) => a.kind !== 'goat' && a.kind !== 'cow');
    const put = (kind, x, state, extra = {}) => w.animals.push({ id: w.nextAnimalId++, kind, x, y: G, dir: 1, state, t: 100, phase: 1, hop: 0, rot: 0, hp: 1, speed: 16, say: 0, life: 60, size: 1, ...extra });
    put('goat', 40, 'graze'); put('goat', 62, 'graze', { dir: -1 }); put('goat', 268, 'graze', { dir: -1 });
    put('cow', 215, 'chew', { dir: -1 });
  });
  await p.waitForTimeout(1800);
  await shot(p, '03-se-dawn-goats-and-cow');
  await ctx.close();
}

// 4. 2026 SE: noon, chicken feed everywhere and some very big chickens
{
  const [ctx, p] = await game(true);
  await sky(p, 0.5);
  await stage(p, () => {
    const w = window.biplanes.world, G = 182;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.animals = w.animals.filter((a) => a.kind !== 'chicken' && a.kind !== 'chick');
    const put = (kind, x, state, extra = {}) => w.animals.push({ id: w.nextAnimalId++, kind, x, y: G, dir: 1, state, t: 100, phase: 1, hop: 0, rot: 0, hp: 1, speed: 16, say: 0, life: 60, size: 1, ...extra });
    w.patches.push({ id: w.nextAnimalId++, x: 110, food: 4, t: 30 }, { id: w.nextAnimalId++, x: 215, food: 4, t: 30 });
    put('chicken', 100, 'eat', { size: 4.5 }); put('chicken', 124, 'feed', { dir: -1, size: 1.6, tx: 110 });
    put('chicken', 205, 'eat', { size: 2.4 }); put('chick', 226, 'walk', { dir: -1 });
    w.bags.push({ owner: 0, x: 150, y: 80, vx: 10, vy: 20, rot: 0.3, spin: 2 });
  });
  await p.waitForTimeout(700);
  await shot(p, '04-se-noon-chicken-feed');
  await ctx.close();
}

// 5. 2026 SE: late afternoon, the mighty eagle bursts with light
{
  const [ctx, p] = await game(true);
  await sky(p, 0.62);
  await stage(p, () => {
    const w = window.biplanes.world;
    w.eagles.length = 0;
    w.eagles.push({ id: 999, x: 175, y: 95, baseY: 95, dir: -1, state: 'perch', t: 1.2, age: 10, phase: 0, cool: 0, hp: w.cfg.eagleHp, vx: 0, vy: 0, rot: 0, flapping: true });
  });
  await p.waitForFunction(() => { const e = window.biplanes.world.eagles[0]; return e && e.state !== 'perch'; }, null, { timeout: 30000, polling: 20 });
  await p.waitForTimeout(450);
  await shot(p, '05-se-eagle-blast');
  await ctx.close();
}

// 6. 2026 SE: a storm at night, and Barbara sings to it
{
  const [ctx, p] = await game(true);
  await sky(p, 0.93, 'storm');
  await stage(p, () => { const w = window.biplanes.world; w.weather.sang = false; w.weather.boltT = 2.5; w.weather.t = 60; });
  await p.waitForFunction(() => { const s = window.biplanes.world.singer; return s && s.state === 'sing' && s.age > 3; }, null, { timeout: 90000, polling: 30 });
  await p.waitForFunction(() => window.biplanes.renderer.fx.flash > 0.15, null, { timeout: 30000, polling: 10 }).catch(() => {});
  await shot(p, '06-se-night-storm-barbara');
  await ctx.close();
}

// 7. 2026 SE: snow at dusk; near misses leave steaming, snow-capped poops
{
  const [ctx, p] = await game(true);
  await sky(p, 0.735, 'snow');
  await stage(p, () => {
    const w = window.biplanes.world;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.poops.push({ id: 901, x: 75, amt: 7, t: 60, snow: 1 }, { id: 902, x: 228, amt: 4, t: 60, snow: 0.8 }, { id: 903, x: 250, amt: 2, t: 60, snow: 0.6 });
  });
  await p.waitForTimeout(9000);
  await shot(p, '07-se-dusk-snow');
  await ctx.close();
}

// 8. 2026 SE: rain, a cup of Earl Grey, and a scalded cow waving the flag
{
  const [ctx, p] = await game(true);
  await sky(p, 0.42, 'rain');
  await stage(p, () => {
    const w = window.biplanes.world, G = 182;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.animals = w.animals.filter((a) => a.kind !== 'cow' && Math.abs(a.x - 120) > 30);
    const put = (kind, x, state, extra = {}) => w.animals.push({ id: w.nextAnimalId++, kind, x, y: G, dir: 1, state, t: 100, phase: 1, hop: 0, rot: 0, hp: 1, speed: 16, say: 0, life: 60, size: 1, ...extra });
    put('cow', 112, 'flag', { red: true, dir: 1 });
    put('goat', 200, 'mad', { red: true, dir: -1, madBy: 0, turnT: 9, biteT: 9 });
  });
  await p.waitForTimeout(400);
  await stage(p, () => {
    const w = window.biplanes.world, q = w.planes[0];
    Object.assign(q, { state: 'air', x: 150, y: 75, a: 0.2, vx: 75, vy: -15, engine: true, strain: 0, teaT: 4, sipT: 0.2, spillT: 0, thrustK: 1.21 });
  });
  await p.waitForTimeout(900);
  await shot(p, '08-se-rain-earl-grey');
  await ctx.close();
}

// 9. 2026 SE: a golf ball in the eagle's crater; Mr. Dog putts, the crowd claps
{
  const [ctx, p] = await game(true);
  await sky(p, 0.36);
  await stage(p, () => {
    const w = window.biplanes.world, G = 182;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.animals = w.animals.filter((a) => Math.abs(a.x - 200) > 50);
    w.craters.push({ id: 9003, x: 215, r: 34, t: 40 });
    w.balls.push({ id: 9004, owner: 1, x: 215, y: G - 0.7, vx: 0, vy: 10, life: 5 });
  });
  await p.waitForFunction(() => { const g = window.biplanes.world.green; return g && g.t > 9.4; }, null, { timeout: 30000, polling: 20 });
  await shot(p, '09-se-mr-dog-putts');
  await ctx.close();
}

// 10. 2026 SE: a clear night; cornflakes and golf balls, and a plane sliced in two by a cup
{
  const [ctx, p] = await game(true);
  await sky(p, 0.02);
  await stage(p, () => {
    const w = window.biplanes.world;
    Object.assign(w.planes[0], { state: 'air', x: 70, y: 95, a: 0.25, vx: 70, vy: -18, engine: true, strain: 0, tool: 'golf', flakeT: 9, ballT: 0.3, flakeCool: 0 });
  });
  await p.waitForTimeout(1200);
  await stage(p, () => {
    const w = window.biplanes.world, q = w.planes[1];
    Object.assign(q, { state: 'air', x: 235, y: 70, a: Math.PI, vx: -60, vy: 0, engine: true, strain: 0 });
    w.cups.push({ owner: 0, x: 225, y: 82, vx: 80, vy: -90, rot: 0, spin: 9, life: 6 });
  });
  await p.waitForTimeout(450);
  await shot(p, '10-se-night-cornflakes-and-a-slice');
  await ctx.close();
}

await browser.close();
console.log(`gallery in docs/gallery/v${version}/`);
