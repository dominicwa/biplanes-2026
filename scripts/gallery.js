// Ten staged screenshots of the built game for this release, in docs/gallery/v<version>/:
// Classic, Animal Mayhem and Mr. Dog Fan Club, through the day and night, in all weathers,
// with the animals, the characters and the toy box. For picking README pictures from. Run before every release.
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

/** A Auto Pilot game in a mode (0 Classic, 1 Animal Mayhem, 2 Mr. Dog Fan Club), with Math.random seeded so the effects repeat. */
async function game(mode) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.addInitScript(() => {
    let s = 11;
    Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  });
  await p.goto(url);
  await p.waitForTimeout(300);
  await p.addStyleTag({ content: '.bp-pause, .bp-modetag { display: none !important; }' });
  for (let i = 0; i < mode; i++) await p.getByRole('button', { name: 'Next mode' }).click();
  await p.getByText('Auto Pilot').click();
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
  const [ctx, p] = await game(0);
  await p.waitForFunction(() => { const w = window.biplanes.world; return w.t > 5 && w.planes.every((q) => q.state === 'air' && q.y > 40 && q.y < 140) && w.bullets.length > 0; }, null, { timeout: 90000, polling: 30 });
  await shot(p, '01-classic-dogfight');
  await ctx.close();
}

// 2. Classic: hot air balloons drifting up
{
  const [ctx, p] = await game(0);
  await stage(p, () => { window.biplanes.world.nextBalloon = 0; });
  await p.waitForFunction(() => { const w = window.biplanes.world; return w.balloons.some((b) => b.y < 120) && w.planes.every((q) => q.state === 'air'); }, null, { timeout: 90000, polling: 30 });
  await shot(p, '02-classic-balloons');
  await ctx.close();
}

// 3. Animal Mayhem: dawn, goats on the runway, the cow unimpressed, and the Giraffe Neck clobbers the other plane
{
  const [ctx, p] = await game(1);
  await sky(p, 0.265);
  await stage(p, () => {
    const w = window.biplanes.world, G = 182;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.animals = w.animals.filter((a) => a.kind !== 'goat' && a.kind !== 'cow');
    const put = (kind, x, state, extra = {}) => w.animals.push({ id: w.nextAnimalId++, kind, x, y: G, dir: 1, state, t: 100, phase: 1, hop: 0, rot: 0, hp: 1, speed: 16, say: 0, life: 60, size: 1, ...extra });
    put('goat', 40, 'graze'); put('goat', 62, 'graze', { dir: -1 }); put('goat', 268, 'graze', { dir: -1 });
    put('cow', 215, 'chew', { dir: -1 });
  });
  await p.waitForTimeout(1500);
  await stage(p, () => {
    const w = window.biplanes.world;
    // a slow swing, so the neck is still well out when the picture is taken
    w.cfg.neckSwing = 4; w.cfg.neckReach = 0;
    Object.assign(w.planes[0], { state: 'air', x: 130, y: 105, a: 0.15, vx: 55, vy: -8, engine: true, tool: 'neck', neckCool: 0, neck: { t: 0.5, max: 4, a0: -1.2, dir: 1, hit: [] } });
    Object.assign(w.planes[1], { state: 'air', x: 154, y: 94, a: Math.PI, vx: -55, vy: 0, engine: true });
  });
  await p.waitForTimeout(260);
  await shot(p, '03-mayhem-dawn-giraffe-neck');
  await ctx.close();
}

// 4. Animal Mayhem: noon, a giant chicken charmed by the Poop Flute lets a river go at the other plane
{
  const [ctx, p] = await game(1);
  await sky(p, 0.5);
  await stage(p, () => {
    const w = window.biplanes.world, G = 182;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.animals = w.animals.filter((a) => a.kind !== 'chicken' && a.kind !== 'chick');
    const put = (kind, x, state, extra = {}) => w.animals.push({ id: w.nextAnimalId++, kind, x, y: G, dir: 1, state, t: 100, phase: 1, hop: 0, rot: 0, hp: 1, speed: 16, say: 0, life: 60, size: 1, ...extra });
    w.patches.push({ id: w.nextAnimalId++, x: 215, food: 4, t: 30 });
    put('chicken', 100, 'charmed', { size: 5, t: 0.5, charmBy: 0 }); put('chicken', 205, 'eat', { size: 2.4 }); put('chick', 226, 'walk', { dir: -1 });
    // hold the planes still where we want them while it happens (engines running)
    w.cfg.stallSpeed = 0;
    const pin = () => {
      Object.assign(w.planes[0], { state: 'air', x: 55, y: 100, a: 0.2, vx: 0, vy: 0, engine: true, strain: 0, tool: 'flute', fluteT: 4, noteT: 1 });
      Object.assign(w.planes[1], { state: 'air', x: 215, y: 50, a: Math.PI + 0.1, vx: 0, vy: 0, engine: true, strain: 0 });
    };
    pin(); setInterval(pin, 16);
  });
  await p.waitForFunction(() => window.biplanes.world.planes[1].slimeT > 0, null, { timeout: 20000, polling: 20 });
  await p.waitForTimeout(500);
  await shot(p, '04-mayhem-noon-poop-flute-river');
  await ctx.close();
}

// 5. Animal Mayhem: late afternoon, the mighty eagle bursts with light
{
  const [ctx, p] = await game(1);
  await sky(p, 0.62);
  await stage(p, () => {
    const w = window.biplanes.world;
    w.eagles.length = 0;
    w.eagles.push({ id: 999, x: 175, y: 95, baseY: 95, dir: -1, state: 'perch', t: 1.2, age: 10, phase: 0, cool: 0, hp: w.cfg.eagleHp, vx: 0, vy: 0, rot: 0, flapping: true });
  });
  await p.waitForFunction(() => { const e = window.biplanes.world.eagles[0]; return e && e.state !== 'perch'; }, null, { timeout: 30000, polling: 20 });
  await p.waitForTimeout(450);
  await shot(p, '05-mayhem-eagle-blast');
  await ctx.close();
}

// 6. Animal Mayhem: a storm at night, and Barbara sings to it
{
  const [ctx, p] = await game(1);
  await sky(p, 0.93, 'storm');
  await stage(p, () => { const w = window.biplanes.world; w.weather.sang = false; w.weather.boltT = 2.5; w.weather.t = 60; });
  await p.waitForFunction(() => { const s = window.biplanes.world.singer; return s && s.state === 'sing' && s.age > 3; }, null, { timeout: 90000, polling: 30 });
  await p.waitForFunction(() => window.biplanes.renderer.fx.flash > 0.15, null, { timeout: 30000, polling: 10 }).catch(() => {});
  await shot(p, '06-mayhem-night-storm-barbara');
  await ctx.close();
}

// 7. Animal Mayhem: snow at dusk; near misses leave steaming, snow-capped poops
{
  const [ctx, p] = await game(1);
  await sky(p, 0.735, 'snow');
  await stage(p, () => {
    const w = window.biplanes.world;
    w.cfg.eagle = false; w.eagles.length = 0;
    w.poops.push({ id: 901, x: 75, amt: 7, t: 60, snow: 1 }, { id: 902, x: 228, amt: 4, t: 60, snow: 0.8 }, { id: 903, x: 250, amt: 2, t: 60, snow: 0.6 });
  });
  await p.waitForTimeout(9000);
  await shot(p, '07-mayhem-dusk-snow');
  await ctx.close();
}

/** Mr. Dog Fan Club with nobody about but who we put there: `put(kind, x, extra)`. */
const cast = (p, fn) => p.evaluate((fn) => {
  const w = window.biplanes.world, G = 182;
  w.cfg.folkGap = [999, 999];
  w.cfg.balloons = false; w.balloons.length = 0; w.animals.length = 0; w.craters.length = 0; w.tunnels.length = 0;
  const put = (kind, x, extra) => { const a = { id: w.nextAnimalId++, kind, x, y: G, dir: 1, vx: 0, vy: 0, t: 99, phase: 0, hop: 0, rot: 0, hp: 1, say: 0, speed: 8, life: 99, ...extra }; w.animals.push(a); return a; };
  new Function('w', 'G', 'put', fn)(w, G, put);
}, fn);

// 8. Mr. Dog Fan Club: rain; JLP catches the falling Earl Grey
{
  const [ctx, p] = await game(2);
  await sky(p, 0.42, 'rain');
  await cast(p, `
    put('jayel', 150, { state: 'sip', t: 30, dir: 1 });
  `);
  await stage(p, () => {
    const w = window.biplanes.world, q = w.planes[0];
    Object.assign(q, { state: 'air', x: 130, y: 75, a: 0.2, vx: 75, vy: -15, engine: true, strain: 0, teaT: 4, sipT: 0.2, spillT: 0, thrustK: 1.21 });
  });
  await p.waitForTimeout(900);
  await shot(p, '08-club-rain-jlp-takes-tea');
  await ctx.close();
}

// 9. Mr. Dog Fan Club: a golf ball in Little Sausage's hole, and Mr. Dog putts
{
  const [ctx, p] = await game(2);
  await sky(p, 0.36);
  await cast(p, `
    w.craters.push({ id: 9003, x: 200, r: 12, t: 40, hole: true });
    w.balls.push({ id: 9004, owner: 1, x: 200, y: G - 0.7, vx: 0, vy: 10, life: 5 });
    put('sausage', 120, { state: 'pause', dir: 1 });
  `);
  await p.waitForFunction(() => { const g = window.biplanes.world.green; return g && g.t > 9.4; }, null, { timeout: 30000, polling: 20 });
  await shot(p, '09-club-mr-dog-putts');
  await ctx.close();
}

// 10. Mr. Dog Fan Club: night at Geordie's nightclub; Data's Left Ear catches the music, and a pod racer goes by
{
  const [ctx, p] = await game(2);
  await sky(p, 0.02);
  await cast(p, `
    put('geordie', 75, { state: 'dance', t: 99, dir: 1, drink: 'can', drinks: 0, anger: 99 });
  `);
  await p.waitForTimeout(3500);
  await stage(p, () => {
    const w = window.biplanes.world;
    Object.assign(w.planes[0], { state: 'air', x: 80, y: 105, a: 0.3, vx: 55, vy: -16, engine: true, strain: 0, tool: 'ear', ear: 8 });
    Object.assign(w.planes[1], { state: 'air', x: 250, y: 55, a: Math.PI - 0.08, vx: -115, vy: -8, engine: true, strain: 0, throttle: 1, podT: 5, podK: w.cfg.podThrust, turnK: w.cfg.podTurn });
  });
  await p.waitForTimeout(450);
  await shot(p, '10-club-night-nightclub-and-a-pod-racer');
  await ctx.close();
}

await browser.close();
console.log(`gallery in docs/gallery/v${version}/`);
