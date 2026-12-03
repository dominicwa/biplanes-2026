// Title screen, settings, controls help and the pause menu. Plain DOM over the canvas.

import { h } from './dom.js';
import { VERSION } from '../version.js';
import { listPads } from '../input/gamepad.js';
import { MODES, modeById, ANIMALS, SECONDARY } from '../config.js';
import { drawGoat } from '../render/shapes.js';
import { drawChicken, drawChick, drawCow, drawEagle } from '../render/critters.js';

/** Little pictures for the animal tiles, drawn with the game's own art. */
const PORTRAITS = {
  goats: (ctx) => { ctx.translate(36, 42); ctx.scale(4.4, 4.4); drawGoat(ctx, { phase: 0.7, run: 0.4 }); },
  chickens: (ctx) => { ctx.translate(30, 42); ctx.scale(5, 5); drawChicken(ctx, { mode: 'idle' }); ctx.translate(5.2, 0); ctx.scale(0.9, 0.9); drawChick(ctx); },
  cows: (ctx) => { ctx.translate(34, 44); ctx.scale(2.1, 2.1); drawCow(ctx, { mode: 'chew', phase: 0.4 }); },
  eagle: (ctx) => { ctx.translate(36, 30); ctx.scale(1.25, 1.25); drawEagle(ctx, { flap: 0.75 }); },
};

const TARGET = [[5, 'First to 5'], [10, 'First to 10'], [15, 'First to 15'], [0, 'Endless']];
const LEVEL = [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']];

const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

export function makeMenu(root, api) {
  const { settings } = api;
  const box = h('div', { class: 'bp-menu' });
  const overlay = h('div', { class: 'bp-overlay hidden' }, box);
  root.appendChild(overlay);
  let current = 'main';

  const button = (label, onclick, cls = '') => h('button', { class: 'bp-btn ' + cls, onclick: () => { api.onBlip(); onclick(); } }, label);

  const select = (label, key, options, fallback) => {
    const sel = h('select', { onchange: () => { settings[key] = JSON.parse(sel.value); api.onSettings(); } },
      options.map(([v, text]) => h('option', { value: JSON.stringify(v) }, text)));
    sel.value = JSON.stringify(key in settings ? settings[key] : fallback);
    return h('label', { class: 'bp-row' }, h('span', {}, label), sel);
  };
  const toggle = (label, key, fallback) => {
    const cb = h('input', { type: 'checkbox', onchange: () => { settings[key] = cb.checked; api.onSettings(); } });
    cb.checked = key in settings ? settings[key] : fallback;
    return h('label', { class: 'bp-row' }, h('span', {}, label), cb);
  };
  const slider = (label, key) => {
    const r = h('input', { type: 'range', min: 0, max: 1, step: 0.05, oninput: () => { settings[key] = +r.value; api.onSettings(); } });
    r.value = settings[key];
    return h('label', { class: 'bp-row' }, h('span', {}, label), r);
  };

  // mode carousel: ‹ Classic ›. Left and right anywhere on the title screen cycle it.
  const cycleMode = (d) => {
    const i = MODES.indexOf(modeById(settings.mode));
    api.onMode(MODES[(i + d + MODES.length) % MODES.length].id);
    const name = box.querySelector('.bp-mode-name');
    if (name) { name.textContent = modeById(settings.mode).name; box.dataset.mode = settings.mode; }
  };
  const carousel = () => {
    const arrow = (d, label, text) => h('span', { class: 'bp-mode-arrow', role: 'button', 'aria-label': label, onclick: () => { api.onBlip(); cycleMode(d); } }, text);
    return h('div', { class: 'bp-mode' },
      arrow(-1, 'Previous mode', '‹'),
      h('span', { class: 'bp-mode-name', 'aria-live': 'polite' }, modeById(settings.mode).name),
      arrow(1, 'Next mode', '›'));
  };

  // 2026 SE: a grid of animals, each switched on or off
  const animalGrid = () => {
    const on = (k) => !(settings.animals && settings.animals[k] === false);
    return h('div', { class: 'bp-tiles', role: 'group', 'aria-label': 'Animals' }, ANIMALS.map(([k, label]) => {
      const cv = h('canvas', { width: 144, height: 104, 'aria-hidden': 'true' });
      const g = cv.getContext('2d');
      if (g) { g.scale(2, 2); PORTRAITS[k](g); }
      const tile = h('button', {
        class: 'bp-tile', 'aria-pressed': String(on(k)),
        onclick: () => {
          api.onBlip();
          settings.animals = { ...(settings.animals || {}), [k]: !on(k) };
          tile.setAttribute('aria-pressed', String(on(k)));
          api.onSettings();
        },
      }, cv, h('span', {}, label));
      return tile;
    }));
  };
  const seOnly = () => (modeById(settings.mode).id === 'se' ? [
    h('p', { class: 'bp-group' }, '2026 Special Edition'),
    animalGrid(),
    select('Secondary weapon (B)', 'secondary', SECONDARY, 'hook'),
    toggle('Day and night', 'dayNight', true),
    toggle('Weather', 'weather', true),
    h('p', { class: 'bp-group' }, 'Everything'),
  ] : []);

  const screens = {
    main: () => [
      h('span', { class: 'bp-version' }, 'v' + VERSION),
      h('h1', { class: 'bp-title' }, 'Biplanes', h('span', {}, '2026')),
      carousel(),
      button('1 player vs computer', () => api.onStart('1p'), 'primary'),
      button('2 players', () => api.onStart('2p')),
      button('Watch the computer', () => api.onStart('demo')),
      h('div', { class: 'bp-split' }, button('Settings', () => show('settings')), button('Controls', () => show('controls'))),
    ],
    pause: () => [
      h('h2', {}, 'Paused'),
      button('Resume', () => api.onResume(), 'primary'),
      button('Settings', () => show('settings', 'pause')),
      button('Controls', () => show('controls', 'pause')),
      button('Quit to title', () => api.onQuit()),
    ],
    settings: () => [
      h('h2', {}, 'Settings'),
      select('Computer skill', 'aiLevel', LEVEL, 1),
      select('Game length', 'targetScore', TARGET, 10),
      ...seOnly(),
      toggle('Ceiling', 'ceiling', false),
      toggle('Balloons', 'balloons', true),
      slider('Volume', 'volMaster'),
      slider('Engines', 'volEngine'),
      slider('Effects', 'volSfx'),
      slider('Music', 'volMusic'),
      h('div', { class: 'bp-split' }, button('Advanced...', () => api.onTuning()), button('Back', back)),
    ],
    controls: () => {
      // keys always; gamepad and touch columns only when they're there
      const cols = [['Keys (P1)', 'A / D', 'W / S', 'Space', 'Esc'], ['Keys (P2)', '← / →', '↑ / ↓', 'Enter', 'Esc']];
      if (listPads().length) cols.push(['Gamepad', 'Left stick or d-pad', 'Right trigger', 'A', 'Start']);
      if (isTouch()) cols.push(['Touch', '← / → buttons', 'Slider', 'Fire button', '❚❚ button']);
      const rows = ['', 'Turn', 'Throttle', 'Fire', 'Pause'];
      if (modeById(settings.mode).id === 'se') {
        // the secondary weapon (2026 SE)
        const alt = { 'Keys (P1)': 'E', 'Keys (P2)': 'Right Ctrl', Gamepad: 'B', Touch: 'J button' };
        rows.splice(4, 0, 'Hook');
        cols.forEach((c) => c.splice(4, 0, alt[c[0]]));
      }
      return [
        h('h2', {}, 'Controls'),
        h('div', { class: 'bp-keys-wrap' }, h('table', { class: 'bp-keys' },
          rows.map((label, r) => h('tr', {}, (r ? h('td', {}, label) : h('th', {}, '')), cols.map((c) => h(r ? 'td' : 'th', {}, c[r])))))),
        button('Back', back, 'primary'),
      ];
    },
  };

  let backTo = 'main';
  function back() { show(backTo === current ? 'main' : backTo); }

  function show(name, from) {
    if (from) backTo = from; else if (name === 'main' || name === 'pause') backTo = name;
    current = name;
    box.replaceChildren(...screens[name]());
    box.dataset.screen = name;
    box.dataset.mode = modeById(settings.mode).id;
    overlay.classList.remove('hidden');
    const list = items();
    const first = Math.max(0, list.findIndex((el) => el.classList.contains('primary')));
    if (matchMedia('(pointer: coarse)').matches) { sel = first; } else pick(first);
  }
  function hide() { overlay.classList.add('hidden'); if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur(); }

  // Keyboard and gamepad navigation. We track the selected item ourselves (and draw it
  // with .sel) because browsers hide the focus ring after a mouse click.
  let sel = 0;
  const items = () => [...box.querySelectorAll('button, select, input')];
  function pick(j) {
    const list = items();
    if (!list.length) return;
    sel = (j + list.length) % list.length;
    list.forEach((el, k) => el.classList.toggle('sel', k === sel));
    list[sel].focus({ preventScroll: true });
    list[sel].scrollIntoView({ block: 'nearest' });
  }
  const current_ = () => items()[sel];
  function adjust(d) {
    if (current === 'main') { cycleMode(d); api.onBlip(); return; }
    const el = current_();
    if (el?.tagName === 'SELECT') { el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + d)); el.dispatchEvent(new Event('change')); api.onBlip(); }
    else if (el?.type === 'range') { el.value = +el.value + d * 0.1; el.dispatchEvent(new Event('input')); api.onBlip(); }
    else if (el?.type === 'checkbox') { el.checked = d > 0; el.dispatchEvent(new Event('change')); api.onBlip(); }
  }
  function activate() {
    const el = current_();
    if (el?.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('change')); api.onBlip(); }
    else if (el?.tagName === 'SELECT') adjust(el.selectedIndex === el.options.length - 1 ? -(el.options.length - 1) : 1);
    else if (el?.tagName === 'BUTTON') el.click();
  }
  function cancel() { if (current === 'pause') api.onResume(); else if (current !== 'main') back(); }
  const visible = () => !overlay.classList.contains('hidden');

  box.addEventListener('pointerover', (e) => { const k = items().indexOf(e.target.closest('button, select, input')); if (k >= 0) pick(k); });
  const onKey = (e) => {
    if (!visible() || e.target?.closest?.('.dev')) return;
    const k = e.code;
    if (k === 'Escape' && current === 'pause') return; // the game resumes
    const act = {
      ArrowUp: () => pick(sel - 1), KeyW: () => pick(sel - 1),
      ArrowDown: () => pick(sel + 1), KeyS: () => pick(sel + 1), Tab: () => pick(sel + (e.shiftKey ? -1 : 1)),
      ArrowLeft: () => adjust(-1), KeyA: () => adjust(-1), ArrowRight: () => adjust(1), KeyD: () => adjust(1),
      Enter: activate, Space: activate, NumpadEnter: activate,
      Escape: () => { if (current !== 'pause') cancel(); }, Backspace: cancel,
    }[k];
    if (!act) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat || /Arrow|Key[WSAD]/.test(k)) act();
  };
  window.addEventListener('keydown', onKey, true);
  // the controls screen shows a gamepad column once a pad is connected
  const onPads = () => { if (visible() && current === 'controls') show('controls'); };
  window.addEventListener('gamepadconnected', onPads);
  window.addEventListener('gamepaddisconnected', onPads);

  /** Gamepad navigation, from every connected pad: d-pad or stick moves, A selects, B goes back. */
  function pollPad(pads, prev) {
    if (!visible() || !pads.length) return {};
    const now = { up: false, down: false, left: false, right: false, a: false, b: false };
    for (const pad of pads) {
      const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
      const lx = pad.axes[0] || 0, ly = pad.axes[1] || 0;
      now.up ||= b(12) || ly < -0.6; now.down ||= b(13) || ly > 0.6;
      now.left ||= b(14) || lx < -0.6; now.right ||= b(15) || lx > 0.6;
      now.a ||= b(0); now.b ||= b(1);
    }
    if (now.down && !prev.down) pick(sel + 1);
    if (now.up && !prev.up) pick(sel - 1);
    if (now.left && !prev.left) adjust(-1);
    if (now.right && !prev.right) adjust(1);
    if (now.a && !prev.a) activate();
    if (now.b && !prev.b) cancel();
    return now;
  }

  return {
    show, hide, pollPad,
    get visible() { return visible(); },
    get screen() { return current; },
    destroy() {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('gamepadconnected', onPads);
      window.removeEventListener('gamepaddisconnected', onPads);
    },
  };
}
