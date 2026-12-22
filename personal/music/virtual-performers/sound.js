// One oscillator per performer, placed left to right by where the dot is.
class Sound {
  constructor() {
    const C = window.AudioContext || window.webkitAudioContext, a = this.ctx = new C();
    this.v = []; this.master = a.createGain(); this.master.gain.value = 0;
    const comp = a.createDynamicsCompressor(); comp.threshold.value = -9; comp.ratio.value = 12; comp.attack.value = 0.003;
    this.meter = a.createAnalyser(); this.meter.fftSize = 2048; this.buf = new Uint8Array(2048);
    this.bus = a.createGain(); this.wet = a.createGain(); this.wet.gain.value = 0;
    const len = Math.floor(a.sampleRate * 2.6), ir = a.createBuffer(2, len, a.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < len; i++) { y += 0.35 * ((Math.random() * 2 - 1) - y); d[i] = y * Math.exp(-i / a.sampleRate * 2.3); } }
    const rv = a.createConvolver(); rv.buffer = ir;
    this.bus.connect(this.master); this.bus.connect(rv); rv.connect(this.wet); this.wet.connect(this.master);
    this.master.connect(comp); comp.connect(this.meter); this.meter.connect(a.destination);
    const pw = h => { const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((x, i) => { im[i + 1] = x; }); return a.createPeriodicWave(re, im); };
    this.waves = { choir: pw([1, .55, .32, .1, .06, .1, .05, .02]), organ: pw([1, .7, .4, .5, 0, .25, 0, .3]) };
  }
  // Call from a tap or click. iPhones and iPads silence page sound when the ringer is off unless the page
  // counts as media playback, so ask for that, and keep a silent clip playing for versions that need it.
  wake() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    if (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
      if (!this.quiet) {
        const n = 8000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
        w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
        for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
        this.quiet = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); this.quiet.loop = true; this.quiet.setAttribute('playsinline', '');
      }
      this.quiet.play().catch(() => {});
    }
    return this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume();
  }
  rest() { if (this.quiet) this.quiet.pause(); }
  loudness() { this.meter.getByteTimeDomainData(this.buf); let s = 0; for (const x of this.buf) s += (x - 128) ** 2; return Math.sqrt(s / this.buf.length) / 128; }
  // Send a new target only when it changes, so the audio engine is not flooded with events.
  static to(param, v, t, tau) { if (param.want !== undefined && Math.abs(param.want - v) <= 1e-4 * Math.max(1e-3, Math.abs(v))) return; param.want = v; param.setTargetAtTime(v, t, tau); }
  static gain(w) { return { sine: 1, triangle: 1, choir: .8, organ: .7, sawtooth: .4, square: .4 }[w] || 1; }
  // heard: null for all, or a Set of performer numbers to let through
  update(sim, on, volume, heard) {
    const a = this.ctx, t = a.currentTime, g = sim.scene.group;
    Sound.to(this.master.gain, on ? volume : 0, t, 0.05); Sound.to(this.wet.gain, (g.reverb ?? 0) * 1.6, t, 0.1);
    while (this.v.length > sim.p.length) { const v = this.v.pop(); v.g.gain.setTargetAtTime(0, t, 0.05); v.o.stop(t + 0.4); }
    while (this.v.length < sim.p.length) {
      const o = a.createOscillator(), n = a.createGain(), e = a.createGain(), p = a.createStereoPanner ? a.createStereoPanner() : a.createGain();
      n.gain.value = 0; o.connect(e); e.connect(n); n.connect(p); p.connect(this.bus); o.start(); this.v.push({ o, g: n, e, p, wave: 'sine', fresh: 1 });
    }
    const share = 0.55 / Math.sqrt(Math.max(1, sim.p.length));
    sim.p.forEach((p, i) => {
      const c = sim.cfg[i], v = this.v[i], f = Math.min(20000, Performers.toHz(p.pitch, g.a4));
      if (v.wave !== c.wave) { v.wave = c.wave; this.waves[c.wave] ? v.o.setPeriodicWave(this.waves[c.wave]) : v.o.type = c.wave; }
      if (v.fresh) { v.o.frequency.value = f; v.fresh = 0; } else Sound.to(v.o.frequency, f, t, Math.max(0.004, g.glide / 3000));
      if (v.steps !== undefined && v.steps !== p.steps && g.accent > 0) { v.e.gain.cancelScheduledValues(t); v.e.gain.setTargetAtTime(1 - g.accent * .6, t, .008); v.e.gain.setTargetAtTime(1 + g.accent, t + .03, .015); v.e.gain.setTargetAtTime(1, t + .09, .25); }
      v.steps = p.steps;
      const low = Math.min(2, Math.max(.6, Math.pow(330 / f, .35))); // low notes need more level to sound as loud
      Sound.to(v.g.gain, !heard || heard.has(i) ? c.level * share * low * Sound.gain(c.wave) : 0, t, 0.06);
      if (v.p.pan) Sound.to(v.p.pan, (p.x * 2 - 1) * g.width, t, 0.05);
    });
  }
}
