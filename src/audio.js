const FFT_SIZE = 4096;

export class TunerAudio {
  constructor() {
    this.ctx = null;
    this.stream = null;
    this.source = null;
    this.analyser = null;
    this.buffer = new Float32Array(FFT_SIZE);
    this.activeTone = null;
  }

  async ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    return this.ctx;
  }

  async startMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        'Microphone access requires HTTPS or localhost.',
      );
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    try {
      const ctx = await this.ensureContext();
      this.stopMic();

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = FFT_SIZE;
      analyser.smoothingTimeConstant = 0;

      source.connect(analyser);

      this.stream = stream;
      this.source = source;
      this.analyser = analyser;
    } catch (err) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      throw err;
    }
  }

  stopMic() {
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }

  isMicActive() {
    return Boolean(this.analyser && this.stream);
  }

  getBuffer() {
    if (!this.analyser || !this.ctx) {
      return null;
    }
    this.analyser.getFloatTimeDomainData(this.buffer);
    return {
      buffer: this.buffer,
      sampleRate: this.ctx.sampleRate,
    };
  }

  stopReferenceTone() {
    if (!this.activeTone || !this.ctx) {
      this.activeTone = null;
      return;
    }
    const { master, osc1, osc2 } = this.activeTone;
    const now = this.ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);
      osc1.stop(now + 0.03);
      osc2.stop(now + 0.03);
    } catch {
      // Oscillators may have already stopped naturally.
    }
    this.activeTone = null;
  }

  async playReferenceTone(freq, duration = 1.4) {
    const ctx = await this.ensureContext();
    this.stopReferenceTone();

    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(freq * 4, 4800), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(freq * 1.4, 220),
      now + duration,
    );

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.24, now + 0.015);
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.25, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    osc1.connect(filter);
    osc2.connect(harmGain);
    harmGain.connect(filter);
    filter.connect(master);
    master.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.03);
    osc2.stop(now + duration + 0.03);

    const tone = { master, osc1, osc2 };
    this.activeTone = tone;
    osc1.onended = () => {
      if (this.activeTone === tone) {
        this.activeTone = null;
      }
    };
  }
}
