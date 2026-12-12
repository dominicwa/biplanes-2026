// Pictures for a Pilot Server's arcade page to use as its background (art/*.webp, put in the
// package's gallery/ by npm run package): the game's world with no planes and no scores, at
// different times and in different weather, and some of its characters drawn large over it.
// Drawn with the game's own renderer and art. Run when the art changes, and commit art/.
// Needs playwright: a global install (NODE_PATH=$(npm root -g)) or a local one.
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { build } from 'esbuild';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = fileURLToPath(new URL('..', import.meta.url));
const out = root + 'art/';
mkdirSync(out, { recursive: true });

const lib = await build({
  stdin: {
    contents: `
      import { createWorld, stepWorld, liven, TICK } from './src/sim/world.js';
      import { classicConfig, mayhemConfig, clubConfig, WORLD } from './src/config.js';
      import { makeRenderer } from './src/render/render.js';
      import { drawCow, drawSinger, drawSingerHead } from './src/render/critters.js';
      import { drawMrDog, drawGolfBall, drawPin } from './src/render/golfers.js';
      import { drawJayEl } from './src/render/folk.js';
      window.art = { createWorld, stepWorld, liven, TICK, classicConfig, mayhemConfig, clubConfig, WORLD, makeRenderer, drawCow, drawSinger, drawSingerHead, drawMrDog, drawGolfBall, drawPin, drawJayEl };`,
    resolveDir: root,
  },
  bundle: true, format: 'iife', write: false, logLevel: 'warning',
});

const W = 1600, H = 1000; // the world is 320 by 200, so 5 pixels to its unit
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await page.setContent(`<style>body{margin:0}canvas{display:block;width:${W}px;height:${H}px}</style><canvas id="c"></canvas>`);
await page.evaluate(() => { let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); });
await page.addScriptTag({ content: lib.outputFiles[0].text });

/**
 * One picture: a world in `mode`, livened and run for a few seconds, at a time of day (0
 * midnight, 0.25 dawn, 0.5 noon, 0.75 dusk) and in a weather, with no planes; then `extra`
 * draws over it, in world units.
 */
async function picture(name, opts) {
  const data = await page.evaluate((o) => {
    const A = window.art;
    const cfg = A[o.mode + 'Config']();
    Object.assign(cfg, { singer: false, eagle: false, ...(o.cfg || {}) });
    const w = A.createWorld(cfg, { players: 2, seed: o.seed || 3 });
    w.noPlayers = true;
    if (o.lively !== false) A.liven(w);
    if (o.only) w.animals = w.animals.filter((a) => o.only.includes(a.kind));
    const still = { turn: 0, throttle: 0, fire: false, alt: false, cycle: 0 };
    const looks = {
      clear: { rain: 0, snow: 0, dark: 0, storm: 0, wind: 4 },
      rain: { rain: 0.55, snow: 0, dark: 0.35, storm: 0, wind: 10 },
      storm: { rain: 1, snow: 0, dark: 0.85, storm: 1, wind: 14 },
      snow: { rain: 0, snow: 0.75, dark: 0.2, storm: 0, wind: 6 },
    }[o.weather || 'clear'];
    const r = A.makeRenderer(document.getElementById('c'), { maxDpr: 1 });
    r.resize();
    const steps = (o.secs ?? 4) / A.TICK;
    for (let i = 0; i < steps; i++) {
      if (cfg.dayNight) w.cfg.dayStart = (((o.when - w.t / w.cfg.dayLength) % 1) + 1) % 1;
      if (cfg.weather) Object.assign(w.weather, { kind: o.weather || 'clear', t: 90, sang: true, ...looks, windTarget: looks.wind });
      A.stepWorld(w, w.planes.map(() => still), A.TICK);
      r.onEvents(w.events.filter((e) => e.type !== 'lightning'), w);
      w.events.length = 0;
      r.stepFx(w, A.TICK);
    }
    if (o.bolt) r.onEvents([{ type: 'lightning', pts: o.bolt }], w);
    w.planes = [];
    w.balloons = o.balloons ? w.balloons : [];
    r.draw(w, w.t);
    const ctx = document.getElementById('c').getContext('2d');
    if (o.extra) {
      ctx.setTransform(r.view.s, 0, 0, r.view.s, r.view.ox, r.view.oy);
      ctx.save();
      new Function('A', 'ctx', 'G', o.extra)(A, ctx, A.WORLD.groundY);
      ctx.restore();
    }
    return document.getElementById('c').toDataURL('image/webp', 0.86);
  }, opts);
  writeFileSync(out + name + '.webp', Buffer.from(data.split(',')[1], 'base64'));
  console.log('  art/' + name + '.webp');
}

// the world, morning to night and in all weathers
await picture('classic-afternoon', { mode: 'classic', lively: false, secs: 1 });
await picture('mayhem-dawn', { mode: 'mayhem', when: 0.26, weather: 'clear' });
await picture('mayhem-noon', { mode: 'mayhem', when: 0.5, weather: 'clear', seed: 5 });
await picture('mayhem-dusk', { mode: 'mayhem', when: 0.76, weather: 'clear', seed: 9 });
await picture('mayhem-night', { mode: 'mayhem', when: 0.02, weather: 'clear', seed: 11 });
await picture('mayhem-rain', { mode: 'mayhem', when: 0.45, weather: 'rain', seed: 13 });
await picture('mayhem-snow', { mode: 'mayhem', when: 0.55, weather: 'snow', secs: 40, seed: 17 });
await picture('club-day', { mode: 'club', when: 0.42, weather: 'clear', seed: 21 });
await picture('club-night', { mode: 'club', when: 0.9, weather: 'clear', seed: 23 });

// the characters, drawn large; each stands to the right, where the games page leaves room
await picture('cow-meh', {
  mode: 'mayhem', when: 0.5, weather: 'clear', only: ['goat', 'chicken', 'chick'], seed: 31,
  extra: `ctx.translate(262, G + 6); ctx.scale(-7, 7); A.drawCow(ctx, { mode: 'chew', phase: 0, udder: 1.45 });`,
});
await picture('barbara-struck', {
  mode: 'mayhem', when: 0.6, weather: 'storm', only: [], seed: 37, secs: 6,
  bolt: [[238, -4], [229, 22], [242, 46], [233, 68], [240, 88], [236, 104]],
  extra: `ctx.translate(240, G + 2); ctx.scale(5, 5);
    A.drawSinger(ctx, { t: 0.4, mode: 'down', head: false, fall: 0.14 });
    A.drawSingerHead(ctx, 7, -22, 0.9, 0.9);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.18; ctx.lineCap = 'round';
    for (const [a, b, c, d] of [[2, -19, 4, -21], [3.2, -17.8, 5.6, -18.4], [1.2, -20.4, 2.2, -22.8]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(c, d); ctx.stroke(); }`,
});
await picture('mrdog-golf', {
  mode: 'club', when: 0.48, weather: 'clear', only: [], seed: 41,
  extra: `ctx.save(); ctx.translate(292, G); ctx.scale(2.2, 2.2); A.drawPin(ctx, { h: 16, t: 0.3 }); ctx.restore();
    ctx.translate(230, G + 2); ctx.scale(9, 9); A.drawMrDog(ctx, { mode: 'stand', t: 0.2, swing: -1.4 });
    ctx.translate(-4.2, -0.4); ctx.scale(0.6, 0.6); A.drawGolfBall(ctx);`,
});
await picture('jayel-facepalm', {
  mode: 'club', when: 0.7, weather: 'clear', only: [], seed: 43,
  extra: `ctx.translate(232, G + 2); ctx.scale(-8.5, 8.5); A.drawJayEl(ctx, { mode: 'facepalm', t: 0.5, k: 1 });`,
});

await browser.close();
