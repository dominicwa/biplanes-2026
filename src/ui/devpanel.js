// Flight tuning panel: a slider for every flight number, live readouts of
// player 1's plane, and a button that copies the values as JSON.
// Open it with the ` key, from Settings, or by adding ?dev to the URL.

import { TUNING, classicConfig } from '../config.js';
import { pitchOf } from '../sim/plane.js';
import { h } from './dom.js';

export function makeDevPanel(root, { cfg, getPlane, onChange, onReset }) {
  const readout = h('pre', { class: 'dev-read' });
  const rows = h('div', { class: 'dev-rows' });
  const build = () => {
    rows.replaceChildren(...TUNING.map(([k, min, max, step]) => {
      const val = h('span', { class: 'dev-val' }, String(cfg[k]));
      const r = h('input', { type: 'range', min, max, step, value: cfg[k] });
      r.addEventListener('input', () => { cfg[k] = +r.value; val.textContent = r.value; onChange(k, +r.value); });
      return h('label', { class: 'dev-row' }, h('span', {}, k), r, val);
    }));
  };
  const copy = h('button', {
    onclick: () => {
      const out = {};
      const base = classicConfig();
      for (const [k] of TUNING) if (cfg[k] !== base[k]) out[k] = cfg[k];
      navigator.clipboard?.writeText(JSON.stringify(out, null, 2)).then(() => { copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy changes'; }, 1200); }).catch(() => { readout.textContent = JSON.stringify(out); });
    },
  }, 'Copy changes');
  const reset = h('button', { onclick: () => { onReset(); build(); } }, 'Reset');
  const close = h('button', { onclick: () => toggle(false) }, 'Close');
  const el = h('div', { class: 'dev hidden' }, h('div', { class: 'dev-head' }, h('b', {}, 'Flight tuning'), copy, reset, close), readout, rows);
  root.appendChild(el);
  build();

  function toggle(on) {
    const show = on ?? el.classList.contains('hidden');
    el.classList.toggle('hidden', !show);
    if (show) build();
  }

  function update() {
    if (el.classList.contains('hidden')) return;
    const p = getPlane();
    if (!p) return;
    const sp = Math.hypot(p.vx, p.vy);
    readout.textContent =
      `state ${p.state.padEnd(7)} engine ${p.engine ? 'on ' : 'OFF'}\n` +
      `speed ${sp.toFixed(0).padStart(4)}   pitch ${pitchOf(p.a).toFixed(0).padStart(4)}°\n` +
      `throttle ${(p.throttle * 100).toFixed(0).padStart(3)}%  strain ${(p.strain / cfg.climbLimit * 100).toFixed(0).padStart(3)}%\n` +
      `height ${(182 - p.y).toFixed(0).padStart(4)}`;
  }

  return { toggle, update };
}
