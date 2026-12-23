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
  const W = 52.5, F = -35, B = 35, Z0 = -43.5, Z1 = 43.5;     // half width; front, back; bottom, top
  const C = [F + 19.4, Z0 + 45.6], RAD = 50.3;                // arc centre [y, z] and radius
  const a0 = Math.atan2(Z0 - C[1], F + 40.7 - C[0]);          // the base's rear edge
  const ARC = Array.from({ length: 11 }, (_, k) => { const t = a0 * (1 - k / 10); return [C[0] + RAD * Math.cos(t), C[1] + RAD * Math.sin(t)]; });
  ARC[10] = [B, C[1]];                                        // meets the back, tangent
  const PROF = [[F, Z0], ...ARC, [B, Z1], [F, Z1]];           // side profile [y, z], seen from +x: counter-clockwise
  const n = PROF.length, faces = [];
  faces.push({ n: [1, 0, 0], pts: PROF.map(([y, z]) => [W, y, z]), marks: [], accents: [] });               // right side
  faces.push({ n: [-1, 0, 0], pts: PROF.map(([y, z]) => [-W, y, z]).reverse(), marks: [], accents: [] });   // left side
  PROF.forEach(([y0, z0], i) => { const [y1, z1] = PROF[(i + 1) % n], l = Math.hypot(y1 - y0, z1 - z0);
    faces.push({ n: [0, (z1 - z0) / l, -(y1 - y0) / l], pts: [[W, y1, z1], [W, y0, z0], [-W, y0, z0], [-W, y1, z1]], marks: [], accents: [] }); });
  const face = v => faces.find(f => Math.abs(f.n[0] - v[0]) + Math.abs(f.n[1] - v[1]) + Math.abs(f.n[2] - v[2]) < 1e-6);
  face([0, -1, 0]).accents.push([[-42.4, F, -31.8], [42.4, F, -31.8], [42.4, F, 31.8], [-42.4, F, 31.8]]);     // flush screen
  face([0, 0, 1]).accents.push([[-30, -4, Z1], [30, -4, Z1], [30, 2, Z1], [-30, 2, Z1]]);                    // sunrise light slot
  face([0, 1, 0]).accents.push([[-4.5, B, 8], [4.5, B, 8], [4.5, B, 11.5], [-4.5, B, 11.5]]);               // USB-C, above the curve
  [-14, -6, 2, 10].forEach(z => face([1, 0, 0]).marks.push([[W, -12, z], [W, 12, z]]));                      // speaker slots
  return { faces, caption: "Concept sketch" };
}

export const MODELS = { keyboard: keyboard(), "alarm-clock": alarmClock() };
