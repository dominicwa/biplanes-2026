// Two players share one keyboard. Turn keys rotate the plane (left = anticlockwise),
// throttle keys move the throttle up and down, and it stays where you leave it. `alt` uses
// the secondary weapon picked; `prev` and `next` cycle through them.

export const KEY_SETS = [
  { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'], fire: ['Space', 'KeyF', 'ShiftLeft'], alt: ['KeyE'], prev: ['KeyQ'], next: ['KeyR'] },
  { left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'], fire: ['Enter', 'Slash', 'Period', 'ShiftRight', 'Numpad0'], alt: ['ControlRight', 'Quote', 'Numpad1'], prev: ['BracketLeft', 'Numpad2'], next: ['BracketRight', 'Numpad3'] },
];

export function makeKeyboard(target = window) {
  const down = new Set();
  const onDown = (e) => {
    if (e.target && /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) && e.code !== 'Escape') return;
    if (KEY_SETS.some((s) => Object.values(s).some((codes) => codes.includes(e.code)))) e.preventDefault();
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
    /** Read set `i` into `state` ({turn, throttleDelta, fire, alt, cycle}); returns whether any key of the set is held. */
    read(i, dt, state) {
      const s = KEY_SETS[i];
      if (!s) return false;
      const t = (any(s.left) ? 1 : 0) - (any(s.right) ? 1 : 0);
      const th = (any(s.up) ? 1 : 0) - (any(s.down) ? 1 : 0);
      state.turn = t; state.throttleDelta = th; state.fire = any(s.fire); state.alt = any(s.alt);
      state.cycle = (any(s.next) ? 1 : 0) - (any(s.prev) ? 1 : 0);
      return t !== 0 || th !== 0 || state.fire || state.alt || state.cycle !== 0;
    },
    destroy() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
