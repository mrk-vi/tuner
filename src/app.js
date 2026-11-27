import {
  INSTRUMENTS,
  centsBetween,
  findClosestString,
  freqToNote,
} from './music.js';
import { detectPitch } from './pitch.js';
import { TunerAudio } from './audio.js';
import { TunerUI } from './ui.js';

const STORAGE_KEY = 'tuner.instrument';
const SMOOTH_FACTOR = 0.35;

class TunerApp {
  constructor() {
    this.audio = new TunerAudio();
    this.instrumentId = this.loadInstrument();
    this.lockedStringIndex = null;
    this.smoothedFreq = null;
    this.wakeLock = null;
    this.rafId = null;

    this.ui = new TunerUI({
      onSelectInstrument: (id) => this.selectInstrument(id),
      onSelectString: (idx) => this.selectString(idx),
      onToggleMic: () => this.toggleMic(),
    });

    this.renderInstrumentState();
    this.bindLifecycle();
    this.registerServiceWorker();
    this.startLoop();
  }

  loadInstrument() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && INSTRUMENTS[saved]) {
        return saved;
      }
    } catch {
      // Ignore storage errors in private browsing.
    }
    return 'guitar';
  }

  saveInstrument(id) {
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Ignore storage errors.
    }
  }

  getInstrument() {
    return INSTRUMENTS[this.instrumentId] || INSTRUMENTS.guitar;
  }

  renderInstrumentState() {
    const inst = this.getInstrument();
    this.ui.renderInstruments(INSTRUMENTS, inst.id);
    this.ui.renderStrings(inst.strings, this.lockedStringIndex);
  }

  selectInstrument(id) {
    if (!INSTRUMENTS[id] || id === this.instrumentId) {
      return;
    }
    this.instrumentId = id;
    this.lockedStringIndex = null;
    this.smoothedFreq = null;
    this.saveInstrument(id);
    this.renderInstrumentState();
  }

  async selectString(index) {
    const inst = this.getInstrument();
    const string = inst.strings[index];
    if (!string) {
      return;
    }

    if (this.lockedStringIndex === index) {
      this.lockedStringIndex = null;
      this.audio.stopReferenceTone();
    } else {
      this.lockedStringIndex = index;
      try {
        await this.audio.playReferenceTone(string.freq);
      } catch (err) {
        this.ui.setError(err.message);
      }
    }

    this.ui.renderStrings(inst.strings, this.lockedStringIndex);
  }

  async toggleMic() {
    this.ui.setError('');
    if (this.audio.isMicActive()) {
      this.stopMic();
      return;
    }

    try {
      await this.audio.startMic();
      this.smoothedFreq = null;
      this.ui.setMicState(true);
      await this.requestWakeLock();
    } catch (err) {
      this.ui.setMicState(false);
      this.ui.setError(this.formatMicError(err));
    }
  }

  stopMic() {
    this.audio.stopMic();
    this.smoothedFreq = null;
    this.ui.setMicState(false);
    this.releaseWakeLock();
  }

  formatMicError(err) {
    if (err && err.name === 'NotAllowedError') {
      return 'Microphone permission denied. Allow access in browser settings.';
    }
    if (err && err.name === 'NotFoundError') {
      return 'No microphone found on this device.';
    }
    return err?.message || 'Unable to start microphone.';
  }

  async requestWakeLock() {
    if (!('wakeLock' in navigator) || document.hidden) {
      return;
    }
    try {
      this.wakeLock = await navigator.wakeLock.request('screen');
      this.wakeLock.addEventListener('release', () => {
        this.wakeLock = null;
      });
    } catch {
      // Wake lock is optional and may be rejected on low battery.
    }
  }

  async releaseWakeLock() {
    if (!this.wakeLock) {
      return;
    }
    try {
      await this.wakeLock.release();
    } catch {
      // Ignore already released wake locks.
    }
    this.wakeLock = null;
  }

  bindLifecycle() {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.audio.isMicActive()) {
        this.requestWakeLock();
      }
    });
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  computeReading(freq) {
    const inst = this.getInstrument();
    if (!inst.strings.length) {
      const note = freqToNote(freq);
      return note ? { ...note, freq, stringIndex: -1 } : null;
    }

    if (this.lockedStringIndex !== null) {
      const target = inst.strings[this.lockedStringIndex];
      if (target) {
        return {
          name: target.name,
          octave: target.octave,
          freq,
          cents: centsBetween(freq, target.freq),
          stringIndex: this.lockedStringIndex,
        };
      }
    }

    const match = findClosestString(freq, inst.strings);
    if (!match) {
      return null;
    }
    return {
      name: match.string.name,
      octave: match.string.octave,
      freq,
      cents: match.cents,
      stringIndex: match.index,
    };
  }

  processAudio(now) {
    if (!this.audio.isMicActive()) {
      return;
    }

    const frame = this.audio.getBuffer();
    if (!frame) {
      return;
    }

    const minFreq = this.instrumentId === 'ukulele' ? 190 : 65;
    const pitch = detectPitch(frame.buffer, frame.sampleRate, {
      minFreq,
      maxFreq: 1100,
    });

    if (!pitch) {
      this.smoothedFreq = null;
      this.ui.updateReading(null, now);
      return;
    }

    if (
      this.smoothedFreq === null ||
      Math.abs(centsBetween(pitch.freq, this.smoothedFreq)) > 90
    ) {
      this.smoothedFreq = pitch.freq;
    } else {
      this.smoothedFreq += (pitch.freq - this.smoothedFreq) * SMOOTH_FACTOR;
    }

    const reading = this.computeReading(this.smoothedFreq);
    this.ui.updateReading(reading, now);
  }

  startLoop() {
    const frame = (now) => {
      this.processAudio(now);
      this.ui.tickAnimation(now);
      this.rafId = requestAnimationFrame(frame);
    };
    this.rafId = requestAnimationFrame(frame);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new TunerApp();
});
