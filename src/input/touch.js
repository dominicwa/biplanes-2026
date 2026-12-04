// On-screen controls for phones and tablets: rotate buttons under the left thumb,
// fire and a throttle slider under the right. Shown once the screen is touched.

import { h } from '../ui/dom.js';

export function makeTouch(root) {
  const state = { turn: 0, throttle: 0, fire: false, alt: false, used: false };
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
  const alt = btn('tc-alt', 'Hook', () => { state.alt = true; }, () => { state.alt = false; });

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

  const el = h('div', { class: 'touch hidden' },
    h('div', { class: 'tc-pad tc-l' }, left, right),
    h('div', { class: 'tc-pad tc-r' }, slider, h('div', { class: 'tc-fires' }, alt, fire)));
  root.appendChild(el);

  const onFirstTouch = (e) => { if (e.pointerType === 'touch') { state.used = true; el.classList.remove('hidden'); } };
  window.addEventListener('pointerdown', onFirstTouch, true);

  return {
    state,
    el,
    setThrottle(v) { state.throttle = v; paint(); },
    show(on) { el.classList.toggle('hidden', !on || !state.used); },
    /** Show the secondary weapon button only when there is one ('hook' or 'feed'). */
    secondary(kind) {
      const on = !!kind && kind !== 'none';
      alt.classList.toggle('hidden', !on); if (!on) state.alt = false;
      alt.dataset.kind = kind; alt.setAttribute('aria-label', kind === 'feed' ? 'Chicken feed' : 'Hook');
    },
    destroy() { window.removeEventListener('pointerdown', onFirstTouch, true); el.remove(); },
  };
}
