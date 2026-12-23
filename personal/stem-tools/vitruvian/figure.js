// The chalk drawings: Leonardo's figure, the pose guide and the wireframe.
import { RULES, IDEAL, off, shade } from './ratios.js';

const f = n => n.toFixed(4);
const XY = (x, y) => ({ x, y });

// Smooth closed or open curve through points.
function curve(p, closed) {
  const n = p.length, at = i => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f(p[0].x)} ${f(p[0].y)}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2);
    d += `C${f(b.x + (c.x - a.x) / 6)} ${f(b.y + (c.y - a.y) / 6)} ${f(c.x - (e.x - b.x) / 6)} ${f(c.y - (e.y - b.y) / 6)} ${f(c.x)} ${f(c.y)}`;
  }
  return d + (closed ? 'Z' : '');
}
// A limb: stations along a line from a to b, each [share along, width above, width below].
function limb(a, b, st, tail = []) {
  const L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const pt = (t, w) => XY(a.x + ux * L * t - uy * w, a.y + uy * L * t + ux * w);
  return [...st.map(s => pt(s[0], -s[1])), ...tail.map(s => pt(s[0], s[1])), ...st.slice().reverse().map(s => pt(s[0], s[2]))];
}
// Chalk: every main line is drawn twice, the second time by a slightly unsteady hand.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
const shaky = d => /[a-z]/.test(d) ? d : d.replace(/-?\d*\.\d+/g, n => f(+n + rnd() * .0052));
const path = (d, c = '') => `<path d="${d}" class="${c}"/>` + (/skin|line|geo|cloth|hair/.test(c) ? `<path d="${shaky(d)}" class="again"/>` : '');

function arm(side, angle) {
  // Leonardo's lengths: shoulder end at 1/8 from the centre line, tip at 1/2.
  const a = XY(side * .093, .187), L = .408, r = angle * Math.PI / 180;
  const b = XY(a.x + side * Math.cos(r) * L, a.y - Math.sin(r) * L);
  const flip = side < 0;
  const st = [[-.02, .024, .03], [.08, .036, .035], [.2, .033, .034], [.32, .027, .029], [.4, .024, .025], [.47, .027, .026], [.56, .024, .023], [.68, .016, .015], [.755, .012, .012], [.82, .017, .017], [.88, .017, .016]]
    .map(([t, u, d]) => flip ? [t, d, u] : [t, u, d]);
  const tail = [[.95, -.013], [1, -.004], [1.0, .005], [.95, .013]];
  const body = limb(a, b, st, tail);
  const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, s = flip ? -1 : 1;
  const at = (t, w) => XY(a.x + ux * L * t - uy * w * s, a.y + uy * L * t + ux * w * s);
  let h = path(curve(body, true), 'skin');
  h += path(curve([at(.1, .012), at(.2, .02), at(.33, .012)]), 'in');            // biceps
  h += path(curve([at(.42, -.006), at(.52, .006), at(.66, .002)]), 'in');        // forearm
  h += path(curve([at(.4, -.012), at(.405, 0), at(.4, .012)]), 'in');            // elbow crease
  h += path(`M${f(at(.755, -.011).x)} ${f(at(.755, -.011).y)}L${f(at(.755, .011).x)} ${f(at(.755, .011).y)}`, 'in');
  for (const w of [-.005, .001, .007]) h += path(`M${f(at(.9, w).x)} ${f(at(.9, w).y)}L${f(at(.975, w * .8).x)} ${f(at(.975, w * .8).y)}`, 'in');
  let hat = '';
  for (let i = 0; i < 26; i++) { const t = .1 + i * .024, w = .03 - t * .022; hat += `M${f(at(t, w).x)} ${f(at(t, w).y)}L${f(at(t + .02, w - .012).x)} ${f(at(t + .02, w - .012).y)}`; }
  return h + path(hat, 'hatch');
}

function leg(side, angle, top = .5) {
  const a = XY(side * .046, top - .03), L = 1 - .022 - (top - .03), r = angle * Math.PI / 180;
  const b = XY(a.x + side * Math.sin(r) * L, a.y + Math.cos(r) * L);
  const out = side > 0;
  // widths: [t, outer, inner]
  const w = [[-.06, .05, .03], [.06, .052, .043], [.2, .048, .04], [.35, .038, .034], [.46, .031, .029], [.51, .029, .029], [.57, .031, .032], [.67, .035, .033], [.78, .026, .022], [.9, .016, .016], [.96, .016, .018]];
  const st = w.map(([t, o, i]) => out ? [t, o, i] : [t, i, o]);
  const body = limb(a, b, st);
  const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const at = (t, v) => XY(a.x + ux * L * t + uy * v * side, a.y + uy * L * t - ux * v * side); // v>0 = outward
  let h = path(curve(body, true), 'skin');
  const foot = [at(.93, -.015), at(.955, -.02), at(1.0, -.017), at(1.035, -.006), at(1.045, .016), at(1.03, .034), at(.99, .024), at(.94, .015)];
  h += path(curve(foot, true), 'skin');
  for (let i = 0; i < 4; i++) h += path(`M${f(at(1.02, .002 + i * .008).x)} ${f(at(1.02, .002 + i * .008).y)}L${f(at(1.04, .003 + i * .008).x)} ${f(at(1.04, .003 + i * .008).y)}`, 'in');
  h += path(curve([at(.45, -.016), at(.475, -.02), at(.505, -.012), at(.515, .002), at(.505, .015), at(.475, .02), at(.45, .014)]), 'in');
  h += path(curve([at(.12, .012), at(.26, .02), at(.4, .012)]), 'in');
  h += path(curve([at(.57, -.004), at(.68, -.012), at(.8, -.004)]), 'in');
  let hat = '';
  for (let i = 0; i < 32; i++) { const t = .06 + i * .026, v = (t < .45 ? .046 - t * .036 : t < .7 ? .029 : .029 - (t - .7) * .06); hat += `M${f(at(t, v).x)} ${f(at(t, v).y)}L${f(at(t + .018, v - .014).x)} ${f(at(t + .018, v - .014).y)}`; }
  return h + path(hat, 'hatch');
}

function torso() {
  const half = [[.021, .118], [.024, .142], [.05, .158], [.088, .166], [.108, .19], [.098, .225], [.088, .27], [.078, .32], [.073, .36], [.078, .4], [.09, .44], [.095, .475], [.06, .512], [.012, .515]];
  const pts = [...half.map(([x, y]) => XY(x, y)), ...half.slice().reverse().map(([x, y]) => XY(-x, y))];
  let h = path(curve(pts, true), 'skin');
  for (const s of [-1, 1]) {
    h += path(curve([XY(s * .008, .17), XY(s * .05, .163), XY(s * .085, .168)]), 'in');                      // collarbone
    h += path(curve([XY(s * .004, .262), XY(s * .035, .274), XY(s * .07, .262), XY(s * .086, .232)]), 'in'); // chest
    h += `<circle cx="${s * .052}" cy=".25" r=".0045" class="in"/>`;
    h += path(curve([XY(s * .02, .285), XY(s * .05, .315), XY(s * .056, .37), XY(s * .045, .43)]), 'in');    // belly
    h += path(curve([XY(s * .088, .43), XY(s * .06, .465), XY(s * .018, .505)]), 'in');                      // hip crease
    h += path(curve([XY(s * .013, .125), XY(s * .009, .15), XY(s * .004, .168)]), 'in');                     // neck
  }
  h += path('M0 .275L0 .385', 'in') + '<circle cx="0" cy=".397" r=".0045" class="in"/>';
  h += path('M-.034 .312Q0 .318 .034 .312M-.036 .345Q0 .351 .036 .345', 'in');
  // A plain cloth, so the drawing suits everyone.
  h += path(curve([XY(-.094, .45), XY(-.05, .462), XY(0, .466), XY(.05, .462), XY(.094, .45), XY(.099, .485), XY(.09, .53), XY(.045, .54), XY(0, .53), XY(-.045, .54), XY(-.09, .53), XY(-.099, .485)], true), 'cloth');
  h += path('M-.07 .465Q-.05 .5 -.055 .53M-.02 .47Q-.012 .5 -.016 .525M.03 .47Q.03 .5 .024 .528M.075 .463Q.064 .5 .066 .528', 'in');
  let hat = '';
  for (let i = 0; i < 24; i++) { const y = .19 + i * .0105, x = .1 - Math.sin(Math.min(1, (y - .19) / .17) * 1.57) * .028; hat += `M${f(x)} ${f(y)}L${f(x - .022)} ${f(y + .013)}`; }
  return h + path(hat, 'hatch');
}

function head() {
  let h = '';
  const curls = [];
  for (let i = 0; i < 9; i++) { // hair falling either side
    const t = i / 8, y = .022 + t * .1;
    for (const s of [-1, 1]) curls.push(`M${f(s * (.026 + Math.sin(t * 2.6) * .008))} ${f(y - .012)}q${f(s * .022)} .003 ${f(s * .014)} .014q${f(-s * .009)} .006 ${f(-s * .012)} -.003`);
  }
  h += path(curve([XY(0, 0), XY(.03, .009), XY(.045, .04), XY(.05, .08), XY(.046, .122), XY(.028, .125), XY(-.028, .125), XY(-.046, .122), XY(-.05, .08), XY(-.045, .04), XY(-.03, .009)], true), 'hair');
  h += path(curve([XY(0, .014), XY(.022, .02), XY(.031, .045), XY(.03, .075), XY(.022, .105), XY(.009, .125), XY(-.009, .125), XY(-.022, .105), XY(-.03, .075), XY(-.031, .045), XY(-.022, .02)], true), 'skin');
  h += path(curls.join(''), 'in');
  h += path('M-.024 .05Q-.015 .043 -.006 .05M.006 .05Q.015 .043 .024 .05', 'line');
  h += path('M-.021 .058Q-.0145 .053 -.008 .058Q-.0145 .062 -.021 .058M.008 .058Q.0145 .053 .021 .058Q.0145 .062 .008 .058', 'in');
  h += '<circle cx="-.0145" cy=".0578" r=".0022" class="dot"/><circle cx=".0145" cy=".0578" r=".0022" class="dot"/>';
  h += path('M-.004 .053L-.006 .078Q0 .084 .006 .078M-.012 .097Q-.005 .093 0 .0955Q.005 .093 .012 .097Q0 .1035 -.012 .097M-.006 .109Q0 .112 .006 .109', 'in');
  let hat = '';
  for (let i = 0; i < 8; i++) hat += `M${f(.029 - i * .0012)} ${f(.056 + i * .0075)}l-.01 .007`;
  return h + path(hat, 'hatch');
}

// Leonardo's sheet: circle, square and both poses. Units: height = 1.
export function sheet() {
  const X = [leg(-1, 27), leg(1, 27), arm(-1, 21), arm(1, 21)].join('');
  const T = [leg(-1, 1), leg(1, 1), arm(-1, 0), arm(1, 0)].join('');
  let ticks = '';
  for (let i = 0; i <= 24; i++) ticks += `M${f(-.5 + i / 24)} 1.142v${i % 6 ? '.012' : '.022'}`;
  // Circle: radius 110 mm against a square of 181.5 mm on the real sheet.
  return `<svg class="chalk" viewBox="-.66 -.25 1.32 1.45" aria-hidden="true"><g>
    <circle cx="0" cy=".394" r=".606" class="geo"/><rect x="-.5" y="0" width="1" height="1" class="geo"/>
    <path d="M-.5 1.142H.5${ticks}" class="geo thin"/></g>
    <g class="poseX">${X}</g><g class="poseT">${T}</g>
    <g>${torso()}${head()}</g></svg>`;
}

// How to stand for the photo.
export function guide() {
  return `<svg class="chalk" viewBox="-.68 -.17 1.36 1.42" role="img" aria-label="Sketch of the pose: facing the camera, arms straight out to the sides, legs together, whole body in frame">
    <g>${leg(-1, 1)}${leg(1, 1)}${arm(-1, 0)}${arm(1, 0)}${torso()}${head()}
    <path d="M-.62 1.005H.62" class="geo"/>
    <path d="M-.6 -.02V-.08H-.54M.6 -.02V-.08H.54M-.6 1.03V1.09H-.54M.6 1.03V1.09H.54" class="line"/></g>
    <g class="tag"><text x="-.36" y=".125">arms level</text><text x=".36" y=".125">palms forward</text>
    <text x=".33" y=".72">feet together</text><text x="0" y="1.185">whole body in the frame</text></g>
    <path d="M.215 .73Q.12 .78 .07 .95" class="geo" /></svg>`;
}

// The wireframe is always redrawn from the ratios alone, never from the photo.
export function wire(r, opt = {}) {
  const c = k => { const q = RULES.find(x => x.k === k); return opt.plain ? 'var(--chalk)' : shade(off(q, r[k])); };
  const hip = (r.hip || IDEAL.hip) / 2 * .72, sh = r.sho / 2, sy = r.top + .02;
  const el = sh + r.arm, wr = el + r.cub - r.hand, tp = el + r.cub, gy = 1 - r.mid, ky = 1 - r.knee;
  const seg = (k, d, cls = '') => `<path d="${d}" data-k="${k}" class="seg ${cls}" style="stroke:${c(k)}"/>`;
  const both = g => g(-1) + g(1);
  const dot = (x, y) => `<circle cx="${f(x)}" cy="${f(y)}" r=".0105" class="joint"/>`;
  const wide = Math.max(.6, r.span / 2 + .06, tp + .05);
  let h = `<svg class="wire" viewBox="${f(-wide)} -.16 ${f(wide * 2)} 1.23" role="img" aria-label="${opt.label || 'Wireframe of the measured body, coloured by how far each part is from Leonardo\u2019s rule'}">`;
  h += `<g class="ghost"><circle cx="0" cy=".394" r=".606"/><rect x="-.5" y="0" width="1" height="1"/>
    ${leg(-1, 1)}${leg(1, 1)}${arm(-1, 0)}${arm(1, 0)}${torso()}${head()}</g>`;
  h += seg('span', `M${f(-r.span / 2)} -.07H${f(r.span / 2)}M${f(-r.span / 2)} -.095v.05M${f(r.span / 2)} -.095v.05`);
  h += seg('head', `M0 0C${f(r.head * .5)} 0 ${f(r.head * .44)} ${f(r.head * .78)} 0 ${f(r.head)}C${f(-r.head * .44)} ${f(r.head * .78)} ${f(-r.head * .5)} 0 0 0Z`);
  h += seg('top', `M0 ${f(r.head)}V${f(r.top)}M-.026 ${f(r.top)}H.026`);
  h += seg('sho', `M${f(-sh)} ${f(sy)}H${f(sh)}`);
  h += both(s => seg('arm', `M${f(s * sh)} ${f(sy)}H${f(s * el)}`) + seg('cub', `M${f(s * el)} ${f(sy)}H${f(s * wr)}`) +
    seg('hand', `M${f(s * wr)} ${f(sy)}L${f(s * (wr + r.hand * .4))} ${f(sy - .02)}L${f(s * tp)} ${f(sy)}L${f(s * (wr + r.hand * .4))} ${f(sy + .02)}Z`));
  h += `<path class="frame" d="M${f(-sh)} ${f(sy)}L${f(-hip)} ${f(gy - .03)}L0 ${f(gy)}L${f(hip)} ${f(gy - .03)}L${f(sh)} ${f(sy)}"/>`;
  h += seg('nip', `M0 ${f(r.top)}V${f(r.nip)}M${f(-sh * .62)} ${f(r.nip)}H${f(sh * .62)}`);
  h += seg('mid', `M-.17 ${f(gy)}H.17`);
  h += both(s => seg('thigh', `M${f(s * hip)} ${f(gy - .03)}L${f(s * .052)} ${f(ky)}`) + seg('knee', `M${f(s * .052)} ${f(ky)}L${f(s * .04)} .985L${f(s * .085)} 1`));
  h += both(s => dot(s * sh, sy) + dot(s * el, sy) + dot(s * wr, sy) + dot(s * hip, gy - .03) + dot(s * .052, ky));
  return h + '</svg>';
}

// Small diagram for the tape measure form: one length picked out on Leonardo's figure.
export function measureMap(k) {
  const y = (a, b, x = .16) => `M${x} ${a}V${b}M${x - .025} ${a}h.05M${x - .025} ${b}h.05`;
  const x = (a, b, v) => `M${a} ${v}H${b}M${a} ${v - .025}v.05M${b} ${v - .025}v.05`;
  const D = { height: y(0, 1, .24), span: x(-.5, .5, .1), head: y(0, .125, .09), top: y(0, .1667, .09), nip: y(0, .25, .2), sho: x(-.125, .125, .13),
    arm: x(.125, .25, .13), cub: x(.25, .5, .13), hand: x(.4, .5, .13), mid: y(.515, 1, .17), knee: y(.75, 1, .15), hip: x(-.095, .095, .56), foot: '' };
  const foot = k === 'foot' ? '<path d="M.27 .83q-.012 .07 .01 .105q.09 .008 .165 .003q.012 -.022 -.03 -.03q-.05 -.012 -.07 -.078" class="line"/><path d="M.275 .975H.45M.275 .95v.05M.45 .95v.05" class="pick"/>' : '';
  return `<svg class="chalk" viewBox="-.55 -.05 1.1 1.11" aria-hidden="true"><g class="faint">${leg(-1, 1)}${leg(1, 1)}${arm(-1, 0)}${arm(1, 0)}${torso()}${head()}</g><path d="${D[k]}" class="pick"/>${foot}</svg>`;
}
