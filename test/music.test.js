import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INSTRUMENTS,
  centsBetween,
  findClosestString,
  formatNoteName,
  freqToNote,
} from '../src/music.js';

test('instrument string frequencies match equal temperament', () => {
  const guitarFreqs = INSTRUMENTS.guitar.strings.map((s) => s.freq);
  const expectedGuitar = [82.41, 110.0, 146.83, 196.0, 246.94, 329.63];
  guitarFreqs.forEach((f, i) => {
    assert.ok(Math.abs(f - expectedGuitar[i]) < 0.02);
  });

  const ukeFreqs = INSTRUMENTS.ukulele.strings.map((s) => s.freq);
  const expectedUke = [392.0, 261.63, 329.63, 440.0];
  ukeFreqs.forEach((f, i) => {
    assert.ok(Math.abs(f - expectedUke[i]) < 0.02);
  });

  const glFreqs = INSTRUMENTS.guitalele.strings.map((s) => s.freq);
  const expectedGl = [110.0, 146.83, 196.0, 261.63, 329.63, 440.0];
  glFreqs.forEach((f, i) => {
    assert.ok(Math.abs(f - expectedGl[i]) < 0.02);
  });
});

test('centsBetween returns accurate signed cents', () => {
  assert.equal(centsBetween(440, 440), 0);
  assert.ok(Math.abs(centsBetween(440 * (2 ** (1 / 12)), 440) - 100) < 1e-6);
  assert.ok(Math.abs(centsBetween(440 * (2 ** (-1 / 12)), 440) + 100) < 1e-6);
});

test('freqToNote resolves notes across octaves', () => {
  const a4 = freqToNote(440);
  assert.equal(a4.name, 'A');
  assert.equal(a4.octave, 4);
  assert.ok(Math.abs(a4.cents) < 1e-6);

  const e2 = freqToNote(82.406889);
  assert.equal(e2.name, 'E');
  assert.equal(e2.octave, 2);
  assert.ok(Math.abs(e2.cents) < 0.01);

  const cSharp4 = freqToNote(277.1826);
  assert.equal(cSharp4.name, 'C#');
  assert.equal(formatNoteName(cSharp4.name), 'C♯');
  assert.equal(cSharp4.octave, 4);
});

test('findClosestString handles re-entrant ukulele G4 accurately', () => {
  const ukeStrings = INSTRUMENTS.ukulele.strings;

  const g4Sharp = findClosestString(395.0, ukeStrings);
  assert.equal(g4Sharp.string.label, 'G4');
  assert.equal(g4Sharp.index, 0);
  assert.ok(g4Sharp.cents > 0);

  const e4Flat = findClosestString(326.0, ukeStrings);
  assert.equal(e4Flat.string.label, 'E4');
  assert.equal(e4Flat.index, 2);
  assert.ok(e4Flat.cents < 0);

  const a4Match = findClosestString(437.5, ukeStrings);
  assert.equal(a4Match.string.label, 'A4');
  assert.equal(a4Match.index, 3);
  assert.ok(a4Match.cents < 0);
});
