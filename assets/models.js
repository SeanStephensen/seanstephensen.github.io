// Concept models for the studio page, keyed by repo name. Units are mm.
// Same numbers as the iPhone widgets' line drawings (widgets/k1 and widgets/a1), so the
// site and widgets show the same thing. Replace with the real CAD once mech/out has it.
//
// Each model gives faces (outward normal, corner points, and round: true for the short
// edges of a rounded corner, which are filled but not outlined), marks (thin lines) and
// accents (green outlines for screens, knobs and buttons), each mark or accent tied to a face
// so it hides with it.

const DEG = Math.PI / 180;

// K1 keyboard: two halves, each a box [cx, cy, cz, w, d, h, turn°], key grid on top,
// trackpoint and knob on the right half, screen on the left.
function keyboard() {
  const BOXES = [[-78, 0, 0, 132, 96, 10, 12], [78, 0, 0, 132, 96, 10, -12]];
  const GRID = { rows: 5, cols: 6, inset: 8 };
  const DOTS = [[1, 18, -2, 3.5], [1, 52, 36, 7]];   // [box, x, y, r]: trackpoint, knob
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

// A1 alarm clock: a symmetric L seen face-on, extruded front to back. Only a "could" idea
// (requirement R-42, tip it over to arm or clear the alarm), so it is labelled as one.
function alarmClock() {
  const CORNERS = [[-55, -55, 14], [55, -55, 14], [55, 55, 10], [17, 55, 10], [17, -17, 8], [-55, -17, 10]];  // [x, z, radius]
  const DEPTH = 30;   // half depth
  const PROF = CORNERS.flatMap(([x, z, r], i) => {
    const A = CORNERS[(i + CORNERS.length - 1) % CORNERS.length], B = CORNERS[(i + 1) % CORNERS.length];
    const u = [A[0] - x, A[1] - z], w = [B[0] - x, B[1] - z], lu = Math.hypot(...u), lw = Math.hypot(...w);
    const t1 = [x + u[0] / lu * r, z + u[1] / lu * r], t2 = [x + w[0] / lw * r, z + w[1] / lw * r];
    return Array.from({ length: 5 }, (_, k) => { const t = k / 4, a = (1 - t) ** 2, m = 2 * t * (1 - t), c = t * t;
      return [a * t1[0] + m * x + c * t2[0], a * t1[1] + m * z + c * t2[1]]; });
  });
  const front = { n: [0, -1, 0], pts: PROF.map(([x, z]) => [x, -DEPTH, z]), marks: [], accents: [] };
  const back = { n: [0, 1, 0], pts: PROF.map(([x, z]) => [x, DEPTH, z]).reverse(), marks: [], accents: [] };
  const sides = PROF.map(([x0, z0], i) => { const [x1, z1] = PROF[(i + 1) % PROF.length], l = Math.hypot(x1 - x0, z1 - z0);
    return { n: [(z1 - z0) / l, 0, -(x1 - x0) / l], pts: [[x0, -DEPTH, z0], [x1, -DEPTH, z1], [x1, DEPTH, z1], [x0, DEPTH, z0]], round: l < 8, marks: [], accents: [] }; });
  const topAt = z => sides.find(f => !f.round && f.n[2] > 0.99 && Math.abs(f.pts[0][2] - z) < 0.5);
  front.accents.push([[-45, -30, -47], [8, -30, -47], [8, -30, -25], [-45, -30, -25]]);                  // screen on the foot
  [5, 15, 25, 35].forEach(z => front.marks.push([[26, -30, z], [46, -30, z]]));                          // speaker slots
  topAt(-17).accents.push([[-45, -6, -17], [5, -6, -17], [5, 0, -17], [-45, 0, -17]]);                  // sunrise light slot
  topAt(55).accents.push(Array.from({ length: 16 }, (_, i) => [36 + 7 * Math.cos(i * 22.5 * DEG), 7 * Math.sin(i * 22.5 * DEG), 55]));  // snooze button
  return { faces: [front, back, ...sides], caption: "Concept sketch: one idea being explored" };
}

export const MODELS = { keyboard: keyboard(), "alarm-clock": alarmClock() };
