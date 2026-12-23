// Equation reader, complex arithmetic and surface builder for the 4D grapher.
// Works on batches of points so that the slider stays smooth on a phone.
const Math4 = (() => {
  const CH = 4096;

  // ---------- complex functions of one value: return [re, im] ----------
  const cexp = (a, b) => { const e = Math.exp(a); return [e * Math.cos(b), e * Math.sin(b)]; };
  const cln = (a, b) => [Math.log(Math.hypot(a, b)), Math.atan2(b, a)];
  const csqrt = (a, b) => {
    const h = Math.hypot(a, b), p = Math.sqrt(Math.max(0, (h + a) / 2)), q = Math.sqrt(Math.max(0, (h - a) / 2));
    return [p, b < 0 ? -q : q];
  };
  const cmul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
  const cdiv = (a, b) => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
  const csin = (a, b) => [Math.sin(a) * Math.cosh(b), Math.cos(a) * Math.sinh(b)];
  const ccos = (a, b) => [Math.cos(a) * Math.cosh(b), -Math.sin(a) * Math.sinh(b)];
  const csinh = (a, b) => [Math.sinh(a) * Math.cos(b), Math.cosh(a) * Math.sin(b)];
  const ccosh = (a, b) => [Math.cosh(a) * Math.cos(b), Math.sinh(a) * Math.sin(b)];
  const casin = (a, b) => {
    const s = csqrt(1 - a * a + b * b, -2 * a * b), l = cln(s[0] - b, s[1] + a);
    return [l[1], -l[0]];
  };
  const catan = (a, b) => {
    const p = cln(1 + b, -a), q = cln(1 - b, a);
    return [-(p[1] - q[1]) / 2, (p[0] - q[0]) / 2];
  };
  const all = () => true;
  // name: [real version, where the real version is valid, complex version]
  const FN = {
    sin: [Math.sin, all, csin], cos: [Math.cos, all, ccos],
    tan: [Math.tan, all, (a, b) => cdiv(csin(a, b), ccos(a, b))],
    sinh: [Math.sinh, all, csinh], cosh: [Math.cosh, all, ccosh],
    tanh: [Math.tanh, all, (a, b) => cdiv(csinh(a, b), ccosh(a, b))],
    asin: [Math.asin, a => Math.abs(a) <= 1, casin],
    acos: [Math.acos, a => Math.abs(a) <= 1, (a, b) => { const s = casin(a, b); return [Math.PI / 2 - s[0], -s[1]]; }],
    atan: [Math.atan, all, catan],
    exp: [Math.exp, all, cexp], ln: [Math.log, a => a >= 0, cln],
    log: [Math.log10, a => a >= 0, (a, b) => cln(a, b).map(v => v / Math.LN10)],
    sqrt: [Math.sqrt, a => a >= 0, csqrt],
    abs: [Math.abs, all, (a, b) => [Math.hypot(a, b), 0]],
    re: [a => a, all, a => [a, 0]], im: [() => 0, all, (a, b) => [b, 0]],
    conj: [a => a, all, (a, b) => [a, -b]], arg: [a => (a < 0 ? Math.PI : 0), all, (a, b) => [Math.atan2(b, a), 0]]
  };
  const NAMES = Object.keys(FN).sort((a, b) => b.length - a.length);

  // ---------- expression nodes ----------
  // ev(env, n) returns {r, m}: real and imaginary parts of n points. m is null when all are real.
  const buf = () => new Float64Array(CH);
  function constant(re, im = 0) {
    const o = { r: buf().fill(re), m: im ? buf().fill(im) : null };
    return { k: [re, im], vars: new Set(), ev: () => o };
  }
  const variable = v => ({ vars: new Set([v]), ev: env => env[v] });
  function node(kids, ev) {
    const vars = new Set(kids.flatMap(k => [...k.vars])), out = { vars, ev };
    if (kids.every(k => k.k)) { const o = ev({}, 1); return constant(o.r[0], o.m ? o.m[0] : 0); }
    return out;
  }
  function add(a, b, s) {
    const R = buf(), M = buf();
    return node([a, b], (env, n) => {
      const p = a.ev(env, n), q = b.ev(env, n);
      for (let j = 0; j < n; j++) R[j] = p.r[j] + s * q.r[j];
      if (!p.m && !q.m) return { r: R, m: null };
      for (let j = 0; j < n; j++) M[j] = (p.m ? p.m[j] : 0) + s * (q.m ? q.m[j] : 0);
      return { r: R, m: M };
    });
  }
  function mulInto(p, q, R, M, n) {
    const a = p.r, b = p.m, c = q.r, d = q.m;
    if (!b && !d) { for (let j = 0; j < n; j++) R[j] = a[j] * c[j]; return { r: R, m: null }; }
    for (let j = 0; j < n; j++) {
      const w = a[j], x = b ? b[j] : 0, y = c[j], z = d ? d[j] : 0;
      R[j] = w * y - x * z; M[j] = w * z + x * y;
    }
    return { r: R, m: M };
  }
  function divInto(p, q, R, M, n) {
    const a = p.r, b = p.m, c = q.r, d = q.m;
    if (!b && !d) { for (let j = 0; j < n; j++) R[j] = a[j] / c[j]; return { r: R, m: null }; }
    for (let j = 0; j < n; j++) {
      const w = a[j], x = b ? b[j] : 0, y = c[j], z = d ? d[j] : 0, h = y * y + z * z;
      R[j] = (w * y + x * z) / h; M[j] = (x * y - w * z) / h;
    }
    return { r: R, m: M };
  }
  function mul(a, b) { const R = buf(), M = buf(); return node([a, b], (env, n) => mulInto(a.ev(env, n), b.ev(env, n), R, M, n)); }
  function div(a, b) { const R = buf(), M = buf(); return node([a, b], (env, n) => divInto(a.ev(env, n), b.ev(env, n), R, M, n)); }
  function pow(a, b) {
    const R = buf(), M = buf(), e = b.k && !b.k[1] ? b.k[0] : NaN;
    if (Number.isInteger(e) && Math.abs(e) <= 40) {
      const one = constant(1).ev();
      return node([a, b], (env, n) => {
        const p = a.ev(env, n);
        let o = one;
        for (let t = 0; t < Math.abs(e); t++) o = mulInto(o, p, R, M, n);
        return e < 0 ? divInto(one, o, R, M, n) : o;
      });
    }
    return node([a, b], (env, n) => {
      const p = a.ev(env, n), q = b.ev(env, n);
      let real = !p.m && !q.m;
      for (let j = 0; real && j < n; j++) if (p.r[j] < 0) real = false;
      if (real) { for (let j = 0; j < n; j++) R[j] = Math.pow(p.r[j], q.r[j]); return { r: R, m: null }; }
      for (let j = 0; j < n; j++) {
        const x = p.r[j], y = p.m ? p.m[j] : 0, u = q.r[j], v = q.m ? q.m[j] : 0;
        if (x === 0 && y === 0) { R[j] = u > 0 ? 0 : NaN; M[j] = 0; continue; }
        const l = cmul(cln(x, y), [u, v]), z = cexp(l[0], l[1]);
        R[j] = z[0]; M[j] = z[1];
      }
      return { r: R, m: M };
    });
  }
  function call(name, a) {
    const [fr, ok, fc] = FN[name], R = buf(), M = buf();
    return node([a], (env, n) => {
      const p = a.ev(env, n);
      let real = !p.m;
      for (let j = 0; real && j < n; j++) if (!ok(p.r[j])) real = false;
      if (real) { for (let j = 0; j < n; j++) R[j] = fr(p.r[j]); return { r: R, m: null }; }
      for (let j = 0; j < n; j++) { const z = fc(p.r[j], p.m ? p.m[j] : 0); R[j] = z[0]; M[j] = z[1]; }
      return { r: R, m: M };
    });
  }

  // ---------- reading what was typed ----------
  function tokens(s) {
    s = s.toLowerCase().replace(/[−–—]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^')
      .replace(/π/g, 'pi').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3').replace(/[[{]/g, '(').replace(/[\]}]/g, ')');
    const out = [];
    for (let i = 0; i < s.length;) {
      const rest = s.slice(i), c = s[i];
      let m;
      if (/\s/.test(c)) { i++; continue; }
      if ((m = /^(\d+\.?\d*|\.\d+)/.exec(rest))) { out.push({ t: 'num', v: +m[0] }); i += m[0].length; continue; }
      if ('+-*/^()|='.includes(c)) { out.push({ t: c }); i++; continue; }
      const f = NAMES.find(n => rest.startsWith(n));
      if (f) { out.push({ t: 'fn', v: f }); i += f.length; continue; }
      if (rest.startsWith('pi')) { out.push({ t: 'num', v: Math.PI, name: 1 }); i += 2; continue; }
      if (c === 'e') { out.push({ t: 'num', v: Math.E, name: 1 }); i++; continue; }
      if (c === 'i') { out.push({ t: 'i' }); i++; continue; }
      if ('xyz'.includes(c)) { out.push({ t: 'var', v: c }); i++; continue; }
      throw new Error(`“${c}” isn’t something I can graph. Use x, y, z, i, numbers and functions like sin( ).`);
    }
    return out;
  }
  function parse(ts) {
    let p = 0;
    const at = t => ts[p] && ts[p].t === t, take = t => at(t) && ts[p++];
    const starts = () => ts[p] && (['var', 'i', 'fn', '('].includes(ts[p].t) || (ts[p].t === 'num' && ts[p].name));
    function expr() {
      let a = term();
      for (;;) { if (take('+')) a = add(a, term(), 1); else if (take('-')) a = add(a, term(), -1); else return a; }
    }
    function term() {
      let a = unary();
      for (;;) {
        if (take('*')) a = mul(a, unary());
        else if (take('/')) a = div(a, unary());
        else if (starts()) a = mul(a, power());
        else if (at('num')) throw new Error('A number follows straight after something else. Write 2x or x^2, not x2.');
        else return a;
      }
    }
    function unary() { if (take('-')) return mul(constant(-1), unary()); if (take('+')) return unary(); return power(); }
    function power() { const a = atom(); return take('^') ? pow(a, unary()) : a; }
    function atom() {
      const k = ts[p];
      if (!k) throw new Error('The equation looks unfinished.');
      p++;
      if (k.t === 'num') return constant(k.v);
      if (k.t === 'i') return constant(0, 1);
      if (k.t === 'var') return variable(k.v);
      if (k.t === '(') { const a = expr(); if (!take(')')) throw new Error('There’s a closing bracket missing.'); return a; }
      if (k.t === '|') { const a = expr(); if (!take('|')) throw new Error('There’s a closing | missing.'); return call('abs', a); }
      if (k.t === 'fn') {
        const e = take('^') ? unary() : null;
        let a;
        if (at('(')) a = atom();
        else { a = unary(); while (starts() && !at('fn') && !at('(')) a = mul(a, power()); }
        a = call(k.v, a);
        return e ? pow(a, e) : a;
      }
      throw new Error(k.t === ')' ? 'There’s a closing bracket without an opening one.' : `“${k.t}” is in an unexpected place.`);
    }
    const a = expr();
    if (p < ts.length) throw new Error(ts[p].t === ')' ? 'There’s a closing bracket without an opening one.' : 'I can’t read the end of that equation.');
    return a;
  }
  function compile(text) {
    const ts = tokens(text), eq = ts.reduce((l, t, j) => (t.t === '=' ? [...l, j] : l), []);
    if (!ts.length) throw new Error('Type an equation, such as y = x^2.');
    if (eq.length > 1) throw new Error('Use only one = sign.');
    let left = null, L, Rr;
    if (eq.length) {
      const a = ts.slice(0, eq[0]), b = ts.slice(eq[0] + 1);
      if (!a.length || !b.length) throw new Error('Something is missing beside the = sign.');
      L = parse(a); Rr = parse(b);
      if (a.length === 1 && a[0].t === 'var' && !Rr.vars.has(a[0].v)) left = a[0].v;
    } else {
      Rr = parse(ts);
      left = ['y', 'z'].find(v => !Rr.vars.has(v)) || null;
      L = left ? variable(left) : constant(0);
    }
    const F = add(L, Rr, -1);
    if (!F.vars.size) throw new Error('The equation needs at least one of x, y or z.');
    return { F, vars: F.vars, left, added: eq.length ? '' : (left || '0') + ' = ' };
  }

  // ---------- sampling ----------
  // axes: letters for [right, depth, up]; flip: depth axis points at the viewer.
  function field(eq, { axes, flip, hidden, slice, owner, part }) {
    const env = {}, B = { x: buf(), y: buf(), z: buf(), i: buf() };
    B[hidden].fill(slice);
    for (const v of 'xyz') env[v] = { r: B[v], m: v === owner && (hidden !== 'i' || slice !== 0) ? B.i : null };
    return (P, n, f, g) => {
      for (let s = 0; s < n; s += CH) {
        const c = Math.min(CH, n - s);
        for (let a = 0; a < 3; a++) {
          const t = B[axes[a]], sg = a === 1 && flip ? -1 : 1;
          for (let j = 0; j < c; j++) t[j] = sg * P[3 * (s + j) + a];
        }
        const o = eq.F.ev(env, c), A = part === 'im' ? o.m : o.r, G = part === 'im' ? o.r : o.m;
        if (A) for (let j = 0; j < c; j++) f[s + j] = A[j]; else f.fill(0, s, s + c);
        if (g) { if (G) for (let j = 0; j < c; j++) g[s + j] = Math.abs(G[j]) < 1e-10 ? 0 : G[j]; else g.fill(0, s, s + c); }
      }
    };
  }

  // Six tetrahedra per cube, all along the main diagonal. Every edge then runs from a
  // grid point to a "greater" neighbour, so 7 edge slots per grid point are enough.
  const TETS = [[1, 3], [1, 5], [2, 3], [2, 6], [4, 5], [4, 6]].map(([a, b]) => [0, a, b, 7]);
  function surface(eq, opt) {
    const { R, N } = opt, S = N + 1, n3 = S * S * S, at = field(eq, opt);
    const P = new Float32Array(3 * n3), f = new Float64Array(n3);
    const co = k => (2 * k === N ? 0 : -R + 2 * R * k / N);
    for (let k = 0, q = 0; k < S; k++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { P[q++] = co(i); P[q++] = co(j); P[q++] = co(k); }
    at(P, n3, f, null);
    let flat = true;
    for (let j = 0; flat && j < n3; j++) if (Math.abs(f[j]) > 1e-12) flat = false;
    if (flat) return { flat, count: 0, verts: 0 };

    const off = m => (m & 1) + (m >> 1 & 1) * S + (m >> 2 & 1) * S * S, OFF = [0, 1, 2, 3, 4, 5, 6, 7].map(off);
    const slot = new Int32Array(7 * n3).fill(-1), ea = [], eb = [], tri = [];
    const vert = (base, a, b) => {
      const s = 7 * (base + OFF[a]) + (b - a) - 1;
      if (slot[s] < 0) { slot[s] = ea.length; ea.push(base + OFF[a]); eb.push(base + OFF[b]); }
      return slot[s];
    };
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const base = i + S * (j + S * k);
      let code = 0, bad = false;
      for (let m = 0; m < 8; m++) { const v = f[base + OFF[m]]; if (v !== v) { bad = true; break; } if (v > 0) code |= 1 << m; }
      if (bad || code === 0 || code === 255) continue;
      for (const T of TETS) {
        const pos = T.filter(c => code >> c & 1), neg = T.filter(c => !(code >> c & 1));
        const E = (a, b) => (a < b ? vert(base, a, b) : vert(base, b, a));
        if (pos.length === 1 || neg.length === 1) {
          const [o, r] = pos.length === 1 ? [pos[0], neg] : [neg[0], pos];
          tri.push(E(o, r[0]), E(o, r[1]), E(o, r[2]));
        } else if (pos.length === 2) {
          const a = E(pos[0], neg[0]), b = E(pos[0], neg[1]), c = E(pos[1], neg[1]), d = E(pos[1], neg[0]);
          tri.push(a, b, c, a, c, d);
        }
      }
    }

    // Close in on the exact crossing along each edge, and spot jumps such as 1/x at 0.
    const V = ea.length, lo = new Float32Array(3 * V), hi = new Float32Array(3 * V), mid = new Float32Array(3 * V), fm = new Float64Array(V);
    for (let v = 0; v < V; v++) {
      const p = f[ea[v]] > 0 ? ea[v] : eb[v], q = f[ea[v]] > 0 ? eb[v] : ea[v];
      for (let a = 0; a < 3; a++) { hi[3 * v + a] = P[3 * p + a]; lo[3 * v + a] = P[3 * q + a]; }
    }
    for (let t = 0; t <= 12; t++) {
      for (let j = 0; j < 3 * V; j++) mid[j] = (lo[j] + hi[j]) / 2;
      at(mid, V, fm, null);
      if (t < 12) for (let v = 0; v < V; v++) { const d = fm[v] > 0 ? hi : lo; for (let a = 3 * v; a < 3 * v + 3; a++) d[a] = mid[a]; }
    }
    const ok = new Uint8Array(V), fin = x => (Number.isFinite(x) ? Math.abs(x) : 0);
    for (let v = 0; v < V; v++) ok[v] = Math.abs(fm[v]) <= .2 * Math.max(fin(f[ea[v]]), fin(f[eb[v]])) + 1e-9 ? 1 : 0;

    const g = new Float64Array(V), nor = new Float32Array(3 * V), h = R * 1e-3, f1 = new Float64Array(V), f2 = new Float64Array(V);
    at(mid, V, fm, g);
    for (let a = 0; a < 3; a++) {
      const up = mid.slice(), dn = mid.slice();
      for (let v = 0; v < V; v++) { up[3 * v + a] += h; dn[3 * v + a] -= h; }
      at(up, V, f1, null); at(dn, V, f2, null);
      for (let v = 0; v < V; v++) nor[3 * v + a] = f1[v] - f2[v];
    }
    let exact = 0;
    const data = new Float32Array(7 * V);
    for (let v = 0; v < V; v++) {
      let [a, b, c] = [nor[3 * v], nor[3 * v + 1], nor[3 * v + 2]], l = Math.hypot(a, b, c);
      if (!(l > 0) || !Number.isFinite(l)) { a = b = 0; c = l = 1; }
      data.set([mid[3 * v] / R, mid[3 * v + 1] / R, mid[3 * v + 2] / R, a / l, b / l, c / l, g[v]], 7 * v);
      if (g[v] === 0) exact++;
    }
    const idx = [];
    for (let t = 0; t < tri.length; t += 3) if (ok[tri[t]] && ok[tri[t + 1]] && ok[tri[t + 2]]) idx.push(tri[t], tri[t + 1], tri[t + 2]);
    return { data, idx: new Uint32Array(idx), count: idx.length, verts: V, exact };
  }

  function value(text, x, y, z) {
    const e = compile(text), env = {};
    for (const [k, v] of Object.entries({ x, y, z })) env[k] = { r: buf().fill(v[0]), m: v[1] ? buf().fill(v[1]) : null };
    const o = e.F.ev(env, 1);
    return [o.r[0], o.m ? o.m[0] : 0];
  }
  return { compile, surface, value };
})();
