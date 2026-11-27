import test from 'node:test';
import assert from 'node:assert/strict';
import { INSTRUMENTS, centsBetween } from '../src/music.js';
import { detectPitch } from '../src/pitch.js';

function makeWaveform(freq, sampleRate, length, harmonics = false) {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const t = i / sampleRate;
    let sample = 0.55 * Math.sin(2 * Math.PI * freq * t);
    if (harmonics) {
      sample += 0.28 * Math.sin(2 * Math.PI * freq * 2 * t);
      sample += 0.14 * Math.sin(2 * Math.PI * freq * 3 * t);
    }
    buf[i] = sample;
  }
  return buf;
}

test('detects all instrument strings within 1.5 cents', () => {
  const sampleRates = [48000, 44100];
  const instruments = ['guitar', 'ukulele', 'guitalele'];

  for (const sr of sampleRates) {
    for (const id of instruments) {
      for (const s of INSTRUMENTS[id].strings) {
        for (const harmonics of [false, true]) {
          const buf = makeWaveform(s.freq, sr, 4096, harmonics);
          const result = detectPitch(buf, sr);
          assert.ok(result, `Expected pitch for ${id} ${s.label} at ${sr}Hz`);
          const errCents = Math.abs(centsBetween(result.freq, s.freq));
          assert.ok(
            errCents < 1.5,
            `${id} ${s.label} (${sr}Hz, harm=${harmonics}) err=${errCents}`,
          );
        }
      }
    }
  }
});

test('detects detuned signals accurately', () => {
  const sr = 48000;
  for (const offsetCents of [-20, 15]) {
    for (const targetFreq of [82.4069, 261.6256, 440]) {
      const freq = targetFreq * (2 ** (offsetCents / 1200));
      const buf = makeWaveform(freq, sr, 4096, true);
      const result = detectPitch(buf, sr);
      assert.ok(result);
      const errCents = Math.abs(centsBetween(result.freq, freq));
      assert.ok(errCents < 1.5);
    }
  }
});

test('returns null for silence and low-level noise', () => {
  const silent = new Float32Array(4096);
  assert.equal(detectPitch(silent, 48000), null);

  const noise = new Float32Array(4096);
  for (let i = 0; i < noise.length; i += 1) {
    noise[i] = (((i * 1103515245 + 12345) % 1000) / 1000 - 0.5) * 0.005;
  }
  assert.equal(detectPitch(noise, 48000), null);
});
