export function detectPitch(buffer, sampleRate, options = {}) {
  const rmsThreshold = options.rmsThreshold ?? 0.012;
  const threshold = options.threshold ?? 0.15;
  const minFreq = options.minFreq ?? 65;
  const maxFreq = options.maxFreq ?? 1100;

  const n = buffer.length;
  if (!n || !(sampleRate > 0)) {
    return null;
  }

  let sumSq = 0;
  for (let i = 0; i < n; i += 1) {
    const v = buffer[i];
    sumSq += v * v;
  }
  const rms = Math.sqrt(sumSq / n);
  if (rms < rmsThreshold) {
    return null;
  }

  const half = Math.floor(n / 2);
  const minTau = Math.max(2, Math.floor(sampleRate / maxFreq));
  const maxTau = Math.min(half - 1, Math.ceil(sampleRate / minFreq));
  if (maxTau <= minTau) {
    return null;
  }

  const windowSize = Math.min(half, n - maxTau - 1);
  if (windowSize <= 0) {
    return null;
  }

  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let runningSum = 0;

  for (let tau = 1; tau <= maxTau; tau += 1) {
    let diff = 0;
    for (let i = 0; i < windowSize; i += 1) {
      const delta = buffer[i] - buffer[i + tau];
      diff += delta * delta;
    }
    runningSum += diff;
    cmnd[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
  }

  let tau = -1;
  for (let t = minTau; t < maxTau; t += 1) {
    if (cmnd[t] < threshold) {
      tau = t;
      while (tau + 1 <= maxTau && cmnd[tau + 1] < cmnd[tau]) {
        tau += 1;
      }
      break;
    }
  }

  if (tau === -1) {
    return null;
  }

  let betterTau = tau;
  if (tau > 1 && tau < maxTau) {
    const s0 = cmnd[tau - 1];
    const s1 = cmnd[tau];
    const s2 = cmnd[tau + 1];
    const denom = 2 * (s0 - 2 * s1 + s2);
    if (Math.abs(denom) > 1e-12) {
      const shift = Math.max(-0.5, Math.min(0.5, (s0 - s2) / denom));
      betterTau = tau + shift;
    }
  }

  return {
    freq: sampleRate / betterTau,
    clarity: Math.max(0, Math.min(1, 1 - cmnd[tau])),
    rms,
  };
}
