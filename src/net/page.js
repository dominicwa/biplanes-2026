// What a Pilot Server says about the game in its page, in <meta> tags: where Exit Game goes
// (only when the player came from the server's Pilot Arcade), and how the game fills the
// window (the port's settings). Only the copy a Pilot Server serves reads them.

import { SHAPES, FRAMES } from '../config.js';

export function pageSettings(doc = globalThis.document) {
  const meta = (name) => doc?.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? null;
  const exit = meta('pilot-exit');
  const kind = meta('pilot-frame');
  const [top, bottom] = (meta('pilot-frame-colours') || '').trim().split(/\s+/);
  const hex = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);
  return {
    // relative to the page (the server writes "../../", the Pilot Arcade from /play/<port>/)
    exit: exit === null ? null : new URL(exit || '/', doc.location?.href || 'http://localhost/').href,
    shape: SHAPES[meta('pilot-screen')] || 0,
    frame: {
      kind: FRAMES.includes(kind) ? kind : 'barn',
      colours: [hex(top, '#2a3d52'), hex(bottom, '#0d1620')],
      image: meta('pilot-frame-image') || '',
    },
  };
}
