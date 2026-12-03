// The game shell: loop, players, menus. `start(container)` mounts everything
// into one element and returns `stop()`, which removes it again.

import { WORLD, modeById, ANIMALS } from './config.js';
import { createWorld, stepWorld, TICK } from './sim/world.js';
import { makePilot, think } from './ai/pilot.js';
import { makeRng } from './sim/rng.js';
import { makeRenderer } from './render/render.js';
import { makeAudio } from './audio/synth.js';
import { makeKeyboard } from './input/keyboard.js';
import { listPads, readPad, rumble } from './input/gamepad.js';
import { makeTouch } from './input/touch.js';
import { makeMenu } from './ui/menu.js';
import { makeDevPanel } from './ui/devpanel.js';
import { h } from './ui/dom.js';

const STORE_KEY = 'biplanes2026.settings';

const loadSettings = () => { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; } };
const saveSettings = (s) => { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } };

export function start(container, opts = {}) {
  const root = h('div', { class: 'bp-root' });
  const canvas = h('canvas', { class: 'bp-canvas' });
  const pauseBtn = h('button', { class: 'bp-pause hidden', 'aria-label': 'Pause' }, '❚❚');
  const rotate = h('div', { class: 'bp-rotate' }, h('div', {}, '↻'), 'Turn your device sideways to play');
  root.append(canvas, pauseBtn, rotate);
  container.appendChild(root);

  const settings = { volMaster: 0.7, volEngine: 0.55, volSfx: 0.8, volMusic: 0.6, ...loadSettings() };
  // the mode's preset, then the player's settings on top
  const cfg = modeById(settings.mode).config();
  const applySettings = () => {
    for (const k of Object.keys(cfg)) delete cfg[k];
    Object.assign(cfg, modeById(settings.mode).config());
    for (const k of ['ceiling', 'balloons', 'targetScore', 'aiLevel']) if (k in settings) cfg[k] = settings[k];
    if (modeById(settings.mode).id === 'se') {
      // 2026 SE: animals, the secondary weapon and the sky, all on unless switched off
      for (const [k] of ANIMALS) cfg[k] = !(settings.animals && settings.animals[k] === false);
      if (settings.secondary) cfg.secondary = settings.secondary;
      for (const k of ['dayNight', 'weather']) if (k in settings) cfg[k] = settings[k];
    }
    if (settings.tuning) Object.assign(cfg, settings.tuning);
    audio.setVolume('master', settings.volMaster);
    audio.setVolume('engine', settings.volEngine);
    audio.setVolume('sfx', settings.volSfx);
    audio.setVolume('music', settings.volMusic);
  };

  const renderer = makeRenderer(canvas, { maxDpr: matchMedia('(pointer: coarse)').matches ? 2 : 3 });
  const audio = makeAudio();
  const keyboard = makeKeyboard(window);
  const touch = makeTouch(root);
  applySettings();

  let world, slots, pilots, mode = 'demo', screen = 'menu';
  const humans = [0, 1].map(() => ({ throttle: 0, lastPad: 0, lastTouch: 0, padStart: false }));

  function newMatch(m) {
    mode = m;
    world = createWorld(cfg, { players: 2, seed: (Date.now() & 0xffff) + 1 });
    const rng = makeRng(world.rng.state() ^ 0x9e3779b9);
    // slots: 'h0'/'h1' = human player 1/2, 'ai' = computer
    slots = m === '1p' ? ['h0', 'ai'] : m === '2p' ? ['h0', 'h1'] : ['ai', 'ai'];
    pilots = slots.map((s, i) => (s === 'ai' ? makePilot(i, rng) : null));
    humans.forEach((hu) => { hu.throttle = 0; });
    touch.setThrottle(0);
    audio.silence();
  }

  function padFor(slot) {
    const pads = listPads();
    if (mode === '1p') return pads[0] || null;
    return pads[slot] || null;
  }

  function humanInput(slot, plane, dt) {
    const hu = humans[slot];
    const ks = { turn: 0, throttleDelta: 0, fire: false, alt: false };
    const ks2 = { turn: 0, throttleDelta: 0, fire: false, alt: false };
    keyboard.read(slot, dt, ks);
    if (mode === '1p') { keyboard.read(1, dt, ks2); ks.turn ||= ks2.turn; ks.throttleDelta ||= ks2.throttleDelta; ks.fire ||= ks2.fire; ks.alt ||= ks2.alt; }
    const pad = readPad(padFor(slot));
    const t = slot === 0 ? touch.state : null;

    // throttle: whichever control moved last owns it
    if (ks.throttleDelta) hu.throttle = Math.max(0, Math.min(1, hu.throttle + ks.throttleDelta * cfg.throttleRate * dt));
    else if (pad && Math.abs(pad.throttle - hu.lastPad) > 0.01) hu.throttle = pad.throttle;
    else if (t && Math.abs(t.throttle - hu.lastTouch) > 0.001) hu.throttle = t.throttle;
    if (pad) hu.lastPad = pad.throttle;
    if (t) { if (Math.abs(t.throttle - hu.throttle) > 0.001) touch.setThrottle(hu.throttle); hu.lastTouch = t.throttle; }

    let turn = ks.turn || (t ? t.turn : 0) || (pad ? pad.dpad || pad.stickX : 0);
    const fire = ks.fire || (t ? t.fire : false) || (pad ? pad.fire : false);
    const alt = ks.alt || (t ? t.alt : false) || (pad ? pad.alt : false);
    if (pad) { if (pad.start && !hu.padStart) togglePause(); hu.padStart = pad.start; }
    return { turn, throttle: hu.throttle, fire, alt };
  }

  function togglePause() {
    if (screen === 'play') { screen = 'paused'; menu.show('pause'); audio.silence(); }
    else if (screen === 'paused') resume();
  }
  function resume() { screen = 'play'; menu.hide(); audio.unlock(); }

  const menu = makeMenu(root, {
    settings,
    onStart(m) {
      audio.unlock();
      newMatch(m);
      screen = 'play';
      menu.hide();
      if (matchMedia('(pointer: coarse)').matches) {
        root.requestFullscreen?.().catch(() => {});
        navigator.wakeLock?.request('screen').catch(() => {});
      }
    },
    onResume: resume,
    onQuit() { newMatch('demo'); screen = 'menu'; menu.show('main'); },
    onSettings() { applySettings(); saveSettings(settings); },
    onTuning() { dev.toggle(true); },
    onMode(id) {
      settings.mode = id; applySettings(); saveSettings(settings);
      dev.refresh();
      if (screen === 'menu') newMatch('demo');
    },
    onBlip() { audio.blip(); },
  });

  const dev = makeDevPanel(root, {
    cfg,
    getPlane: () => world && world.planes[0],
    onChange(k, v) { settings.tuning = { ...(settings.tuning || {}), [k]: v }; saveSettings(settings); },
    onReset() { delete settings.tuning; saveSettings(settings); applySettings(); },
  });
  if (/[?&]dev\b/.test(location.search)) dev.toggle(true);

  pauseBtn.addEventListener('click', () => togglePause());
  const onKey = (e) => {
    if (e.code === 'Backquote') { dev.toggle(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play' || (screen === 'paused' && menu.screen === 'pause')) { e.preventDefault(); togglePause(); }
    }
  };
  window.addEventListener('keydown', onKey);
  const onVis = () => { if (document.hidden && screen === 'play') togglePause(); };
  document.addEventListener('visibilitychange', onVis);
  const ro = new ResizeObserver(() => renderer.resize());
  ro.observe(canvas);
  renderer.resize();

  newMatch('demo');
  menu.show('main');

  let last = performance.now(), acc = 0, raf = 0, frameT = 0, menuPadPrev = {};
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; frameT += dt;
    const running = screen === 'play' || screen === 'menu';
    const humansHere = slots.some((s) => s !== 'ai');
    pauseBtn.classList.toggle('hidden', screen !== 'play');
    touch.show(screen === 'play' && humansHere && listPads().length === 0);
    touch.secondary(cfg.secondary !== 'none');
    if (screen !== 'play') menuPadPrev = menu.pollPad(listPads(), menuPadPrev);

    if (running) {
      acc += dt;
      while (acc >= TICK) {
        acc -= TICK;
        const inputs = world.planes.map((p, i) => {
          const s = slots[i];
          if (s === 'ai') return think(pilots[i], world);
          return humanInput(+s[1], p, TICK);
        });
        stepWorld(world, inputs, TICK);
        if (world.events.length) {
          renderer.onEvents(world.events);
          if (screen === 'play') audio.onEvents(world.events);
          for (const e of world.events) {
            if ((e.type === 'hit' || e.type === 'crash') && slots[e.id] && slots[e.id] !== 'ai') rumble(padFor(+slots[e.id][1]), e.type === 'crash' ? 1 : 0.5, e.type === 'crash' ? 350 : 150);
          }
        }
      }
      renderer.stepFx(world, dt);
    }
    if (screen === 'play') audio.update(world, dt);
    renderer.draw(world, frameT);
    dev.update();
  }
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      cancelAnimationFrame(raf);
      keyboard.destroy(); touch.destroy(); menu.destroy(); audio.destroy(); ro.disconnect();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      root.remove();
    },
    get world() { return world; },
    cfg,
    audio,
    renderer,
    newMatch,
  };
}

export { WORLD };
