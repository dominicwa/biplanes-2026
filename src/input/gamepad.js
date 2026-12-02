// Gamepad API, standard mapping. Left stick points the plane (it turns towards
// the stick), the d-pad rotates it, the right trigger is analog throttle,
// A / RB / X fire and Start pauses.

const DEAD = 0.35;

export function listPads() {
  const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()) : [];
  return pads.filter((p) => p && p.connected);
}

/** Snapshot of one pad, or null. */
export function readPad(pad) {
  if (!pad) return null;
  const b = (i) => (pad.buttons[i] ? pad.buttons[i].value || (pad.buttons[i].pressed ? 1 : 0) : 0);
  const lx = pad.axes[0] || 0, ly = pad.axes[1] || 0;
  const mag = Math.hypot(lx, ly);
  return {
    stick: mag > DEAD ? Math.atan2(-ly, lx) : null,
    dpad: (b(14) > 0.5 ? 1 : 0) - (b(15) > 0.5 ? 1 : 0),
    bumperTurn: 0,
    throttle: b(7),
    brake: b(6),
    fire: b(0) > 0.5 || b(5) > 0.5 || b(2) > 0.5,
    start: b(9) > 0.5,
    any: mag > DEAD || pad.buttons.some((x) => x.pressed),
  };
}

export function rumble(pad, strong = 0.6, ms = 180) {
  try {
    const act = pad && pad.vibrationActuator;
    if (act && act.playEffect) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong / 2 });
  } catch { /* not supported */ }
}
