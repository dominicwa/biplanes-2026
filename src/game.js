// The game shell: loop, players, menus. `start(container)` mounts everything
// into one element and returns `stop()`, which removes it again.

import { WORLD, classicConfig } from './config.js';
import { createWorld, stepWorld, TICK } from './sim/world.js';
import { angleDiff, DEG } from './sim/plane.js';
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

  const settings = { volMaster: 0.7, volEngine: 0.55, volSfx: 0.8, turnControls: 'plane', ...loadSettings() };
  const cfg = classicConfig();
  const applySettings = () => {
    for (const k of ['rotationSteps', 'ceiling', 'balloons', 'targetScore', 'aiLevel']) if (k in settings) cfg[k] = settings[k];
    if (settings.tuning) Object.assign(cfg, settings.tuning);
    touch.el.classList.toggle('rel', settings.turnControls !== 'screen');
    audio.setVolume('master', settings.volMaster);
    audio.setVolume('engine', settings.volEngine);
    audio.setVolume('sfx', settings.volSfx);
  };

  const renderer = makeRenderer(canvas, { maxDpr: matchMedia('(pointer: coarse)').matches ? 2 : 3 });
  const audio = makeAudio();
  const keyboard = makeKeyboard(window);
  const touch = makeTouch(root);
  applySettings();

  let world, slots, pilots, mode = 'demo', screen = 'menu';
  const humans = [0, 1].map(() => ({ throttle: 0, lastPad: 0, lastTouch: 0, padStart: false, sense: 1, facing: 1, held: false }));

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
    const ks = { turn: 0, throttleDelta: 0, fire: false };
    const ks2 = { turn: 0, throttleDelta: 0, fire: false };
    keyboard.read(slot, dt, ks);
    if (mode === '1p') { keyboard.read(1, dt, ks2); ks.turn ||= ks2.turn; ks.throttleDelta ||= ks2.throttleDelta; ks.fire ||= ks2.fire; }
    const pad = readPad(padFor(slot));
    const t = slot === 0 ? touch.state : null;

    // throttle: whichever control moved last owns it
    if (ks.throttleDelta) hu.throttle = Math.max(0, Math.min(1, hu.throttle + ks.throttleDelta * cfg.throttleRate * dt));
    else if (pad && Math.abs(pad.throttle - hu.lastPad) > 0.01) hu.throttle = pad.throttle;
    else if (t && Math.abs(t.throttle - hu.lastTouch) > 0.001) hu.throttle = t.throttle;
    if (pad) hu.lastPad = pad.throttle;
    if (t) { if (Math.abs(t.throttle - hu.throttle) > 0.001) touch.setThrottle(hu.throttle); hu.lastTouch = t.throttle; }

    let turn = ks.turn || (t ? t.turn : 0) || (pad ? pad.dpad : 0);
    // Turn controls relative to the plane: the same button pulls the nose the same way
    // whichever way the plane faces. The sense is fixed while the button is held, so
    // holding it through the vertical flies a loop instead of wobbling at the top.
    if (plane) {
      const c = Math.cos(plane.a);
      if (Math.abs(c) > 1e-6) hu.facing = c > 0 ? 1 : -1;
      if (turn && !hu.held) hu.sense = settings.turnControls === 'screen' ? 1 : hu.facing;
      hu.held = !!turn;
      turn *= hu.sense;
    }
    if (!turn && pad && pad.stick != null && plane) {
      const d = angleDiff(plane.a, pad.stick);
      const steps = Math.round(cfg.rotationSteps);
      const tol = steps > 0 ? Math.PI / steps : 3 * DEG;
      turn = Math.abs(d) < tol ? 0 : Math.max(-1, Math.min(1, d / (25 * DEG)));
      if (steps > 0 && turn) turn = Math.sign(turn);
    }
    const fire = ks.fire || (t ? t.fire : false) || (pad ? pad.fire : false);
    if (pad) { if (pad.start && !hu.padStart) togglePause(); hu.padStart = pad.start; }
    return { turn, throttle: hu.throttle, fire };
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
    onBlip() { audio.blip(); },
  });

  const dev = makeDevPanel(root, {
    cfg,
    getPlane: () => world && world.planes[0],
    onChange(k, v) { settings.tuning = { ...(settings.tuning || {}), [k]: v }; saveSettings(settings); },
    onReset() { delete settings.tuning; saveSettings(settings); Object.assign(cfg, classicConfig()); applySettings(); },
  });
  if (/[?&]dev\b/.test(location.search)) dev.toggle(true);

  pauseBtn.addEventListener('click', () => togglePause());
  const onKey = (e) => {
    if (e.code === 'Backquote') { dev.toggle(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play' || screen === 'paused') { e.preventDefault(); togglePause(); }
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
    if (screen !== 'play') menuPadPrev = menu.pollPad(listPads()[0], menuPadPrev);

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
      keyboard.destroy(); touch.destroy(); audio.destroy(); ro.disconnect();
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      root.remove();
    },
    get world() { return world; },
    cfg,
    newMatch,
  };
}

export { WORLD };
