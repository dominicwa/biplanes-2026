// Star Wars on VHS (Mr. Dog Fan Club toy box, button B). Press play and the plane becomes a
// futuristic pod racer for a few seconds: huge thrust (so it shoots off and its top speed goes
// way up), an engine that never cuts out on a climb, but it turns like a bus. Then the tape
// runs out and it's a biplane again.
//
// Part of the deterministic simulation (it only changes numbers the flight model reads:
// `podK` for thrust and `turnK` for turning).

/** Pod racers: on with B, off when the tape runs out (or the plane goes down). */
export function stepPod(w, dt, pressedAlt) {
  const { cfg } = w;
  for (const p of w.planes) {
    p.podCool = Math.max(0, (p.podCool || 0) - dt);
    if (p.podT > 0 && p.state !== 'air' && p.state !== 'ground') { end(w, p, false); continue; }
    if (p.tool === 'vhs' && pressedAlt[p.id] && p.state === 'air' && !(p.podT > 0) && !(p.podCool > 0)) {
      p.podT = cfg.podTime; p.podK = cfg.podThrust; p.turnK = cfg.podTurn;
      w.events.push({ type: 'podOn', id: p.id, x: p.x, y: p.y });
    }
    if (!(p.podT > 0)) continue;
    p.podT -= dt;
    p.strain = 0; // its engines don't mind a climb
    if (p.podT <= 0) end(w, p, true);
  }
}

function end(w, p, ranOut) {
  p.podT = 0; p.podK = 1; p.turnK = 1; p.podCool = w.cfg.podCooldown;
  w.events.push({ type: 'podOff', id: p.id, x: p.x, y: p.y, ranOut });
}
