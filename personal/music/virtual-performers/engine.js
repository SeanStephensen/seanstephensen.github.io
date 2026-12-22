// Virtual performers: the simulation only. No sound, no screen, no clock.
// Pitches are MIDI note numbers with decimals (69 = A4), so one unit is one semitone.
// Runs in a page or in Node: const {Sim, makeScene} = require('./engine.js')
(function (root) {
  const DT = 1 / 50, HIST = 512; // 50 steps a second, about 10 s of memory
  const SCALES = {
    chromatic: [0,1,2,3,4,5,6,7,8,9,10,11], major: [0,2,4,5,7,9,11], minor: [0,2,3,5,7,8,10],
    harmonicMinor: [0,2,3,5,7,8,11], dorian: [0,2,3,5,7,9,10], phrygian: [0,1,3,5,7,8,10],
    lydian: [0,2,4,6,7,9,11], mixolydian: [0,2,4,5,7,9,10], pentatonic: [0,2,4,7,9],
    minorPentatonic: [0,3,5,7,10], blues: [0,3,5,6,7,10], wholeTone: [0,2,4,6,8,10],
    octatonic: [0,2,3,5,6,8,9,11], majorTriad: [0,4,7], minorTriad: [0,3,7]
  };
  // Consonant intervals in semitones, from whole-number ratios (6:5, 5:4, 4:3, 3:2, 8:5, 5:3).
  const CONSONANT = [0, 3.156, 3.863, 4.98, 7.02, 8.137, 8.844];

  const TRIADS = { major: [0, 4, 7], minor: [0, 3, 7], diminished: [0, 3, 6], augmented: [0, 4, 8] };

  const GROUP = {
    n: 8, seed: 1, assign: 'space', prefer: 'near', blend: 0.5, pattern: 'right', reassign: 0.2, shuffle: 'own',
    layout: 'circle', walls: 'bounce', start: 'random',
    pitchMode: 'continuous', scale: 'major', keyNote: 0,
    micro: false, microText: '1/1, 9/8, 5/4, 3/2, 7/4', microUnit: 'ratio', microBase: 220, microRepeat: 'octave', microPeriod: 1200, timing: 'free',
    a4: 440, average: 'musical'
  };
  const EACH = {
    k: 2, swapEvery: 5, swapOffset: 0, startHz: 220, custom: '', reach: 1.5, rule: 'center', triads: 'basic', noTriad: 'hold', taste: 0, chooseWhen: 'heard', restless: 0.5, leap: 12, doubles: false, lockHz: 110, interval: 7, gap: 48, delay: 0, tolerance: 0, wobble: 0,
    lo: 110, hi: 880, edge: 'stop', pitchSpeed: 2, stepRate: 1, maxStep: 1,
    motion: 'random', motionSpeed: 0.08, turn: 1.5, wave: 'sine', level: 0.8
  };
  // How rough two notes sound together (Plomp and Levelt's curve, summed over five overtones as Sethares does).
  // About 0 for a unison or octave, highest for clusters. The scale is only meant for comparing notes.
  const roughness = (m1, m2) => {
    const a = 440 * 2 ** ((m1 - 69) / 12), b = 440 * 2 ** ((m2 - 69) / 12); let sum = 0;
    for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) {
      const x = a * i, y = b * j, s = 0.24 * Math.abs(x - y) / (0.021 * Math.min(x, y) + 19);
      sum += 0.8 ** (i + j) * (Math.exp(-3.5 * s) - Math.exp(-5.75 * s));
    }
    return sum;
  };
  const makeScene = (group = {}, each = {}, own = {}) =>
    ({ group: { ...GROUP, ...group }, each: { ...EACH, ...each }, own: JSON.parse(JSON.stringify(own)) });

  const toMidi = (hz, a4 = 440) => 69 + 12 * Math.log2(hz / a4);
  const toHz = (m, a4 = 440) => a4 * 2 ** ((m - 69) / 12);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rng = seed => { let a = (seed * 2654435761) >>> 0; return () => {
    a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  // Read a typed microtonal scale. Units may be mixed: 220hz, 702c and 3/2 always mean what they say;
  // a bare number is read in the chosen unit. Returns the notes as typed (MIDI) plus anything unreadable.
  const readMicro = g => {
    const base = toMidi(g.microBase, g.a4), notes = [], bad = [];
    for (const raw of String(g.microText).replace(/\s*\/\s*/g, '/').replace(/\s+(hz|cents?|c)\b/gi, '$1').split(/[\s,;]+/).filter(Boolean)) {
      const m = /^(-?\d*\.?\d+)(?:\/(\d*\.?\d+))?(hz|cents?|c)?$/i.exec(raw); let v = NaN;
      if (m) {
        const x = +m[1], u = m[2] ? 'ratio' : m[3] ? (/hz/i.test(m[3]) ? 'hz' : 'cents') : g.microUnit;
        if (u === 'hz') v = x > 0 ? toMidi(x, g.a4) : NaN; else if (u === 'cents') v = base + x / 100;
        else { const q = x / (m[2] ? +m[2] : 1); v = q > 0 ? base + 12 * Math.log2(q) : NaN; }
      }
      if (Number.isFinite(v)) notes.push(v); else bad.push(raw);
    }
    return { notes: notes.sort((a, b) => a - b), bad };
  };
  // Every note the group may sing between two pitches.
  const notesBetween = (g, lo, hi) => {
    let typed, period = 12;
    if (g.micro) { typed = readMicro(g).notes; period = g.microRepeat === 'none' ? 0 : g.microRepeat === 'period' ? Math.max(0.5, g.microPeriod / 100) : 12; }
    else typed = (SCALES[g.scale] || SCALES.chromatic).map(d => d + Number(g.keyNote) + 48);
    const out = [];
    for (const m of typed) {
      if (!period) { if (m >= lo - 1e-6 && m <= hi + 1e-6) out.push(m); continue; }
      for (let q = Math.ceil((lo - m - 1e-6) / period); m + q * period <= hi + 1e-6; q++) out.push(m + q * period);
    }
    const s = out.sort((a, b) => a - b).filter((x, i, a) => !i || x - a[i - 1] > 1e-4);
    if (s.length || !typed.length) return s.length ? s : [(lo + hi) / 2];
    const mid = (lo + hi) / 2; return [typed.reduce((b, x) => Math.abs(x - mid) < Math.abs(b - mid) ? x : b)]; // none in range: the closest one typed
  };
  const parseList = (s, n, self) => [...new Set(String(s || '').split(/[\s,;]+/).filter(Boolean).map(x => Math.round(+x) - 1))]
    .filter(i => i >= 0 && i < n && i !== self);

  class Sim {
    constructor(scene) { this.set(scene); this.restart(); }

    // Swap settings while running. Performers keep their place and pitch.
    set(scene) {
      const was = this.scene?.group.assign; this.scene = scene; const g = scene.group;
      if (this.p && g.assign === 'shuffle' && was !== 'shuffle') this.p.forEach(p => { p.left = null; });
      this.cfg = Array.from({ length: g.n }, (_, i) => {
        const c = { ...scene.each, ...(scene.own[i] || {}) };
        let a = toMidi(c.lo, g.a4), b = toMidi(c.hi, g.a4); if (a > b) [a, b] = [b, a];
        c.min = a; c.max = b; c.list = parseList(c.custom, g.n, i); return c;
      });
      this.cfg.forEach(c => { c.lock = toMidi(c.lockHz, g.a4); c.notes = notesBetween(g, c.min, c.max); });
      if (this.p) {
        while (this.p.length > g.n) this.p.pop();
        while (this.p.length < g.n) this.p.push(this.birth(this.p.length));
        this.p.forEach((p, i) => { p.pitch = this.fit(p.pitch, this.cfg[i]); });
        this.wire = null; this.sinceWire = Infinity; this.still = null;
      }
    }

    restart() {
      this.rand = rng(this.scene.group.seed); this.t = 0; this.tick = 0; this.settledAt = null; this.still = null;
      this.hist = []; this.now = null; this.p = []; this.wire = null; this.sinceWire = Infinity;
      for (let i = 0; i < this.scene.group.n; i++) this.p.push(this.birth(i));
      this.assign();
    }

    fit(m, c) {
      if (c.rule === 'lock') return c.lock; // a locked note is exact: it ignores the range and the scale
      m = clamp(m, c.min, c.max);
      return this.scene.group.pitchMode === 'discrete' ? this.nearest(m, c.notes) : m;
    }
    nearest(m, notes) { let b = notes[0]; for (const x of notes) if (Math.abs(x - m) < Math.abs(b - m)) b = x; return b; }

    birth(i) {
      const g = this.scene.group, n = g.n, c = this.cfg[i], r = this.rand, u = r(), a = -Math.PI / 2 + i / n * 2 * Math.PI;
      const frac = g.start === 'spread' ? (n > 1 ? i / (n - 1) : 0.5) : g.start === 'same' ? 0.5 : u;
      const [x, y] = this.place(i, a, r);
      return { x, y, dir: r() * 6.2832, pitch: this.fit(g.start === 'manual' ? toMidi(c.startHz, g.a4) : c.min + frac * (c.max - c.min), c), hears: [], phase: r(),
        acc: 0, left: null, last: null, goal: null, wander: null, retreat: null, jumps: 0, steps: 0, sign: r() < 0.5 ? -1 : 1 };
    }
    place(i, a, r) {
      const { layout, n } = this.scene.group;
      if (layout === 'circle') return [0.5 + 0.38 * Math.cos(a), 0.5 + 0.38 * Math.sin(a)];
      if (layout === 'line') return [n > 1 ? 0.08 + 0.84 * i / (n - 1) : 0.5, 0.5];
      if (layout === 'grid') { const w = Math.ceil(Math.sqrt(n)), h = Math.ceil(n / w); return [((i % w) + 0.5) / w, (Math.floor(i / w) + 0.5) / h]; }
      return [0.06 + 0.88 * r(), 0.06 + 0.88 * r()];
    }

    scatterPitch() { this.p.forEach((p, i) => { const c = this.cfg[i]; p.pitch = this.fit(c.min + this.rand() * (c.max - c.min), c); p.acc = 0; p.jumps++; p.wander = p.retreat = p.goal = null; }); this.still = null; }
    scatterPlace() { this.p.forEach(p => { p.x = 0.06 + 0.88 * this.rand(); p.y = 0.06 + 0.88 * this.rand(); }); this.sinceWire = Infinity; }

    gapXY(a, b) {
      let dx = b.x - a.x, dy = b.y - a.y;
      if (this.scene.group.walls === 'wrap') { dx -= Math.round(dx); dy -= Math.round(dy); }
      return [dx, dy];
    }

    // Who hears whom.
    assign() {
      if (this.scene.group.assign === 'shuffle') return this.reshuffle(0);
      const g = this.scene.group, n = g.n, P = this.p, mod = i => ((i % n) + n) % n;
      if (g.assign === 'static') {
        if (!this.wire) {
          const r = rng(g.seed + 977);
          this.wire = P.map((_, i) => {
            const k = Math.min(this.cfg[i].k, n - 1), out = [];
            if (g.pattern === 'custom') return this.cfg[i].list;
            if (g.pattern === 'everyone') return P.map((_, j) => j).filter(j => j !== i);
            if (g.pattern === 'random') { const all = P.map((_, j) => j).filter(j => j !== i); while (out.length < k) out.push(all.splice(Math.floor(r() * all.length), 1)[0]); return out; }
            if (g.pattern === 'leader') { for (let j = 0; j < Math.min(k, i); j++) out.push(j); return out; }
            if (g.pattern === 'chain') { for (let j = 1; j <= k && i - j >= 0; j++) out.push(i - j); return out; }
            for (let j = 1; j <= k; j++) {
              // Dots are laid out clockwise and face the middle, so the one to your right is the previous index.
              const s = g.pattern === 'right' ? -j : g.pattern === 'left' ? j
                : g.pattern === 'sides' ? (j % 2 ? -(j + 1) / 2 : j / 2)
                : Math.floor(n / 2) + (j % 2 ? (j - 1) / 2 : -j / 2); // across
              const q = mod(i + s); if (q !== i && !out.includes(q)) out.push(q);
            }
            return out;
          });
        }
        P.forEach((p, i) => { p.hears = this.wire[i]; });
        return;
      }
      const b = g.assign === 'space' ? 0 : g.assign === 'pitch' ? 1 : g.blend, far = g.prefer === 'far' ? -1 : 1;
      const next = P.map((p, i) => {
        const c = this.cfg[i], s = [];
        P.forEach((q, j) => { if (j === i) return;
          const [dx, dy] = this.gapXY(p, q), d = Math.hypot(dx, dy); if (d > c.reach) return;
          s.push([far * ((1 - b) * d + b * Math.abs(q.pitch - p.pitch) / 12), j]); });
        return s.sort((x, y) => x[0] - y[0] || x[1] - y[1]).slice(0, c.k).map(x => x[1]);
      });
      P.forEach((p, i) => { p.hears = next[i]; });
    }

    // Random headphones: each performer hears k random others for a while, then gets new ones.
    reshuffle(dt) {
      const g = this.scene.group, n = g.n, r = this.rand;
      this.p.forEach((p, i) => {
        const c = this.cfg[i], first = p.left === null || p.shuffled !== c.k || p.hears.some(j => j >= n);
        // Fixed timings follow the clock, so an interval or offset changed while playing takes hold at once.
        const every = Math.max(DT, c.swapEvery), off = g.shuffle === 'phase' ? i / n : g.shuffle === 'offset' ? c.swapOffset : 0;
        const until = () => { const x = (((off * every - this.t) % every) + every) % every; return x < 1e-6 ? every : x; };
        const retimed = p.every !== every + '/' + off; p.every = every + '/' + off;
        if (!first) { if (retimed && g.shuffle !== 'own') p.left = until(); else p.left = Math.min(p.left - dt, every * 1.2); if (p.left > 1e-6) return; }
        const all = []; for (let j = 0; j < n; j++) if (j !== i && (c.reach >= 1.5 || Math.hypot(...this.gapXY(p, this.p[j])) <= c.reach)) all.push(j);
        const out = []; while (out.length < c.k && all.length) out.push(all.splice(Math.floor(r() * all.length), 1)[0]);
        p.hears = out; p.shuffled = c.k;
        p.left = g.shuffle !== 'own' ? (first ? until() : every) : every * (first ? 0.2 + r() : 0.8 + 0.4 * r());
      });
    }

    // Triads that contain every one of these pitches, in any octave: [{ root, type, missing: [notes not yet sung] }]
    triadsWith(heard, all) {
      const out = [], turn = x => x - 12 * Math.round(x / 12);
      for (const type of all ? ['major', 'minor', 'diminished', 'augmented'] : ['major', 'minor']) for (const from of TRIADS[type]) {
        const root = heard[0] - from, got = new Set(); let slip = 0, ok = true;
        for (const h of heard) { const k = TRIADS[type].findIndex(m => Math.abs(turn(h - root - m)) < 0.5); if (k < 0) { ok = false; break; } got.add(k); slip += turn(h - root - TRIADS[type][k]); }
        if (ok) { const at = root + slip / heard.length; out.push({ root: at, type, missing: TRIADS[type].filter((_, k) => !got.has(k)).map(m => at + m) }); }
      }
      return out;
    }
    // The triad this performer is part of right now, counting only themselves and the people they hear.
    chordOf(i) {
      const p = this.p[i]; if (!p.hears.length) return null;
      return this.triadsWith([...p.hears.map(j => this.p[j].pitch), p.pitch], this.cfg[i].triads === 'all').find(x => !x.missing.length) || null;
    }

    heardPitch(j, delay) {
      if (delay <= 0 || !this.hist.length) return this.now[j];
      const h = this.hist[Math.max(0, this.hist.length - Math.round(delay / DT))] || this.now;
      return h[j] ?? this.now[j];
    }
    middle(list) {
      const { average, a4 } = this.scene.group;
      if (average === 'median') { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
      if (average === 'hz') return toMidi(list.reduce((a, m) => a + toHz(m, a4), 0) / list.length, a4);
      return list.reduce((a, m) => a + m, 0) / list.length;
    }

    // Free choice. Taste 0 is purely random; below 0 leans to notes that blend with what they hear, above 0 to notes that clash.
    choose(me, heard, c) {
      const r = this.rand, disc = this.scene.group.pitchMode === 'discrete';
      let can = disc ? c.notes : Array.from({ length: 40 }, () => c.min + r() * (c.max - c.min));
      const keep = f => { const x = can.filter(f); if (x.length) can = x; };
      keep(m => Math.abs(m - me) > 0.01); keep(m => Math.abs(m - me) <= c.leap + 0.01);
      if (!c.doubles) keep(m => heard.every(h => Math.abs((m - h) - 12 * Math.round((m - h) / 12)) > 0.3));
      if (!c.taste) return can[Math.floor(r() * can.length)];
      const z = can.map(m => heard.reduce((s, h) => s + roughness(m, h), 0)), lo = Math.min(...z), hi = Math.max(...z);
      const w = z.map(x => Math.exp(7 * c.taste * (hi > lo ? (x - lo) / (hi - lo) : 0))); let u = r() * w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < can.length; i++) if ((u -= w[i]) <= 0) return can[i];
      return can[can.length - 1];
    }

    // Where does this performer want to go? Returns a pitch, or null to stay put.
    want(p, i, c) {
      const me = p.pitch, r = this.rand;
      if (c.rule === 'hold') return null;
      if (c.rule === 'wander') {
        if (p.wander === null || Math.abs(p.wander - me) < 0.05 || r() < DT / 6) p.wander = clamp(me + (r() * 2 - 1) * 9, c.min, c.max);
        if (this.scene.group.pitchMode === 'discrete') p.wander = this.nearest(p.wander, c.notes);
        return p.wander;
      }
      if (!p.hears.length) return null;
      const heard = p.hears.map(j => this.heardPitch(j, c.delay));
      if (c.rule === 'follow') return heard[0];
      if (c.rule === 'choose') {
        const who = p.hears.join(), l = p.last, news = l && (l.who !== who || (c.chooseWhen === 'heard' && heard.some((h, q) => Math.abs(h - l.heard[q]) > 0.4)));
        if (!l || news) p.last = { who, heard };
        if (news && r() < c.restless) p.goal = this.choose(me, heard, c);
        return p.goal;
      }
      if (c.rule === 'triad') {
        const disc = this.scene.group.pitchMode === 'discrete', all = c.triads === 'all'; let best = null;
        const near = m => { // closest octave of a note that this performer can sing
          for (let q = m + 12 * Math.ceil((c.min - m - 0.01) / 12); q <= c.max + 0.01; q += 12) {
            let x = clamp(q, c.min, c.max); if (disc) { x = this.nearest(x, c.notes); if (Math.abs(x - q) > 0.4) continue; }
            if (best === null || Math.abs(x - me) < Math.abs(best - me) - 1e-9) best = x;
          }
        };
        const fits = this.triadsWith(heard, all);
        for (const f of fits) (f.missing.length ? f.missing : TRIADS[f.type].map(m => f.root + m)).forEach(near);
        if (best !== null || c.noTriad === 'hold') return best;
        if (c.noTriad === 'one') { this.triadsWith([heard[0]], all).forEach(f => f.missing.forEach(near)); return best; }
        if (disc) return c.notes[Math.floor(r() * c.notes.length)]; // 'search'
        if (p.wander === null || Math.abs(p.wander - me) < 0.05) p.wander = c.min + r() * (c.max - c.min);
        return p.wander;
      }
      const mid = this.middle(heard);
      if (c.rule === 'center') return mid;
      if (c.rule === 'interval') return mid + c.interval;
      if (c.rule === 'away') {
        const d = me - mid; if (Math.abs(d) >= c.gap) return null;
        if (Math.abs(d) > 1e-6) p.sign = Math.sign(d);
        return me + p.sign * Math.min(24, c.gap - Math.abs(d));
      }
      if (c.rule === 'contrary') return me + p.acc;
      if (c.rule === 'consonant') {
        // Every pitch that is consonant with somebody is a candidate; take the one that best suits all, staying close.
        let best = me, cost = Infinity;
        const off = m => { let s = 0; for (const h of heard) { const x = Math.abs(m - h) % 12; let d = 12 - x; for (const q of CONSONANT) d = Math.min(d, Math.abs(x - q)); s += d; } return s / heard.length; };
        const test = m => { if (m < c.min || m > c.max || Math.abs(m - me) > 7) return; const v = off(m) + 0.04 * Math.abs(m - me); if (v < cost - 1e-9) { cost = v; best = m; } };
        test(me);
        if (this.scene.group.pitchMode === 'discrete') c.notes.forEach(test);
        else for (const h of heard) for (let o = -5; o <= 5; o++) for (const q of CONSONANT) { test(h + o * 12 + q); test(h + o * 12 - q); }
        return best;
      }
      return null;
    }

    // What to do when the target is outside this performer's own range.
    bound(p, c, target) {
      if (p.retreat !== null) { if (Math.abs(p.retreat - p.pitch) < 0.06) p.retreat = null; else return p.retreat; }
      if (target >= c.min && target <= c.max) return target;
      const up = target > c.max, lim = up ? c.max : c.min;
      if (c.edge === 'octave' && c.rule !== 'away') { let m = target; while (m > c.max) m -= 12; while (m < c.min) m += 12; return m <= c.max ? m : lim; }
      const end = this.scene.group.pitchMode === 'discrete' ? (up ? c.notes[c.notes.length - 1] : c.notes[0]) : lim;
      if (Math.abs(p.pitch - end) < 0.02) {
        if (c.edge === 'wrap') { p.pitch = this.fit(up ? c.min : c.max, c); p.acc = 0; p.jumps++; return p.pitch; }
        if (c.edge === 'turn') { p.retreat = this.fit(c.min + this.rand() * (c.max - c.min), c); return p.retreat; }
      }
      return lim;
    }

    step() {
      const g = this.scene.group, P = this.p, r = this.rand, disc = g.pitchMode === 'discrete';
      this.sinceWire += DT;
      if (g.assign === 'shuffle') this.reshuffle(DT);
      else if (this.sinceWire >= g.reassign - 1e-9 || g.assign === 'static') { this.assign(); this.sinceWire = 0; }
      const prev = this.now; this.now = P.map(p => p.pitch); // everyone reacts to the same instant
      const next = P.map((p, i) => {
        const c = this.cfg[i];
        if (c.rule === 'lock') return c.lock;
        if (c.rule === 'contrary' && prev && p.hears.length) {
          let d = 0; for (const j of p.hears) { const x = this.now[j] - (prev[j] ?? this.now[j]); if (Math.abs(x) < 12) d += x; }
          p.acc = clamp(p.acc - d / p.hears.length, -12, 12);
        }
        if (disc) {
          p.phase += c.stepRate * DT;
          const beat = Math.floor(this.t * c.stepRate + 1e-6) > Math.floor((this.t - DT) * c.stepRate + 1e-6);
          const turn = Math.floor(this.t * c.stepRate * g.n + 1e-6), was = Math.floor((this.t - DT) * c.stepRate * g.n + 1e-6);
          let go = beat;
          if (g.timing === 'free') { go = p.phase >= 1; if (go) p.phase = (r() - 0.5) * 0.5; }
          else if (g.timing === 'turns') { go = false; for (let q = was + 1; q <= turn; q++) if (((q % g.n) + g.n) % g.n === i) go = true; }
          if (!go) return p.pitch;
        }
        let t = this.want(p, i, c); if (t === null) return p.pitch;
        if (c.wobble > 0) t += (r() + r() + r() - 1.5) * 1.15 * c.wobble / 100 * (disc ? 1 : 4);
        if (Math.abs(t - p.pitch) <= c.tolerance / 100) return p.pitch;
        const jumped = p.jumps; t = this.bound(p, c, t); if (p.jumps !== jumped) return p.pitch;
        let m;
        if (disc) {
          const N = c.notes, a = N.indexOf(this.nearest(p.pitch, N)), b = N.indexOf(this.nearest(t, N));
          m = N[a + clamp(b - a, -c.maxStep, c.maxStep)]; if (m !== p.pitch) p.steps++;
        } else m = p.pitch + clamp((t - p.pitch) * 0.16, -c.pitchSpeed * DT, c.pitchSpeed * DT); // eases in over the last moment
        p.acc -= m - p.pitch; return m;
      });
      this.move();
      P.forEach((p, i) => { p.pitch = next[i]; });
      this.hist.push(this.now); if (this.hist.length > HIST) this.hist.shift();
      this.t += DT; this.tick++; this.judge();
    }

    move() {
      const g = this.scene.group, P = this.p, at = P.map(p => ({ x: p.x, y: p.y }));
      P.forEach((p, i) => {
        const c = this.cfg[i], s = c.motionSpeed * DT; if (p.held || c.motion === 'still' || !s) return;
        let dx = Math.cos(p.dir) * s, dy = Math.sin(p.dir) * s;
        if (c.motion === 'random') { p.dir += (this.rand() * 2 - 1) * c.turn * Math.sqrt(DT) * 1.7; }
        else if (c.motion === 'orbit') { const x = p.x - 0.5, y = p.y - 0.5, R = Math.max(0.03, Math.hypot(x, y)), a = s / R; dx = x * Math.cos(a) - y * Math.sin(a) - x; dy = x * Math.sin(a) + y * Math.cos(a) - y; }
        else if (c.motion === 'gather' || c.motion === 'scatter') {
          if (!p.hears.length) return; let x = 0, y = 0;
          for (const j of p.hears) { const [u, v] = this.gapXY(at[i], at[j]); x += u; y += v; }
          x /= p.hears.length; y /= p.hears.length; const d = Math.hypot(x, y);
          if (c.motion === 'gather') { const q = d > 0.05 ? s / d : 0; dx = x * q; dy = y * q; }
          else { const q = d > 1e-6 ? -s / d : 0; dx = x * q; dy = y * q; }
        }
        p.x += dx; p.y += dy;
        if (g.walls === 'wrap') { p.x -= Math.floor(p.x); p.y -= Math.floor(p.y); return; }
        const lo = 0.03, hi = 0.97;
        if (p.x < lo || p.x > hi) { p.dir = Math.PI - p.dir; p.x = clamp(p.x, lo, hi); }
        if (p.y < lo || p.y > hi) { p.dir = -p.dir; p.y = clamp(p.y, lo, hi); }
      });
    }

    // Settled means nobody has moved more than a tenth of a semitone for a good while.
    judge() {
      const P = this.p;
      if (!this.still || this.still.at.length !== P.length || P.some((p, i) => Math.abs(p.pitch - this.still.at[i]) > 0.1)) {
        this.still = { t: this.t, at: P.map(p => p.pitch) }; this.settledAt = null;
      } else {
        let slow = Infinity; if (this.scene.group.pitchMode === 'discrete') for (const c of this.cfg) slow = Math.min(slow, c.stepRate);
        if (this.t - this.still.t > Math.max(4, slow === Infinity ? 0 : 3 / Math.max(slow, 0.02))) this.settledAt = this.still.t;
      }
    }
    stats() {
      const v = this.p.map(p => p.pitch).sort((a, b) => a - b), mean = v.reduce((a, b) => a + b, 0) / v.length;
      let notes = v.length ? 1 : 0, a = v[0]; for (const x of v) if (x - a > 0.3) { notes++; a = x; }
      return { spread: Math.sqrt(v.reduce((s, x) => s + (x - mean) ** 2, 0) / v.length), width: v[v.length - 1] - v[0], notes, settledAt: this.settledAt };
    }
  }

  const VOICES = { bass: [82, 330], tenor: [131, 523], alto: [175, 698], soprano: [262, 1047], any: [55, 1760] };
  const satb = n => { const o = {}; ['bass', 'tenor', 'alto', 'soprano'].forEach((v, q) => { for (let i = 0; i < n; i++) if (Math.floor(i * 4 / n) === q) o[i] = { lo: VOICES[v][0], hi: VOICES[v][1] }; }); return o; };
  const merge = (n, base, f) => { for (let i = 0; i < n; i++) base[i] = { ...(base[i] || {}), ...f(i) }; return base; };

  const PRESETS = [
    { id: 'telephone', name: 'Telephone circle', note: 'Everyone sits still and matches the one person to their right.',
      scene: makeScene({ n: 8, assign: 'static', pattern: 'right', layout: 'circle' }, { k: 1, motion: 'still', pitchSpeed: 1.5 }) },
    { id: 'neighbours', name: 'Nearest neighbours', note: 'Dots wander the room and move to the middle of the two closest.',
      scene: makeScene({ n: 8, assign: 'space', layout: 'random', seed: 4 }, { k: 2, motionSpeed: 0.1, pitchSpeed: 1.2 }) },
    { id: 'magnets', name: 'Pitch magnets', note: 'Each one hears the two closest pitches. They pull into clusters that lock and never meet.',
      scene: makeScene({ n: 8, assign: 'pitch', layout: 'random', seed: 7 }, { k: 2, pitchSpeed: 0.8, motionSpeed: 0.05 }) },
    { id: 'opposites', name: 'Closest pitch, opposite way', note: 'Each one flees the nearest pitch and turns back at the edge of its range.',
      scene: makeScene({ n: 8, assign: 'pitch', layout: 'random', seed: 3 }, { k: 1, rule: 'away', edge: 'turn', pitchSpeed: 2.5, lo: 130, hi: 780 }) },
    { id: 'both', name: 'Near in space and pitch', note: 'Hearing weighs distance in the room and in pitch together, so two groups form, and drifting dots slowly win one over to the other.',
      scene: makeScene({ n: 8, assign: 'blend', blend: 0.3, layout: 'random', seed: 8 }, { k: 2, motionSpeed: 0.16, pitchSpeed: 1.5 }) },
    { id: 'choir', name: 'Slow choir', note: 'Four voice ranges step through D dorian, looking for notes that agree with their neighbours.',
      scene: makeScene({ n: 8, assign: 'space', layout: 'random', seed: 5, pitchMode: 'discrete', scale: 'dorian', keyNote: 2, timing: 'free' },
        { k: 3, rule: 'consonant', stepRate: 0.5, maxStep: 2, motionSpeed: 0.12, wave: 'choir', wobble: 0, edge: 'octave' },
        merge(8, satb(8), i => i === 0 || i === 6 ? { rule: 'wander', stepRate: 0.3 } : {})) },
    { id: 'headphones', name: 'Triad headphones', note: 'A choir where everyone holds one note and hears two random people, who change about every five seconds. Each singer jumps to whatever note completes a major or minor triad.',
      scene: makeScene({ n: 8, assign: 'shuffle', shuffle: 'own', layout: 'circle', seed: 12, pitchMode: 'discrete', scale: 'chromatic', timing: 'free' },
        { k: 2, rule: 'triad', stepRate: 1, maxStep: 60, motion: 'still', wave: 'choir' }, satb(8)) },
    { id: 'free', name: 'Free choir', note: 'Everyone holds one note and hears two random people. The headphones change every five seconds, at a different moment for each singer. When something they hear changes, a singer may pick any note they like.',
      scene: makeScene({ n: 8, assign: 'shuffle', shuffle: 'phase', layout: 'circle', seed: 21, pitchMode: 'discrete', scale: 'chromatic', timing: 'free' },
        { k: 2, swapEvery: 5, rule: 'choose', taste: 0, restless: 0.4, stepRate: 1, maxStep: 60, motion: 'still', wave: 'choir' }, satb(8)) },
    { id: 'characters', name: 'Choir of characters', note: 'The free choir with personalities. Some singers like to blend, some like to clash, and each one’s headphones change at their own pace.',
      scene: makeScene({ n: 8, assign: 'shuffle', shuffle: 'phase', layout: 'circle', seed: 8, pitchMode: 'discrete', scale: 'chromatic', timing: 'free' },
        { k: 2, rule: 'choose', restless: 0.4, stepRate: 1, maxStep: 60, motion: 'still', wave: 'choir' },
        merge(8, satb(8), i => ({ swapEvery: [7, 5, 4, 9, 6, 3.5, 8, 5.5][i], taste: [-0.9, -0.4, 0.8, -0.7, 0, 0.5, -0.8, 0.9][i] }))) },
    { id: 'chord', name: 'Held bass chord', note: 'Performers 1 and 2 lock on A2 and E3. The other six improvise around them.',
      scene: makeScene({ n: 8, assign: 'space', layout: 'random', seed: 5, pitchMode: 'discrete', scale: 'minorPentatonic', keyNote: 9, timing: 'free' },
        { k: 3, rule: 'consonant', stepRate: 0.9, maxStep: 2, motionSpeed: 0.12, lo: 220, hi: 880, edge: 'octave' },
        { 0: { rule: 'lock', lockHz: 110, wave: 'choir', motion: 'still' }, 1: { rule: 'lock', lockHz: 164.81, wave: 'choir', motion: 'still' },
          2: { rule: 'wander', stepRate: 0.6 }, 3: { rule: 'wander', stepRate: 0.4, lo: 440, hi: 1175 } }) },
    { id: 'canon', name: 'Follow the leader', note: 'Performer 1 wanders. Each of the others copies the one before, a beat late.',
      scene: makeScene({ n: 8, assign: 'static', pattern: 'chain', layout: 'line', pitchMode: 'discrete', scale: 'minorPentatonic', keyNote: 9, timing: 'together', seed: 2 },
        { k: 1, rule: 'follow', delay: 0.5, stepRate: 2, maxStep: 3, motion: 'still', wave: 'triangle', lo: 165, hi: 880 }, { 0: { rule: 'wander', stepRate: 1 } }) },
    { id: 'runaway', name: 'Endless climb', note: 'Everyone wants to be a fifth above the person to their right. At the top they start again.',
      scene: makeScene({ n: 8, assign: 'static', pattern: 'right', layout: 'circle' }, { k: 1, rule: 'interval', interval: 7, edge: 'wrap', motion: 'still', pitchSpeed: 3, lo: 110, hi: 880 }) },
    { id: 'split', name: 'Peacemakers and rebels', note: 'Odd performers move to center, even ones move away.',
      scene: makeScene({ n: 8, assign: 'space', layout: 'random', seed: 9 }, { k: 2, edge: 'turn', pitchSpeed: 2, motionSpeed: 0.1 },
        merge(8, {}, i => i % 2 ? { rule: 'away', wave: 'triangle' } : {})) },
    { id: 'late', name: 'Late reactions', note: 'The telephone circle again, but everyone hears two seconds in the past and moves fast.',
      scene: makeScene({ n: 8, assign: 'static', pattern: 'right', layout: 'circle' }, { k: 1, delay: 2, motion: 'still', pitchSpeed: 6 }) }
  ];

  const api = { Sim, makeScene, PRESETS, SCALES, VOICES, GROUP, EACH, DT, toMidi, toHz, notesBetween, readMicro, satb, TRIADS, roughness };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Performers = api;
})(typeof self !== 'undefined' ? self : this);
