// Concept models for the studio page, keyed by repo name. Units are mm.
// Same numbers as the iPhone widgets' line drawings (widgets/k1 and widgets/a1), so the
// site and widgets show the same thing. Replace with the real CAD once mech/out has it.
//
// Each model gives faces (outward normal and corner points, counter-clockwise seen from
// outside, so neighbours share each edge in opposite directions), marks (thin lines) and
// accents (green outlines for screens, knobs and buttons), each mark or accent tied to a face
// so it hides with it.

const DEG = Math.PI / 180;

// Lim (K1) keyboard: two halves, each a box [cx, cy, cz, w, d, h, turn°], key grid on top,
// a pointing stick on each half, knob on the right half, screen on the left.
function keyboard() {
  const BOXES = [[-78, 0, 0, 132, 96, 10, 12], [78, 0, 0, 132, 96, 10, -12]];
  const GRID = { rows: 5, cols: 6, inset: 8 };
  const DOTS = [[0, -18, -2, 3.5], [1, 18, -2, 3.5], [1, 52, 36, 7]];   // [box, x, y, r]: pointing sticks, knob
  const PANELS = [[0, -36, 36, 36, 14]];            // [box, x, y, w, d]: screen
  const faces = [];
  BOXES.forEach((b, bi) => {
    const [w, d, h] = [b[3] / 2, b[4] / 2, b[5] / 2], a = b[6] * DEG, c = Math.cos(a), s = Math.sin(a);
    const L = (x, y, z) => [b[0] + x * c - y * s, b[1] + x * s + y * c, b[2] + z];
    const N = (x, y, z) => [x * c - y * s, x * s + y * c, z];
    const top = { n: N(0, 0, 1), pts: [[-w, -d, h], [w, -d, h], [w, d, h], [-w, d, h]].map(p => L(...p)), marks: [], accents: [] };
    const g = GRID, x0 = -w + g.inset, x1 = w - g.inset, y0 = -d + g.inset, y1 = d - g.inset - 20;
    for (let r = 0; r <= g.rows; r++) { const y = y0 + (y1 - y0) * r / g.rows; top.marks.push([L(x0, y, h), L(x1, y, h)]); }
    for (let k = 0; k <= g.cols; k++) { const x = x0 + (x1 - x0) * k / g.cols; top.marks.push([L(x, y0, h), L(x, y1, h)]); }
    DOTS.filter(p => p[0] === bi).forEach(([, x, y, r]) =>
      top.accents.push(Array.from({ length: 16 }, (_, i) => L(x + r * Math.cos(i * 22.5 * DEG), y + r * Math.sin(i * 22.5 * DEG), h))));
    PANELS.filter(p => p[0] === bi).forEach(([, x, y, pw, pd]) =>
      top.accents.push([[x - pw / 2, y - pd / 2], [x + pw / 2, y - pd / 2], [x + pw / 2, y + pd / 2], [x - pw / 2, y + pd / 2]].map(([px, py]) => L(px, py, h))));
    faces.push(top);
    [[[0, -1, 0], [[-w, -d, -h], [w, -d, -h], [w, -d, h], [-w, -d, h]]], [[0, 1, 0], [[w, d, -h], [-w, d, -h], [-w, d, h], [w, d, h]]],
     [[1, 0, 0], [[w, -d, -h], [w, d, -h], [w, d, h], [w, -d, h]]], [[-1, 0, 0], [[-w, d, -h], [-w, -d, -h], [-w, -d, h], [-w, d, h]]]]
      .forEach(([n, pts]) => faces.push({ n: N(...n), pts: pts.map(p => L(...p)), marks: [], accents: [] }));
  });
  return { faces, caption: "Concept sketch" };
}

// Vak (A1) alarm clock, "stand and rock" concept (alarm-clock docs/concept-research.md, 2026-12-23):
// a block 105 wide x 87 high x 70 deep with the screen on the flat front. It stands upright on a
// 41 mm flat base, or leans back 45° onto a rear rocker: a 50 mm radius arc from the base's crisp
// rear edge up to the back, centred 19.4 mm behind the front and 45.6 mm up. Extruded across the width.
function alarmClock() {
  // Vak concept 2A (alarm-clock mech/concept/vak.py): 101 x 86 x 60, 30 mm base, R60 rocker,
  // 1 in rounded top back edge, ends folded so the top back edge is 59 mm, USB-C on the back,
  // three large touch pads with seven lights (docs/reviews/CONCEPT.md). Soft 1.5 mm edges not drawn.
  const L = 101, H = 86, D = 60, b = 30, R = 60, ST = 21, RF = 25.4;
  const cy = Math.sqrt(R * R - b * b), at = (c, r, t) => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  const ARC = Array.from({ length: 10 }, (_, k) => at([0, cy], R, -Math.PI / 3 * (1 - (k + 1) / 10)));   // rocker, crisp at the base
  const FIL = Array.from({ length: 9 }, (_, k) => at([D - RF, H - RF], RF, Math.PI / 2 * (k + 1) / 9));     // rounded top back edge
  ARC[9] = [D, cy]; FIL[8] = [D - RF, H];
  const PROF = [[0, 0], [b, 0], ...ARC, [D, H - RF], ...FIL, [0, H]];                                        // side profile [y, z], CAD axes
  const half = ([y, z]) => L / 2 - Math.max(0, ST * (y / D + z * b / (D * H) - b / D));                      // folded end
  const P = (s, p) => [s * half(p), p[0] - D / 2, p[1] - H / 2];                                             // centred site axes
  const nE = (() => { const v = [1, ST / D, ST * b / (D * H)], l = Math.hypot(...v); return v.map(c => c / l); })();
  const n = PROF.length, faces = [], last = n - 1;
  const tri = [PROF[0], PROF[1], PROF[last]], slope = PROF.slice(1);                                      // flat front part, folded part
  const add = (nv, pts) => { const f = { n: nv, pts, marks: [], accents: [] }; faces.push(f); return f; };
  add([1, 0, 0], tri.map(p => P(1, p))); add([-1, 0, 0], tri.map(p => P(-1, p)).reverse());
  const right = add(nE, slope.map(p => P(1, p))); add([-nE[0], nE[1], nE[2]], slope.map(p => P(-1, p)).reverse());
  PROF.forEach((p0, i) => { const p1 = PROF[(i + 1) % n], l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    add([0, (p1[1] - p0[1]) / l, -(p1[0] - p0[0]) / l], [P(1, p1), P(1, p0), P(-1, p0), P(-1, p1)]); });
  faces[4 + last].accents.push([[-42.4, -D / 2, -31.8], [42.4, -D / 2, -31.8], [42.4, -D / 2, 31.8], [-42.4, -D / 2, 31.8]]);  // flush screen
  const top = faces[4 + last - 1], back = faces[4 + 11], pz = (cy + H - RF) / 2 - H / 2, zt = H / 2;
  back.accents.push(Array.from({ length: 16 }, (_, i) => { const t = i * Math.PI / 8, s = Math.cos(t) >= 0 ? 1 : -1;
    return [s * 2.84 + 1.63 * Math.cos(t), D / 2, pz + 1.63 * Math.sin(t)]; }));                                                // USB-C, centre of the back
  const ex = y => L / 2 - ST * y / D - 4;                                                                                      // pad edge follows the taper
  [[-ex(10), -15, -15, -ex(28)], [-12, 12, 12, -12], [15, ex(10), ex(28), 15]].forEach(([a, b2, c, d]) =>
    top.marks.push([[a, -20, zt], [b2, -20, zt], [c, -2, zt], [d, -2, zt], [a, -20, zt]]));                                    // three large touch pads, 10 to 28 mm back
  for (let k = -3; k <= 3; k++) top.accents.push(Array.from({ length: 8 }, (_, i) =>
    [13 * k + 1.5 * Math.cos(i * Math.PI / 4), -11 + 1.5 * Math.sin(i * Math.PI / 4), zt]));                                    // seven lights, 13 mm apart
  return { faces, caption: "Concept sketch" };
}

export const MODELS = { keyboard: keyboard(), "alarm-clock": alarmClock() };
