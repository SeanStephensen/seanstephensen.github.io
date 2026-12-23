// Example sounds, all made from scratch here so nothing needs a licence. Each returns one loop of samples.
const EXAMPLES = (() => {
  const TAU = 2 * Math.PI, hz = m => 440 * 2 ** ((m - 69) / 12);
  const random = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1; // same loop every time
  const level = (x, top = 0.5) => { let p = 0, m = 0; for (const v of x) m += v / x.length; x = x.map(v => v - m); for (const v of x) p = Math.max(p, Math.abs(v)); return p ? x.map(v => v * top / p) : x; };
  const add = (x, at, y) => { for (let i = 0; i < y.length; i++) x[(at + i) % x.length] += y[i]; }; // wraps, so the loop has no seam
  function string(rate, f, seconds, rnd, bright = 0.5) {
    const n = Math.round(rate * seconds), y = new Float32Array(n), d = rate / f - 0.5, len = Math.floor(d), frac = d - len, line = new Float32Array(len + 2);
    let s = 0; for (let i = 0; i < line.length; i++) { s += bright * (rnd() - s); line[i] = s; }
    const m = line.reduce((a, v) => a + v, 0) / line.length; for (let i = 0; i < line.length; i++) line[i] -= m; // no constant offset, which would never fade
    let w = 0, last = 0; const L = line.length, at = k => line[(w - k + 2 * L) % L];
    for (let i = 0; i < n; i++) { const v = at(len) * (1 - frac) + at(len + 1) * frac, o = 0.998 * (v + last) / 2; last = v; line[w] = o; w = (w + 1) % L; y[i] = o * Math.min(1, (n - i) / 2000); }
    return y;
  }
  const tune = rate => {
    const x = new Float32Array(rate * 8), rnd = random(7), beat = 0.5;
    [57, 64, 69, 72, 71, 67, 64, 62, 53, 60, 65, 69, 67, 64, 60, 59].forEach((m, i) => add(x, Math.round(i * beat * rate), string(rate, hz(m), 1.8, rnd)));
    [45, 41].forEach((m, i) => add(x, i * 4 * rate, string(rate, hz(m), 3.9, rnd, 0.3)));
    return level(x);
  };
  const voice = rate => { // a buzz through moving vowel shapes
    const n = rate * 8, x = new Float32Array(n), V = [[730, 1090, 2440], [530, 1840, 2480], [270, 2290, 3010], [570, 840, 2410], [300, 870, 2240]], order = [0, 1, 2, 1, 0, 3, 4, 3];
    const st = [0, 1, 2].map(() => [0, 0]), notes = [50, 52, 53, 52, 50, 48, 45, 48], rnd = random(5); let ph = 0, was = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate, b = Math.floor(t), mix = Math.min(1, (t - b) * 5), a = V[order[(b + 7) % 8]], c = V[order[b % 8]];
      const f = hz(notes[(b + 7) % 8] + (notes[b % 8] - notes[(b + 7) % 8]) * mix + 0.25 * Math.sin(TAU * 5 * t)); ph += f / rate; if (ph > 1) ph -= 1;
      const flow = ph < 0.6 ? ph * ph * (0.6 - ph) * 27 : 0, src = flow - was + 0.004 * rnd() * flow; was = flow; let o = 0; // air through the vocal folds, then its rate of change
      for (let k = 0; k < 3; k++) { const fr = a[k] + (c[k] - a[k]) * mix, r = Math.exp(-Math.PI * (70 + 40 * k) / rate), s = st[k], y = src * (1 - r) + 2 * r * Math.cos(TAU * fr / rate) * s[0] - r * r * s[1]; s[1] = s[0]; s[0] = y; o += y * [1, 2.2, 3][k]; }
      x[i] = o * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, (t - b) * 1.05)));
    }
    return level(x);
  };
  const drums = rate => {
    const x = new Float32Array(rate * 4), rnd = random(11), hit = (at, sec, f) => { const y = new Float32Array(Math.round(sec * rate)); for (let i = 0; i < y.length; i++) y[i] = f(i / rate); add(x, Math.round(at * rate), y); };
    for (let b = 0; b < 16; b++) { let h = 0; hit(b * 0.25, 0.08, t => { const r = rnd(), v = r - h; h = r; return v * 0.16 * Math.exp(-t * 60); }); }
    for (const b of [0, 1.25, 2, 2.75]) hit(b, 0.4, t => Math.sin(TAU * (48 * t + 7 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 9));
    for (const b of [0.5, 1.5, 2.5, 3.5]) hit(b, 0.3, t => (rnd() * 0.5 + 0.5 * Math.sin(TAU * 190 * t)) * Math.exp(-t * 18) * 0.8);
    return level(x, 0.7);
  };
  // Whole numbers of cycles per loop, so held sounds repeat without a click.
  const held = (rate, sec, parts) => { const n = rate * sec, x = new Float32Array(n); for (const [f, a, slow = 0] of parts) { const c = Math.round(f * sec); for (let i = 0; i < n; i++) x[i] += a * Math.sin(TAU * c * i / n + c) * (slow ? 0.6 + 0.4 * Math.sin(TAU * slow * i / n + c) : 1); } return level(x, 0.4); };
  return [
    { id: 'tune', name: 'Plucked tune', make: tune },
    { id: 'voice', name: 'Singing vowels', make: voice },
    { id: 'drums', name: 'Drum beat', make: drums },
    { id: 'chord', name: 'Slow chord', make: rate => held(rate, 8, [48, 55, 60, 64, 67, 74].flatMap((m, j) => Array.from({ length: 12 }, (_, h) => [hz(m) * (h + 1), 1 / (h + 1) ** 1.3, 1 + (j + h) % 4]))) },
    { id: 'steady', name: 'Steady buzz', make: rate => held(rate, 2, Array.from({ length: 40 }, (_, h) => [165 * (h + 1), 1 / (h + 1)])) },
    { id: 'sine', name: 'Pure sine, 440 Hz', make: rate => held(rate, 2, [[440, 1]]) }
  ];
})();
if (typeof module !== 'undefined' && module.exports) module.exports = { EXAMPLES };
