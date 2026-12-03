// Every sound is synthesised with Web Audio: no audio files.
// Each plane has an engine voice whose pitch and propeller chop follow its RPM.

import { WORLD } from '../config.js';

export function makeAudio() {
  let ac = null, master = null, sfx = null, engBus = null, noiseBuf = null;
  const voices = [];
  const vol = { master: 0.7, engine: 0.55, sfx: 0.8 };

  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = vol.master; master.connect(ac.destination);
      sfx = ac.createGain(); sfx.gain.value = vol.sfx; sfx.connect(master);
      engBus = ac.createGain(); engBus.gain.value = vol.engine; engBus.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
  }

  const pan = (x) => Math.max(-0.9, Math.min(0.9, (x / WORLD.w) * 2 - 1));

  function noise() {
    const n = ac.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    n.loopStart = Math.random(); n.loopEnd = n.loopStart + 0.9;
    return n;
  }

  function makeVoice(i) {
    const out = ac.createGain(); out.gain.value = 0;
    const panner = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    out.connect(panner); panner.connect(engBus);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 3;
    const chop = ac.createGain(); chop.gain.value = 0.6;
    lp.connect(chop); chop.connect(out);
    const o1 = ac.createOscillator(); o1.type = 'sawtooth';
    const o2 = ac.createOscillator(); o2.type = 'square';
    const g2 = ac.createGain(); g2.gain.value = 0.35;
    o1.connect(lp); o2.connect(g2); g2.connect(lp);
    // propeller chop: a low oscillator wobbling the gain
    const lfo = ac.createOscillator(); lfo.type = 'triangle';
    const lfoAmt = ac.createGain(); lfoAmt.gain.value = 0.4;
    lfo.connect(lfoAmt); lfoAmt.connect(chop.gain);
    // wind: filtered noise that grows with airspeed
    const wn = noise(); const wbp = ac.createBiquadFilter(); wbp.type = 'bandpass'; wbp.Q.value = 0.7; wbp.frequency.value = 600;
    const wg = ac.createGain(); wg.gain.value = 0;
    wn.connect(wbp); wbp.connect(wg); wg.connect(panner);
    const base = 1 + i * 0.07;
    [o1, o2, lfo, wn].forEach((n) => n.start());
    return { out, panner, lp, o1, o2, lfo, wg, wbp, base, rpm: 0, cough: 0 };
  }

  /** Called every frame with the world: move each engine voice towards its plane. */
  function update(w, dt) {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime;
    w.planes.forEach((p, i) => {
      const v = voices[i] ||= makeVoice(i);
      const sp = Math.hypot(p.vx, p.vy);
      const alive = p.state !== 'dead';
      const running = alive && p.engine && p.state !== 'falling';
      const target = running ? 0.25 + 0.6 * p.throttle + Math.min(0.3, sp / 300) : 0;
      v.rpm += (target - v.rpm) * Math.min(1, dt * (running ? 4 : 2.5));
      // coughing as the climb strains the engine
      const strain = running ? Math.max(0, p.strain / w.cfg.climbLimit - 0.5) * 2 : 0;
      if (strain > 0 && Math.random() < strain * dt * 14) v.cough = 0.12;
      v.cough = Math.max(0, v.cough - dt);
      const f = (38 + 95 * v.rpm) * v.base;
      v.o1.frequency.setTargetAtTime(f, t, 0.03);
      v.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
      v.lfo.frequency.setTargetAtTime(6 + 34 * v.rpm, t, 0.03);
      v.lp.frequency.setTargetAtTime(300 + 1400 * v.rpm, t, 0.05);
      const g = alive && v.rpm > 0.02 ? (0.1 + 0.2 * v.rpm) * (v.cough > 0 ? 0.15 : 1) : 0;
      v.out.gain.setTargetAtTime(g, t, v.cough > 0 ? 0.01 : 0.06);
      const wind = alive && p.state !== 'ground' ? Math.min(0.25, Math.max(0, sp - 30) / 300) * (running ? 0.5 : 1.4) : 0;
      v.wg.gain.setTargetAtTime(wind, t, 0.1);
      v.wbp.frequency.setTargetAtTime(400 + sp * 10, t, 0.1);
      if (v.panner.pan) v.panner.pan.setTargetAtTime(pan(p.x), t, 0.05);
    });
  }

  function env(node, t, peak, attack, decay) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  function shot(x) {
    const t = ac.currentTime;
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 1.2;
    const g = ac.createGain(); env(g, t, 0.5, 0.002, 0.09);
    const p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (p.pan) p.pan.value = pan(x);
    n.connect(bp); bp.connect(g); g.connect(p); p.connect(sfx);
    const o = ac.createOscillator(); o.type = 'square'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(90, t + 0.08);
    const og = ac.createGain(); env(og, t, 0.18, 0.002, 0.08);
    o.connect(og); og.connect(p);
    n.start(t); n.stop(t + 0.15); o.start(t); o.stop(t + 0.12);
  }

  function boom(x, big = 1) {
    const t = ac.currentTime;
    const n = noise(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, t); lp.frequency.exponentialRampToValueAtTime(120, t + 0.9 * big);
    const g = ac.createGain(); env(g, t, 0.9 * big, 0.005, 1.1 * big);
    const p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (p.pan) p.pan.value = pan(x);
    n.connect(lp); lp.connect(g); g.connect(p); p.connect(sfx);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.5);
    const og = ac.createGain(); env(og, t, 0.8 * big, 0.005, 0.6);
    o.connect(og); og.connect(p);
    n.start(t); n.stop(t + 1.4 * big); o.start(t); o.stop(t + 0.7);
  }

  function tone(freqs, type = 'square', len = 0.09, gap = 0.07, level = 0.12) {
    const t0 = ac.currentTime;
    freqs.forEach((f, i) => {
      const t = t0 + i * gap;
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f;
      const g = ac.createGain(); env(g, t, level, 0.005, len);
      o.connect(g); g.connect(sfx); o.start(t); o.stop(t + len + 0.02);
    });
  }

  function pop(x) {
    const t = ac.currentTime;
    const n = noise(); const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 900;
    const g = ac.createGain(); env(g, t, 0.6, 0.001, 0.18);
    const p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (p.pan) p.pan.value = pan(x);
    n.connect(hp); hp.connect(g); g.connect(p); p.connect(sfx);
    n.start(t); n.stop(t + 0.25);
  }

  function sputter(x, up) {
    const t = ac.currentTime;
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.09;
      const n = noise(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = up ? 900 : 500;
      const g = ac.createGain(); env(g, tt, 0.35, 0.003, 0.06);
      n.connect(lp); lp.connect(g); g.connect(sfx); n.start(tt); n.stop(tt + 0.1);
    }
  }

  function panner(x) {
    const p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain();
    if (p.pan) p.pan.value = pan(x);
    p.connect(sfx);
    return p;
  }

  /**
   * A voice through two vowel formants, with a quavering vibrato: goats.
   * `pitch` is [start, peak, end] Hz over `len` seconds.
   */
  function goatVoice(x, { pitch, len, quaver, depth, formants, level, breath }) {
    const t = ac.currentTime;
    const out = panner(x);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.06);
    g.gain.setValueAtTime(level, t + len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(out);
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(pitch[0], t);
    o.frequency.linearRampToValueAtTime(pitch[1], t + len * 0.25);
    o.frequency.linearRampToValueAtTime(pitch[2], t + len);
    // the quaver: wobble both pitch and loudness
    const lfo = ac.createOscillator(); lfo.frequency.value = quaver;
    const fm = ac.createGain(); fm.gain.value = pitch[1] * depth;
    const am = ac.createGain(); am.gain.value = 0.35;
    const trem = ac.createGain(); trem.gain.value = 0.65;
    lfo.connect(fm); fm.connect(o.frequency); lfo.connect(am); am.connect(trem.gain);
    // mouth: closed (m) opening to the vowel
    const mouth = ac.createBiquadFilter(); mouth.type = 'lowpass';
    mouth.frequency.setValueAtTime(350, t); mouth.frequency.exponentialRampToValueAtTime(4000, t + 0.12);
    o.connect(mouth); mouth.connect(trem);
    for (const [f, q, gain] of formants) {
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
      const fg = ac.createGain(); fg.gain.value = gain;
      trem.connect(bp); bp.connect(fg); fg.connect(g);
    }
    o.start(t); lfo.start(t); o.stop(t + len + 0.05); lfo.stop(t + len + 0.05);
    if (breath) {
      // the breathy "hh" at the end
      const n = noise(); const hp = ac.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.8;
      const ng = ac.createGain();
      const tb = t + len * 0.7;
      ng.gain.setValueAtTime(0.0001, t); ng.gain.setValueAtTime(0.0001, tb);
      ng.gain.exponentialRampToValueAtTime(breath, tb + 0.05); ng.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.15);
      n.connect(hp); hp.connect(ng); ng.connect(out); n.start(t); n.stop(t + len + 0.2);
    }
  }

  /** A relaxed "maghh". */
  function bleat(x) {
    const f = 230 + Math.random() * 70;
    goatVoice(x, {
      pitch: [f * 1.05, f * 1.15, f * 0.9], len: 0.65 + Math.random() * 0.25, quaver: 9 + Math.random() * 4, depth: 0.035,
      formants: [[750, 5, 1.6], [1250, 7, 1], [2600, 8, 0.4]], level: 0.32, breath: 0.08,
    });
  }

  /** A high, horrified scream. */
  function scream(x) {
    const f = 900 + Math.random() * 250;
    goatVoice(x, {
      pitch: [f * 0.8, f * 1.45, f * 1.05], len: 0.75, quaver: 24, depth: 0.06,
      formants: [[1100, 4, 1.2], [2400, 5, 1.2], [3600, 6, 0.6]], level: 0.45, breath: 0.15,
    });
  }

  /** A wet splat. */
  function squelch(x) {
    const t = ac.currentTime;
    const out = panner(x);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(1400, t); bp.frequency.exponentialRampToValueAtTime(160, t + 0.22);
    const g = ac.createGain(); env(g, t, 0.9, 0.003, 0.3);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.4);
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    const og = ac.createGain(); env(og, t, 0.6, 0.003, 0.25);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.3);
  }

  function onEvents(events) {
    if (!ac || ac.state !== 'running') return;
    for (const e of events) {
      if (e.type === 'fire') shot(e.x);
      else if (e.type === 'crash') boom(e.x, 1);
      else if (e.type === 'hit') tone([1200, 600], 'square', 0.05, 0.04, 0.1);
      else if (e.type === 'pop') pop(e.x);
      else if (e.type === 'engineCut') sputter(e.x, false);
      else if (e.type === 'engineStart') sputter(e.x, true);
      else if (e.type === 'score') tone([660, 880], 'square', 0.08, 0.08, 0.08);
      else if (e.type === 'penalty') tone([440, 294], 'square', 0.12, 0.1, 0.08);
      else if (e.type === 'bleat') bleat(e.x);
      else if (e.type === 'goatSplat') { scream(e.x); squelch(e.x); }
      else if (e.type === 'win') tone([523, 659, 784, 1046], 'square', 0.16, 0.14, 0.12);
    }
  }

  function setVolume(key, v) {
    vol[key] = v;
    const node = { master, engine: engBus, sfx }[key];
    if (node) node.gain.value = v;
  }

  function silence() {
    if (!ac) return;
    voices.forEach((v) => { v.out.gain.setTargetAtTime(0, ac.currentTime, 0.05); v.wg.gain.setTargetAtTime(0, ac.currentTime, 0.05); });
  }

  function blip() { if (ac && ac.state === 'running') tone([880], 'square', 0.04, 0, 0.06); }

  function destroy() { if (ac) ac.close(); ac = null; voices.length = 0; }

  return { unlock, update, onEvents, setVolume, silence, blip, destroy, vol, get ready() { return !!ac; } };
}
