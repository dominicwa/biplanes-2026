// Title screen, settings, how to play, the pause menu and the end of the game. Plain DOM over
// the canvas. Labels are in Capital Case (small words like "to" and "and" stay small).

import { h } from './dom.js';
import { VERSION } from '../version.js';
import { listPads } from '../input/gamepad.js';
import { MODES, modeById, TOOLS } from '../config.js';
import { makeMascot } from './mascot.js';
import { drawGoat, drawPlane, PLAYER_COLORS } from '../render/shapes.js';
import { drawChicken, drawChick, drawCow, drawEagle, drawHook, drawFeedBag, drawTeacup } from '../render/critters.js';
import { drawCornflakeBox, drawFlake, drawGolfBall } from '../render/golfers.js';
import { drawFlute, drawSludgeBlob, drawNeck, FLUTE_NOTES } from '../render/toys.js';
import { drawNote } from '../render/club.js';
import { drawSausage, drawJayEl, drawGeordie, drawSancho, drawEar, drawVhs } from '../render/folk.js';

/** Little pictures for the animal tiles, drawn with the game's own art. */
const PORTRAITS = {
  goats: (ctx) => { ctx.translate(36, 42); ctx.scale(4.4, 4.4); drawGoat(ctx, { phase: 0.7, run: 0.4 }); },
  chickens: (ctx) => { ctx.translate(30, 42); ctx.scale(5, 5); drawChicken(ctx, { mode: 'idle' }); ctx.translate(5.2, 0); ctx.scale(0.9, 0.9); drawChick(ctx); },
  cows: (ctx) => { ctx.translate(34, 44); ctx.scale(2.1, 2.1); drawCow(ctx, { mode: 'chew', phase: 0.4 }); },
  eagle: (ctx) => { ctx.translate(36, 30); ctx.scale(1.25, 1.25); drawEagle(ctx, { flap: 0.75 }); },
  hook: (ctx) => {
    // a rope swinging down in a curve, the hook on the end
    ctx.strokeStyle = '#6b5232'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(20, -2); ctx.bezierCurveTo(26, 14, 48, 12, 42, 30); ctx.stroke();
    ctx.translate(42, 30); ctx.rotate(-0.35); ctx.scale(5, 5); drawHook(ctx);
  },
  feed: (ctx) => {
    ctx.save(); ctx.translate(20, 44); ctx.scale(4.6, 4.6); drawFeedBag(ctx, { open: true }); ctx.restore();
    ctx.fillStyle = '#e8c35a';
    for (let i = 0; i < 18; i++) ctx.fillRect(30 + ((i * 37) % 26), 41 + ((i * 13) % 6), 1.6, 1.2);
    ctx.translate(56, 44); ctx.scale(-5.5, 5.5); drawChicken(ctx, { mode: 'peck', phase: 1.2 });
  },
  flute: (ctx) => {
    // a goat, charmed, bum up and letting go, with the flute and its music
    ctx.save(); ctx.translate(18, 22); ctx.rotate(-0.4); ctx.scale(2.6, 2.6); drawFlute(ctx); ctx.restore();
    ctx.save(); ctx.translate(30, 10); ctx.scale(1.3, 1.3); drawNote(ctx, 0, FLUTE_NOTES[0]); ctx.translate(5, 3); drawNote(ctx, 1, FLUTE_NOTES[1]); ctx.restore();
    ctx.save(); ctx.translate(46, 46); ctx.translate(-5, 0); ctx.rotate(-0.55); ctx.translate(5, 0); ctx.scale(-3.4, 3.4); drawGoat(ctx, { phase: 0 }); ctx.restore();
    for (let i = 0; i < 10; i++) drawSludgeBlob(ctx, 53 + i * 1.6, 33 - i * 3.2, 2.3 - i * 0.08, i);
  },
  neck: (ctx) => {
    // the neck swinging out of a cockpit, the head mid-bonk
    ctx.save(); ctx.scale(2, 2); drawNeck(ctx, 9, 21.5, 26, 10, -0.6, { bend: 0.4 }); ctx.restore();
    ctx.save(); ctx.translate(18, 45); ctx.scale(2.4, 2.4); drawPlane(ctx, PLAYER_COLORS[0], { prop: 0.3, engine: true, throttle: 0.6 }); ctx.restore();
    ctx.fillStyle = '#ffd166';
    for (const [x, y] of [[66, 14], [62, 6], [68, 24]]) { ctx.beginPath(); ctx.arc(x, y, 1.4, 0, Math.PI * 2); ctx.fill(); }
  },
  tea: (ctx) => {
    // a cup of tea, steaming, with a drop or two slopping over the side
    ctx.save(); ctx.translate(34, 44); ctx.scale(6, 6); drawTeacup(ctx, { steam: 1, t: 0.6 }); ctx.restore();
    ctx.fillStyle = '#8a5a2b';
    for (const [x, y] of [[50, 20], [54, 27], [52, 35]]) { ctx.beginPath(); ctx.ellipse(x, y, 1.4, 1.9, 0, 0, Math.PI * 2); ctx.fill(); }
  },
  golf: (ctx) => {
    // a box of cornflakes pouring out, and a golf ball flying with them
    ctx.save(); ctx.translate(22, 46); ctx.rotate(0.5); ctx.scale(4.2, 4.2); drawCornflakeBox(ctx); ctx.restore();
    for (let i = 0; i < 16; i++) {
      ctx.save(); ctx.translate(34 + ((i * 37) % 30), 12 + ((i * 23) % 22) + i * 0.4); ctx.rotate(i * 1.7); ctx.scale(2.6, 2.6); drawFlake(ctx, ['#f2c14e', '#e8a93a', '#f7d27a'][i % 3]); ctx.restore();
    }
    ctx.save(); ctx.translate(58, 18); ctx.scale(3.4, 3.4); drawGolfBall(ctx); ctx.restore();
  },
  sausage: (ctx) => { ctx.translate(36, 40); ctx.scale(4.4, 4.4); drawSausage(ctx, { arch: 0.6, wide: 1 }); },
  jayel: (ctx) => { ctx.translate(36, 49); ctx.scale(3.1, 3.1); drawJayEl(ctx, { mode: 'facepalm' }); },
  geordie: (ctx) => { ctx.translate(36, 50); ctx.scale(3.2, 3.2); drawGeordie(ctx, { mode: 'dance', t: 0.12, drink: 'can' }); },
  sancho: (ctx) => { ctx.translate(34, 50); ctx.scale(2.7, 2.7); drawSancho(ctx, { mode: 'strut', walk: 1.2 }); },
  ear: (ctx) => { ctx.translate(36, 26); ctx.scale(5, 5); drawEar(ctx); },
  vhs: (ctx) => { ctx.translate(36, 26); ctx.scale(6.5, 6.5); drawVhs(ctx); },
};

const TARGET = [[5, 'First to 5'], [10, 'First to 10'], [15, 'First to 15'], [0, 'Endless']];
const LEVEL = [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']];

const TOY_BOX = 'The Toy Box: B uses the toy you have picked, and two more buttons change it. Its picture is next to your score.';

/** The rules, for the How to Play screen (README.md has the same), for mode `id`. */
function rules(id) {
  const out = [
    ['Shoot the other plane down for a point.'],
    ['Crashing into the ground, the hangar or a balloon gives your opponent a point.'],
    ['Balloons can be shot out of the sky.'],
    ['First to the Game Length in Settings wins.'],
  ];
  if (id === 'club') return out.concat([
    ['The characters come one at a time.'],
    ["Little Sausage wriggles about the field, and he's worth a point to shoot. But he sees you coming and dives out of the way, digs a hole where he lands and hides in it. Sometimes he burrows along under the ground and pops up somewhere else."],
    ['JLP beams down from space now and then, and despairs of you. Hurt him and he beams straight back up.'],
    ["Geordie Clubber staggers about, and wherever he stops to dance a nightclub springs up round him. He drinks can after can, and when he's had a few he gets angry and throws one into the sky: if it hits you, down you go. Music floats up out of the club."],
    ['Sancho struts about, plays his guitar and asks if you are Sancho. Shoot him and you become Sancho: a banner says so behind your plane. Keep it for five seconds, till it falls off, for 3 points. Go down with it and the other player gets a point, and if they shot you down, they become Sancho.'],
    ['Run into JLP, Geordie or Sancho and your plane explodes, and you lose a point.'],
    [TOY_BOX, [
      'Cup of Earl Grey: press B and your pilot sits back with a cup of tea for five seconds. The plane goes a little faster, but the controls wobble. Hot tea slops out of the cockpit and scalds the other pilot (very wobbly controls), but JLP catches it in his own cup and sips it: a point for you. When the tea is gone the cup and saucer go over the side, and if they hit the other plane they slice it in two, for a point.',
      "Golf in Cornflakes: press B to spray cornflakes out of the front of your plane. Spray them into the front of the other plane and they clog its engine, which cuts out for a while. They stick to the characters, who keep stopping to shake them off, and they push balloons along. Now and then a golf ball flies out with them: it does a little damage to a plane, knocks a character dizzy and pops a balloon. Get one into Little Sausage's hole and Mr. Dog flies in to putt it, for 5 points.",
      "Data's Left Ear: pick it and it's strapped to the side of your plane. Fly through the music floating up from Geordie's nightclub and every note you catch goes in the ear. Fill it right up for 5 points.",
      'Star Wars on VHS: press B and your plane becomes a pod racer for six seconds. It goes like a rocket and its engines never cut out, but it turns very badly.',
    ]],
    ['Lightning burns whatever it hits.'],
  ]);
  if (id !== 'se') return out;
  return out.concat([
    ['Goats and the cow wander onto the runways. Shoot one for a point. Hit one with your plane and you both explode, and you lose a point.'],
    ["Chickens come out of the hangar. They're no threat, and worth nothing, until they've eaten a lot."],
    ["Skim past an animal without hitting it and you'll scare the poop out of it. The closer the miss, the bigger the poop."],
    ["Don't get close to the eagle. If it stops and sits up, get away: it's about to burst into light, then nose dive into the ground and wipe out everything near where it lands. It takes three hits to bring down: 3 points, or 5 if you get it in its dive."],
    [TOY_BOX, [
      "Terry's Crazy Hook: press B to throw it out on its rope, and again to reel it in. Snag the other plane to throw it about, or scoop up an animal and fling it. A flung goat or cow that splats scores, and so does anything you fling into the other plane. Don't hook the eagle.",
      'Chicken feed: each press drops a sack. The chickens fight over it, grow (up to ten times their size), and the biggest eats the others. A huge chicken is as deadly to run into as a goat, and worth a point to shoot. Drop a sack on the other plane and any chicken it flies low over will grab on and drag it down.',
      "Poop Flute: press B and your pilot plays a mesmerising tune for five seconds. Any animal you pass close to is charmed, sways along, then turns its bum up at the other plane and lets go a stream of brown sludge at it (a river, from a giant chicken). Sludge sticks to a plane for ten seconds: the pilot coughs, splutters and is sick over the side, and the plane lurches off its line now and then.",
      "Giraffe Neck: nobody knows how your pilot got it. Fly close to the other plane and it swings out of the cockpit in a full circle, clobbering anything in the way: planes, animals, balloons, the eagle, even bullets (which fly off the other way, and now they're yours). It doesn't break anything, it just knocks it a very long way. Into the ground, the hangar or another plane, though, and that's that. B swings it too.",
    ]],
    ['Lightning burns whatever it hits.'],
  ]);
}

const isTouch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

export function makeMenu(root, api) {
  const { settings } = api;
  const box = h('div', { class: 'bp-menu' });
  const overlay = h('div', { class: 'bp-overlay hidden' }, box);
  root.appendChild(overlay);
  let current = 'main';

  // a button, with a line of small text under its title when it needs one
  const button = (label, onclick, cls = '', sub = null) => h('button', { class: 'bp-btn ' + cls, onclick: () => { api.onBlip(); onclick(); } },
    sub ? [h('span', { class: 'bp-btn-title' }, label), h('span', { class: 'bp-btn-sub' }, sub)] : label);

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
    if (name) { name.textContent = modeById(settings.mode).name; box.dataset.mode = modeById(settings.mode).id; }
    // a visitor from the new mode on top of the box
    if (current === 'main') mascot.mode(modeById(settings.mode).id);
  };
  const carousel = () => {
    const arrow = (d, label, text) => h('button', { class: 'bp-mode-arrow', 'aria-label': label, onclick: () => { api.onBlip(); cycleMode(d); } }, text);
    return h('div', { class: 'bp-mode' },
      arrow(-1, 'Previous mode', '‹'),
      h('span', { class: 'bp-mode-name', 'aria-live': 'polite' }, modeById(settings.mode).name),
      arrow(1, 'Next mode', '›'));
  };

  // Animal Mayhem and Mr. Dog Fan Club: picture tiles that switch the animals (or
  // characters) and the toys on and off.
  const tile = (k, label, pressed, onclick) => {
    const cv = h('canvas', { width: 144, height: 104, 'aria-hidden': 'true' });
    const g = cv.getContext('2d');
    if (g) { g.scale(2, 2); PORTRAITS[k](g); }
    const el = h('button', { class: 'bp-tile', 'aria-pressed': String(pressed()), onclick: () => { api.onBlip(); onclick(); refresh(); api.onSettings(); } }, cv, h('span', {}, label));
    const refresh = () => el.parentNode.querySelectorAll('.bp-tile').forEach((t) => t.refresh?.());
    el.refresh = () => el.setAttribute('aria-pressed', String(pressed()));
    return el;
  };
  const castGrid = (md) => {
    const key = md.castKey, on = (k) => !(settings[key] && settings[key][k] === false);
    return h('div', { class: 'bp-tiles', role: 'group', 'aria-label': md.castName }, md.cast.map(([k, label]) =>
      tile(k, label, () => on(k), () => { settings[key] = { ...(settings[key] || {}), [k]: !on(k) }; })));
  };
  const toyGrid = (md) => {
    const on = (k) => !(settings.tools && settings.tools[k] === false);
    const mine = md.config().tools;
    return h('div', { class: 'bp-tiles', role: 'group', 'aria-label': 'Toy Box' },
      TOOLS.filter(([k]) => mine.includes(k)).map(([k, label]) => tile(k, label, () => on(k), () => { settings.tools = { ...(settings.tools || {}), [k]: !on(k) }; })));
  };
  const modeColumn = (md) => h('div', { class: 'bp-col bp-col-se' },
    h('p', { class: 'bp-group bp-se-title' }, md.name),
    h('p', { class: 'bp-sub' }, md.castName),
    castGrid(md),
    h('p', { class: 'bp-sub' }, 'Toy Box'),
    toyGrid(md),
    toggle('Day and Night', 'dayNight', true),
    toggle('Weather', 'weather', true));

  const md = () => modeById(settings.mode);

  const screens = {
    main: () => [
      h('span', { class: 'bp-version' }, 'v' + VERSION),
      h('h1', { class: 'bp-title' }, 'Biplanes', h('span', {}, '2026')),
      carousel(),
      button('One Player', () => api.onStart('1p'), 'primary', 'Human vs Computer'),
      button('Two Players', () => api.onStart('2p'), '', 'Human vs Human'),
      button('No Players', () => api.onStart('demo'), '', 'Computer vs Computer'),
      h('div', { class: 'bp-split' }, button('How to Play', () => show('howto')), button('Settings', () => show('settings'))),
    ],
    pause: () => [
      h('h2', {}, 'Paused'),
      button('Resume', () => api.onResume(), 'primary'),
      button('Settings', () => show('settings', 'pause')),
      button('How to Play', () => show('howto', 'pause')),
      button('End Game', () => api.onEndGame()),
      button('Quit to Title', () => api.onQuit()),
    ],
    over: () => [
      h('div', { class: 'bp-split' }, button('Play Again', () => api.onPlayAgain(), 'primary'), button('Back to Title Screen', () => api.onQuit())),
    ],
    settings: () => {
      const general = h('div', { class: 'bp-col' },
        select('Computer Skill', 'aiLevel', LEVEL, 1),
        select('Game Length', 'targetScore', TARGET, 10),
        toggle('Ceiling', 'ceiling', false),
        toggle('Balloons', 'balloons', true),
        slider('Volume', 'volMaster'),
        slider('Engines', 'volEngine'),
        slider('Effects', 'volSfx'),
        slider('Music', 'volMusic'));
      return [
        h('h2', {}, 'Settings'),
        md().cast ? h('div', { class: 'bp-cols' }, general, h('div', { class: 'bp-divider' }), modeColumn(md())) : general,
        h('div', { class: 'bp-split' }, button('Advanced...', () => api.onTuning()), button('Back', back)),
      ];
    },
    howto: () => {
      // keys always; gamepad and touch columns only when they're there
      const cols = [['Keys (P1)', 'A / D', 'W / S', 'Space', 'Esc'], ['Keys (P2)', '← / →', '↑ / ↓', 'Enter', 'Esc']];
      if (listPads().length) cols.push(['Gamepad', 'Left Stick or D-Pad', 'Right Trigger', 'A', 'Start']);
      if (isTouch()) cols.push(['Touch', '← / → Buttons', 'Slider', 'Fire Button', '❚❚ Button']);
      const rows = ['', 'Turn', 'Throttle', 'Fire', 'Pause'];
      if (md().cast) {
        // the toy box (Animal Mayhem and Mr. Dog Fan Club)
        const use = { 'Keys (P1)': 'E', 'Keys (P2)': 'Right Ctrl', Gamepad: 'B', Touch: 'Toy Box Button' };
        const pick = { 'Keys (P1)': 'Q / R', 'Keys (P2)': '[ / ]', Gamepad: 'LB / RB', Touch: '‹ / › Buttons' };
        rows.splice(4, 0, 'Toy Box', 'Change Toy');
        cols.forEach((c) => c.splice(4, 0, use[c[0]], pick[c[0]]));
      }
      return [
        h('h2', {}, 'How to Play'),
        h('h3', { class: 'bp-h3' }, 'Controls'),
        h('div', { class: 'bp-keys-wrap' }, h('table', { class: 'bp-keys' },
          rows.map((label, r) => h('tr', {}, (r ? h('td', {}, label) : h('th', {}, '')), cols.map((c) => h(r ? 'td' : 'th', {}, c[r])))))),
        h('h3', { class: 'bp-h3' }, 'Rules'),
        h('ul', { class: 'bp-rules' }, rules(md().id).map(([t, sub]) => h('li', {}, t, sub ? h('ul', {}, sub.map((x) => h('li', {}, x))) : null))),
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
    overlay.dataset.screen = name;
    overlay.classList.remove('hidden');
    // a visitor from the mode wanders about on top of the title menu
    if (name === 'main') mascot.start(modeById(settings.mode).id); else mascot.stop();
    const list = items();
    const first = Math.max(0, list.findIndex((el) => el.classList.contains('primary')));
    if (matchMedia('(pointer: coarse)').matches) { sel = first; } else pick(first);
    box.scrollTop = 0;
  }
  // up and down: the next item, or scroll the rules on How to Play
  function move(d) {
    const pane = box.querySelector('.bp-rules') || box;
    if (items().length === 1 && pane.scrollHeight > pane.clientHeight) pane.scrollBy({ top: d * 80, behavior: 'smooth' });
    else pick(sel + d);
  }
  function hide() { mascot.stop(); overlay.classList.add('hidden'); if (document.activeElement && box.contains(document.activeElement)) document.activeElement.blur(); }

  // Keyboard and gamepad navigation. We track the selected item ourselves (and draw it
  // with .sel) because browsers hide the focus ring after a mouse click.
  let sel = 0;
  const items = () => (box.inert ? [] : [...box.querySelectorAll('button:not([aria-disabled]), select, input')]);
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
    // left and right change a setting, or else move to the previous or next item
    const el = current_();
    if (el?.tagName === 'SELECT') { el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + d)); el.dispatchEvent(new Event('change')); api.onBlip(); }
    else if (el?.type === 'range') { el.value = +el.value + d * 0.1; el.dispatchEvent(new Event('input')); api.onBlip(); }
    else if (el?.type === 'checkbox') { el.checked = d > 0; el.dispatchEvent(new Event('change')); api.onBlip(); }
    else pick(sel + d);
  }
  function activate() {
    const el = current_();
    if (el?.type === 'checkbox') { el.checked = !el.checked; el.dispatchEvent(new Event('change')); api.onBlip(); }
    else if (el?.tagName === 'SELECT') adjust(el.selectedIndex === el.options.length - 1 ? -(el.options.length - 1) : 1);
    else if (el?.tagName === 'BUTTON') el.click();
  }
  function cancel() { if (current === 'pause') api.onResume(); else if (current !== 'main' && current !== 'over') back(); }
  const visible = () => !overlay.classList.contains('hidden');

  box.addEventListener('pointerover', (e) => { const k = items().indexOf(e.target.closest('button, select, input')); if (k >= 0) pick(k); });
  const onKey = (e) => {
    if (!visible() || e.target?.closest?.('.dev')) return;
    const k = e.code;
    if (k === 'Escape' && current === 'pause') return; // the game resumes
    const act = {
      ArrowUp: () => move(-1), KeyW: () => move(-1),
      ArrowDown: () => move(1), KeyS: () => move(1), Tab: () => pick(sel + (e.shiftKey ? -1 : 1)),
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
  const onPads = () => { if (visible() && current === 'howto') show('howto'); };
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
    if (now.down && !prev.down) move(1);
    if (now.up && !prev.up) move(-1);
    if (now.left && !prev.left) adjust(-1);
    if (now.right && !prev.right) adjust(1);
    if (now.a && !prev.a) activate();
    if (now.b && !prev.b) cancel();
    return now;
  }

  const mascot = makeMascot(overlay, box, { onSplat: (kind) => api.onMascotSplat?.(kind), onSound: (type) => api.onMascotSound?.(type) });

  return {
    show, hide, pollPad,
    mascot: (kind, script) => mascot.show(kind, script),
    /** The end-of-game buttons wait under the smoke until it clears. */
    lock(on) { box.inert = on; box.classList.toggle('bp-locked', on); if (!on) pick(0); },
    get visible() { return visible(); },
    get screen() { return current; },
    destroy() {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('gamepadconnected', onPads);
      window.removeEventListener('gamepaddisconnected', onPads);
      mascot.stop();
    },
  };
}
