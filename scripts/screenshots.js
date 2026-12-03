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
  await p.getByText('Watch the computer').click();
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
  await p.keyboard.press('ArrowRight');
  await p.getByText('Watch the computer').click();
  await p.waitForFunction(() => window.biplanes.world.goats.filter((g) => g.state === 'graze').length >= 2, null, { timeout: 90000, polling: 50 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: out + 'goats.png' });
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
  await ctx.close();
}

// phone, landscape, with touch controls
{
  const [ctx, p] = await page({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await p.getByText('1 player vs computer').tap();
  await p.waitForTimeout(2500);
  await p.screenshot({ path: out + 'phone.png' });
  await ctx.close();
}

await browser.close();
console.log('screenshots in docs/screenshots/');
