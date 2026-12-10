// On-screen controls for phones and tablets: rotate buttons under the left thumb,
// fire, the tool (with arrows to pick it) and a throttle slider under the
// right. Shown once the screen is touched.

import { h } from '../ui/dom.js';
import { drawToolIcon } from '../render/render.js';
import { TOOLS } from '../config.js';

export function makeTouch(root) {
  const state = { turn: 0, throttle: 0, fire: false, alt: false, cycle: 0, used: false, taunts: [] };
  const held = { l: new Set(), r: new Set() };

  const btn = (cls, label, onDown, onUp) => {
    const el = h('div', { class: 'tc-btn ' + cls, 'aria-label': label });
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture?.(e.pointerId); el.classList.add('on'); onDown(e.pointerId); });
    const up = (e) => { el.classList.remove('on'); onUp(e.pointerId); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return el;
  };
  const sync = () => { state.turn = (held.l.size ? 1 : 0) - (held.r.size ? 1 : 0); };
  const left = btn('tc-left', 'Turn left', (id) => { held.l.add(id); sync(); }, (id) => { held.l.delete(id); sync(); });
  const right = btn('tc-right', 'Turn right', (id) => { held.r.add(id); sync(); }, (id) => { held.r.delete(id); sync(); });
  const fire = btn('tc-fire', 'Fire', () => { state.fire = true; }, () => { state.fire = false; });
  const icon = h('canvas', { width: 96, height: 96, 'aria-hidden': 'true' });
  const alt = btn('tc-alt', 'Toy Box', () => { state.alt = true; }, () => { state.alt = false; });
  alt.appendChild(icon);
  const prev = btn('tc-cycle tc-prev', 'Previous tool', () => { state.cycle = -1; }, () => { state.cycle = 0; });
  const next = btn('tc-cycle tc-next', 'Next tool', () => { state.cycle = 1; }, () => { state.cycle = 0; });
  const tool = h('div', { class: 'tc-tool' }, prev, alt, next);

  const knob = h('div', { class: 'tc-knob' });
  const fill = h('div', { class: 'tc-fill' });
  const slider = h('div', { class: 'tc-throttle', 'aria-label': 'Throttle' }, fill, knob);
  const setFromY = (e) => {
    const r = slider.getBoundingClientRect();
    state.throttle = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
    paint();
  };
  const paint = () => {
    knob.style.bottom = `calc(${state.throttle * 100}% - 14px)`;
    fill.style.height = state.throttle * 100 + '%';
  };
  slider.addEventListener('pointerdown', (e) => { e.preventDefault(); slider.setPointerCapture?.(e.pointerId); setFromY(e); slider.dataset.drag = '1'; });
  slider.addEventListener('pointermove', (e) => { if (slider.dataset.drag) setFromY(e); });
  const end = () => { delete slider.dataset.drag; };
  slider.addEventListener('pointerup', end);
  slider.addEventListener('pointercancel', end);

  // Mid-Air Taunts (online, for a reserved name with some): small buttons along the top
  const tauntBtns = [0, 1, 2].map((n) => {
    const b = h('div', { class: 'tc-btn tc-taunt hidden', role: 'button' });
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.classList.add('on'); state.taunts.push(n); });
    const up = () => b.classList.remove('on');
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    return b;
  });
  const tauntRow = h('div', { class: 'tc-taunts' }, tauntBtns);

  const el = h('div', { class: 'touch hidden' }, tauntRow,
    h('div', { class: 'tc-pad tc-l' }, left, right),
    h('div', { class: 'tc-pad tc-r' }, slider, h('div', { class: 'tc-fires' }, tool, fire)));
  root.appendChild(el);

  const onFirstTouch = (e) => { if (e.pointerType === 'touch') { state.used = true; el.classList.remove('hidden'); } };
  window.addEventListener('pointerdown', onFirstTouch, true);

  return {
    state,
    el,
    setThrottle(v) { state.throttle = v; paint(); },
    /** The taunts to offer (their words; "" or none hides a button). */
    taunts(list) {
      tauntBtns.forEach((b, n) => {
        const t = (list && list[n]) || '';
        b.classList.toggle('hidden', !t);
        if (b.textContent !== t) { b.textContent = t; b.setAttribute('aria-label', 'Taunt: ' + t); }
      });
    },
    /** Taunt buttons pressed since last asked. */
    takeTaunts() { const t = state.taunts; state.taunts = []; return t; },
    show(on) { el.classList.toggle('hidden', !on || !state.used); },
    /** The tool picked (or none), and how many there are to cycle through. */
    tool(kind, count) {
      tool.classList.toggle('hidden', !kind); if (!kind) state.alt = false;
      prev.classList.toggle('hidden', count < 2); next.classList.toggle('hidden', count < 2);
      if (alt.dataset.kind === kind) return;
      alt.dataset.kind = kind || '';
      alt.setAttribute('aria-label', (TOOLS.find(([k]) => k === kind) || [, 'Tool'])[1]);
      const g = icon.getContext('2d');
      if (g && kind) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 96, 96); drawToolIcon(g, kind, 48, 48, 9); }
    },
    destroy() { window.removeEventListener('pointerdown', onFirstTouch, true); el.remove(); },
  };
}
