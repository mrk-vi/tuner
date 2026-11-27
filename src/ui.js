import { formatNoteName } from './music.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CX = 160;
const CY = 162;
const ARC_R = 128;
const IN_TUNE_CENTS = 3;
const IN_TUNE_HOLD_MS = 350;
const SIGNAL_HOLD_MS = 1200;

function polar(angleDeg, radius) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: CX + radius * Math.cos(rad),
    y: CY + radius * Math.sin(rad),
  };
}

function svgEl(tag, attrs) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export class TunerUI {
  constructor(handlers) {
    this.handlers = handlers;

    this.dialEl = document.getElementById('dial');
    this.ticksEl = document.getElementById('gauge-ticks');
    this.needleEl = document.getElementById('gauge-needle');
    this.noteLetterEl = document.getElementById('note-letter');
    this.noteOctaveEl = document.getElementById('note-octave');
    this.centsEl = document.getElementById('cents-label');
    this.freqEl = document.getElementById('freq-label');
    this.modeHintEl = document.getElementById('mode-hint');
    this.tabsEl = document.getElementById('instrument-tabs');
    this.stringsWrapEl = document.getElementById('strings-wrap');
    this.stringsListEl = document.getElementById('strings-list');
    this.micBtnEl = document.getElementById('mic-btn');
    this.micLabelEl = document.getElementById('mic-label');
    this.errorEl = document.getElementById('error-msg');

    this.currentAngle = 0;
    this.targetAngle = 0;
    this.lastFrameAt = performance.now();
    this.lastPitchAt = 0;
    this.inTuneSince = null;
    this.didVibrate = false;
    this.isListening = false;
    this.lockedIndex = null;
    this.strings = [];

    this.buildGauge();
    this.bindEvents();
  }

  buildGauge() {
    const start = polar(-50, ARC_R);
    const end = polar(50, ARC_R);
    const d = `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} `
      + `A ${ARC_R} ${ARC_R} 0 0 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
    this.ticksEl.appendChild(svgEl('path', { d, class: 'gauge-arc' }));

    for (let c = -50; c <= 50; c += 5) {
      const isZero = c === 0;
      const isMajor = c % 10 === 0;
      const r1 = isZero ? 113 : isMajor ? 118 : 122;
      const r2 = isZero ? 136 : isMajor ? 132 : 130;
      const p1 = polar(c, r1);
      const p2 = polar(c, r2);
      const cls = isZero
        ? 'tick tick-zero'
        : isMajor
          ? 'tick tick-major'
          : 'tick tick-minor';

      this.ticksEl.appendChild(svgEl('line', {
        x1: p1.x.toFixed(2),
        y1: p1.y.toFixed(2),
        x2: p2.x.toFixed(2),
        y2: p2.y.toFixed(2),
        class: cls,
      }));
    }

    for (const c of [-50, 0, 50]) {
      const pos = polar(c, 146);
      const text = svgEl('text', {
        x: pos.x.toFixed(2),
        y: pos.y.toFixed(2),
        class: c === 0 ? 'tick-label tick-label-zero' : 'tick-label',
      });
      text.textContent = c > 0 ? `+${c}` : String(c);
      this.ticksEl.appendChild(text);
    }
  }

  bindEvents() {
    this.tabsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-instrument]');
      if (!btn) {
        return;
      }
      this.handlers.onSelectInstrument(btn.dataset.instrument);
    });

    this.stringsListEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-index]');
      if (!btn) {
        return;
      }
      const idx = Number(btn.dataset.index);
      this.handlers.onSelectString(idx);
    });

    this.micBtnEl.addEventListener('click', () => {
      this.handlers.onToggleMic();
    });
  }

  renderInstruments(instruments, activeId) {
    this.tabsEl.innerHTML = '';
    for (const inst of Object.values(instruments)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab';
      btn.role = 'tab';
      btn.dataset.instrument = inst.id;
      const selected = inst.id === activeId;
      btn.setAttribute('aria-selected', String(selected));
      if (selected) {
        btn.classList.add('is-active');
      }
      btn.textContent = inst.label;
      this.tabsEl.appendChild(btn);
    }
  }

  renderStrings(strings, lockedIndex) {
    this.strings = strings;
    this.lockedIndex = lockedIndex;
    this.stringsListEl.innerHTML = '';

    if (!strings.length) {
      this.stringsWrapEl.classList.add('is-empty');
      this.updateModeHint();
      return;
    }

    this.stringsWrapEl.classList.remove('is-empty');
    strings.forEach((s, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'string-pill';
      btn.dataset.index = String(idx);
      const isLocked = idx === lockedIndex;
      btn.setAttribute('aria-pressed', String(isLocked));
      if (isLocked) {
        btn.classList.add('is-locked');
      }

      const num = document.createElement('span');
      num.className = 'string-num';
      num.textContent = String(s.num);

      const note = document.createElement('span');
      note.className = 'string-note';
      note.textContent = formatNoteName(s.name);

      const oct = document.createElement('span');
      oct.className = 'string-oct';
      oct.textContent = String(s.octave);

      note.appendChild(oct);
      btn.appendChild(num);
      btn.appendChild(note);
      this.stringsListEl.appendChild(btn);
    });

    this.updateModeHint();
  }

  updateModeHint() {
    if (!this.strings.length) {
      this.modeHintEl.textContent = 'Chromatic · All notes';
      return;
    }
    if (this.lockedIndex !== null && this.strings[this.lockedIndex]) {
      const s = this.strings[this.lockedIndex];
      const label = `${formatNoteName(s.name)}${s.octave}`;
      this.modeHintEl.textContent = `Locked to ${label} · Tap to unlock`;
      return;
    }
    this.modeHintEl.textContent = 'Auto detect · Tap string for tone';
  }

  setMicState(listening) {
    this.isListening = listening;
    this.micBtnEl.setAttribute('aria-pressed', String(listening));
    this.micBtnEl.classList.toggle('is-active', listening);
    this.micLabelEl.textContent = listening ? 'Listening' : 'Start';
    if (!listening) {
      this.resetIdle();
    } else {
      this.setListeningPrompt();
    }
  }

  setError(message) {
    if (!message) {
      this.errorEl.hidden = true;
      this.errorEl.textContent = '';
      return;
    }
    this.errorEl.textContent = message;
    this.errorEl.hidden = false;
  }

  resetIdle() {
    this.lastPitchAt = 0;
    this.inTuneSince = null;
    this.didVibrate = false;
    this.targetAngle = 0;
    this.dialEl.classList.remove(
      'is-active',
      'is-holding',
      'is-in-tune',
      'is-flat',
      'is-sharp',
    );
    this.noteLetterEl.textContent = '—';
    this.noteOctaveEl.textContent = '';
    this.centsEl.textContent = 'Tap Start to tune';
    this.freqEl.textContent = '';
    this.highlightString(-1, false);
  }

  setListeningPrompt() {
    this.lastPitchAt = 0;
    this.inTuneSince = null;
    this.didVibrate = false;
    this.targetAngle = 0;
    this.dialEl.classList.remove(
      'is-active',
      'is-holding',
      'is-in-tune',
      'is-flat',
      'is-sharp',
    );
    this.noteLetterEl.textContent = '—';
    this.noteOctaveEl.textContent = '';
    this.centsEl.textContent = 'Play a string';
    this.freqEl.textContent = '';
    this.highlightString(-1, false);
  }

  highlightString(activeIdx, isInTune) {
    const pills = this.stringsListEl.querySelectorAll('.string-pill');
    pills.forEach((pill, idx) => {
      pill.classList.toggle('is-detected', idx === activeIdx);
      pill.classList.toggle('is-in-tune', idx === activeIdx && isInTune);
    });
  }

  updateReading(reading, now) {
    if (!this.isListening) {
      return;
    }

    if (!reading) {
      this.inTuneSince = null;
      this.didVibrate = false;
      this.dialEl.classList.remove('is-in-tune', 'is-flat', 'is-sharp');
      if (this.lastPitchAt > 0 && now - this.lastPitchAt < SIGNAL_HOLD_MS) {
        this.dialEl.classList.add('is-holding');
        this.highlightString(-1, false);
      } else if (this.lastPitchAt > 0) {
        this.setListeningPrompt();
      }
      return;
    }

    this.lastPitchAt = now;
    this.dialEl.classList.add('is-active');
    this.dialEl.classList.remove('is-holding');

    const clamped = Math.max(-50, Math.min(50, reading.cents));
    this.targetAngle = clamped;

    this.noteLetterEl.textContent = formatNoteName(reading.name);
    this.noteOctaveEl.textContent = String(reading.octave);
    this.freqEl.textContent = `${reading.freq.toFixed(1)} Hz`;

    const absCents = Math.abs(reading.cents);
    let lockedInTune = false;

    if (absCents <= IN_TUNE_CENTS) {
      if (this.inTuneSince === null) {
        this.inTuneSince = now;
      }
      this.dialEl.classList.remove('is-flat', 'is-sharp');
      if (now - this.inTuneSince >= IN_TUNE_HOLD_MS) {
        lockedInTune = true;
        this.dialEl.classList.add('is-in-tune');
        this.centsEl.textContent = 'In tune';
        if (!this.didVibrate) {
          this.didVibrate = true;
          navigator.vibrate?.(12);
        }
      } else {
        const rounded = Math.round(reading.cents);
        this.centsEl.textContent = `${rounded > 0 ? '+' : ''}${rounded} ¢`;
      }
    } else {
      this.inTuneSince = null;
      this.didVibrate = false;
      this.dialEl.classList.remove('is-in-tune');
      this.dialEl.classList.toggle('is-flat', reading.cents < 0);
      this.dialEl.classList.toggle('is-sharp', reading.cents > 0);
      const rounded = Math.round(reading.cents);
      this.centsEl.textContent = `${rounded > 0 ? '+' : ''}${rounded} ¢`;
    }

    this.highlightString(reading.stringIndex, lockedInTune);
  }

  tickAnimation(now) {
    const dt = Math.min(0.1, (now - this.lastFrameAt) / 1000);
    this.lastFrameAt = now;
    const alpha = 1 - Math.exp(-dt * 14);
    this.currentAngle += (this.targetAngle - this.currentAngle) * alpha;
    if (Math.abs(this.targetAngle - this.currentAngle) < 0.02) {
      this.currentAngle = this.targetAngle;
    }
    this.needleEl.setAttribute(
      'transform',
      `rotate(${this.currentAngle.toFixed(2)} ${CX} ${CY})`,
    );
  }
}
