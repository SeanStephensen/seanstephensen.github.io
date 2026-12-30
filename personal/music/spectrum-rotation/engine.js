// Spectrum rotation: takes sound in, treats its spectrum as a curve on a page (across = frequency,
// up = amplitude), rotates that curve in 3D and makes the sound that matches what a still observer sees.
// No screen and no audio device here, so it runs in the page, in the audio thread and in Node.
//
// Page coordinates: u runs 0 to 1 across the frequency range, y runs 0 to 1 up the amplitude range.
{
const TAU = 2 * Math.PI, wrap = p => p - TAU * Math.round(p / TAU), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

const DEFAULTS = {
  ax: 0, ay: 0, az: 0,        // degrees about the frequency axis, the amplitude axis, and in the page
  lo: 40, hi: 16000,          // frequency range, Hz
  scale: 'log',               // log: equal musical steps, lin: equal steps in Hz
  amp: 'db', floor: -90,      // db: decibels down to floor, lin: plain amplitude
  pivot: 'track', pivotHz: 1000, glide: 0.2, // track: average frequency, middle: of the range, fixed: pivotHz
  shape: 2,                   // how many times wider than tall the page is, which matters when turning in the page
  fit: 'rescale',             // rescale: shrink and slide to stay in range, cut: drop what leaves
  overlap: 'high',            // high, low or mean, where one frequency has several amplitudes
  phase: 'auto',              // auto, source or random
  blend: 1,                   // 0: only the source, 1: only the turned sound, between: both
  match: true, freeze: false, bypass: false
};

class FFT {
  constructor(n) {
    this.n = n; this.cos = new Float64Array(n / 2); this.sin = new Float64Array(n / 2); this.rev = new Uint32Array(n);
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos(TAU * i / n); this.sin[i] = Math.sin(TAU * i / n); }
    const bits = Math.log2(n); for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); this.rev[i] = r; }
  }
  run(re, im) { // in place, forward
    const { n, cos, sin, rev } = this;
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let s = 0; s < n; s += size) for (let k = 0, w = 0; k < half; k++, w += step) {
        const a = s + k, b = a + half, c = cos[w], d = -sin[w], x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c;
        re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
      }
    }
  }
}

// Turn (dx, dy, 0) about the frequency axis, then the amplitude axis, then the axis pointing at the observer.
// Returns the nine numbers' first two columns: where a step across and a step up end up in x, y and depth.
function matrix(ax, ay, az) {
  const r = Math.PI / 180, clean = v => Math.abs(v) < 1e-12 ? 0 : v;
  const [cx, sx, cy, sy, cz, sz] = [ax, ay, az].flatMap(a => [clean(Math.cos(a * r)), clean(Math.sin(a * r))]);
  return { a: cy * cz, b: sx * sy * cz - cx * sz, c: cy * sz, d: sx * sy * sz + cx * cz, e: -sy, f: sx * cy };
}

class SpectrumRotator {
  constructor(rate, size = 4096) {
    this.rate = rate; this.n = size; this.hop = size / 4; this.half = size / 2; this.fft = new FFT(size); this.p = { ...DEFAULTS };
    const f64 = n => new Float64Array(n), h = this.half + 1;
    this.win = f64(size); for (let i = 0; i < size; i++) this.win[i] = 0.5 - 0.5 * Math.cos(TAU * i / size);
    this.re = f64(size); this.im = f64(size); this.input = f64(size); this.tail = f64(size);
    this.mag = f64(h); this.psi = f64(h); this.last = f64(h); this.inst = f64(h); // source size, phase, last phase, true frequency in bins
    this.y = f64(h); this.u = f64(h); this.pos = f64(h); this.yy = f64(h);       // the curve, and where it lands
    this.out = f64(h); this.from = f64(h); this.slope = f64(h); this.count = f64(h); this.lin = f64(h); this.phi = f64(h); this.old = f64(h);
    this.loud = f64(h);
    for (let k = 1; k < h; k++) { const f2 = (k * rate / size) ** 2; this.loud[k] = ((12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))) ** 2; }
    this.gain = 1; this.centre = null; this.mean = 0; this.wait = f64(this.hop); this.waitNeed = 1; this.edge = 1; this.mix = 1;
    this.fitted = { sx: 1, ox: 0, sy: 1, oy: 0 }; this.ready = false; this.set({});
  }
  set(p) {
    Object.assign(this.p, p); const q = this.p, bin = this.rate / this.n;
    q.hi = clamp(q.hi, 200, this.rate / 2 - 2 * bin); q.lo = clamp(q.lo, q.scale === 'log' ? 20 : 0, q.hi / 2);
    this.first = Math.max(1, Math.ceil(q.lo / bin)); this.end = Math.floor(q.hi / bin);
    for (let k = this.first; k <= this.end; k++) this.u[k] = this.toU(k * bin);
  }
  toU(hz) { const { lo, hi, scale } = this.p; return scale === 'log' ? Math.log(Math.max(1e-3, hz) / lo) / Math.log(hi / lo) : (hz - lo) / (hi - lo); }
  toHz(u) { const { lo, hi, scale } = this.p; return scale === 'log' ? lo * (hi / lo) ** u : lo + u * (hi - lo); }
  toY(m) { return this.p.amp === 'db' ? Math.max(0, 1 - 20 * Math.log10(Math.max(1e-12, m)) / this.p.floor) : m * 4; }
  toMag(y) { return y <= 0 ? 0 : this.p.amp === 'db' ? 10 ** ((1 - Math.min(y, 1.5)) * this.p.floor / 20) : y / 4; }

  // One hop of samples in, one hop out. Output is three hops of analysis plus one of look-ahead behind.
  process(input, output) {
    const { n, hop, half, re, im } = this, p = this.p;
    this.input.copyWithin(0, hop); this.input.set(input, n - hop);
    this.analyse(); this.place(); this.draw(); this.phases();
    this.gain += (this.loudness() - this.gain) * (this.wanted < this.gain ? 0.7 : 0.35);
    re.fill(0); im.fill(0);
    for (let k = this.first; k <= this.end; k++) {
      const m = this.lin[k] * this.gain * n / 4; if (!m) continue;
      const x = m * Math.cos(this.phi[k]), y = m * Math.sin(this.phi[k]);
      re[k] = x; im[k] = -y; re[n - k] = x; im[n - k] = y; // conjugated, so a forward transform goes back to sound
    }
    this.fft.run(re, im);
    for (let i = 0; i < n; i++) this.tail[i] += re[(i + half) % n] / n * this.win[i] / 1.5;
    // Blend with the source. The oldest hop of input lines up with this hop of output, so the two never echo.
    const mix = p.bypass ? 1 : clamp(p.blend, 0, 1);
    if (mix < 1 || this.mix < 1) for (let i = 0; i < hop; i++) { const w = this.mix + (mix - this.mix) * i / hop; this.tail[i] = w * this.tail[i] + (1 - w) * this.input[i]; }
    this.mix = mix;
    // Limiter with one hop of look-ahead: the output can never pass full scale.
    let peak = 0; for (let i = 0; i < hop; i++) peak = Math.max(peak, Math.abs(this.tail[i]));
    const need = Math.min(1, 0.9 / Math.max(1e-9, peak)), next = Math.min(need, this.waitNeed, this.edge + 0.08);
    for (let i = 0; i < hop; i++) output[i] = this.wait[i] * (this.edge + (next - this.edge) * i / hop);
    this.edge = next; this.waitNeed = need;
    this.wait.set(this.tail.subarray(0, hop)); this.tail.copyWithin(0, hop); this.tail.fill(0, n - hop);
  }

  // The gain that makes the turned sound as loud as the source, weighted roughly as the ear hears it.
  loudness() {
    let a = 0, b = 0;
    for (let k = this.first; k <= this.end; k++) { a += this.mag[k] ** 2 * this.loud[k]; b += this.lin[k] ** 2 * this.loud[k]; }
    return this.wanted = this.p.match && !this.p.bypass && !this.plain && b > 1e-16 ? clamp(Math.sqrt(a / b), 1e-4, 300) : 1;
  }

  analyse() {
    const { n, half, re, im, hop } = this, step = TAU * hop / n;
    if (this.p.freeze && this.ready) { for (let k = 1; k < half; k++) this.psi[k] = wrap(this.psi[k] + step * this.inst[k]); this.last.set(this.psi); return; }
    for (let i = 0; i < n; i++) { re[(i + half) % n] = this.input[i] * this.win[i]; im[i] = 0; }
    this.fft.run(re, im);
    for (let k = 1; k < half; k++) {
      this.mag[k] = Math.hypot(re[k], im[k]) * 4 / n; this.psi[k] = Math.atan2(im[k], re[k]);
      this.inst[k] = k + clamp(wrap(this.psi[k] - this.last[k] - step * k) / step, -2, 2);
    }
    this.last.set(this.psi); this.ready = true;
  }

  // Find the pivot, turn every point of the curve, then bring it back inside the page if asked.
  place() {
    const p = this.p, { first, end, u, y } = this; let area = 0, width = 0, wu = 0, w = 0;
    for (let k = first; k <= end; k++) {
      y[k] = this.toY(this.mag[k]);
      const d = (u[Math.min(end, k + 1)] - u[Math.max(first, k - 1)]) / 2; area += y[k] * d; width += d;
      wu += this.mag[k] * d * u[k]; w += this.mag[k] * d;
    }
    this.mean = area / width;
    if (w > 1e-7) { const c = wu / w; this.centre = this.centre === null || p.scale !== this.was ? c : this.centre + (c - this.centre) * (1 - Math.exp(-this.hop / this.rate / Math.max(0.001, p.glide))); this.was = p.scale; }
    const pu = p.pivot === 'middle' ? 0.5 : p.pivot === 'fixed' ? clamp(this.toU(p.pivotHz), 0, 1) : this.centre ?? 0.5, m = this.mean, s = p.shape;
    this.pu = pu; const M = this.M = p.bypass ? matrix(0, 0, 0) : matrix(p.ax, p.ay, p.az);
    this.plain = M.a === 1 && M.d === 1 && !M.b && !M.c;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, top = 1;
    for (let k = first; k <= end; k++) {
      const dx = u[k] - pu, dy = y[k] - m, x = pu + M.a * dx + M.b * dy / s, v = m + M.c * dx * s + M.d * dy;
      this.pos[k] = x; this.yy[k] = v; if (x < x0) x0 = x; if (x > x1) x1 = x; if (v < y0) y0 = v; if (v > y1) y1 = v; if (y[k] > top) top = y[k];
    }
    const f = this.fitted = p.fit === 'rescale' ? { ...into(x0, x1, 1, 'x'), ...into(y0, y1, top, 'y') } : { sx: 1, ox: 0, sy: 1, oy: 0 };
    const bin = this.rate / this.n; this.x0 = Infinity; this.x1 = -Infinity;
    for (let k = first; k <= end; k++) {
      const b = this.plain ? k : clamp(this.toHz(this.pos[k] * f.sx + f.ox) / bin, -1e6, 1e6); this.pos[k] = b; this.yy[k] = this.yy[k] * f.sy + f.oy;
      if (b < this.x0) this.x0 = b; if (b > this.x1) this.x1 = b;
    }
  }

  // Read the turned curve back as one amplitude per frequency.
  draw() {
    const { first, end, pos, yy, out, from, slope, count, lin } = this, how = this.p.overlap;
    out.fill(-1); count.fill(0); lin.fill(0); this.spike = 0;
    const put = (b, v, src, sl) => {
      if (b < first || b > end) return; if (v < 0) v = 0; const c = count[b]++;
      if (!c || (how === 'low' ? v < out[b] : v > out[b])) { from[b] = src; slope[b] = sl; if (how !== 'mean' || !c) { out[b] = v; if (how !== 'mean') return; } }
      if (how === 'mean' && c) out[b] += (v - out[b]) / (c + 1);
    };
    if (this.x1 - this.x0 < 3) { // edge-on: the whole curve is one upright line, so one frequency
      let top = 0, k0 = first; for (let k = first; k <= end; k++) if (yy[k] > top) { top = yy[k]; k0 = k; }
      const at = clamp((this.x0 + this.x1) / 2, first, end), size = this.toMag(top); this.spike = at;
      for (let b = Math.max(first, Math.ceil(at - 2)); b <= Math.min(end, Math.floor(at + 2)); b++) {
        const d = b - at, l = Math.abs(d) < 1e-6 ? 1 : Math.abs(Math.abs(d) - 1) < 1e-6 ? 0.5 : Math.sin(Math.PI * d) / (Math.PI * d) / (1 - d * d);
        lin[b] = size * Math.abs(l); from[b] = k0; slope[b] = 0;
      }
      out[Math.round(at)] = top; return;
    }
    for (let k = first; k <= end; k++) {
      const b0 = pos[k], b1 = k < end ? pos[k + 1] : b0, sl = b1 - b0, near = Math.round(b0); put(near, yy[k], k, k < end ? sl : b0 - pos[k - 1]);
      if (!sl) continue;
      const from0 = Math.max(first, Math.ceil(Math.min(b0, b1))), to = Math.min(end, Math.floor(Math.max(b0, b1)));
      for (let b = from0; b <= to; b++) { const t = (b - b0) / sl; if (b === near && t < 0.5 && Math.abs(sl) <= 1) continue; put(b, yy[k] + (yy[k + 1] - yy[k]) * t, k + t, sl); }
    }
    for (let b = first; b <= end; b++) lin[b] = this.plain ? this.mag[b] : this.toMag(out[b]);
  }

  // The curve says nothing about phase, so it has to be chosen. Untouched frequencies keep the source's own phase.
  // Moved ones keep running smoothly at their new frequency. Stretched or flattened parts become noise.
  phases() {
    const { first, end, lin, from, slope, psi, inst, phi, old, n, hop } = this, p = this.p, step = TAU * hop / n; old.set(phi);
    if (this.spike) { this.tone = wrap((this.tone ?? 0) + step * this.spike); for (let b = first; b <= end; b++) if (lin[b]) phi[b] = this.tone; return; }
    this.tone = undefined;
    const near = b => clamp(Math.round(from[b]), first, end);
    let still = true; for (let b = first; b <= end && still; b++) if (lin[b] && Math.abs(from[b] - b) > 1e-3) still = false;
    if (still) for (let b = first; b <= end; b++) phi[b] = psi[b];
    else {
      let prev = -1, start = first;
      const region = (j, a, z) => {
        const s = near(j), speed = j + clamp((inst[s] - from[j]) * slope[j], -2, 2), base = old[j] + step * speed, sign = slope[j] < 0 ? -1 : 1;
        for (let b = a; b <= z; b++) phi[b] = wrap(base + sign * (psi[near(b)] - psi[s]));
      };
      for (let b = first; b <= end; b++) {
        const v = lin[b]; if (!v || v < lin[b - 1] || v < (lin[b - 2] || 0) || v <= (lin[b + 1] || 0) || v <= (lin[b + 2] || 0)) continue;
        if (prev >= 0) { const mid = (prev + b) >> 1; region(prev, start, mid); start = mid + 1; } prev = b;
      }
      if (prev >= 0) region(prev, start, end);
    }
    if (p.phase === 'source' || this.plain) return;
    const r = Math.PI / 180, flat = Math.sin(p.ax * r) ** 4 * Math.cos(p.ay * r) ** 2;
    for (let b = first; b <= end; b++) {
      const w = p.phase === 'random' ? 1 : Math.max(flat, still ? 0 : clamp((Math.abs(slope[b]) - 1.5) / 2, 0, 1));
      if (w) phi[b] += w * Math.PI * (Math.random() * 2 - 1);
    }
  }

  // The output curve with the source mixed in. The turned sound is played at a matched loudness, so once
  // there is source to compare it with, draw it at that loudness too.
  blended() {
    const dry = this.p.bypass ? 0 : 1 - clamp(this.p.blend, 0, 1); if (!dry) return this.out;
    const both = this.both ||= new Float64Array(this.half + 1), g = (1 - dry) * this.gain ** Math.min(1, dry * 4);
    for (let k = this.first; k <= this.end; k++) both[k] = this.toY(dry * this.mag[k] + g * (this.out[k] > 0 ? this.toMag(this.out[k]) : 0));
    return both;
  }

  // Everything the pictures need, thinned to `size` columns.
  // curve: across, highest and lowest amplitude for each column that has any. heard: one height per column, -1 for none.
  view(size = 180) {
    const { first, end, u, y } = this, curve = [], heard = new Float32Array(size).fill(-1); let cell = -1, sum = 0, n = 0, hi = 0, lo = 0;
    const out = this.blended();
    const flush = () => { if (n) curve.push(sum / n, hi, lo); };
    for (let k = first; k <= end; k++) {
      const c = Math.floor(u[k] * size); if (c !== cell) { flush(); cell = c; sum = n = 0; hi = lo = y[k]; }
      sum += u[k]; n++; if (y[k] > hi) hi = y[k]; if (y[k] < lo) lo = y[k];
      const i = Math.min(size - 1, c); if (out[k] > heard[i]) heard[i] = out[k];
    }
    flush();
    // Low bins are further apart than the columns, so join them up.
    for (let k = first; k < end && (u[k + 1] - u[k]) * size > 1; k++) if (out[k] >= 0 && out[k + 1] >= 0)
      for (let i = Math.floor(u[k] * size) + 1; i < Math.floor(u[k + 1] * size); i++) heard[i] = out[k] + (out[k + 1] - out[k]) * ((i + 0.5) / size - u[k]) / (u[k + 1] - u[k]);
    return { curve: new Float32Array(curve), heard, pu: this.pu, mean: this.mean, pivotHz: this.toHz(this.pu), ...this.fitted, gain: this.gain };
  }
}
// The smallest shrink, then the smallest slide, that puts lo..hi inside 0..top.
function into(lo, hi, top, axis) {
  const s = Math.min(1, top / Math.max(1e-9, hi - lo)), a = lo * s, b = hi * s, o = a < 0 ? -a : b > top ? top - b : 0;
  return axis === 'x' ? { sx: s, ox: o } : { sy: s, oy: o };
}
Object.assign(globalThis, { SpectrumRotator, ROTATION_DEFAULTS: DEFAULTS, rotationMatrix: matrix });
}
