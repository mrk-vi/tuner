export const A4_HZ = 440;

export const NOTE_NAMES = [
  'C', 'C#', 'D', 'D#', 'E', 'F',
  'F#', 'G', 'G#', 'A', 'A#', 'B',
];

export function midiToFreq(midi) {
  return A4_HZ * (2 ** ((midi - 69) / 12));
}

function makeString(num, name, octave) {
  const index = NOTE_NAMES.indexOf(name);
  const midi = (octave + 1) * 12 + index;
  return {
    num,
    name,
    octave,
    label: `${name}${octave}`,
    freq: midiToFreq(midi),
  };
}

export const INSTRUMENTS = {
  guitar: {
    id: 'guitar',
    label: 'Guitar',
    strings: [
      makeString(6, 'E', 2),
      makeString(5, 'A', 2),
      makeString(4, 'D', 3),
      makeString(3, 'G', 3),
      makeString(2, 'B', 3),
      makeString(1, 'E', 4),
    ],
  },
  ukulele: {
    id: 'ukulele',
    label: 'Ukulele',
    strings: [
      makeString(4, 'G', 4),
      makeString(3, 'C', 4),
      makeString(2, 'E', 4),
      makeString(1, 'A', 4),
    ],
  },
  guitalele: {
    id: 'guitalele',
    label: 'Guitalele',
    strings: [
      makeString(6, 'A', 2),
      makeString(5, 'D', 3),
      makeString(4, 'G', 3),
      makeString(3, 'C', 4),
      makeString(2, 'E', 4),
      makeString(1, 'A', 4),
    ],
  },
  chromatic: {
    id: 'chromatic',
    label: 'Chromatic',
    strings: [],
  },
};

export function centsBetween(freq, targetFreq) {
  return 1200 * Math.log2(freq / targetFreq);
}

export function freqToNote(freq) {
  if (!(freq > 0)) {
    return null;
  }
  const midiFloat = 69 + 12 * Math.log2(freq / A4_HZ);
  const midi = Math.round(midiFloat);
  const targetFreq = midiToFreq(midi);
  const cents = centsBetween(freq, targetFreq);
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return {
    name: NOTE_NAMES[noteIndex],
    octave,
    midi,
    targetFreq,
    cents,
  };
}

export function findClosestString(freq, strings) {
  if (!(freq > 0) || !strings || strings.length === 0) {
    return null;
  }
  let best = null;
  let bestIndex = -1;
  let bestCents = 0;
  let bestAbs = Infinity;

  for (let i = 0; i < strings.length; i += 1) {
    const s = strings[i];
    const cents = centsBetween(freq, s.freq);
    const absCents = Math.abs(cents);
    if (absCents < bestAbs) {
      bestAbs = absCents;
      best = s;
      bestIndex = i;
      bestCents = cents;
    }
  }

  return {
    string: best,
    index: bestIndex,
    cents: bestCents,
  };
}

export function formatNoteName(name) {
  return name.replace('#', '♯');
}
