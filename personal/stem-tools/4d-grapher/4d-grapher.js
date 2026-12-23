{
const $ = id => document.getElementById(id);
const RANGES = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 50, 100];
const HOME = { yaw: -35, pitch: 22 };
// name, equation, hidden axis, range, and anything that differs from the defaults
const PRESETS = [
  ['Parabola as a saddle: y = x²', 'y = x^2', 'z', 4],
  ['Parabola that never reaches 0: y = x² + 1', 'y = x^2 + 1', 'z', 4],
  ['Parabola with an imaginary term: y = x² + 2ix', 'y = x^2 + 2ix', 'z', 4],
  ['Parabola as a cylinder: y = x²', 'y = x^2', 'i', 4],
  ['Circle that becomes a hyperbola: x² + y² = 1', 'x^2 + y^2 = 1', 'z', 3],
  ['Sphere, sliced along i: x² + y² + z² = 4', 'x^2 + y^2 + z^2 = 4', 'i', 5],
  ['Bowl: z = x² + y²', 'z = x^2 + y^2', 'i', 4],
  ['Cubic: y = x³ − 1', 'y = x^3 - 1', 'z', 3],
  ['Exponential: y = e^x', 'y = e^x', 'z', 5, { yaw: -60 }],
  ['Sine: y = sin(x)', 'y = sin(x)', 'z', 5]
];
const S = { eq: '', hidden: 'z', slice: 0, R: 4, yaw: HOME.yaw, pitch: HOME.pitch, mag: 1, only: false, owner: 'x', part: 're' };
let home = { R: 4, ...HOME }, eq = null, mesh = null, axes = ['x', 'i', 'y'], flip = false;

// ---------- drawing ----------
const gl = $('gl').getContext('webgl2', { antialias: true, alpha: false }), lab = $('lab'), cx = lab.getContext('2d');
const PROJ = `uniform vec4 rot;uniform vec2 k;
vec3 turn(vec3 p){float d=p.y*rot.x-p.x*rot.y;return vec3(p.x*rot.x+p.y*rot.y,p.z*rot.z+d*rot.w,d*rot.z-p.z*rot.w);}
vec4 place(vec3 p){vec3 q=turn(p);return vec4(q.xy*k,q.z*.3,1.+.2*q.z);}`;
const SHADERS = {
  surf: [`in vec3 p;in vec3 n;in float g;out vec3 vp;out vec3 vn;out float vg;${PROJ}
void main(){vp=p;vn=turn(n);vg=g;gl_Position=place(p);}`,
  `in vec3 vp;in vec3 vn;in float vg;uniform float width,cells;uniform bool only;out vec4 c;
void main(){
  float s=length(vec2(dFdx(vg),dFdy(vg)));
  float e=abs(vg)<1e-7?1.:1.-smoothstep(width-.7,width+.7,abs(vg)/max(s,1e-20));
  if(only&&e<.5)discard;
  vec3 q=vp*cells,w=fwidth(q),a=abs(fract(q-.5)-.5)/max(w,1e-6);
  a=mix(a,vec3(9.),vec3(lessThan(w,vec3(1e-3))));
  float line=1.-smoothstep(.3,1.3,min(a.x,min(a.y,a.z)));
  float l=.42+.58*abs(dot(normalize(vn),normalize(vec3(-.35,.6,-.72))));
  vec3 soft=mix(vec3(.55,.65,.80),vec3(.30,.39,.56),line*.75),hot=mix(vec3(.96,.71,.49),vec3(.72,.48,.30),line*.6);
  c=vec4(mix(soft*l,hot*mix(l,1.,.35),e),1.);
}`],
  line: [`in vec3 a;in vec3 b;in vec2 s;in vec4 col;uniform vec2 px;out vec4 vc;${PROJ}
void main(){vec4 A=place(a),B=place(b);vec2 d=normalize((B.xy/B.w-A.xy/A.w)*px+1e-6);vec4 q=s.x<.5?A:B;
q.xy+=vec2(-d.y,d.x)*s.y/px*q.w;gl_Position=q;vc=col;}`,
  `in vec4 vc;uniform float fade;out vec4 c;void main(){c=vec4(vc.rgb,vc.a*fade);}`]
};
let prog = {}, surfVao, surfBuf, surfIdx, lineVao, lineCount = 0, W = 0, H = 0, dpr = 1;
function build() {
  for (const [name, [v, f]] of Object.entries(SHADERS)) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    prog[name] = { p, u: n => gl.getUniformLocation(p, n), a: n => gl.getAttribLocation(p, n) };
  }
  surfVao = gl.createVertexArray(); surfBuf = gl.createBuffer(); surfIdx = gl.createBuffer();
  gl.bindVertexArray(surfVao); gl.bindBuffer(gl.ARRAY_BUFFER, surfBuf); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, surfIdx);
  for (const [n, size, at] of [['p', 3, 0], ['n', 3, 12], ['g', 1, 24]]) { const l = prog.surf.a(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 28, at); }
  // The box edges and the three axes, as thin flat strips.
  const L = [], seg = (a, b, w, col) => { for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) L.push(...a, ...b, e, s * w, ...col); };
  const box = [.34, .43, .62, .55], ax = [.93, .95, .95, 1];
  for (const s of [-1, 1]) for (const t of [-1, 1]) { seg([-1, s, t], [1, s, t], .5, box); seg([s, -1, t], [s, 1, t], .5, box); seg([s, t, -1], [s, t, 1], .5, box); }
  seg([-1, 0, 0], [1, 0, 0], 1, ax); seg([0, -1, 0], [0, 1, 0], 1, ax); seg([0, 0, -1], [0, 0, 1], 1, ax);
  lineCount = L.length / 12; lineVao = gl.createVertexArray(); gl.bindVertexArray(lineVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(L), gl.STATIC_DRAW);
  for (const [n, size, at] of [['a', 3, 0], ['b', 3, 12], ['s', 2, 24], ['col', 4, 32]]) { const l = prog.line.a(n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 48, at); }
  gl.enable(gl.DEPTH_TEST); gl.clearColor(5 / 255, 18 / 255, 48 / 255, 1); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
}
function upload() {
  if (!gl || !mesh || !mesh.count) return;
  gl.bindVertexArray(surfVao); gl.bindBuffer(gl.ARRAY_BUFFER, surfBuf);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.data, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.DYNAMIC_DRAW);
}
const rad = d => d * Math.PI / 180;
const scale = () => Math.min(W / 3.15, H / 3.5) * S.mag;
function draw() {
  if (!gl || !W) return;
  const y = rad(S.yaw), t = rad(S.pitch), rot = [Math.cos(y), Math.sin(y), Math.cos(t), Math.sin(t)], k = scale();
  gl.viewport(0, 0, W * dpr, H * dpr); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const use = p => { gl.useProgram(p.p); gl.uniform4fv(p.u('rot'), rot); gl.uniform2f(p.u('k'), 2 * k / W, 2 * k / H); };
  if (mesh && mesh.count) {
    use(prog.surf); gl.uniform1f(prog.surf.u('width'), 1.9 * dpr); gl.uniform1i(prog.surf.u('only'), S.only ? 1 : 0);
    gl.uniform1f(prog.surf.u('cells'), S.R <= 10 ? S.R : 10);
    gl.bindVertexArray(surfVao); gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }
  use(prog.line); gl.uniform2f(prog.line.u('px'), W / 2, H / 2); gl.bindVertexArray(lineVao); gl.enable(gl.BLEND); gl.depthMask(false);
  gl.uniform1f(prog.line.u('fade'), 1); gl.depthFunc(gl.LEQUAL); gl.drawArrays(gl.TRIANGLES, 0, lineCount);
  gl.uniform1f(prog.line.u('fade'), .22); gl.depthFunc(gl.GREATER); gl.drawArrays(gl.TRIANGLES, 0, lineCount);
  gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);

  const pt = (a, b, c) => { const d = b * rot[0] - a * rot[1], z = d * rot[2] - c * rot[3], q = k / (1 + .2 * z); return [W / 2 + (a * rot[0] + b * rot[1]) * q, H / 2 - (c * rot[2] + d * rot[3]) * q]; };
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineJoin = 'round';
  const O = pt(0, 0, 0), used = [];
  const text = (s, x, y, col, font) => {
    cx.font = font + ' system-ui,-apple-system,"Segoe UI",Arial,sans-serif'; const w = cx.measureText(s).width / 2;
    x = Math.max(w + 6, Math.min(W - w - 6, x)); y = Math.max(12, Math.min(H - 12, y));
    if (used.some(u => Math.abs(u[0] - x) < u[2] + w + 4 && Math.abs(u[1] - y) < 18)) return;
    used.push([x, y, w]); cx.lineWidth = 4; cx.strokeStyle = '#051230'; cx.strokeText(s, x, y); cx.fillStyle = col; cx.fillText(s, x, y);
  };
  for (const pass of [0, 1]) for (let a = 0; a < 3; a++) {
    const v = [0, 0, 0], sg = a === 1 && flip ? -1 : 1; v[a] = pass ? -sg : sg;
    const e = pt(...v), dx = e[0] - O[0], dy = e[1] - O[1], l = Math.hypot(dx, dy);
    if (l < 24) continue;
    if (pass) text('−' + S.R, e[0] + dx / l * 16, e[1] + dy / l * 14, '#b6bfc1', '13px');
    else text(axes[a] + ' = ' + S.R, e[0] + dx / l * 24, e[1] + dy / l * 14, '#eef1f3', '600 15px');
  }
}

// ---------- state to page ----------
const num = n => String(+n.toFixed(2)).replace('-', '−');
function pickAxes() {
  const shown = ['x', 'y', 'z', 'i'].filter(a => a !== S.hidden);
  const up = eq && shown.includes(eq.left) ? eq.left : shown.includes('z') ? 'z' : 'y', rest = shown.filter(a => a !== up);
  axes = [rest[0], rest[1], up];
  flip = up === 'y' && rest[1] === 'z'; // keeps x, y, z right-handed
}
let last = 0;
function compute(fine) {
  if (!eq) return;
  pickAxes();
  const quick = last > 28 ? 22 : 30, t = performance.now();
  mesh = Math4.surface(eq, { axes, flip, hidden: S.hidden, slice: S.slice, owner: S.owner, part: S.part, R: S.R, N: fine ? 60 : quick });
  if (!fine) last = performance.now() - t;
  upload();
}
function say() {
  if (!gl) return $('say').textContent = 'This browser can’t draw 3D graphics (WebGL 2), so the graph can’t be shown.';
  if (!mesh) return;
  const out = [], name = S.part === 're' ? 'real' : 'imaginary', other = S.part === 're' ? 'imaginary' : 'real';
  if (mesh.flat) out.push(`The ${name} part is zero everywhere here, so there’s no surface to draw. Set “Surface shows” to the ${other} part.`);
  else if (!mesh.count) out.push('Nothing falls inside this range. Try − for a wider range, or move the slider.');
  else if (mesh.exact === mesh.verts) out.push('Every point on this surface solves the equation exactly.');
  else out.push(`Orange points solve the equation exactly. On the rest, only the ${name} part does.`);
  const h = S.hidden, matters = h === 'i' ? eq.vars.has(S.owner) : eq.vars.has(h);
  if (!matters) out.push(h === 'i' ? `${S.owner} isn’t in this equation, so the i slider changes nothing.` : `${h} isn’t in this equation, so its slider changes nothing.`);
  $('say').textContent = out.join(' ');
}
function sync() {
  $('axes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.h === S.hidden));
  $('sn').textContent = 'Move through ' + S.hidden; $('sv').textContent = S.hidden + ' = ' + num(S.slice);
  const s = $('slice'); s.min = -S.R; s.max = S.R; s.step = S.R / 100; s.value = S.slice;
  $('rng').textContent = '±' + S.R; $('only').checked = S.only; $('owner').value = S.owner; $('part').value = S.part;
  angles();
  try { localStorage.setItem('4d-grapher', JSON.stringify({ S, home, pre: $('pre').value })); } catch {}
}
function angles() {
  $('yaw').value = S.yaw; $('pitch').value = S.pitch;
  $('yv').textContent = num(Math.round(S.yaw)) + '°'; $('pv').textContent = num(Math.round(S.pitch)) + '°';
}
let frame = 0, settle = 0;
const redraw = () => { frame = frame || requestAnimationFrame(() => { frame = 0; draw(); }); };
function full() { clearTimeout(settle); compute(true); say(); sync(); draw(); }
function live() { // coarse while a slider moves, fine once it rests
  sync(); clearTimeout(settle); settle = setTimeout(full, 160);
  frame = frame || requestAnimationFrame(() => { frame = 0; compute(false); draw(); });
}
function read(text) {
  S.eq = text;
  try { eq = Math4.compile(text); $('err').textContent = ''; $('eq').setAttribute('aria-invalid', 'false'); return true; }
  catch (e) { $('err').textContent = e.message; $('eq').setAttribute('aria-invalid', 'true'); return false; }
}
function preset(j) {
  const [, text, hidden, R, more] = PRESETS[j];
  home = { R, ...HOME, ...more };
  Object.assign(S, { hidden, slice: 0, mag: 1, only: false, owner: 'x', part: 're' }, home);
  $('eq').value = text; $('pre').value = j; read(text); full();
}

// ---------- controls ----------
$('pre').innerHTML = '<option value="">Your own equation</option>' + PRESETS.map((p, j) => `<option value="${j}">${p[0]}</option>`).join('');
$('axes').innerHTML = ['i', 'z', 'y', 'x'].map(h => `<button data-h="${h}">${['x', 'y', 'z', 'i'].filter(a => a !== h).join(' ')}</button>`).join('');
let typing = 0;
function typed() { $('pre').value = ''; clearTimeout(typing); typing = setTimeout(() => { if (read($('eq').value)) full(); }, 350); }
$('eq').addEventListener('input', typed);
$('eq').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
$('keys').addEventListener('pointerdown', e => e.preventDefault()); // keeps the phone keyboard open
$('keys').addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return;
  const f = $('eq'); f.setRangeText(e.target.textContent, f.selectionStart, f.selectionEnd, 'end'); typed();
});
$('pre').addEventListener('change', e => { if (e.target.value !== '') preset(+e.target.value); });
$('axes').addEventListener('click', e => { const h = e.target.dataset.h; if (h && h !== S.hidden) { S.hidden = h; S.slice = 0; full(); } });
$('slice').addEventListener('input', e => { S.slice = Math.abs(+e.target.value) < S.R / 1000 ? 0 : +e.target.value; live(); });
for (const k of ['yaw', 'pitch']) $(k).addEventListener('input', e => { S[k] = +e.target.value; sync(); redraw(); });
$('reset').addEventListener('click', () => { Object.assign(S, home, { slice: 0, mag: 1 }); full(); });
$('only').addEventListener('change', e => { S.only = e.target.checked; sync(); draw(); });
for (const k of ['owner', 'part']) $(k).addEventListener('change', e => { S[k] = e.target.value; full(); });
function range(d) {
  const j = RANGES.indexOf(S.R) + d;
  if (RANGES[j]) { S.R = RANGES[j]; S.slice = Math.max(-S.R, Math.min(S.R, S.slice)); full(); }
}
$('in').addEventListener('click', () => range(-1));
$('out').addEventListener('click', () => range(1));
function turn(dx, dy) {
  S.yaw = ((S.yaw + dx + 180) % 360 + 360) % 360 - 180; S.pitch = Math.max(-90, Math.min(90, S.pitch + dy)); angles(); redraw();
}
const fingers = new Map(), pad = $('gl');
const gap = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
pad.addEventListener('pointerdown', e => { fingers.set(e.pointerId, [e.clientX, e.clientY]); pad.setPointerCapture(e.pointerId); });
pad.addEventListener('pointermove', e => {
  const p = fingers.get(e.pointerId);
  if (!p) return;
  const before = fingers.size === 2 ? gap() : 0;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (fingers.size === 1) turn((p[0] - e.clientX) * -.45, (e.clientY - p[1]) * .45);
  else if (before) { S.mag = Math.max(.6, Math.min(4, S.mag * gap() / before)); redraw(); }
});
for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, e => { fingers.delete(e.pointerId); sync(); });
pad.addEventListener('keydown', e => {
  const d = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
  if (d) { e.preventDefault(); turn(...d); sync(); }
});
pad.addEventListener('webglcontextlost', e => e.preventDefault());
pad.addEventListener('webglcontextrestored', () => { build(); upload(); draw(); });

// ---------- start ----------
if (gl) build();
const sizer = new ResizeObserver(() => {
  dpr = Math.min(3, devicePixelRatio || 1); W = pad.clientWidth; H = pad.clientHeight;
  for (const c of [pad, lab]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  draw();
});
sizer.observe($('stage'));
let saved = null;
try { saved = JSON.parse(localStorage.getItem('4d-grapher')); } catch {}
if (saved && saved.S && RANGES.includes(saved.S.R)) {
  for (const k in S) if (typeof saved.S[k] === typeof S[k]) S[k] = saved.S[k];
  home = { ...home, ...saved.home };
  $('eq').value = S.eq; $('pre').value = saved.pre ?? '';
  if (read(S.eq)) full(); else preset(0);
} else preset(0);
}
