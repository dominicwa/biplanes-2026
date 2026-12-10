import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KEY_SETS, resolveKeys, bindKey, keyName } from '../src/input/keyboard.js';
import { muEncode, muDecode, encodeVoice, decodeVoice, VOICE_RATE, VOICE_MAX_S } from '../src/audio/voice.js';

test('controls: a new key replaces the old one, comes off anything else, and only changes are kept', () => {
  assert.deepEqual(resolveKeys(null), KEY_SETS.map((s) => ({ ...s })));
  let c = bindKey(null, 0, 'fire', 'KeyJ');
  assert.deepEqual(c, [{ fire: ['KeyJ'] }, {}]);
  // ArrowUp was player 2's throttle: now it's player 1's taunt, and player 2 has none for that
  c = bindKey(c, 0, 'taunt1', 'ArrowUp');
  const k = resolveKeys(c);
  assert.deepEqual(k[0].taunt1, ['ArrowUp']);
  assert.deepEqual(k[1].up, []);
  assert.deepEqual(k[0].fire, ['KeyJ']);
  assert.deepEqual(k[1].fire, KEY_SETS[1].fire);
  // junk from storage is ignored
  assert.deepEqual(resolveKeys([{ fire: 'nope', left: [1, 'KeyZ'] }])[0].left, ['KeyZ']);
  assert.equal(keyName('KeyQ'), 'Q');
  assert.equal(keyName('ArrowLeft'), '←');
  assert.equal(keyName('Digit3'), '3');
  assert.equal(keyName('ControlRight'), 'Right Ctrl');
});

test('taunt sounds: mu-law round trips closely, and a recording is cut to two seconds', () => {
  for (const x of [0, 0.01, -0.2, 0.5, -0.99, 1]) assert.ok(Math.abs(muDecode(muEncode(x)) - x) < Math.max(0.002, Math.abs(x) * 0.07), String(x));
  const rate = 48000, n = rate * 3;
  const tone = new Float32Array(n).map((_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / rate));
  const back = decodeVoice(encodeVoice(tone, rate));
  assert.equal(back.length, VOICE_RATE * VOICE_MAX_S);
  assert.ok(Math.max(...back) > 0.8, 'a quiet recording is made louder');
  assert.ok(atob(encodeVoice(tone, rate)).length <= 16000);
  assert.equal(decodeVoice('not base64!'), null);
});
