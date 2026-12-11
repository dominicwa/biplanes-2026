// Every sound is synthesised with Web Audio: no audio files.
// Each plane has an engine voice whose pitch and propeller chop follow its RPM.

import { WORLD } from '../config.js';

export function makeAudio() {
  let ac = null, master = null, sfx = null, engBus = null, musicVol = null, noiseBuf = null;
  const voices = [];
  const vol = { master: 0.7, engine: 0.55, sfx: 0.8, music: 0.6 };

  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = vol.master; master.connect(ac.destination);
      sfx = ac.createGain(); sfx.gain.value = vol.sfx; sfx.connect(master);
      engBus = ac.createGain(); engBus.gain.value = vol.engine; engBus.connect(master);
      musicVol = ac.createGain(); musicVol.gain.value = vol.music; musicVol.connect(master);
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
    updateSe(w, dt);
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
      // a pod racer whines, high and smooth, instead
      const pod = p.podT > 0 && running ? 1 : 0;
      const f = (38 + 95 * v.rpm) * v.base * (1 + 1.4 * pod);
      v.o1.frequency.setTargetAtTime(f, t, pod ? 0.08 : 0.03);
      v.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
      v.lfo.frequency.setTargetAtTime(pod ? 90 : 6 + 34 * v.rpm, t, 0.03);
      v.lp.frequency.setTargetAtTime(300 + 1400 * v.rpm + pod * 2600, t, 0.05);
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
  function goatVoice(x, { pitch, len, quaver, depth, formants, level, breath, at = 0 }) {
    const t = ac.currentTime + at;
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
  function squelch(x, big = 1) {
    const t = ac.currentTime;
    const out = panner(x);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
    bp.frequency.setValueAtTime(1400, t); bp.frequency.exponentialRampToValueAtTime(160, t + 0.22);
    const g = ac.createGain(); env(g, t, 0.9 * Math.min(1.4, big), 0.003, 0.3 * Math.max(0.6, big));
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.5 * Math.max(1, big));
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    const og = ac.createGain(); env(og, t, 0.6, 0.003, 0.25);
    o.connect(og); og.connect(out); o.start(t); o.stop(t + 0.3);
  }

  /** A fright: a rasp and then a plop. The bigger the poop, the lower and longer. */
  function poop(x, amt, big = amt) {
    const t = ac.currentTime;
    const out = panner(x);
    const k = Math.min(1, amt / 12), len = 0.12 + k * 0.45;
    // the rasp: a buzzy, wobbling tone, deeper the bigger the animal (a chick squeaks, a
    // cow rumbles, a giant chicken shakes the windows)
    const o = ac.createOscillator(); o.type = 'sawtooth';
    const f0 = 300 / Math.pow(Math.max(1, big), 0.6);
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.7, t + len);
    const lfo = ac.createOscillator(); lfo.frequency.value = 28 + Math.random() * 10;
    const lg = ac.createGain(); lg.gain.value = f0 * 0.25; lfo.connect(lg); lg.connect(o.frequency);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(220, f0 * 4.5); lp.Q.value = 4;
    const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35 + k * 0.25, t + 0.02);
    g.gain.setValueAtTime(0.3 + k * 0.25, t + len * 0.8); g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(lp); lp.connect(g); g.connect(out);
    o.start(t); lfo.start(t); o.stop(t + len + 0.02); lfo.stop(t + len + 0.02);
    // the plop on the grass
    const tp = t + len * 0.85;
    const pl = ac.createOscillator(); pl.type = 'sine';
    pl.frequency.setValueAtTime(Math.max(90, f0 * 2.2), tp); pl.frequency.exponentialRampToValueAtTime(60, tp + 0.12);
    const pg = ac.createGain(); env(pg, tp, 0.5 + k * 0.3, 0.003, 0.14);
    pl.connect(pg); pg.connect(out); pl.start(tp); pl.stop(tp + 0.2);
  }

  // ---- Animal Mayhem: the farmyard, the eagle, the hook and the weather ----

  const moo = (x, upset = 0, at = 0) => goatVoice(x, upset
    ? { pitch: [170, 260, 140], len: 1.1, quaver: 7, depth: 0.05, formants: [[520, 4, 1.6], [1000, 5, 0.9], [2400, 6, 0.3]], level: 0.5, breath: 0.1, at }
    : { pitch: [112, 104, 88], len: 1.3 + Math.random() * 0.4, quaver: 3.5, depth: 0.012, formants: [[420, 4, 1.8], [850, 5, 0.7], [2200, 6, 0.15]], level: 0.45, breath: 0.03, at });

  function cluck(x, n = 2 + Math.floor(Math.random() * 2)) {
    for (let i = 0; i < n; i++) {
      goatVoice(x, { pitch: [560, 620, 480], len: 0.09, quaver: 1, depth: 0, formants: [[900, 4, 1.2], [1800, 5, 0.6]], level: 0.22, at: i * (0.11 + Math.random() * 0.05) });
    }
  }
  function squawk(x, n = 2) {
    for (let i = 0; i < n; i++) {
      goatVoice(x, { pitch: [800, 1350, 650], len: 0.32, quaver: 28, depth: 0.08, formants: [[1000, 3, 1.3], [2100, 4, 0.9]], level: 0.32, breath: 0.12, at: i * 0.28 });
    }
  }
  function tweet(x, n = 2) {
    const t = ac.currentTime, out = panner(x);
    for (let i = 0; i < n; i++) {
      const tt = t + i * 0.13;
      const o = ac.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(3000, tt); o.frequency.exponentialRampToValueAtTime(4300, tt + 0.07);
      const g = ac.createGain(); env(g, tt, 0.08, 0.005, 0.07);
      o.connect(g); g.connect(out); o.start(tt); o.stop(tt + 0.1);
    }
  }
  function thump(x, f = 90, level = 0.5) {
    const t = ac.currentTime, out = panner(x);
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + 0.15);
    const g = ac.createGain(); env(g, t, level, 0.003, 0.18);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.25);
  }
  /** Each kind's scream, for being hooked, flung, shot or squashed. */
  function shriek(x, kind) {
    if (kind === 'sausage') eek(x);
    else if (kind === 'jayel' || kind === 'geordie' || kind === 'sancho') yelp(x);
    else if (kind === 'cow') moo(x, 1);
    else if (kind === 'chicken') squawk(x, 3);
    else if (kind === 'chick') tweet(x, 5);
    else scream(x);
  }

  /** A raspy eagle's cry; deeper when it's angry. */
  function screech(x, deep = false, at = 0) {
    goatVoice(x, deep
      ? { pitch: [700, 1050, 480], len: 1.3, quaver: 14, depth: 0.05, formants: [[1300, 3, 1.4], [2600, 4, 1]], level: 0.45, breath: 0.3, at }
      : { pitch: [2100, 2900, 1700], len: 0.9, quaver: 20, depth: 0.04, formants: [[2500, 3, 1.2], [3800, 4, 0.7]], level: 0.3, breath: 0.22, at });
  }
  /** Brass: each note is [Hz, start, length] in seconds from `t0`. */
  function brass(notes, t0, level = 1, out = sfx) {
    for (const [f, at, len] of notes) {
      const t = t0 + at;
      for (const [mul, lvl] of [[1, 0.16], [2, 0.06], [0.5, 0.07]]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f * mul;
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
        lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(2600, t + 0.06); lp.frequency.exponentialRampToValueAtTime(900, t + len);
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lvl * level, t + 0.04);
        g.gain.setValueAtTime(lvl * level, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.15);
        o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.2);
      }
    }
  }
  /** A brassy little fanfare to herald the eagle. */
  function fanfare() {
    const t0 = ac.currentTime + 0.05;
    // G3 C4 E4 G4 . E4 G4 C5 ~
    brass([[196, 0, 0.18], [262, 0.18, 0.18], [330, 0.36, 0.18], [392, 0.54, 0.45], [330, 1.02, 0.16], [392, 1.2, 0.16], [523, 1.38, 1.1]], t0);
    // a timpani roll under it
    for (let i = 0; i < 10; i++) {
      const t = t0 + i * 0.05;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(98, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.2);
      const g = ac.createGain(); env(g, t, 0.12 + i * 0.02, 0.004, 0.2);
      o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.25);
    }
  }
  /** The eagle's blast: a rising shimmer and a deep whump. */
  function blast(x) {
    const t = ac.currentTime, out = panner(x);
    for (let i = 0; i < 6; i++) {
      const o = ac.createOscillator(); o.type = 'sine';
      const f = 400 * (1 + i * 0.5);
      o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 4, t + 0.6);
      const g = ac.createGain(); env(g, t, 0.06, 0.02, 0.7);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.8);
    }
    whoosh(x, 0.8, 1);
    boom(x, 0.6);
  }
  function whoosh(x, len = 0.6, level = 0.6, from = 300, to = 3000) {
    const t = ac.currentTime, out = panner(x);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1;
    bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + len);
    const g = ac.createGain(); env(g, t, level, len * 0.4, len * 0.6);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + len + 0.1);
  }
  function clank(x) {
    const t = ac.currentTime, out = panner(x);
    for (const f of [820, 1270, 1960]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain(); env(g, t, 0.12, 0.002, 0.35);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
    }
  }
  function twang(x) {
    const t = ac.currentTime, out = panner(x);
    const o = ac.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(220, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.35);
    const g = ac.createGain(); env(g, t, 0.35, 0.003, 0.35);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.4);
  }
  function ratchet(x) {
    const t = ac.currentTime, out = panner(x);
    for (let i = 0; i < 8; i++) {
      const tt = t + i * 0.04;
      const n = noise(); const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
      const g = ac.createGain(); env(g, tt, 0.18, 0.001, 0.02);
      n.connect(hp); hp.connect(g); g.connect(out); n.start(tt); n.stop(tt + 0.04);
    }
  }
  function crackle(x, len = 0.8, level = 0.3) {
    const t = ac.currentTime, out = panner(x);
    for (let i = 0; i < len * 30; i++) {
      const tt = t + Math.random() * len;
      const n = noise(); const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500 + Math.random() * 3000;
      const g = ac.createGain(); env(g, tt, level * Math.random(), 0.001, 0.015);
      n.connect(hp); hp.connect(g); g.connect(out); n.start(tt); n.stop(tt + 0.03);
    }
  }
  /** Thunder: a crack if it's close, then long rolling rumbles. */
  function thunder(x, delay = 0, big = false, far = false) {
    const t = ac.currentTime + delay, out = panner(x);
    const level = far ? 0.35 : big ? 1 : 0.7;
    if (big) {
      const n = noise(); const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 800;
      const g = ac.createGain(); env(g, t, 0.9, 0.001, 0.25);
      n.connect(hp); hp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.3);
    }
    const len = 2.5 + Math.random() * 2;
    const n = noise(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(far ? 180 : 420, t); lp.frequency.exponentialRampToValueAtTime(90, t + len);
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t);
    // a few uneven swells
    let tt = t;
    for (let i = 0; i < 4; i++) {
      tt += 0.1 + Math.random() * len / 4;
      g.gain.exponentialRampToValueAtTime(level * (0.4 + Math.random() * 0.6), tt);
      g.gain.exponentialRampToValueAtTime(level * 0.15, tt + 0.3 + Math.random() * 0.4);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.5);
    n.connect(lp); lp.connect(g); g.connect(out); n.start(t); n.stop(t + len + 0.6);
  }
  function zap(x) {
    const t = ac.currentTime, out = panner(x);
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 62;
    const lfo = ac.createOscillator(); lfo.frequency.value = 23; const lg = ac.createGain(); lg.gain.value = 30;
    lfo.connect(lg); lg.connect(o.frequency);
    const g = ac.createGain(); env(g, t, 0.35, 0.005, 0.6);
    o.connect(g); g.connect(out); o.start(t); lfo.start(t); o.stop(t + 0.7); lfo.stop(t + 0.7);
    crackle(x, 0.6, 0.5);
    setTimeout(() => { if (ac) pop(x); }, 120);
    setTimeout(() => { if (ac) thump(x, 300, 0.25); }, 900);
  }

  // weather beds: rain hiss and the storm's wind, always running, turned up and down
  let beds = null;
  function makeBeds() {
    const rain = noise(); const rhp = ac.createBiquadFilter(); rhp.type = 'highpass'; rhp.frequency.value = 900;
    const rlp = ac.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 7000;
    const rg = ac.createGain(); rg.gain.value = 0;
    rain.connect(rhp); rhp.connect(rlp); rlp.connect(rg); rg.connect(sfx);
    const wind = noise(); const wbp = ac.createBiquadFilter(); wbp.type = 'bandpass'; wbp.Q.value = 3; wbp.frequency.value = 400;
    const wg = ac.createGain(); wg.gain.value = 0;
    wind.connect(wbp); wbp.connect(wg); wg.connect(sfx);
    rain.start(); wind.start();
    return { rg, wg, wbp };
  }

  // ---- storm music: slow generated ambient pads, flowing plucks and a deep drum ----
  const music = { on: false, next: 0, bar: 0, gain: null, delay: null, voice: 0 };
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // an original, slow progression in D minor: Dm(add9) - Bbmaj7 - Gm9 - Asus4
  const CHORDS = [[50, 57, 62, 64, 65], [46, 53, 57, 60, 62], [43, 50, 55, 57, 58], [45, 52, 57, 59, 62]];
  const ARP = [0, 2, 4, 3, 1, 4, 2, 3];
  function musicBus() {
    if (music.gain) return;
    music.gain = ac.createGain(); music.gain.gain.value = 0; music.gain.connect(musicVol);
    // a long, soft echo for space
    const d = ac.createDelay(2); d.delayTime.value = 0.375;
    const fb = ac.createGain(); fb.gain.value = 0.42;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(music.gain);
    music.delay = d;
  }
  function scheduleBar(t) {
    const chord = CHORDS[music.bar % CHORDS.length];
    const len = 4;
    // pads: a choir-ish "aah" from detuned saws through a vowel
    for (const n of chord.slice(0, 4)) {
      for (const det of [-6, 6]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det;
        const f1 = ac.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 750; f1.Q.value = 1.2;
        const g = ac.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.03, t + 1.3);
        g.gain.setValueAtTime(0.03, t + len - 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 1.4);
        o.connect(f1); f1.connect(g); g.connect(music.gain); o.start(t); o.stop(t + len + 1.5);
      }
    }
    // a deep bass note
    const b = ac.createOscillator(); b.type = 'sine'; b.frequency.value = midi(chord[0] - 12);
    const bg = ac.createGain(); bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.12, t + 0.8); bg.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.5);
    b.connect(bg); bg.connect(music.gain); b.start(t); b.stop(t + len + 0.6);
    // flowing plucks, two octaves up, into the echo
    for (let i = 0; i < 8; i++) {
      const tt = t + i * 0.5;
      const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = midi(chord[ARP[(i + music.bar) % 8] % chord.length] + 12);
      const g = ac.createGain(); env(g, tt, 0.07, 0.004, 0.45);
      o.connect(g); g.connect(music.gain); g.connect(music.delay); o.start(tt); o.stop(tt + 0.5);
    }
    // a big soft drum on 1 and 3, and a ghost before the bar turns
    for (const [at, lvl] of [[0, 0.35], [2, 0.25], [3.5, 0.12]]) {
      const tt = t + at;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(85, tt); o.frequency.exponentialRampToValueAtTime(45, tt + 0.35);
      const g = ac.createGain(); env(g, tt, lvl, 0.006, 0.45);
      o.connect(g); g.connect(music.gain); o.start(tt); o.stop(tt + 0.5);
    }
    music.bar++;
  }
  /** The singer's song: long, sliding, whale-like calls over the music. */
  function whale(t) {
    const chord = CHORDS[(music.bar + 3) % CHORDS.length];
    const notes = [chord[2] + 12, chord[3] + 12, chord[4] + 12, chord[1] + 12, chord[4] + 24];
    const pick = () => midi(notes[Math.floor(Math.random() * notes.length)]);
    const len = 1.4 + Math.random() * 1.8;
    const o = ac.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(pick() * 0.7, t);
    o.frequency.exponentialRampToValueAtTime(pick(), t + len * 0.3);
    o.frequency.exponentialRampToValueAtTime(pick(), t + len * 0.7);
    o.frequency.exponentialRampToValueAtTime(pick() * 0.6, t + len);
    const vib = ac.createOscillator(); vib.frequency.value = 5; const vg = ac.createGain(); vg.gain.value = 9;
    vib.connect(vg); vg.connect(o.frequency);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.25);
    g.gain.setValueAtTime(0.16, t + len * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(music.gain); g.connect(music.delay);
    o.start(t); vib.start(t); o.stop(t + len + 0.05); vib.stop(t + len + 0.05);
    return len;
  }
  function updateMusic(w, dt) {
    const wx = w.weather;
    const want = !!(wx && wx.storm > 0.55);
    const level = wx ? Math.max(0, Math.min(1, (wx.storm - 0.4) / 0.5)) : 0;
    if (want && !music.on) { musicBus(); music.on = true; music.next = ac.currentTime + 0.1; }
    if (music.gain) music.gain.gain.setTargetAtTime(music.on ? level * 0.9 : 0, ac.currentTime, 1.5);
    if (music.on) {
      while (music.next < ac.currentTime + 0.6) { scheduleBar(music.next); music.next += 4; }
      if (!want && level <= 0.01) music.on = false;
    }
    const s = w.singer;
    if (s && s.state === 'sing' && music.gain) {
      music.voice -= dt;
      if (music.voice <= 0) music.voice = whale(ac.currentTime + 0.05) + 0.2 + Math.random() * 0.6;
    }
  }

  function updateSe(w, dt) {
    const wx = w.weather;
    if (!wx) return;
    beds ||= makeBeds();
    const t = ac.currentTime;
    beds.rg.gain.setTargetAtTime(wx.rain * 0.28, t, 0.5);
    const wind = Math.min(1, Math.abs(wx.wind) / Math.max(1, w.cfg.windMax || 26));
    beds.wg.gain.setTargetAtTime(wind * (0.1 + wx.storm * 0.2), t, 0.6);
    beds.wbp.frequency.setTargetAtTime(300 + wind * 500 + Math.sin(t * 0.7) * 120, t, 0.3);
    updateMusic(w, dt);
    updateHouse(w);
  }

  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  /**
   * Time for tea: a stately little brass-band tune of our own, all dotted rhythms and a
   * grand finish, over a side drum and a ting of the teaspoon.
   */
  function teaTune() {
    const t0 = ac.currentTime + 0.05, q = 0.3;
    // [midi note, beats]: C E G C' | B A G. G | F A C' F' | E' D' C' ~
    const tune = [[60, 1], [64, 0.75], [67, 0.25], [72, 2], [71, 0.75], [69, 0.25], [67, 1.5], [67, 0.5],
      [65, 0.75], [69, 0.25], [72, 1], [77, 1.5], [76, 0.5], [74, 0.75], [72, 0.25], [72, 2.5]];
    let at = 0;
    const notes = [], bass = [];
    for (const [m, beats] of tune) { notes.push([hz(m), at, beats * q * 0.92]); at += beats * q; }
    // a tuba underneath, on the beat
    const roots = [48, 48, 43, 43, 41, 41, 43, 48];
    roots.forEach((m, i) => bass.push([hz(m), i * 2 * q, q * 0.8], [hz(m + 7), (i * 2 + 1) * q, q * 0.6]));
    brass(notes, t0, 0.9);
    brass(bass, t0, 0.5);
    // a side drum: a little roll in, then on the off beats
    for (let i = 0; i < at / q * 2; i++) {
      const t = t0 + i * q / 2;
      if (i % 2 === 0 && i > 2) continue;
      const n = noise(); const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1800;
      const g = ac.createGain(); env(g, t, 0.12, 0.002, 0.07);
      n.connect(hp); hp.connect(g); g.connect(sfx); n.start(t); n.stop(t + 0.1);
    }
    // ting, ting goes the spoon on the cup at the end
    for (const [f, d] of [[2637, 0], [3136, 0.16]]) {
      const t = t0 + at + d;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain(); env(g, t, 0.12, 0.002, 0.5);
      o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.6);
    }
  }
  /** A long, satisfied slurp of hot tea, and an "ahh". */
  function sip(x) {
    const t = ac.currentTime, out = panner(x);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6;
    bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
    const g = ac.createGain(); env(g, t, 0.35, 0.04, 0.35);
    // bubbling: the slurp flutters
    const lfo = ac.createOscillator(); lfo.frequency.value = 32; const lg = ac.createGain(); lg.gain.value = 0.2;
    lfo.connect(lg); lg.connect(g.gain);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.45); lfo.start(t); lfo.stop(t + 0.45);
    goatVoice(x, { pitch: [170, 150, 120], len: 0.45, quaver: 5, depth: 0.02, formants: [[700, 5, 1], [1100, 6, 0.6]], level: 0.12, breath: 0.2, at: 0.5 });
  }
  /** A pilot scalded by hot tea. */
  function yelp(x) {
    const f = 380 + Math.random() * 80;
    goatVoice(x, { pitch: [f, f * 1.9, f * 1.2], len: 0.9, quaver: 16, depth: 0.05, formants: [[800, 4, 1.4], [1300, 5, 1], [2600, 6, 0.4]], level: 0.45, breath: 0.12 });
  }
  /** Cut clean through: a ringing "shing". */
  function shing(x) {
    const t = ac.currentTime, out = panner(x);
    for (const [f, l] of [[2900, 0.1], [4350, 0.07], [6100, 0.04]]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
      const g = ac.createGain(); env(g, t, l, 0.004, 0.9);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 1);
    }
    whoosh(x, 0.25, 0.5, 5000, 1200);
  }
  /** China breaking on the ground. */
  function smash(x) {
    const t = ac.currentTime, out = panner(x);
    for (let i = 0; i < 7; i++) {
      const at = t + Math.random() * 0.12, f = 1800 + Math.random() * 3500;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain(); env(g, at, 0.05, 0.001, 0.15 + Math.random() * 0.2);
      o.connect(g); g.connect(out); o.start(at); o.stop(at + 0.4);
    }
    crackle(x, 0.25, 0.3);
  }
  /** A little bugle call, for a flag waved at you. */
  function bugle() {
    const t0 = ac.currentTime + 0.05;
    brass([[hz(67), 0, 0.14], [hz(72), 0.16, 0.14], [hz(76), 0.32, 0.14], [hz(79), 0.48, 0.5], [hz(76), 1.05, 0.14], [hz(79), 1.2, 0.7]], t0, 0.5);
  }

  /** A box of cornflakes emptied out of a plane: a dry, crunchy rustle. */
  function rustle(x, len = 1.4) {
    const t = ac.currentTime, out = panner(x);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8; bp.frequency.value = 3800;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.05);
    g.gain.setValueAtTime(0.22, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 23; const lg = ac.createGain(); lg.gain.value = 0.1;
    lfo.connect(lg); lg.connect(g.gain);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + len + 0.05); lfo.start(t); lfo.stop(t + len + 0.05);
    crackle(x, len, 0.12);
  }
  /** A golf ball off a club (or a plane): a clean "tock". */
  function tock(x, level = 0.35) {
    const t = ac.currentTime, out = panner(x);
    for (const [f, l] of [[1650, level], [2950, level * 0.4]]) {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ac.createGain(); env(g, t, l, 0.001, 0.07);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1);
    }
  }
  /** Boing: a golf ball off an animal's head. */
  function boing(x) {
    const t = ac.currentTime, out = panner(x);
    const o = ac.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.08); o.frequency.exponentialRampToValueAtTime(240, t + 0.5);
    const vib = ac.createOscillator(); vib.frequency.value = 18; const vg = ac.createGain(); vg.gain.value = 40;
    vib.connect(vg); vg.connect(o.frequency);
    const g = ac.createGain(); env(g, t, 0.35, 0.005, 0.5);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.6); vib.start(t); vib.stop(t + 0.6);
    tock(x, 0.25);
  }
  /** A magical rising chime, as the green appears. */
  function chime(level = 0.08) {
    const t0 = ac.currentTime;
    [72, 76, 79, 84, 88].forEach((m, i) => {
      const t = t0 + i * 0.09;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = hz(m);
      const g = ac.createGain(); env(g, t, level, 0.005, 0.9);
      o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 1);
    });
  }
  /** The ball drops in: a rattle round the cup. */
  function rattle(x) {
    const t0 = ac.currentTime, out = panner(x);
    for (let i = 0; i < 5; i++) {
      const t = t0 + i * (0.07 - i * 0.008);
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = 900 - i * 60;
      const g = ac.createGain(); env(g, t, 0.18 - i * 0.025, 0.001, 0.06);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1);
    }
  }
  /** A crowd clapping politely, then a bit less politely. */
  function applause(x, len = 2.2) {
    const t0 = ac.currentTime, out = panner(x);
    for (let i = 0; i < len * 40; i++) {
      const t = t0 + Math.random() * len;
      const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.5; bp.frequency.value = 1200 + Math.random() * 1500;
      const g = ac.createGain(); env(g, t, 0.12 + Math.random() * 0.1, 0.001, 0.04);
      n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.06);
    }
  }
  /** Mr. Dog flies in: a heroic swell of brass. */
  function heroic() {
    const t0 = ac.currentTime + 0.05;
    brass([[hz(55), 0, 0.3], [hz(62), 0.3, 0.3], [hz(67), 0.6, 0.25], [hz(74), 0.85, 0.9], [hz(72), 1.8, 0.2], [hz(74), 2, 0.2], [hz(79), 2.2, 0.9]], t0, 0.7);
  }
  /** The dome: a glassy ping. */
  function ping(x) {
    const t = ac.currentTime, out = panner(x);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(1400, t + 0.4);
    const g = ac.createGain(); env(g, t, 0.12, 0.002, 0.45);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.5);
  }

  /** Mr. Dog coughing up cornflakes: a dry, barky hack. */
  function cough(x) {
    const t = ac.currentTime, out = panner(x);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.setValueAtTime(900, t); bp.frequency.exponentialRampToValueAtTime(500, t + 0.18);
    const g = ac.createGain(); env(g, t, 0.45, 0.01, 0.18);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.25);
    goatVoice(x, { pitch: [260, 220, 180], len: 0.16, quaver: 3, depth: 0.02, formants: [[600, 4, 1], [1000, 5, 0.6]], level: 0.18, breath: 0.4 });
  }

  // ---- Mr. Dog Fan Club ----

  /** A shimmering beam from space: up for arriving, down for leaving. */
  function beam(x, leaving = false) {
    const t0 = ac.currentTime, out = panner(x), len = leaving ? 1.3 : 1.6;
    [0, 4, 7, 11, 14].forEach((st, i) => {
      const o = ac.createOscillator(); o.type = 'sine';
      const f = hz(76 + st);
      o.frequency.setValueAtTime(leaving ? f * 1.5 : f * 0.6, t0); o.frequency.exponentialRampToValueAtTime(leaving ? f * 0.6 : f * 1.5, t0 + len);
      const trem = ac.createOscillator(); trem.frequency.value = 11 + i * 2.3; const tg = ac.createGain(); tg.gain.value = 0.03;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.035, t0 + 0.25); g.gain.setValueAtTime(0.035, t0 + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
      trem.connect(tg); tg.connect(g.gain);
      o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + len + 0.05); trem.start(t0); trem.stop(t0 + len + 0.05);
    });
    whoosh(x, len, 0.12, leaving ? 4000 : 800, leaving ? 800 : 4000);
  }
  /** The pocket instrument: a few busy little chirps. */
  function chirps(x) {
    const t0 = ac.currentTime, out = panner(x);
    for (let i = 0; i < 6; i++) {
      const t = t0 + i * 0.11, f = 2000 + Math.random() * 1600;
      const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.3, t + 0.06);
      const g = ac.createGain(); env(g, t, 0.06, 0.003, 0.07);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1);
    }
  }
  /** A hand on a forehead, and a long sigh. */
  function facepalm(x) {
    const t = ac.currentTime, out = panner(x);
    const n = noise(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const g = ac.createGain(); env(g, t, 0.35, 0.002, 0.06);
    n.connect(lp); lp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.1);
    goatVoice(x, { pitch: [210, 170, 120], len: 1.1, quaver: 3, depth: 0.02, formants: [[600, 4, 1], [1000, 5, 0.5]], level: 0.12, breath: 0.6, at: 0.3 });
  }
  /** Tut tut. */
  function tut(x) {
    const t0 = ac.currentTime, out = panner(x);
    for (const d of [0, 0.22]) {
      const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 4;
      const g = ac.createGain(); env(g, t0 + d, 0.25, 0.001, 0.025);
      n.connect(bp); bp.connect(g); g.connect(out); n.start(t0 + d); n.stop(t0 + d + 0.05);
    }
  }
  /** Little Sausage: a tiny frightened squeak. */
  function eek(x) {
    const f = 900 + Math.random() * 200;
    goatVoice(x, { pitch: [f, f * 1.6, f * 1.3], len: 0.3, quaver: 30, depth: 0.04, formants: [[1800, 4, 1], [3000, 5, 0.6]], level: 0.22, breath: 0.05 });
  }
  /** Earth being dug. */
  function dig(x) {
    const t = ac.currentTime, out = panner(x);
    const n = noise(); const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    const lfo = ac.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 14; const lg = ac.createGain(); lg.gain.value = 0.12;
    lfo.connect(lg); lg.connect(g.gain);
    n.connect(lp); lp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.65); lfo.start(t); lfo.stop(t + 0.65);
  }
  /** Glug, glug. */
  function gulp(x) {
    const t0 = ac.currentTime + 0.3, out = panner(x);
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 0.28;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.12);
      const g = ac.createGain(); env(g, t, 0.3, 0.005, 0.13);
      o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.18);
    }
  }
  /** Geordie, angry. */
  function shout(x) {
    const f = 180 + Math.random() * 30;
    goatVoice(x, { pitch: [f, f * 1.5, f * 1.1], len: 0.7, quaver: 7, depth: 0.03, formants: [[700, 3, 1.4], [1200, 4, 1], [2500, 6, 0.4]], level: 0.35, breath: 0.25 });
  }
  /** A guitar chord, strummed: each string plucked a moment after the last. */
  const GUITAR = [[57, 64, 69, 72, 76], [55, 62, 67, 71, 74], [53, 60, 65, 69, 72], [52, 59, 64, 68, 71]];
  function strum(x, chord = 0, level = 0.07) {
    const t0 = ac.currentTime, out = panner(x);
    GUITAR[chord % GUITAR.length].forEach((m, i) => {
      const t = t0 + i * 0.018, f = hz(m);
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1;
      lp.frequency.setValueAtTime(f * 8, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.4);
      const g = ac.createGain(); env(g, t, level, 0.003, 0.9);
      o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + 1);
    });
  }
  /** A brassy "ta-daa" for becoming Sancho, and a sad trombone for losing the banner. */
  function sanchoBrass(up) {
    const t0 = ac.currentTime + 0.03;
    if (up) brass([[hz(69), 0, 0.12], [hz(73), 0.14, 0.12], [hz(76), 0.28, 0.6]], t0, 0.6);
    else brass([[hz(64), 0, 0.3], [hz(63), 0.32, 0.3], [hz(62), 0.64, 0.3], [hz(61), 0.96, 0.8]], t0, 0.45);
  }

  /** Sancho's guitar: one plucked nylon string, `note` semitones above A3. */
  function pluck(x, note, len = 0.3) {
    const t = ac.currentTime, out = panner(x), f = hz(57 + note);
    for (const [type, mul, level] of [['triangle', 1, 0.16], ['sawtooth', 1, 0.05], ['sine', 2, 0.04]]) {
      const o = ac.createOscillator(); o.type = type; o.frequency.value = f * mul;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 10, t); lp.frequency.exponentialRampToValueAtTime(f * 2, t + 0.25);
      const g = ac.createGain(); env(g, t, level, 0.002, Math.max(0.35, len * 1.6));
      o.connect(lp); lp.connect(g); g.connect(out); o.start(t); o.stop(t + Math.max(0.4, len * 1.8));
    }
  }
  /** Geordie, being sick. */
  function retch(x) {
    const t0 = ac.currentTime + 0.15, out = panner(x);
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 0.42;
      goatVoice(x, { pitch: [140, 95, 80], len: 0.38, quaver: 14, depth: 0.06, formants: [[500, 3, 1.2], [900, 4, 0.7]], level: 0.24, breath: 0.5, at: t - ac.currentTime });
    }
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t0 + 0.9); g.gain.exponentialRampToValueAtTime(0.22, t0 + 1); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t0 + 0.9); n.stop(t0 + 2);
  }
  /** A note going into the ear: up the scale as it fills. */
  const EAR_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  function earPling(x, n, of) {
    const step = Math.floor(((n - 1) / Math.max(1, of - 1)) * (EAR_SCALE.length - 1));
    const t = ac.currentTime, out = panner(x), f = hz(72 + EAR_SCALE[step]);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const o2 = ac.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 3.01;
    const g = ac.createGain(); env(g, t, 0.12, 0.002, 0.35); const g2 = ac.createGain(); env(g2, t, 0.03, 0.002, 0.12);
    o.connect(g); o2.connect(g2); g.connect(out); g2.connect(out); o.start(t); o2.start(t); o.stop(t + 0.4); o2.stop(t + 0.2);
  }
  /** A tape going into the video: clunk, whirr, and the pod racer's engines spooling up (or the reverse). */
  function tape(x, on) {
    const t = ac.currentTime, out = panner(x);
    thump(x, on ? 160 : 120, 0.35);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2400; bp.Q.value = 3;
    const g = ac.createGain(); env(g, t + 0.05, 0.12, 0.005, 0.05);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t + 0.05); n.stop(t + 0.15);
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(on ? 80 : 700, t + 0.1); o.frequency.exponentialRampToValueAtTime(on ? 900 : 70, t + 0.9);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200;
    const og = ac.createGain(); og.gain.setValueAtTime(0.0001, t + 0.1); og.gain.exponentialRampToValueAtTime(0.09, t + 0.3); og.gain.exponentialRampToValueAtTime(0.0001, t + 1);
    o.connect(lp); lp.connect(og); og.connect(out); o.start(t + 0.1); o.stop(t + 1.05);
    whoosh(x, 0.8, 0.25, on ? 400 : 4000, on ? 4000 : 400);
  }

  // ---- The Poop Flute and the Giraffe Neck ----

  // the flute's tune: round and round, with a lower voice a third under it and a drone
  const FLUTE_TUNE = [0, 1, 4, 5, 7, 5, 4, 1, 0, 1, 4, 1, 0, -1, 0, null];
  function fluteNote(x, n) {
    const m = FLUTE_TUNE[n % FLUTE_TUNE.length];
    const t = ac.currentTime, out = panner(x), len = 0.34;
    const voice = (f, level) => {
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const o2 = ac.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2;
      const lfo = ac.createOscillator(); lfo.frequency.value = 5.5; const lg = ac.createGain(); lg.gain.value = f * 0.012;
      lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.06); g.gain.setValueAtTime(level, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.12);
      const g2 = ac.createGain(); g2.gain.value = 0.12;
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(out);
      for (const k of [o, o2, lfo]) { k.start(t); k.stop(t + len + 0.15); }
      // a breath of air through it
      const b = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6;
      const bg = ac.createGain(); env(bg, t, level * 0.5, 0.02, len);
      b.connect(bp); bp.connect(bg); bg.connect(out); b.start(t); b.stop(t + len + 0.05);
    };
    if (m != null) { voice(hz(74 + m), 0.09); voice(hz(70 + m), 0.05); }
    if (n % 4 === 0) voice(hz(50), 0.04); // the drone
  }
  /** An animal straining to get its bum up. */
  function bumsUp(x) {
    goatVoice(x, { pitch: [110, 170, 240], len: 0.7, quaver: 9, depth: 0.04, formants: [[450, 3, 1], [800, 4, 0.6]], level: 0.12, breath: 0.4 });
  }
  /** The sludge coming out: a deep, bubbling roar (a river from a giant chicken). */
  function sludgeBlast(x, len, river) {
    const t = ac.currentTime, out = panner(x);
    const o = ac.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(river ? 48 : 70, t); o.frequency.linearRampToValueAtTime(river ? 40 : 58, t + len);
    const lfo = ac.createOscillator(); lfo.frequency.value = river ? 13 : 19; const lg = ac.createGain(); lg.gain.value = 0.5;
    const am = ac.createGain(); am.gain.value = 0.5; lfo.connect(lg); lg.connect(am.gain);
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = river ? 320 : 420;
    const g = ac.createGain(); const lv = river ? 0.4 : 0.28;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(lv, t + 0.05); g.gain.setValueAtTime(lv, t + len - 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(am); am.connect(lp); lp.connect(g); g.connect(out);
    o.start(t); lfo.start(t); o.stop(t + len + 0.05); lfo.stop(t + len + 0.05);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 300; bp.Q.value = 1.5;
    const ng = ac.createGain(); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(lv * 0.8, t + 0.05); ng.gain.setValueAtTime(lv * 0.8, t + len - 0.2); ng.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(bp); bp.connect(ng); ng.connect(out); n.start(t); n.stop(t + len + 0.05);
  }
  /** A pilot being sick over the side. */
  function sick(x) {
    goatVoice(x, { pitch: [150, 100, 80], len: 0.45, quaver: 14, depth: 0.06, formants: [[500, 3, 1.2], [900, 4, 0.7]], level: 0.2, breath: 0.5 });
    const t = ac.currentTime + 0.3, out = panner(x);
    const n = noise(); const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.8;
    const g = ac.createGain(); env(g, t, 0.18, 0.05, 0.5);
    n.connect(bp); bp.connect(g); g.connect(out); n.start(t); n.stop(t + 0.6);
  }

  // House music while Geordie's nightclub is open: a kick on every beat, an open hat between, a bass
  let house = null;
  function updateHouse(w) {
    const g = w.club && w.club.k > 0.05 ? w.club : null;
    if (!house) {
      if (!g) return;
      house = { out: ac.createGain(), p: ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(), next: ac.currentTime + 0.05, beat: 0 };
      house.out.gain.value = 0; house.out.connect(house.p); house.p.connect(musicVol);
    }
    const t = ac.currentTime;
    house.out.gain.setTargetAtTime(g ? 0.65 * g.k : 0, t, g ? 0.3 : 0.8);
    if (g && house.p.pan) house.p.pan.setTargetAtTime(pan(g.x) * 0.6, t, 0.2);
    if (!g && house.out.gain.value < 0.01) { house.next = t + 0.05; return; }
    const spb = 60 / 126;
    while (house.next < t + 0.25) {
      const at = house.next, b = house.beat++;
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(150, at); o.frequency.exponentialRampToValueAtTime(45, at + 0.12);
      const kg = ac.createGain(); env(kg, at, 0.5, 0.002, 0.22);
      o.connect(kg); kg.connect(house.out); o.start(at); o.stop(at + 0.3);
      const n = noise(); const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
      const hg = ac.createGain(); env(hg, at + spb / 2, 0.08, 0.002, 0.09);
      n.connect(hp); hp.connect(hg); hg.connect(house.out); n.start(at + spb / 2); n.stop(at + spb / 2 + 0.12);
      // an off-beat bass, round four notes
      const bo = ac.createOscillator(); bo.type = 'square'; bo.frequency.value = hz([45, 45, 48, 43][Math.floor(b / 4) % 4]);
      const blp = ac.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = 420;
      const bg = ac.createGain(); env(bg, at + spb / 2, 0.07, 0.005, spb * 0.4);
      bo.connect(blp); blp.connect(bg); bg.connect(house.out); bo.start(at + spb / 2); bo.stop(at + spb);
      house.next += spb;
    }
  }

  function onEvents(events) {
    if (!ac || ac.state !== 'running') return;
    for (const e of events) {
      if (e.type === 'fire') shot(e.x);
      else if (e.type === 'crash') boom(e.x, e.cause === 'sliced' ? 0.5 : 1);
      else if (e.type === 'hit') tone([1200, 600], 'square', 0.05, 0.04, 0.1);
      else if (e.type === 'pop') pop(e.x);
      else if (e.type === 'engineCut') sputter(e.x, false);
      else if (e.type === 'engineStart') sputter(e.x, true);
      else if (e.type === 'score') tone([660, 880], 'square', 0.08, 0.08, 0.08);
      else if (e.type === 'penalty') tone([440, 294], 'square', 0.12, 0.1, 0.08);
      else if (e.type === 'bleat') bleat(e.x);
      else if (e.type === 'splat') { shriek(e.x, e.kind); squelch(e.x, e.kind === 'cow' ? 1.6 : e.kind === 'chick' ? 0.4 : e.kind === 'chicken' ? 0.7 : 1); }
      else if (e.type === 'wound') { shriek(e.x, e.kind); }
      else if (e.type === 'hooked' || e.type === 'fling') shriek(e.x, e.kind);
      else if (e.type === 'moo') moo(e.x);
      else if (e.type === 'cluck') cluck(e.x);
      else if (e.type === 'squawk') squawk(e.x);
      else if (e.type === 'tweet') tweet(e.x);
      else if (e.type === 'butt') thump(e.x, 120, 0.4);
      else if (e.type === 'eagle') { fanfare(); screech(e.x, false, 1.6); screech(e.x, false, 2.9); }
      else if (e.type === 'eagleCry') screech(e.x, true);
      else if (e.type === 'eagleBlast') blast(e.x);
      else if (e.type === 'eaglePerch') whoosh(e.x, 0.35, 0.15, 400, 900);
      else if (e.type === 'eagleSquawk') { screech(e.x, true); screech(e.x, false, 0.3); }
      else if (e.type === 'eagleDive') whoosh(e.x, 1.1, 0.55, 250, 3200);
      else if (e.type === 'eagleImpact') { boom(e.x, 2); thunder(e.x, 0, true); thump(e.x, 45, 1); }
      else if (e.type === 'eagleHit') { screech(e.x); thump(e.x, 160, 0.3); }
      else if (e.type === 'eagleDown') { screech(e.x, true); tone([660, 880, 1100, 1320], 'square', 0.1, 0.1, 0.1); }
      else if (e.type === 'eagleThud') thump(e.x, 70, 0.7);
      else if (e.type === 'hookEagle') { clank(e.x); screech(e.x, false, 0.15); }
      else if (e.type === 'feedDrop') whoosh(e.x, 0.3, 0.2, 1500, 400);
      else if (e.type === 'feedSpill') { crackle(e.x, 0.35, 0.25); cluck(e.x, 1); }
      else if (e.type === 'feedHit') { crackle(e.x, 0.35, 0.3); cluck(e.x, 3); }
      else if (e.type === 'gobble') { if (e.eaten) { squawk(e.x, 3); thump(e.x, 140, 0.4); } else cluck(e.x, 1); }
      else if (e.type === 'chickenFight') { squawk(e.x, 3); crackle(e.x, 0.4, 0.15); }
      else if (e.type === 'latch') squawk(e.x, 2);
      else if (e.type === 'toolSwitch') tone([520, 780], 'triangle', 0.05, 0.04, 0.07);
      else if (e.type === 'burner') whoosh(e.x, 0.5, 0.05, 300, 700);
      else if (e.type === 'balloonRocket') { whoosh(e.x, 1.6, 0.5, 200, 1400); crackle(e.x, 1.2, 0.2); }
      else if (e.type === 'nugget') { squawk(e.x, 1); pop(e.x); }
      else if (e.type === 'eggDrop') screech(e.x);
      else if (e.type === 'eggSplat') squelch(e.x, 0.3);
      else if (e.type === 'poop') poop(e.x, e.amt, e.big);
      else if (e.type === 'headHooked') { pop(e.x); squelch(e.x, 0.25); }
      else if (e.type === 'headToss') squelch(e.x, 0.2);
      else if (e.type === 'milkDump') { moo(e.x); squelch(e.x, 1.2); }
      else if (e.type === 'timeRush') whoosh(80, 1.8, 0.35, 150, 2500);
      else if (e.type === 'mascotSplat') { shriek(e.x, e.kind); squelch(e.x, 0.8); }
      else if (e.type === 'finalePlane') { whoosh(e.x, 2.6, 0.8, 120, 900); boom(e.x, 1.2); }
      else if (e.type === 'finaleGust') whoosh(e.x, 1.6, 0.9, 2500, 200);
      else if (e.type === 'hookOut') whoosh(e.x, 0.4, 0.25, 2500, 500);
      else if (e.type === 'hookIn') ratchet(e.x);
      else if (e.type === 'hookCatch') clank(e.x);
      else if (e.type === 'hookSnap') twang(e.x);
      else if (e.type === 'burn' || e.type === 'burnPlane') { whoosh(e.x, 0.7, 0.5, 200, 1200); crackle(e.x, 1.2, 0.2); }
      else if (e.type === 'crumble') crackle(e.x, 0.5, 0.15);
      else if (e.type === 'fizzle') crackle(e.x, 0.15, 0.2);
      else if (e.type === 'thunder') thunder(e.x, e.delay, e.big, e.far);
      else if (e.type === 'singerZapped') zap(e.x);
      else if (e.type === 'teaStart') teaTune();
      else if (e.type === 'sip') sip(e.x);
      else if (e.type === 'scald') { yelp(e.x); crackle(e.x, 0.3, 0.15); }
      else if (e.type === 'scaldAnimal') { shriek(e.x, e.kind); crackle(e.x, 0.3, 0.15); }
      else if (e.type === 'cupThrow') whoosh(e.x, 0.4, 0.25, 600, 2200);
      else if (e.type === 'slice') shing(e.x);
      else if (e.type === 'cupSmash') smash(e.x);
      else if (e.type === 'attack') { shriek(e.x, e.victim); thump(e.x, 130, 0.35); }
      else if (e.type === 'mad_flag') bugle();
      else if (e.type === 'mad_salute') thump(e.x, 200, 0.3);
      else if (e.type === 'mad_keel') thump(e.x, 70, 0.6);
      else if (e.type === 'flakes') rustle(e.x);
      else if (e.type === 'golfBall') tock(e.x, 0.2);
      else if (e.type === 'golfHit') { tock(e.x, 0.4); clank(e.x); }
      else if (e.type === 'golfBounce') tock(e.x, 0.12);
      else if (e.type === 'bonk') { boing(e.x); shriek(e.x, e.kind); }
      else if (e.type === 'greenStart') chime();
      else if (e.type === 'dogFly') { heroic(); whoosh(e.x, 2, 0.4, 300, 2000); }
      else if (e.type === 'dogLand') thump(e.x, 60, 0.7);
      else if (e.type === 'shove') thump(e.x, 140, 0.4);
      else if (e.type === 'putt') tock(e.x, 0.35);
      else if (e.type === 'holed') { rattle(e.x); applause(e.x); }
      else if (e.type === 'domeBump') ping(e.x);
      else if (e.type === 'dogBonk') { boing(e.x); thump(e.x, 180, 0.3); }
      else if (e.type === 'dogCough') cough(e.x);
      else if (e.type === 'beamIn') beam(e.x);
      else if (e.type === 'beamOut') beam(e.x, true);
      else if (e.type === 'jayScan') chirps(e.x);
      else if (e.type === 'jayShake') tut(e.x);
      else if (e.type === 'jayFacepalm') facepalm(e.x);
      else if (e.type === 'jayTea') { sip(e.x); tone([2637], 'sine', 0.3, 0, 0.06); }
      else if (e.type === 'sausageEek') eek(e.x);
      else if (e.type === 'sausageDive') { boing(e.x); whoosh(e.x, 0.5, 0.2, 600, 2400); }
      else if (e.type === 'sausageLand') thump(e.x, 220, 0.3);
      else if (e.type === 'dig' || e.type === 'burrow') dig(e.x);
      else if (e.type === 'gulp') gulp(e.x);
      else if (e.type === 'geordieRage') shout(e.x);
      else if (e.type === 'drinkThrow') whoosh(e.x, 0.5, 0.3, 500, 2500);
      else if (e.type === 'drinkHit' || e.type === 'drinkSmash') { if (e.drink === 'can') clank(e.x); else smash(e.x); if (e.type === 'drinkHit') thump(e.x, 150, 0.4); }
      else if (e.type === 'strum') strum(e.x, e.chord);
      else if (e.type === 'pluck') pluck(e.x, e.note, e.len);
      else if (e.type === 'sanchoAsk') goatVoice(e.x, { pitch: [190, 170, 260], len: 0.6, quaver: 5, depth: 0.02, formants: [[650, 4, 1], [1100, 5, 0.7]], level: 0.17, breath: 0.12 });
      else if (e.type === 'stumble') thump(e.x, 80, 0.5);
      else if (e.type === 'vomit') retch(e.x);
      else if (e.type === 'earNote') earPling(e.x, e.n, e.of);
      else if (e.type === 'earFull') brass([[hz(72), 0, 0.12], [hz(76), 0.13, 0.12], [hz(79), 0.26, 0.12], [hz(84), 0.39, 0.7]], ac.currentTime + 0.03, 0.55);
      else if (e.type === 'engineClog') { sputter(e.x, false); rustle(e.x); }
      else if (e.type === 'flakeShake') rustle(e.x);
      else if (e.type === 'fluteNote') fluteNote(e.x, e.n);
      else if (e.type === 'bumsUp') bumsUp(e.x);
      else if (e.type === 'sludgeBlast') sludgeBlast(e.x, e.len, e.river);
      else if (e.type === 'slimed') squelch(e.x, 0.8);
      else if (e.type === 'sludgeHit') squelch(e.x, 0.3);
      else if (e.type === 'splutter') { cough(e.x); setTimeout(() => ac && cough(e.x), 260); }
      else if (e.type === 'planeSick') sick(e.x);
      else if (e.type === 'neckOut') whoosh(e.x, 0.5, 0.35, 300, 1600);
      else if (e.type === 'neckSwat') { if (e.what === 'bullet') tock(e.x, 0.3); else { thump(e.x, 180, 0.5); boing(e.x); } }
      else if (e.type === 'podOn') tape(e.x, true);
      else if (e.type === 'podOff') tape(e.x, false);
      else if (e.type === 'notesPoke') earPling(e.x, 1, 4);
      else if (e.type === 'sanchoShrug') goatVoice(e.x, { pitch: [200, 300, 340], len: 0.45, quaver: 5, depth: 0.02, formants: [[700, 4, 1], [1200, 5, 0.6]], level: 0.16, breath: 0.15 });
      else if (e.type === 'sanchoOffer') strum(e.x, 0, 0.05);
      else if (e.type === 'sanchoShot') { pop(e.x); strum(e.x, 3, 0.09); }
      else if (e.type === 'sanchoOn') sanchoBrass(true);
      else if (e.type === 'sanchoDone') { sanchoBrass(true); tone([660, 880, 1100], 'square', 0.08, 0.08, 0.08); }
      else if (e.type === 'sanchoDrop') sanchoBrass(false);
      else if (e.type === 'knockedOut') { thump(e.x, 120, 0.45); boing(e.x); }
      else if (e.type === 'chute') whoosh(e.x, 0.8, 0.25, 2000, 400);
      else if (e.type === 'win') tone([523, 659, 784, 1046], 'square', 0.16, 0.14, 0.12);
    }
  }

  function setVolume(key, v) {
    vol[key] = v;
    const node = { master, engine: engBus, sfx, music: musicVol }[key];
    if (node) node.gain.value = v;
  }

  function silence() {
    if (!ac) return;
    voices.forEach((v) => { v.out.gain.setTargetAtTime(0, ac.currentTime, 0.05); v.wg.gain.setTargetAtTime(0, ac.currentTime, 0.05); });
    if (beds) { beds.rg.gain.setTargetAtTime(0, ac.currentTime, 0.1); beds.wg.gain.setTargetAtTime(0, ac.currentTime, 0.1); }
    if (music.gain) music.gain.gain.setTargetAtTime(0, ac.currentTime, 0.3);
    if (house) house.out.gain.setTargetAtTime(0, ac.currentTime, 0.1);
    music.on = false;
  }

  function blip() { if (ac && ac.state === 'running') tone([880], 'square', 0.04, 0, 0.06); }

  function destroy() { if (ac) ac.close(); ac = null; house = null; voices.length = 0; beds = null; music.gain = null; music.on = false; }

  /** A recorded voice (a Mid-Air Taunt): samples at `rate`, from where `x` is. */
  function voice(samples, rate, x = WORLD.w / 2) {
    if (!ac || !samples || !samples.length) return;
    let buf;
    try { buf = ac.createBuffer(1, samples.length, rate); } catch { return; }
    buf.getChannelData(0).set(samples);
    const src = ac.createBufferSource(); src.buffer = buf;
    const g = ac.createGain(); g.gain.value = 1.1;
    const p = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (p) { p.pan.value = pan(x) * 0.6; src.connect(g).connect(p).connect(sfx); } else src.connect(g).connect(sfx);
    src.start();
  }

  return { unlock, update, onEvents, setVolume, silence, blip, voice, destroy, vol, get ready() { return !!ac; } };
}
