// Title screen, settings, how to play, the pause menu and the end of the game. Plain DOM over
// the canvas. Labels are in Capital Case (small words like "to" and "and" stay small).

import { h } from './dom.js';
import { VERSION } from '../version.js';
import { cleanName } from '../net/sync.js';
import { listPads } from '../input/gamepad.js';
import { ACTIONS, bindKey, keyName } from '../input/keyboard.js';
import { recordVoice } from '../audio/voice.js';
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
const ONLINE_TARGET = TARGET.filter(([n]) => n);
const LEVEL = [[0, 'Easy'], [1, 'Normal'], [2, 'Hard']];
const SCREEN = [['fill', 'Fill the Window'], ['16:10', '16:10'], ['4:3', '4:3'], ['16:9', '16:9'], ['21:9', '21:9 (Ultrawide)']];
const FRAME = [['barn', 'Barnyard Doors'], ['arcade', 'Arcade Cabinet'], ['window', 'Through a Window'], ['handheld', 'Handheld Games Machine']];

/**
 * The rules, for the How to Play screen, for mode `id`: the same words as the Rules in README.md.
 * `{ h }` is a sub-heading (the basics, then the mode's animals or characters, then its toys).
 */
function rules(id) {
  const base = [
    ["Shoot the other plane down for a point."],
    ["Crashing gives your opponent a point."],
    ["Balloons can be shot out of the sky but count for nothing."],
    ["First to the Game Length in Settings wins."],
  ];
  if (id === 'se') return [{ h: 'The Basics' }, ...base,
    { h: "Animals" },
    ["Goats and cows are a point if you shoot them."],
    ["Chickens are worth nothing until they've eaten a lot... then they're worth a point."],
    ["Shoot the magnificent eagle three times for 3 points (5 during a dive!) but careful not to get too close!"],
    { h: "Toys" },
    ["Terry's Crazy Hook lets you hook onto most things and drag / spin / fling them around!"],
    ["The chicken feed grows the chickens making them score points. Or, if you manage to drop feed on the other plane, chickens will grab on to it and drag it down!"],
    ["Poop Flute: it's errr... well, just play it and see."],
    ["Giraffe Neck: nobody knows quite... why. But... fly close to the other plane and it'll swing out and clobber them! You can also activate it yourself at other times to push things away... even bullets!"],
  ];
  if (id === 'club') return [{ h: 'The Basics' }, ...base,
    { h: "Characters" },
    ["Little Sausage wriggles about the field, shoot him for a point. But he'll dive out of the way and dig a hole if he sees you coming! (It looks a bit like a golf hole. Maybe..?)"],
    ["JLP beams down from space now and then, and despairs of you. Hurt him and he beams straight back up. Run into him and you'll lose a point."],
    ["The Geordie Clubber drinks a lot and likes house music. Then gets angry and throws things at you! But he's a treasured member of society so you'll lose a point if you fly into him.", [
      "Run into JLP, Geordie or Sancho and your plane explodes, and you lose a point.",
    ]],
    ["Sancho... well, he... he is Sancho. Are you Sancho? No... no you are not. However, if you shoot Sancho... you become Sancho! Stay alive for five seconds longer and you get 3 points! Careful someone else doesn't become Sancho though!"],
    { h: "Toys" },
    ["Your pilot loves a nice Cup of Earl Grey. For five seconds your plane will go a little faster, but the controls wobble with him being distracted. And he'll spill tea all over the place. If JLP catches it in his cup and sips it: that's a point for you! After your pilot is done he'll chuck the tea cup away... if it hits the other plane it'll slice them in two! And you'll get a point!"],
    ["Golf in Cornflakes: spray cornflakes out of the front of your plane. Spray them into the front of the other plane and they clog its engine, which cuts out for a while. Now and then a golf ball flies out: it does a little damage to a plane, knocks a character dizzy and pops balloons. And if you get one into Little Sausage's hole... Mr. Dog flies in and plays golf, for 5 points!"],
    ["Data's Left Ear: strap this to the side of your plane and fly through the music floating up from Geordie Clubber's nightclub. Every note you catch goes in the ear. Fill up the ear for 5 points!"],
    ["Star Wars on VHS: your plane becomes a pod racer for six seconds. It goes like a rocket and its engines never cut out, but it turns very badly."],
  ];
  return base;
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
      // one per row; two per row on small screens
      h('div', { class: 'bp-play' },
        button('One Player', () => api.onStart('1p'), 'primary', 'Human vs Computer'),
        button('Two Players', () => api.onStart('2p'), '', 'Human vs Human'),
        api.net?.available ? button('Online', () => { api.net.connect(); show('online'); }, '', 'Human vs Human, Anywhere') : null,
        button('Auto Pilot', () => api.onStart('demo'), '', 'Computer vs Computer')),
      h('div', { class: 'bp-split' }, button('How to Play', () => show('howto')), button('Settings', () => show('settings'))),
      // only in the copy a Pilot Server serves, when the player came from its Pilot Arcade
      ...(api.exit ? [button('Exit Game', () => { location.href = api.exit; }, 'bp-exit')] : []),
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
      api.online() ? h('p', { class: 'bp-status bp-over-status', 'aria-live': 'polite' }) : null,
      h('div', { class: 'bp-split' },
        api.online() ? button('Rematch', () => api.onOnline('again'), 'primary') : button('Play Again', () => api.onPlayAgain(), 'primary'),
        button('Back to Title Screen', () => api.onQuit())),
    ],
    // online: the pilot's name (and the code that keeps it theirs), then Quick Match, or a
    // private match (host one, or join with a code)
    online: () => {
      let checking = 0;
      const name = h('input', {
        type: 'text', class: 'bp-text', maxlength: 16, placeholder: 'Pilot', autocomplete: 'username', spellcheck: 'false', 'aria-label': 'Pilot Name',
        oninput: () => {
          api.net.name = name.value;
          clearTimeout(checking);
          if (api.net.mine) nameState('yours');
          else if (!name.value.trim()) nameState(null);
          else { nameState('checking'); checking = setTimeout(() => api.onOnline('check'), 350); }
        },
      });
      name.value = api.net.name;
      const pin = h('input', { type: 'password', class: 'bp-text', maxlength: 64, placeholder: 'Optional', autocomplete: 'current-password', 'aria-label': 'Pilot Code' });
      pin.onenter = () => { if (pin.value) api.onOnline('login', pin.value); };
      // with a code typed, try it first, then carry on
      const go = (what, arg) => { if (pin.value && !api.net.mine) api.onOnline('login', pin.value, { what, arg }); else api.onOnline(what, arg); };
      const code = h('input', { type: 'text', class: 'bp-text bp-code', maxlength: 4, placeholder: 'CODE', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Match Code', oninput: () => { code.value = code.value.toUpperCase().replace(/[^A-Z]/g, ''); } });
      const join = () => { if (code.value.length === 4) go('join', code.value); else { status('Type the 4-letter code your friend was given.'); code.focus(); } };
      code.dataset.enter = 'join';
      code.onenter = join;
      const out = button('Log Out', () => api.onOnline('logout'), 'bp-small');
      const mySettings = button('Pilot Settings', () => show('pilot', 'online'), 'bp-small');
      const screen = [
        h('h2', {}, 'Play Online'),
        api.netMessage() ? h('p', { class: 'bp-note bp-netmsg' }, api.netMessage()) : h('p', { class: 'bp-note bp-netmsg hidden' }),
        h('label', { class: 'bp-row' }, h('span', {}, 'Pilot Name'), name),
        h('label', { class: 'bp-row bp-pin' }, h('span', {}, 'Pilot Code'), pin),
        h('div', { class: 'bp-row bp-mine hidden' }, h('span', { class: 'bp-hint' }, 'This name is yours.'), h('span', { class: 'bp-mine-btns' }, mySettings, out)),
        h('p', { class: 'bp-hint bp-namehint' }),
        button('Quick Match', () => go('quick'), 'primary', `Anyone Playing ${md().name}`),
        h('p', { class: 'bp-sub' }, 'Private Match'),
        h('div', { class: 'bp-split' },
          button('Host', () => go('host'), '', 'Get a Code'),
          h('div', { class: 'bp-join' }, code, button('Join', join))),
        select('Game Length', 'onlineTarget', ONLINE_TARGET, 10),
        h('p', { class: 'bp-status', 'aria-live': 'polite' }, api.netStatus()),
        h('div', { class: 'bp-split' }, button('Scoreboard', () => show('scores', 'online')), button('Back', back)),
      ];
      queueMicrotask(() => {
        if (api.net.mine) nameState('yours');
        else if (name.value.trim() && api.net.connected) api.onOnline('check');
        else nameState(null);
      });
      return screen;
    },
    // waiting for an opponent, or for a friend to type the code
    lobby: () => {
      const l = api.lobby();
      const head = l.kind === 'host' ? [
        h('h2', {}, 'Private Match'),
        h('p', { class: 'bp-note' }, 'Give your friend this code. They choose Online, type it in and press Join.'),
        h('div', { class: 'bp-bigcode' }, l.code),
        h('p', { class: 'bp-note' }, `${modeById(l.mode).name}, first to ${l.target}.`),
      ] : [
        h('h2', {}, l.kind === 'quick' ? 'Finding an Opponent' : 'Connecting'),
        h('p', { class: 'bp-note' }, l.kind === 'quick' ? `Waiting for someone else to choose Quick Match in ${modeById(l.mode).name}...` : 'Getting in touch with the server...'),
      ];
      return [...head, h('div', { class: 'bp-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('p', { class: 'bp-status', 'aria-live': 'polite' }), button('Cancel', () => api.onOnline('cancel'), 'primary')];
    },
    // the scoreboards: This Week (first), This Month and All Time, for one mode or all of them
    scores: () => {
      const body = h('div', { class: 'bp-scores' }, h('p', { class: 'bp-note' }, 'Loading...'));
      const which = h('select', { onchange: () => load() }, [['', 'All Modes'], ...MODES.map((m) => [m.id, m.name])].map(([v, t]) => h('option', { value: v }, t)));
      which.value = md().id;
      let period = 'week';
      const tabs = h('div', { class: 'bp-tabs', role: 'tablist' }, [['week', 'This Week'], ['month', 'This Month'], ['all', 'All Time']].map(([p, t]) =>
        h('button', { class: 'bp-btn bp-tab' + (p === period ? ' on' : ''), role: 'tab', 'aria-selected': String(p === period), 'data-period': p, onclick: () => { api.onBlip(); period = p; tabs.querySelectorAll('.bp-tab').forEach((b) => { b.classList.toggle('on', b.dataset.period === p); b.setAttribute('aria-selected', String(b.dataset.period === p)); }); load(); } }, t)));
      const load = async () => {
        const mode = which.value, per = period, ask = mode + per;
        try {
          const b = await api.net.scoreboard(per, mode);
          if (which.value + period !== ask) return;
          const pct = (r) => (r.played ? Math.round((100 * r.won) / r.played) + '%' : '');
          const all = per === 'all';
          const row = (r) => h('tr', { class: r.me ? 'me' : '' }, [r.rank, r.name, all ? Math.round(r.rating) : r.won, all ? r.won : pct(r), r.played].map((t) => h('td', {}, String(t))));
          const when = per === 'all' ? '' : per === 'week' ? 'this week' : 'this month';
          body.replaceChildren(...[
            b.top.length ? h('table', { class: 'bp-keys bp-board' },
              h('tr', {}, ['', 'Pilot', all ? 'Rating' : 'Won', all ? 'Won' : 'Win Rate', 'Played'].map((t) => h('th', {}, t))),
              b.top.map(row),
              b.me && !b.top.some((r) => r.me) ? [h('tr', { class: 'gap' }, h('td', { colspan: 5 }, '...')), row(b.me)] : null)
              : h('p', { class: 'bp-note' }, `Nobody on the board ${when || 'yet'}. Be the first!`),
            h('p', { class: 'bp-hint' }, `Pilots with a reserved name who've played ${b.minPlayed} match${b.minPlayed === 1 ? '' : 'es'}${when ? ' ' + when : ''}. ${all ? 'Ranked by rating: beat strong pilots to climb.' : 'Ranked by wins, then win rate.'}`),
            b.recent.length ? h('h3', { class: 'bp-h3' }, 'Latest Matches') : null,
            b.recent.length ? h('ul', { class: 'bp-recent' }, b.recent.slice(0, 8).map((m) => h('li', {},
              h('b', { class: m.winner === 0 ? 'won' : '' }, m.name1), ` ${m.score1} – ${m.score2} `, h('b', { class: m.winner === 1 ? 'won' : '' }, m.name2),
              h('span', {}, [mode ? '' : modeById(m.mode).name, m.ending === 'left' ? 'Walkover' : '', ago(m.at)].filter(Boolean).join(' · '))))) : null,
          ].filter((el) => el != null));
        } catch {
          if (which.value + period === ask) body.replaceChildren(h('p', { class: 'bp-note' }, "Can't reach the scoreboard just now."));
        }
      };
      load();
      return [h('h2', {}, 'Scoreboard'), tabs, h('label', { class: 'bp-row' }, h('span', {}, 'Mode'), which), body, button('Back', back, 'primary')];
    },
    // online, the game can't stop for one player
    netpause: () => [
      h('h2', {}, 'Online Match'),
      h('p', { class: 'bp-note' }, 'The game carries on while this is open.'),
      button('Resume', () => api.onResume(), 'primary'),
      button('How to Play', () => show('howto', 'netpause')),
      button('Leave Match', () => api.onOnline('leave'), '', 'Counts as a Loss'),
    ],
    settings: () => {
      const general = h('div', { class: 'bp-col' },
        select('Computer Skill', 'aiLevel', LEVEL, 1),
        select('Game Length', 'targetScore', TARGET, 10),
        toggle('Ceiling', 'ceiling', false),
        toggle('Balloons', 'balloons', true),
        // a Pilot Server decides these for the game it serves
        api.served ? null : select('Screen', 'screen', SCREEN, 'fill'),
        api.served ? null : select('Around It', 'frame', FRAME, 'barn'),
        slider('Volume', 'volMaster'),
        slider('Engines', 'volEngine'),
        slider('Effects', 'volSfx'),
        slider('Music', 'volMusic'));
      return [
        h('h2', {}, 'Settings'),
        md().cast ? h('div', { class: 'bp-cols' }, general, h('div', { class: 'bp-divider' }), modeColumn(md())) : general,
        h('div', { class: 'bp-split' }, button('Controls', () => show('controls', current)), button('Advanced...', () => api.onTuning())),
        button('Back', back),
      ];
    },
    howto: () => {
      // keys always; gamepad and touch columns only when they're there
      const k = api.keys(), one = (set, a) => keyName(set[a][0] || '') || '–', two = (set, a, b) => `${one(set, a)} / ${one(set, b)}`;
      const cols = k.map((set, i) => [`Keys (P${i + 1})`, two(set, 'left', 'right'), two(set, 'up', 'down'), one(set, 'fire'), 'Esc']);
      if (listPads().length) cols.push(['Gamepad', 'Left Stick or D-Pad', 'Right Trigger', 'A', 'Start']);
      if (isTouch()) cols.push(['Touch', '← / → Buttons', 'Slider', 'Fire Button', '❚❚ Button']);
      const rows = ['', 'Turn', 'Throttle', 'Fire', 'Pause'];
      if (md().cast) {
        // the toy box (Animal Mayhem and Mr. Dog Fan Club)
        const use = { 'Keys (P1)': one(k[0], 'alt'), 'Keys (P2)': one(k[1], 'alt'), Gamepad: 'B', Touch: 'Toy Box Button' };
        const pick = { 'Keys (P1)': two(k[0], 'prev', 'next'), 'Keys (P2)': two(k[1], 'prev', 'next'), Gamepad: 'LB / RB', Touch: '‹ / › Buttons' };
        rows.splice(4, 0, 'Toy Box', 'Change Toy');
        cols.forEach((c) => c.splice(4, 0, use[c[0]], pick[c[0]]));
      }
      return [
        h('h2', {}, 'How to Play'),
        h('h3', { class: 'bp-h3' }, 'Controls'),
        h('div', { class: 'bp-keys-wrap' }, h('table', { class: 'bp-keys' },
          rows.map((label, r) => h('tr', {}, (r ? h('td', {}, label) : h('th', {}, '')), cols.map((c) => h(r ? 'td' : 'th', {}, c[r])))))),
        h('h3', { class: 'bp-h3' }, 'Rules'),
        h('ul', { class: 'bp-rules' }, rules(md().id).map((r) => (r.h ? h('li', { class: 'bp-rules-h' }, r.h) : h('li', {}, r[0], r[1] ? h('ul', {}, r[1].map((x) => h('li', {}, x))) : null)))),
        button('Back', back, 'primary'),
      ];
    },
    // the keys: click one, then press the key to use instead
    controls: () => {
      const keys = api.keys();
      const cell = (p, a) => {
        const b = h('button', { class: 'bp-btn bp-key', 'data-p': p, 'data-a': a }, keys[p][a].map(keyName).join(' · ') || '–');
        b.onclick = () => {
          api.onBlip();
          capture = (code) => { capture = null; api.onControls(bindKey(settings.controls, p, a, code)); show('controls'); };
          b.textContent = 'Press a Key...';
          b.classList.add('wait');
        };
        return b;
      };
      return [
        h('h2', {}, 'Controls'),
        h('p', { class: 'bp-note' }, 'Click a key, then press the one to use instead (Esc to keep it). The taunts are for online matches.' + (api.net?.mine ? ' Saved with your pilot too.' : '')),
        h('div', { class: 'bp-keys-wrap' }, h('table', { class: 'bp-keys bp-controls' },
          h('tr', {}, h('th', {}, ''), h('th', {}, 'Player 1'), h('th', {}, 'Player 2')),
          ACTIONS.map(([a, label]) => h('tr', {}, h('td', {}, label), h('td', {}, cell(0, a)), h('td', {}, cell(1, a)))))),
        h('p', { class: 'bp-status', 'aria-live': 'polite' }),
        h('div', { class: 'bp-split' }, button('Reset to Defaults', () => { api.onControls(null); show('controls'); }), button('Back', () => show(controlsFrom), 'primary')),
      ];
    },
    // a reserved pilot's own settings: their Mid-Air Taunts (and a way to their controls)
    pilot: () => {
      const d = api.pilotData() || {};
      const words = Array.isArray(d.taunts) ? d.taunts : [];
      const sounds = { 1: d.sound1 || null, 2: d.sound2 || null, 3: d.sound3 || null };
      const changed = {};
      let recording = null;
      const rows = [1, 2, 3].map((n) => {
        const text = h('input', { type: 'text', class: 'bp-text bp-taunt-text', maxlength: 20, placeholder: `Taunt ${n}`, spellcheck: 'false', 'aria-label': `Taunt ${n}` });
        text.value = words[n - 1] || '';
        const rec = h('button', { class: 'bp-btn bp-small bp-rec', title: 'Record a sound (up to 2 seconds)' }, '● Rec');
        const play = h('button', { class: 'bp-btn bp-small', title: 'Play the sound' }, '▶');
        const drop = h('button', { class: 'bp-btn bp-small', title: 'Remove the sound' }, '✕');
        const paint = () => { play.classList.toggle('hidden', !sounds[n]); drop.classList.toggle('hidden', !sounds[n]); };
        play.onclick = () => { if (sounds[n]) api.playVoice(sounds[n]); };
        drop.onclick = () => { sounds[n] = null; changed[n] = null; paint(); status('Sound removed. Save to keep it that way.'); };
        rec.onclick = async () => {
          if (recording) { recording.abort(); return; }
          const ctl = new AbortController();
          recording = ctl;
          rec.textContent = '■ Stop'; rec.classList.add('on');
          status('Recording... (2 seconds at most)');
          try {
            const b64 = await recordVoice({ signal: ctl.signal });
            sounds[n] = b64; changed[n] = b64;
            status('Got it. Press ▶ to hear it, and Save to keep it.');
          } catch {
            status("Couldn't use the microphone. Allow it for this page and try again.");
          }
          recording = null;
          rec.textContent = '● Rec'; rec.classList.remove('on');
          paint();
        };
        paint();
        return { n, text, el: h('div', { class: 'bp-taunt-row' }, h('span', { class: 'bp-taunt-n' }, String(n)), text, rec, play, drop) };
      });
      const save = () => {
        api.onPilotSave(rows.map((r) => r.text.value.trim().slice(0, 20)), { ...changed });
        for (const k in changed) delete changed[k];
        status('Saving...');
      };
      return [
        h('h2', {}, 'Pilot Settings'),
        h('p', { class: 'bp-note' }, `${api.net.name}: your Mid-Air Taunts. In online matches, say one over your plane with ${keyName(api.keys()[0].taunt1[0] || '')}, ${keyName(api.keys()[0].taunt2[0] || '')} and ${keyName(api.keys()[0].taunt3[0] || '')}, the buttons at the top on a touch screen, or d-pad up, d-pad down and Y on a gamepad. Up to 20 characters each, and a sound of up to 2 seconds if you like.`),
        h('div', { class: 'bp-taunts' }, rows.map((r) => r.el)),
        h('p', { class: 'bp-status', 'aria-live': 'polite' }),
        button('Save', save, 'primary'),
        h('div', { class: 'bp-split' }, button('Controls', () => show('controls', 'pilot')), button('Back', back)),
      ];
    },
  };

  /** "5 minutes ago", for the latest matches. */
  function ago(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    const [n, u] = s < 90 ? [0, ''] : s < 5400 ? [Math.round(s / 60), 'minute'] : s < 129600 ? [Math.round(s / 3600), 'hour'] : [Math.round(s / 86400), 'day'];
    return n ? `${n} ${u}${n === 1 ? '' : 's'} ago` : 'Just now';
  }
  /** A line of news under the buttons (online: who's about, what went wrong). */
  function status(text) { const el = box.querySelector('.bp-status'); if (el) el.textContent = text || ''; }
  /** The server's own message on the Online screen. */
  function netMessage(text) { const el = box.querySelector('.bp-netmsg'); if (el) { el.textContent = text || ''; el.classList.toggle('hidden', !text); } }
  /**
   * Whether the name typed is free, reserved by someone, or this device's own (`state`), as the
   * Online screen shows it. `forName` drops an answer about a name since changed.
   */
  function nameState(state, forName) {
    const hint = box.querySelector('.bp-namehint'), pin = box.querySelector('.bp-pin'), mine = box.querySelector('.bp-mine');
    if (!hint) return;
    const typed = box.querySelector('input[aria-label="Pilot Name"]')?.value.trim() || '';
    if (forName != null && forName.toLowerCase() !== cleanName(typed).toLowerCase()) return;
    const yours = state === 'yours';
    pin.classList.toggle('hidden', yours);
    mine.classList.toggle('hidden', !yours);
    hint.classList.toggle('hidden', yours);
    hint.textContent = {
      free: 'Nobody has this name. Add a Pilot Code to keep it yours.',
      reserved: 'This name is reserved. Type its Pilot Code to fly as it.',
      checking: '',
    }[state] ?? 'Add a Pilot Code to stop anyone else using your name.';
    hint.dataset.state = state || '';
  }

  let backTo = 'main', capture = null, controlsFrom = 'settings';
  function back() { show(backTo === current || (current === 'online' && backTo === 'online') ? 'main' : backTo); }

  function show(name, from) {
    capture = null;
    // Controls is reached from Settings or Pilot Settings, and goes back there
    if (name === 'controls') { if (from) controlsFrom = from; } else if (from) backTo = from; else if (name === 'main' || name === 'pause' || name === 'netpause' || name === 'online') backTo = name;
    current = name;
    // a screen leaves out what doesn't apply as null (replaceChildren would write "null")
    box.replaceChildren(...screens[name]().filter((el) => el != null));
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
  function cancel() {
    if (current === 'pause' || current === 'netpause') api.onResume();
    else if (current === 'lobby') api.onOnline('cancel');
    else if (current === 'controls') show(controlsFrom);
    else if (current !== 'main' && current !== 'over') back();
  }
  const visible = () => !overlay.classList.contains('hidden');

  box.addEventListener('pointerover', (e) => { const k = items().indexOf(e.target.closest('button, select, input')); if (k >= 0) pick(k); });
  const onKey = (e) => {
    if (capture && visible()) {
      // the Controls screen is waiting for a key
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      if (e.code === 'Escape') { capture = null; show('controls'); } else capture(e.code);
      return;
    }
    if (!visible() || e.target?.closest?.('.dev')) return;
    const k = e.code;
    if (k === 'Escape' && (current === 'pause' || current === 'netpause')) return; // the game resumes
    // typing in a text box: only these keys move about; the rest type
    const typing = e.target?.type === 'text' || e.target?.type === 'password';
    if (typing && !['ArrowUp', 'ArrowDown', 'Tab', 'Escape', 'Enter', 'NumpadEnter'].includes(k)) return;
    if (typing && (k === 'Enter' || k === 'NumpadEnter')) { e.preventDefault(); e.stopPropagation(); e.target.onenter?.(); return; }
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
    show, hide, pollPad, status, netMessage, nameState,
    /** The pilot's data arrived: Pilot Settings shows it. */
    pilotData() { if (current === 'pilot' && !box.querySelector('.bp-rec.on')) show('pilot'); },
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
