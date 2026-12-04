// Advanced settings: a slider for every flight and gameplay number, live readouts of
// player 1's plane, and Export / Import of the values as a JSON file.
// Open it with the ` key, from Settings → Advanced..., or by adding ?dev to the URL.
// On screens with a mouse it can be dragged around by its title bar.

import { TUNING, TUNING_TABS } from '../config.js';
import { pitchOf } from '../sim/plane.js';
import { h } from './dom.js';

const FILE_NAME = 'biplanes-2026-settings.json';

export function makeDevPanel(root, { cfg, getPlane, onChange, onReset }) {
  const readout = h('pre', { class: 'dev-read' });
  const rows = h('div', { class: 'dev-rows', role: 'tabpanel' });
  let tab = 0;
  const tabs = h('div', { class: 'dev-tabs', role: 'tablist' }, TUNING_TABS.map(([name], i) =>
    h('button', { type: 'button', role: 'tab', onclick: () => { tab = i; build(); rows.scrollTop = 0; } }, name)));
  const note = h('div', { class: 'dev-note', role: 'status' });
  const build = () => {
    [...tabs.children].forEach((b, i) => { b.classList.toggle('on', i === tab); b.setAttribute('aria-selected', String(i === tab)); });
    rows.replaceChildren(...TUNING_TABS[tab][1].map(([k, min, max, step]) => {
      const val = h('span', { class: 'dev-val' }, String(cfg[k]));
      const r = h('input', { type: 'range', min, max, step, value: cfg[k], id: 'dev-' + k });
      r.addEventListener('input', () => { cfg[k] = +r.value; val.textContent = r.value; onChange(k, +r.value); });
      return h('label', { class: 'dev-row' }, h('span', {}, k), r, val);
    }));
  };
  const say = (text) => { note.textContent = text; clearTimeout(say.t); say.t = setTimeout(() => { note.textContent = ''; }, 4000); };

  /** Values as a file: every advanced value, so a file fully describes a setup. */
  function exportFile() {
    const values = {};
    for (const [k] of TUNING) values[k] = cfg[k];
    const json = JSON.stringify({ game: 'biplanes-2026', advanced: values }, null, 2);
    try {
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      const a = h('a', { href: url, download: FILE_NAME });
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      say(`Saved ${FILE_NAME}`);
    } catch {
      navigator.clipboard?.writeText(json).then(() => say('Copied to the clipboard'), () => say('Could not save the file'));
    }
  }

  /** Apply values from a file. Accepts an exported file or a plain { key: value } object. */
  function importValues(data) {
    const src = data && typeof data === 'object' && data.advanced && typeof data.advanced === 'object' ? data.advanced : data;
    if (!src || typeof src !== 'object') throw new Error('not a settings file');
    let n = 0;
    for (const [k, min, max] of TUNING) {
      const v = src[k];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      cfg[k] = Math.max(min, Math.min(max, v));
      onChange(k, cfg[k]);
      n++;
    }
    if (!n) throw new Error('no settings found');
    build();
    return n;
  }

  const fileInput = h('input', { type: 'file', accept: '.json,application/json', class: 'hidden' });
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    try { say(`Imported ${importValues(JSON.parse(await f.text()))} settings from ${f.name}`); }
    catch (e) { say(`Couldn't import ${f.name}: ${e.message}`); }
  });

  const btn = (label, onclick) => h('button', { type: 'button', onclick }, label);
  const title = h('b', { class: 'dev-title' }, 'Advanced Settings');
  const head = h('div', { class: 'dev-head' }, title,
    btn('Export...', exportFile), btn('Import...', () => fileInput.click()),
    btn('Reset', () => { onReset(); build(); say('Back to the defaults'); }), btn('Close', () => toggle(false)));
  const el = h('div', { class: 'dev hidden', role: 'dialog', 'aria-label': 'Advanced settings' }, head, note, readout, tabs, rows, fileInput);
  root.appendChild(el);
  build();

  // drag by the title bar with a mouse or pen (touch screens keep it fixed)
  let drag = null;
  head.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.button !== 0 || e.target.closest('button')) return;
    const r = el.getBoundingClientRect(), pr = root.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, pr, w: r.width, h: r.height };
    head.setPointerCapture?.(e.pointerId);
    el.classList.add('dragging');
    e.preventDefault();
  });
  head.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { pr, dx, dy, w, h: hgt } = drag;
    const x = Math.max(0, Math.min(pr.width - w, e.clientX - pr.left - dx));
    const y = Math.max(0, Math.min(pr.height - Math.min(hgt, 40), e.clientY - pr.top - dy));
    el.style.left = x + 'px'; el.style.top = y + 'px';
  });
  const endDrag = () => { drag = null; el.classList.remove('dragging'); };
  head.addEventListener('pointerup', endDrag);
  head.addEventListener('pointercancel', endDrag);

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

  return { toggle, update, importValues, refresh: build, get open() { return !el.classList.contains('hidden'); } };
}

