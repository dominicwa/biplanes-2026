// Two players share one keyboard. Turn keys rotate the plane (left = anticlockwise),
// throttle keys move the throttle up and down, and it stays where you leave it. `alt` uses
// the tool picked; `prev` and `next` cycle through them; the taunt keys say a Mid-Air Taunt
// (online). Every key can be changed (Settings > Controls); the changes are kept in the
// settings as `controls`, one object per player of just what differs from these.

export const KEY_SETS = [
  { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], fire: ['Space', 'KeyF', 'ShiftLeft'], alt: ['KeyE'], prev: ['KeyQ'], next: ['KeyR'], taunt1: ['Digit1'], taunt2: ['Digit2'], taunt3: ['Digit3'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], fire: ['Enter', 'Slash', 'Period', 'ShiftRight', 'Numpad0'], alt: ['ControlRight', 'Quote', 'Numpad1'], prev: ['BracketLeft', 'Numpad2'], next: ['BracketRight', 'Numpad3'], taunt1: ['Digit8', 'Numpad7'], taunt2: ['Digit9', 'Numpad8'], taunt3: ['Digit0', 'Numpad9'] },
];

/** What each key does, in the order the Controls screen lists them. */
export const ACTIONS = [
  ['left', 'Turn Left'], ['right', 'Turn Right'], ['up', 'Throttle Up'], ['down', 'Throttle Down'], ['fire', 'Fire'],
  ['alt', 'Use Toy'], ['prev', 'Previous Toy'], ['next', 'Next Toy'], ['taunt1', 'Taunt 1'], ['taunt2', 'Taunt 2'], ['taunt3', 'Taunt 3'],
];
const TAUNTS = ['taunt1', 'taunt2', 'taunt3'];

/** The keys in force: the defaults with the player's changes (`controls`) on top. */
export function resolveKeys(controls) {
  return KEY_SETS.map((def, i) => {
    const mine = Array.isArray(controls) && controls[i] && typeof controls[i] === 'object' ? controls[i] : {};
    const set = {};
    for (const [a] of ACTIONS) set[a] = Array.isArray(mine[a]) ? mine[a].filter((c) => typeof c === 'string').slice(0, 4) : [...def[a]];
    return set;
  });
}

/**
 * Set `code` as the only key for player `p`'s `action` in `controls` (returned anew). The key is
 * taken off anything else it did, for either player.
 */
export function bindKey(controls, p, action, code) {
  const keys = resolveKeys(controls);
  keys.forEach((set) => { for (const a in set) set[a] = set[a].filter((c) => c !== code); });
  keys[p][action] = [code];
  // keep only what differs from the defaults
  return keys.map((set, i) => {
    const diff = {};
    for (const a in set) if (set[a].join() !== KEY_SETS[i][a].join()) diff[a] = set[a];
    return diff;
  });
}

/** A key's name, for people: "A", "Space", "←", "Right Ctrl". */
export function keyName(code) {
  const named = {
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Space: 'Space', Enter: 'Enter', Slash: '/', Period: '.', Comma: ',',
    Quote: "'", Semicolon: ';', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', Tab: 'Tab',
    ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt',
    NumpadEnter: 'Num Enter', Backspace: 'Backspace',
  };
  if (named[code]) return named[code];
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) return m[1];
  if ((m = /^Digit(\d)$/.exec(code))) return m[1];
  if ((m = /^Numpad(.+)$/.exec(code))) return 'Num ' + m[1];
  return code;
}

export function makeKeyboard(target = window, controls = null) {
  const down = new Set();
  let sets = resolveKeys(controls);
  let taunts = [];
  const onDown = (e) => {
    if (e.target && /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) && e.code !== 'Escape') return;
    if (sets.some((s) => Object.values(s).some((codes) => codes.includes(e.code)))) e.preventDefault();
    if (!e.repeat) sets.forEach((s, i) => TAUNTS.forEach((a, n) => { if (s[a].includes(e.code)) taunts.push([i, n]); }));
    down.add(e.code);
  };
  const onUp = (e) => down.delete(e.code);
  const onBlur = () => down.clear();
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);
  const any = (codes) => codes.some((c) => down.has(c));
  return {
    down,
    /** Use these keys from now on (the player's `controls`). */
    setControls(c) { sets = resolveKeys(c); down.clear(); },
    get keys() { return sets; },
    /** Read set `i` into `state` ({turn, throttleDelta, fire, alt, cycle}); returns whether any key of the set is held. */
    read(i, dt, state) {
      const s = sets[i];
      if (!s) return false;
      const t = (any(s.left) ? 1 : 0) - (any(s.right) ? 1 : 0);
      const th = (any(s.up) ? 1 : 0) - (any(s.down) ? 1 : 0);
      state.turn = t; state.throttleDelta = th; state.fire = any(s.fire); state.alt = any(s.alt);
      state.cycle = (any(s.next) ? 1 : 0) - (any(s.prev) ? 1 : 0);
      return t !== 0 || th !== 0 || state.fire || state.alt || state.cycle !== 0;
    },
    /** Taunt keys pressed since last asked: [[player, taunt 0..2], ...]. */
    takeTaunts() { const t = taunts; taunts = []; return t; },
    destroy() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
