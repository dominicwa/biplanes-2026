// Gamepad API, standard mapping. Left stick or d-pad left/right pulls the nose
// up/down (following the plane, like the keys), the right trigger is analog throttle,
// A / X fire, B uses the tool, LB / RB cycle through them and Start pauses. Online, d-pad up,
// d-pad down and Y say Mid-Air Taunts 1, 2 and 3.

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
    stickX: Math.abs(lx) > DEAD ? -Math.sign(lx) * Math.min(1, (Math.abs(lx) - DEAD) / (1 - DEAD) * 1.25) : 0,
    dpad: (b(14) > 0.5 ? 1 : 0) - (b(15) > 0.5 ? 1 : 0),
    throttle: b(7),
    brake: b(6),
    fire: b(0) > 0.5 || b(2) > 0.5,
    alt: b(1) > 0.5,
    cycle: (b(5) > 0.5 ? 1 : 0) - (b(4) > 0.5 ? 1 : 0),
    start: b(9) > 0.5,
    taunt: b(12) > 0.5 ? 0 : b(13) > 0.5 ? 1 : b(3) > 0.5 ? 2 : -1,
    any: mag > DEAD || pad.buttons.some((x) => x.pressed),
  };
}

export function rumble(pad, strong = 0.6, ms = 180) {
  try {
    const act = pad && pad.vibrationActuator;
    if (act && act.playEffect) act.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong / 2 });
  } catch { /* not supported */ }
}
