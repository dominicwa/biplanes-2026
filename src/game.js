// The game shell: loop, players, menus. `start(container)` mounts everything
// into one element and returns `stop()`, which removes it again.

import { WORLD, modeById, TOOLS, widthFor, SHAPES } from './config.js';
import { createWorld, stepWorld, endGame, liven, TICK } from './sim/world.js';
import { makePilot, think } from './ai/pilot.js';
import { makeRng } from './sim/rng.js';
import { makeRenderer } from './render/render.js';
import { makeFrame } from './render/frame.js';
import { makeFinale } from './render/finale.js';
import { makeAudio } from './audio/synth.js';
import { makeKeyboard } from './input/keyboard.js';
import { decodeVoice, VOICE_RATE } from './audio/voice.js';
import { listPads, readPad, rumble } from './input/gamepad.js';
import { makeTouch } from './input/touch.js';
import { makeMenu } from './ui/menu.js';
import { makeDevPanel } from './ui/devpanel.js';
import { h } from './ui/dom.js';
import { makeNet, makePlayback, errorText, loginText, makePeer, pageSettings } from './net/online.js';

const STORE_KEY = 'biplanes2026.settings';

const loadSettings = () => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { /* storage unavailable */ }
  // v0.3 called the toy box "weapons"
  if (s.weapons && !s.tools) { s.tools = s.weapons; delete s.weapons; }
  return s;
};
const saveSettings = (s) => { try { localStorage.setItem(STORE_KEY, JSON.stringify(s)); } catch { /* storage unavailable */ } };

export function start(container, opts = {}) {
  const root = h('div', { class: 'bp-root' });
  const canvas = h('canvas', { class: 'bp-canvas' });
  // a Pilot Server's settings for its game: Exit Game, and a fixed shape with a frame around it.
  // Its page decides the screen; any other copy has the Screen setting
  const page = pageSettings();
  const served = !!page.frame;
  const frameCanvas = h('canvas', { class: 'bp-canvas bp-frame', 'aria-hidden': 'true' });
  const pauseBtn = h('button', { class: 'bp-pause hidden', 'aria-label': 'Pause' }, '❚❚');
  const rotate = h('div', { class: 'bp-rotate' }, h('div', {}, '↻'), 'Turn your device sideways to play');
  const modeTag = h('div', { class: 'bp-modetag hidden' });
  const notice = h('div', { class: 'bp-notice hidden', role: 'status' });
  const meter = h('div', { class: 'bp-meter hidden', role: 'status' });
  root.append(frameCanvas, canvas, modeTag, notice, meter, pauseBtn, rotate);
  container.appendChild(root);

  const settings = { volMaster: 0.7, volEngine: 0.55, volSfx: 0.8, volMusic: 0.6, ...loadSettings() };
  // the mode's preset, then the player's settings on top
  const cfg = modeById(settings.mode).config();
  const applySettings = () => {
    for (const k of Object.keys(cfg)) delete cfg[k];
    Object.assign(cfg, modeById(settings.mode).config());
    for (const k of ['ceiling', 'balloons', 'targetScore', 'aiLevel']) if (k in settings) cfg[k] = settings[k];
    const md = modeById(settings.mode);
    if (md.cast) {
      // Animal Mayhem and Mr. Dog Fan Club: the animals or characters, the mode's toys and
      // the sky, all on unless switched off
      const off = settings[md.castKey] || {};
      for (const [k] of md.cast) cfg[k] = off[k] !== false;
      cfg.tools = TOOLS.map(([k]) => k).filter((k) => cfg.tools.includes(k) && !(settings.tools && settings.tools[k] === false));
      for (const k of ['dayNight', 'weather']) if (k in settings) cfg[k] = settings[k];
    }
    if (settings.tuning) Object.assign(cfg, settings.tuning);
    audio.setVolume('master', settings.volMaster);
    audio.setVolume('engine', settings.volEngine);
    audio.setVolume('sfx', settings.volSfx);
    audio.setVolume('music', settings.volMusic);
  };

  const screenNow = () => (served ? page : {
    shape: SHAPES[settings.screen] || 0,
    frame: { kind: settings.frame || 'barn', colours: ['#2a3d52', '#0d1620'], image: '' },
  });
  let scr = screenNow();
  const renderer = makeRenderer(canvas, { maxDpr: matchMedia('(pointer: coarse)').matches ? 2 : 3, shape: scr.shape });
  let border = makeFrame(frameCanvas, scr.frame);
  frameCanvas.classList.toggle('hidden', !scr.shape);
  /** The Screen settings changed: the new shape and frame, and the title's match to fit. */
  const setScreen = () => {
    const n = screenNow();
    if (n.shape === scr.shape && n.frame.kind === scr.frame.kind) return;
    scr = n;
    renderer.setShape(n.shape);
    border = makeFrame(frameCanvas, n.frame);
    frameCanvas.classList.toggle('hidden', !n.shape);
    resize();
  };
  const audio = makeAudio();
  const keyboard = makeKeyboard(window, settings.controls);
  const touch = makeTouch(root);
  applySettings();

  // screen: 'menu' (title, with the computer playing behind it), 'play', 'paused' or 'over'
  // mode: '1p', '2p', 'demo' (Auto Pilot, and behind the title) or 'online'
  let world, slots, pilots, mode = 'demo', screen = 'menu';
  /** both sets of keys and the first gamepad fly the one plane */
  const solo = () => mode === '1p' || mode === 'online';
  const humans = [0, 1].map(() => ({ throttle: 0, lastPad: 0, lastTouch: 0, padStart: false }));

  // how wide a match here plays: the port's fixed shape, or the window's
  const fitWidth = () => {
    const r = canvas.getBoundingClientRect();
    return widthFor(scr.shape || r.width / Math.max(1, r.height));
  };
  function newMatch(m) {
    mode = m;
    cfg.width = fitWidth();
    world = createWorld(cfg, { players: 2, seed: (Date.now() & 0xffff) + 1 });
    world.noPlayers = m === 'demo'; // the pointer has the toy box (the HUD shows its toy)
    const rng = makeRng(world.rng.state() ^ 0x9e3779b9);
    // slots: 'h0'/'h1' = human player 1/2, 'ai' = computer
    slots = m === '1p' ? ['h0', 'ai'] : m === '2p' ? ['h0', 'h1'] : ['ai', 'ai'];
    pilots = slots.map((s, i) => (s === 'ai' ? makePilot(i, rng) : null));
    humans.forEach((hu) => { hu.throttle = 0; hu.held = true; });
    touch.setThrottle(0);
    audio.silence();
    finale.stop();
  }

  /** The title screen in Animal Mayhem and Mr. Dog Fan Club: jump into the middle of a lively game. */
  function titleMatch() {
    newMatch('demo');
    if (!modeById(settings.mode).cast) return;
    cfg.singer = false;
    liven(world);
    for (let i = 0; i < 6 / TICK; i++) stepWorld(world, world.planes.map((p, k) => think(pilots[k], world)), TICK);
  }

  function padFor(slot) {
    const pads = listPads();
    if (solo()) return pads[0] || null;
    return pads[slot] || null;
  }

  function humanInput(slot, plane, dt) {
    const hu = humans[slot];
    const ks = { turn: 0, throttleDelta: 0, fire: false, alt: false, cycle: 0 };
    const ks2 = { turn: 0, throttleDelta: 0, fire: false, alt: false, cycle: 0 };
    keyboard.read(slot, dt, ks);
    if (solo()) { keyboard.read(1, dt, ks2); ks.turn ||= ks2.turn; ks.throttleDelta ||= ks2.throttleDelta; ks.fire ||= ks2.fire; ks.alt ||= ks2.alt; ks.cycle ||= ks2.cycle; }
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
    const cycle = ks.cycle || (t ? t.cycle : 0) || (pad ? pad.cycle : 0);
    if (pad) { if (pad.start && !hu.padStart) togglePause(); hu.padStart = pad.start; }
    // the press that started the game (Space, Enter or A on a menu) mustn't fire: wait for
    // fire and B to be let go first
    if (hu.held) { if (!fire && !alt) hu.held = false; else return { turn, throttle: hu.throttle, fire: false, alt: false, cycle }; }
    return { turn, throttle: hu.throttle, fire, alt, cycle };
  }

  function togglePause() {
    // online, the game can't stop: the menu just opens over it
    if (screen === 'play') { screen = 'paused'; if (mode === 'online') menu.show('netpause'); else { menu.show('pause'); audio.silence(); } }
    else if (screen === 'paused') resume();
  }
  function resume() { screen = 'play'; menu.hide(); audio.unlock(); humans.forEach((hu) => { hu.held = true; }); }

  // Online: the connection, what we're waiting for, and the match being played back
  let lobby = { kind: 'connect' }, netStatus = '', netMessage = '', online = null, afterLogin = null, noticeTimer = 0;
  // Mid-Air Taunts: speech bubbles over the planes (and the pilot's own data, with their words)
  const GAME = 'biplanes-2026';
  let bubbles = [], pilotData = null, lastTaunt = 0, padTaunt = -1;
  function showTaunt(m) {
    if (!online || !world.planes[m.slot]) return;
    for (const b of bubbles) if (b.slot === m.slot) b.el.remove();
    bubbles = bubbles.filter((b) => b.slot !== m.slot);
    const el = h('div', { class: 'bp-taunt' + (m.sound ? ' sound' : '') }, m.text || '');
    root.append(el);
    bubbles.push({ el, slot: m.slot, until: performance.now() + 3200 });
    const voice = m.sound && decodeVoice(m.sound);
    if (voice) audio.voice(voice, VOICE_RATE, world.planes[m.slot].x);
  }
  function placeBubbles() {
    const now = performance.now();
    bubbles = bubbles.filter((b) => {
      const p = online && world.planes[b.slot];
      if (!p || now > b.until + 400) { b.el.remove(); return false; }
      const [x, y] = renderer.toScreen(p.x, p.y);
      b.el.style.left = x + 'px'; b.el.style.top = y + 'px';
      b.el.classList.toggle('out', now > b.until);
      return true;
    });
  }
  function sayTaunt(n) {
    const now = performance.now();
    if (now - lastTaunt < 2000) return;
    lastTaunt = now;
    net.taunt(n);
  }
  const useData = (d) => {
    pilotData = d || {};
    // controls kept with the pilot follow them to this device
    if (pilotData.controls && JSON.stringify(pilotData.controls) !== JSON.stringify(settings.controls)) {
      settings.controls = pilotData.controls; keyboard.setControls(settings.controls); saveSettings(settings);
    }
    menu.pilotData?.(pilotData);
  };
  // a message from the server's admin, over whatever is on screen
  function showNotice(text) {
    notice.textContent = text;
    notice.classList.remove('hidden');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.classList.add('hidden'), 10000);
  }
  const net = makeNet({ onMessage: onNet });
  const other = () => (online ? online.pb.names[1 - online.pb.me] : 'Your opponent');
  function onNet(m) {
    if (m.t === 'welcome') {
      netStatus = m.online > 1 ? `${m.online - 1} other pilot${m.online === 2 ? '' : 's'} online` : 'Connected';
      netMessage = m.message || '';
      if (menu.screen === 'online') { menu.status(netStatus); menu.netMessage(netMessage); menu.nameState(m.reserved ? 'yours' : m.taken ? 'reserved' : net.name.trim() ? 'free' : null); }
      if (m.reserved) net.getData(GAME); else pilotData = null;
    } else if (m.t === 'name') { if (menu.screen === 'online') menu.nameState(m.state, m.name); }
    else if (m.t === 'login') {
      const ok = m.state === 'new' || m.state === 'ok';
      if (menu.screen === 'online') { menu.status(loginText(m)); if (ok) menu.nameState('yours'); }
      if (ok) net.getData(GAME); else if (m.state === 'out') pilotData = null;
      const next = afterLogin;
      afterLogin = null;
      if (ok && next) onlineAction(next.what, next.arg);
    } else if (m.t === 'notice') { showNotice(m.text); }
    else if (m.t === 'data') { if (m.scope === GAME) useData(m.data); }
    else if (m.t === 'saved') { if (menu.screen === 'pilot' || menu.screen === 'controls') menu.status('Saved.'); }
    else if (m.t === 'taunt') showTaunt(m);
    else if (m.t === 'wait') { lobby = m; if (screen === 'menu') menu.show('lobby'); }
    else if (m.t === 'idle') { if (screen === 'menu' && menu.screen === 'lobby') menu.show('online'); }
    else if (m.t === 'start') startOnline(m);
    else if (m.t === 'f') online?.pb.feed(m);
    else if (m.t === 'rtc') online?.peer?.handle(m.d);
    else if (m.t === 'snap') online?.pb.snap(m);
    else if (m.t === 'over') { if (online) online.result = m; }
    else if (m.t === 'again') menu.status(`${other()} wants a rematch!`);
    else if (m.t === 'gone') {
      // the other pilot left: a walkover
      if (online) online.pb.walkover();
      if (online) { online.gone = true; online.note = `${other()} left the match.`; }
      menu.status(`${other()} left the match.`);
    } else if (m.t === 'error' || m.t === 'closed') {
      netStatus = errorText(m);
      if (online && m.t === 'closed') {
        online.gone = true; online.note = netStatus;
        if (screen !== 'over' && screen !== 'menu') { endGame(online.pb.world); }
        menu.status(netStatus);
      } else if (screen === 'menu') {
        if (menu.screen === 'lobby') menu.show('online');
        menu.status(netStatus);
      }
    }
  }
  /**
   * How good the line to the other player is: how late their controls reach us (the more, the
   * more their plane gets guessed and put right), with the ping to the server and, when we're
   * linked straight to them, between us.
   */
  let meterKey = '', meterT = 0;
  function showMeter(live) {
    const lobby = screen === 'menu' && (menu.screen === 'online' || menu.screen === 'lobby') && net.connected;
    meter.classList.toggle('hidden', !(live || lobby) || !net.rtt);
    if (meter.classList.contains('hidden') || performance.now() - meterT < 500) return;
    meterT = performance.now();
    const server = Math.round(net.rtt), peer = live && online.peer?.open ? Math.round(online.peer.rtt) : 0;
    // live: how late the other player's controls come, before our wait; else the trip to the server and back again
    const late = live ? (online.pb.late + online.pb.delay) * TICK * 1000 : server * 1.5;
    const bars = late < 60 ? 4 : late < 120 ? 3 : late < 200 ? 2 : 1;
    const word = ['', 'Poor', 'Fair', 'Good', 'Great'][bars];
    const text = `Ping ${server} ms` + (peer ? ` · Direct ${peer} ms` : '');
    const key = bars + text;
    if (key === meterKey) return;
    meterKey = key;
    meter.dataset.bars = bars;
    meter.title = `Connection: ${word}. Ping to the server ${server} ms` + (peer ? `, straight to the other pilot ${peer} ms.` : '.') + (bars < 3 ? ' The other plane may jump a little as its moves catch up.' : '');
    meter.replaceChildren(h('span', { class: 'bp-bars', 'aria-hidden': 'true' }, ...[1, 2, 3, 4].map((b) => h('i', { class: b <= bars ? 'on' : '' }))), h('span', { class: 'bp-meter-word' }, `${word}\u00a0·\u00a0`), h('span', {}, text));
  }
  function startOnline(m) {
    audio.unlock();
    mode = 'online';
    online?.peer?.close();
    let peer = null;
    // our controls go to the server, and straight to the other player too when we can reach them
    const pb = makePlayback(m, { input: (i, k) => { net.input(i, k); peer?.input(k, i); }, desync: () => net.desync(), get rtt() { return net.rtt; } });
    peer = m.p2p ? makePeer({ me: m.me, ice: m.p2p, send: (d) => net.rtc(d), onInput: (k, i) => pb.direct(k, i) }) : null;
    online = { pb, peer, result: null, gone: false };
    bubbles.forEach((b) => b.el.remove()); bubbles = [];
    touch.taunts(m.taunts && m.taunts[m.me]);
    world = pb.world;
    slots = pb.me === 0 ? ['h0', 'net'] : ['net', 'h0'];
    pilots = [null, null];
    humans.forEach((hu) => { hu.throttle = 0; hu.held = true; });
    touch.setThrottle(0);
    audio.silence();
    finale.stop();
    menu.lock(false);
    screen = 'play';
    menu.hide();
  }
  function onlineAction(what, arg, then) {
    const id = modeById(settings.mode).id;
    if (what === 'check') { net.checkName(net.name); return; }
    if (what === 'login') { afterLogin = then || null; menu.status('Checking the code...'); net.login(arg); return; }
    if (what === 'logout') { net.logout(); menu.nameState('reserved'); menu.status('Logged out. The name stays reserved.'); return; }
    if (what === 'quick') { lobby = { kind: 'quick', mode: id }; menu.show('lobby'); net.quick(id); }
    else if (what === 'host') { lobby = { kind: 'connect' }; menu.show('lobby'); net.host(id, settings.onlineTarget || 10); }
    else if (what === 'join') { menu.status('Joining...'); net.join(arg); }
    else if (what === 'cancel') { net.cancel(); menu.show('online'); }
    else if (what === 'again') { if (online?.gone) menu.status(`${other()} has gone.`); else { net.again(); menu.status(`Waiting for ${other()}...`); } }
    else if (what === 'leave') { net.leave(); quitToTitle(); }
  }
  function quitToTitle() {
    if (mode === 'online') { net.leave(); online?.peer?.close(); online = null; touch.taunts(null); }
    screen = 'menu'; titleMatch(); menu.show('main');
  }

  const menu = makeMenu(root, {
    settings,
    net,
    exit: page.exit,
    served,
    online: () => mode === 'online',
    lobby: () => lobby,
    netStatus: () => netStatus,
    netMessage: () => netMessage,
    pilotData: () => pilotData,
    keys: () => keyboard.keys,
    /** The player changed their keys (`controls`, null for the defaults). */
    onControls(c) {
      if (c) settings.controls = c; else delete settings.controls;
      keyboard.setControls(settings.controls); saveSettings(settings);
      if (net.mine) net.setData(GAME, 'controls', settings.controls || null);
    },
    /** Pilot Settings saved: the taunts' words, and any sounds changed (base64, or null to drop one). */
    onPilotSave(taunts, sounds) {
      net.setData(GAME, 'taunts', taunts);
      for (const [n, v] of Object.entries(sounds)) net.setData(GAME, 'sound' + n, v);
      pilotData = { ...(pilotData || {}), taunts };
      for (const [n, v] of Object.entries(sounds)) { if (v) pilotData['sound' + n] = v; else delete pilotData['sound' + n]; }
    },
    playVoice(b64) { audio.unlock(); const v = decodeVoice(b64); if (v) audio.voice(v, VOICE_RATE); },
    onOnline: onlineAction,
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
    onQuit: quitToTitle,
    onEndGame() { if (world) { endGame(world); screen = 'play'; menu.hide(); } },
    onPlayAgain() { const m = mode; newMatch(m); screen = 'play'; menu.hide(); audio.unlock(); },
    onMascotSplat(kind) { audio.onEvents([{ type: 'mascotSplat', kind, x: WORLD.w / 2 }]); },
    onMascotSound(type) { audio.onEvents([{ type, x: WORLD.w / 2 }]); },
    onSettings() { applySettings(); saveSettings(settings); setScreen(); },
    onTuning() { dev.toggle(true); },
    onMode(id) {
      settings.mode = id; applySettings(); saveSettings(settings);
      dev.refresh();
      if (screen === 'menu') titleMatch();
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

  // the end of the game: the show, then two buttons once the smoke clears
  const finale = makeFinale(root, { onSound: (e) => audio.onEvents([e]) });
  function gameOver() {
    screen = 'over';
    audio.silence(); audio.unlock();
    finale.start(world, {
      awards: !!modeById(online ? online.pb.mode : settings.mode).cast,
      names: online && mode === 'online' ? online.pb.names : null,
      // the top of the Play Again buttons, so the scoreboard fits above them
      floor: () => { const b = root.querySelector('.bp-menu[data-screen=over]'); return b ? b.getBoundingClientRect().top - root.getBoundingClientRect().top : null; },
    });
    menu.show('over');
    menu.lock(true);
    if (online?.note) menu.status(online.note);
  }

  // Auto Pilot: the mouse or a finger can poke at things (the world does what a poke means).
  // One pointer at a time, so a second finger doesn't yank the hook about.
  let poker = null;
  const release = () => { if (poker === null) return; poker = null; if (world.pointer) world.pokes.push({ type: 'up' }); };
  const poke = (e, type) => {
    if (screen !== 'play' || mode !== 'demo') { if (type === 'up') release(); return; }
    const touch = e.pointerType === 'touch';
    if (type === 'down') {
      if (poker !== null && touch) return;
      poker = e.pointerId;
      // keep the finger's events coming here, and stop a long press doing anything else
      if (touch) e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
    } else if (e.pointerId !== poker) return;
    if (type === 'up') { release(); return; }
    const r = canvas.getBoundingClientRect();
    const [x, y] = renderer.toWorld(e.clientX - r.left, e.clientY - r.top);
    // a tap on either toy box icon changes the pointer's toy
    if (type === 'down' && renderer.toolIconAt(x, y, touch ? 1.6 : 1)) { world.pokes.push({ type: 'cycle', dir: 1 }); poker = null; return; }
    if (type === 'down' && renderer.skyBodyAt(x, y, touch ? 1.5 : 1)) { world.pokes.push({ type: 'time' }); return; }
    if (type === 'move' && !world.pointer) return;
    world.pokes.push(touch ? { type, x, y, touch } : { type, x, y });
  };
  const onDown = (e) => poke(e, 'down');
  const onMove = (e) => poke(e, 'move');
  const onUp = (e) => poke(e, 'up');
  // the last finger off the screen always lets go, whatever the pointer events did
  const onTouchEnd = (e) => { if (!e.touches.length) release(); };
  const noMenu = (e) => { if (mode === 'demo' && screen === 'play') e.preventDefault(); };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('lostpointercapture', onUp);
  canvas.addEventListener('contextmenu', noMenu);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('touchend', onTouchEnd);
  window.addEventListener('touchcancel', onTouchEnd);
  const onKey = (e) => {
    if (e.target?.type === 'text') return;
    if (e.code === 'Backquote') { dev.toggle(); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play' || (screen === 'paused' && (menu.screen === 'pause' || menu.screen === 'netpause'))) { e.preventDefault(); togglePause(); }
    }
  };
  window.addEventListener('keydown', onKey);
  const onVis = () => { if (document.hidden && screen === 'play' && mode !== 'online') togglePause(); };
  document.addEventListener('visibilitychange', onVis);
  const resize = () => {
    // behind the title, the demo match starts again to fit a window of another shape (a match
    // being played keeps its width, with the scenery carried on around it)
    if (world && screen === 'menu' && mode === 'demo' && fitWidth() !== world.cfg.width) titleMatch();
    renderer.resize(); if (scr.shape) border.draw(renderer.view);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  titleMatch();
  menu.show('main');

  let last = performance.now(), acc = 0, raf = 0, frameT = 0, menuPadPrev = {}, demoCycle = 0, gameRect = '';
  /** Auto Pilot: the usual keys and gamepad buttons change the pointer's tool. */
  function demoTools(dt) {
    let c = 0;
    for (const i of [0, 1]) {
      const ks = { turn: 0, throttleDelta: 0, fire: false, alt: false, cycle: 0 };
      keyboard.read(i, dt, ks);
      c ||= ks.cycle;
    }
    for (const pad of listPads()) c ||= readPad(pad).cycle;
    if (c && c !== demoCycle) world.pokes.push({ type: 'cycle', dir: c });
    demoCycle = c;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; frameT += dt;
    const live = mode === 'online' && (screen === 'play' || screen === 'paused');
    const running = !live && (screen === 'play' || screen === 'menu');
    const humansHere = slots.some((s) => s !== 'ai');
    pauseBtn.classList.toggle('hidden', screen !== 'play');
    touch.show(screen === 'play' && humansHere && listPads().length === 0);
    const mine = online && mode === 'online' ? online.pb.me : 0;
    touch.tool(world.planes[mine].tool, world.cfg.tools.length);
    // the mode's name at the top of the game, on every screen but the title (online, who's playing)
    const tag = screen === 'menu' && menu.screen === 'main' ? null : modeById(mode === 'online' ? online.pb.mode : settings.mode);
    modeTag.classList.toggle('hidden', !tag);
    const label = tag && (mode === 'online' ? `${tag.name} · ${online.pb.names[0]} vs ${online.pb.names[1]}` : tag.name);
    if (tag && modeTag.textContent !== label) { modeTag.textContent = label; modeTag.dataset.mode = tag.id; }
    if (tag) {
      // where the game is on the page (it's letterboxed), for the tag and the menus under it
      const [gx, gy] = renderer.toScreen(0, 0), [gx2] = renderer.toScreen(WORLD.w, 0);
      const key = `${gx | 0},${gy | 0},${gx2 | 0}`;
      if (key !== gameRect) {
        gameRect = key;
        root.style.setProperty('--game-top', Math.max(0, gy) + 'px');
        root.style.setProperty('--game-mid', (gx + gx2) / 2 + 'px');
        root.style.setProperty('--game-w', Math.max(0, gx2 - gx - 16) + 'px');
      }
    }
    showMeter(live);
    // no singer behind the title screen
    cfg.singer = screen !== 'menu';
    if (screen !== 'play') menuPadPrev = menu.pollPad(listPads(), menuPadPrev);

    if (screen === 'play' && mode === 'demo') demoTools(dt);
    if (!live) { keyboard.takeTaunts(); touch.takeTaunts(); }
    placeBubbles();
    if (live) {
      const p = world.planes[mine];
      const inp = humanInput(0, p, dt);
      // Mid-Air Taunts: keys (either set: online is one player), touch buttons, d-pad up and down and Y
      if (screen === 'play') {
        for (const [, n] of keyboard.takeTaunts()) sayTaunt(n);
        for (const n of touch.takeTaunts()) sayTaunt(n);
        const pt = readPad(padFor(0))?.taunt ?? -1;
        if (pt >= 0 && pt !== padTaunt) sayTaunt(pt);
        padTaunt = pt;
      }
      // online: our controls go into the prediction at once (just the throttle while the menu's open)
      const sent = screen === 'play' ? inp : { turn: 0, throttle: humans[0].throttle, fire: false, alt: false, cycle: 0 };
      online.pb.step(dt, sent, (w) => {
        renderer.onEvents(w.events);
        audio.onEvents(w.events);
        for (const e of w.events) if ((e.type === 'hit' || e.type === 'crash') && e.id === mine) rumble(padFor(0), e.type === 'crash' ? 1 : 0.5, e.type === 'crash' ? 350 : 150);
      });
      world = online.pb.world;
      renderer.stepFx(world, dt);
      if (online.pb.over) gameOver();
    }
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
      if (world.over) {
        // behind the title screen the computer just starts again; otherwise, the show
        if (screen === 'menu') titleMatch();
        else gameOver();
      }
    }
    if (screen === 'over') {
      renderer.stepFx(world, dt);
      if (finale.step(dt)) menu.lock(false);
    }
    if (screen === 'play' || live) audio.update(world, dt);
    renderer.draw(mode === 'online' && online ? online.pb.view : world, frameT);
    finale.draw();
    dev.update();
  }
  raf = requestAnimationFrame(frame);

  return {
    stop() {
      cancelAnimationFrame(raf);
      clearTimeout(noticeTimer); keyboard.destroy(); touch.destroy(); menu.destroy(); audio.destroy(); ro.disconnect(); net.close();
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      document.removeEventListener('visibilitychange', onVis);
      root.remove();
    },
    get world() { return world; },
    /** Online: which plane is ours, how far ahead of the server's last word we play and aim to (ticks), how often we drifted and the prediction was put right, and the ping. */
    get online() { return online && { me: online.pb.me, ahead: online.pb.lag, lead: online.pb.lead, drifts: online.pb.drifts, rollbacks: online.pb.rollbacks, fixes: online.pb.fixes, delay: online.pb.delay, direct: online.peer?.open ? online.peer.rtt : null, rtt: net.rtt }; },
    cfg,
    audio,
    renderer,
    menu,
    newMatch,
  };
}

export { WORLD };
