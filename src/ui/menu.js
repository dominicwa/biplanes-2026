// Title screen, settings, controls help and the pause menu. Plain DOM over the canvas.

import { h } from './dom.js';

const ROTATION = [[16, '16 steps (classic)'], [8, '8 steps'], [32, '32 steps'], [0, 'Smooth']];
const TARGET = [[0, 'Endless'], [5, 'First to 5'], [10, 'First to 10'], [15, 'First to 15']];
const TURNS = [['plane', 'Follow the plane'], ['screen', 'Fixed to the screen']];
const LEVEL = [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']];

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

  const screens = {
    main: () => [
      h('h1', { class: 'bp-title' }, 'Biplanes', h('span', {}, '2026')),
      h('p', { class: 'bp-sub' }, 'Classic'),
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
      select('Rotation', 'rotationSteps', ROTATION, 16),
      select('Turn buttons', 'turnControls', TURNS, 'plane'),
      select('Match', 'targetScore', TARGET, 0),
      select('Computer pilot', 'aiLevel', LEVEL, 1),
      toggle('Ceiling', 'ceiling', false),
      toggle('Balloons', 'balloons', true),
      slider('Volume', 'volMaster'),
      slider('Engines', 'volEngine'),
      slider('Effects', 'volSfx'),
      h('div', { class: 'bp-split' }, button('Flight tuning', () => api.onTuning()), button('Back', back)),
    ],
    controls: () => [
      h('h2', {}, 'Controls'),
      h('table', { class: 'bp-keys' },
        h('tr', {}, h('th', {}, ''), h('th', {}, 'Player 1'), h('th', {}, 'Player 2')),
        h('tr', {}, h('td', {}, 'Nose up / down'), h('td', {}, 'A / D'), h('td', {}, '← / →')),
        h('tr', {}, h('td', {}, 'Throttle'), h('td', {}, 'W / S'), h('td', {}, '↑ / ↓')),
        h('tr', {}, h('td', {}, 'Fire'), h('td', {}, 'Space'), h('td', {}, 'Enter')),
      ),
      h('p', { class: 'bp-note' }, 'Gamepad: point the left stick where you want to fly (or use the d-pad), squeeze the right trigger for throttle, A or RB to fire, Start to pause. Turn buttons follow the plane: the same button always pulls the nose up, whichever way you face (Settings can fix them to the screen instead). Touch: nose up and down buttons on the left, throttle slider and fire on the right.'),
      h('p', { class: 'bp-note' }, 'Climb too steeply for too long and the engine cuts out. Point the nose down, let it pick up speed and it will catch again. Then pull up!'),
      button('Back', back, 'primary'),
    ],
  };

  let backTo = 'main';
  function back() { show(backTo === current ? 'main' : backTo); }

  function show(name, from) {
    if (from) backTo = from; else if (name === 'main' || name === 'pause') backTo = name;
    current = name;
    box.replaceChildren(...screens[name]());
    box.dataset.screen = name;
    overlay.classList.remove('hidden');
    const first = box.querySelector('button.primary, button, select, input');
    if (first && !matchMedia('(pointer: coarse)').matches) first.focus({ preventScroll: true });
  }
  function hide() { overlay.classList.add('hidden'); if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur(); }

  /** Menu navigation with a gamepad: d-pad or stick moves focus, A presses, B goes back. */
  function pollPad(pad, prev) {
    if (!pad || overlay.classList.contains('hidden')) return {};
    const b = (i) => !!(pad.buttons[i] && pad.buttons[i].pressed);
    const ly = pad.axes[1] || 0;
    const now = { up: b(12) || ly < -0.6, down: b(13) || ly > 0.6, a: b(0), b: b(1), left: b(14), right: b(15) };
    const items = [...box.querySelectorAll('button, select, input')];
    const i = items.indexOf(document.activeElement);
    const focus = (j) => items[(j + items.length) % items.length]?.focus();
    if (now.down && !prev.down) focus(i + 1);
    if (now.up && !prev.up) focus(i - 1);
    const el = document.activeElement;
    if ((now.left && !prev.left) || (now.right && !prev.right)) {
      const d = now.right ? 1 : -1;
      if (el?.tagName === 'SELECT') { el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + d)); el.dispatchEvent(new Event('change')); }
      else if (el?.type === 'range') { el.value = +el.value + d * 0.1; el.dispatchEvent(new Event('input')); }
    }
    if (now.a && !prev.a) {
      if (el?.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('change')); }
      else if (el?.tagName === 'BUTTON') el.click();
      else if (i < 0) focus(0);
    }
    if (now.b && !prev.b) { if (current === 'pause') api.onResume(); else if (current !== 'main') back(); }
    return now;
  }

  return { show, hide, pollPad, get visible() { return !overlay.classList.contains('hidden'); } };
}
