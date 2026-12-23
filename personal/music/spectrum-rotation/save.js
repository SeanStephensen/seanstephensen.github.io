// Turning what the engine makes into a file: 16-bit mono WAV, which opens nearly everywhere.
const Wav = {
  // parts: arrays of samples from -1 to 1, or already as 16-bit. Both ends get a very short fade, so a cut never clicks.
  file(parts, rate, name) {
    const n = parts.reduce((s, x) => s + x.length, 0), x = new Int16Array(n), fade = Math.min(n >> 1, Math.round(rate * 0.008)); let at = 0;
    for (const q of parts) { x.set(q instanceof Int16Array ? q : Wav.short(q), at); at += q.length; }
    for (let i = 0; i < fade; i++) { x[i] *= i / fade; x[n - 1 - i] *= i / fade; }
    const h = new DataView(new ArrayBuffer(44)), w = (o, s) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); h.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true); h.setUint32(24, rate, true); h.setUint32(28, rate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); w(36, 'data'); h.setUint32(40, n * 2, true);
    return new File([h, x], name, { type: 'audio/wav' });
  },
  short(x) { const y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.round(Math.min(1, Math.max(-1, x[i])) * 32767); return y; },
  // Run a whole sound through the engine, faster than real time, in slices so the page stays responsive.
  // params(seconds) gives the settings at that moment, so spinning knobs keep spinning. Returns null if told to stop.
  async render(x, rate, params, progress, stopped) {
    const r = new SpectrumRotator(rate), h = r.hop, late = 4, parts = [], a = new Float32Array(h), total = Math.ceil(x.length / h) + late; let pause = performance.now();
    for (let i = 0; i < total; i++) {
      a.fill(0); a.set(x.subarray(i * h, Math.min(x.length, (i + 1) * h))); r.set(params(Math.max(0, i - 2) * h / rate)); const o = new Float32Array(h); r.process(a, o);
      if (i >= late) parts.push(Wav.short(i === total - 1 ? o.subarray(0, x.length - (i - late) * h) : o));
      if (performance.now() - pause > 30) { progress(i / total); await new Promise(f => setTimeout(f)); if (stopped()) return null; pause = performance.now(); }
    }
    return parts;
  }
};
