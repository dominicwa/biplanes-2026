// Recorded sounds for Mid-Air Taunts: a couple of seconds from the microphone, kept small as
// 8 kHz mono, 8-bit mu-law (telephone quality, which suits a taunt), in base64 to travel as JSON.

export const VOICE_RATE = 8000;
export const VOICE_MAX_S = 2;

/** One sample (-1..1) to a mu-law byte, and back. */
export function muEncode(x) {
  const s = Math.max(-1, Math.min(1, x)) * 32635;
  const sign = s < 0 ? 0x80 : 0;
  let v = Math.min(32635, Math.abs(s)) + 132;
  let exp = 7;
  for (let mask = 0x4000; (v & mask) === 0 && exp > 0; mask >>= 1) exp--;
  const mant = (v >> (exp + 3)) & 0x0f;
  return ~(sign | (exp << 4) | mant) & 0xff;
}
export function muDecode(b) {
  b = ~b & 0xff;
  const sign = b & 0x80, exp = (b >> 4) & 7, mant = b & 0x0f;
  const v = (((mant << 3) + 132) << exp) - 132;
  return (sign ? -v : v) / 32635;
}

/** Samples at `rate` to base64 mu-law at VOICE_RATE (at most VOICE_MAX_S long). */
export function encodeVoice(samples, rate) {
  const step = rate / VOICE_RATE;
  const n = Math.min(Math.floor(samples.length / step), VOICE_RATE * VOICE_MAX_S);
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const gain = peak > 0.02 ? Math.min(4, 0.9 / peak) : 1; // a quiet microphone, made audible
  let bin = '';
  for (let i = 0; i < n; i++) {
    // average the samples in each step: a cheap low-pass on the way down
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let j = a; j < b; j++) sum += samples[j] || 0;
    bin += String.fromCharCode(muEncode((sum / (b - a)) * gain));
  }
  return btoa(bin);
}

/** Base64 mu-law back to samples at VOICE_RATE (null if it isn't one). */
export function decodeVoice(b64) {
  if (typeof b64 !== 'string' || !b64) return null;
  let bin;
  try { bin = atob(b64); } catch { return null; }
  const out = new Float32Array(Math.min(bin.length, VOICE_RATE * VOICE_MAX_S));
  for (let i = 0; i < out.length; i++) out[i] = muDecode(bin.charCodeAt(i));
  return out;
}

/**
 * The microphone, recording until stop() or VOICE_MAX_S. Resolves with base64 mu-law, or
 * rejects (no microphone, or permission refused). `onLevel(0..1)` hears how loud it is.
 */
export async function recordVoice({ onLevel = () => {}, signal } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  const src = ac.createMediaStreamSource(stream);
  const proc = ac.createScriptProcessor(2048, 1, 1);
  const chunks = [];
  let total = 0;
  return new Promise((resolve) => {
    const finish = () => {
      proc.disconnect(); src.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      const all = new Float32Array(total);
      let o = 0;
      for (const c of chunks) { all.set(c, o); o += c.length; }
      const rate = ac.sampleRate;
      ac.close();
      resolve(encodeVoice(all, rate));
    };
    let done = false;
    const stop = () => { if (!done) { done = true; finish(); } };
    proc.onaudioprocess = (e) => {
      if (done) return;
      const d = e.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(d));
      total += d.length;
      let peak = 0;
      for (let i = 0; i < d.length; i += 8) peak = Math.max(peak, Math.abs(d[i]));
      onLevel(peak);
      if (total >= ac.sampleRate * VOICE_MAX_S) stop();
    };
    src.connect(proc);
    proc.connect(ac.destination);
    signal?.addEventListener('abort', stop);
  });
}
