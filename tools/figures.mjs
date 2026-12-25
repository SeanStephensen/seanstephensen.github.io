// Still line drawings of a concept model for its notes page, drawn the same way as the
// turning sketch (assets/turntable.js): faces filled with paper, creases and silhouettes in ink,
// marks in grey, accents in the theme's accent colour. Colours are CSS variables, so the
// drawings follow the page theme when build.py inlines them.
//   node tools/figures.mjs      # writes assets/vak/*.svg from assets/models.js
import { writeFileSync } from "node:fs";
import { MODELS } from "../assets/models.js";

const DEG = Math.PI / 180, CREASE = Math.cos(20 * DEG), MM = 2.2;   // px per mm, same for every drawing
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const key = (a, b) => [a, b].map(p => p.map(v => v.toFixed(2)).join(",")).join(" ");
const f2 = v => +v.toFixed(1);

// Tip the model back about the x axis by `rock` degrees (top towards the back) and stand it on z = 0.
function placed(model, rock = 0, dx = 0) {
  const c = Math.cos(rock * DEG), s = Math.sin(rock * DEG);
  const R = ([x, y, z]) => [x, y * c + z * s, -y * s + z * c];
  let faces = model.faces.map(f => ({ n: R(f.n), pts: f.pts.map(R), marks: f.marks.map(l => l.map(R)), accents: f.accents.map(l => l.map(R)) }));
  const z0 = Math.min(...faces.flatMap(f => f.pts.map(p => p[2])));
  const T = ([x, y, z]) => [x + dx, y, z - z0];
  return faces.map(f => ({ n: f.n, pts: f.pts.map(T), marks: f.marks.map(l => l.map(T)), accents: f.accents.map(l => l.map(T)) }));
}

// Draw one or more placed models from one view: turn `yaw` about the vertical, look from `pitch` above.
function svg(groups, yaw, pitch, { ground = false } = {}) {
  const c = Math.cos(yaw * DEG), s = Math.sin(yaw * DEG), SP = Math.sin(pitch * DEG), CP = Math.cos(pitch * DEG);
  const pt = ([x, y, z]) => { const Y = x * s + y * c; return [(x * c - y * s) * MM, -(Y * SP + z * CP) * MM]; };
  const near = ([x, y, z]) => -(x * s + y * c) * CP + z * SP;
  const all = groups.flat().flatMap(f => f.pts.map(pt));
  const xs = all.map(p => p[0]), ys = all.map(p => p[1]), m = 6;
  const [x0, x1, y0, y1] = [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...ys) - m, Math.max(...ys) + m];
  const out = [];
  const d = (pts, close) => "M" + pts.map(pt).map(([X, Y]) => `${f2(X)} ${f2(Y)}`).join("L") + (close ? "Z" : "");
  if (ground) out.push(`<path d="M${f2(x0)} 0H${f2(x1)}" stroke="var(--line)" stroke-width="1.5"/>`);
  for (const faces of groups) {
    const edges = new Map(); faces.forEach((f, i) => f.pts.forEach((a, j) => edges.set(key(a, f.pts[(j + 1) % f.pts.length]), i)));
    const seen = faces.map(f => near(f.n) > 0.02);
    faces.map((f, i) => [f.pts.reduce((a, p) => a + near(p), 0) / f.pts.length, f, i]).filter(([, , i]) => seen[i])
      .sort((a, b) => a[0] - b[0]).forEach(([, f]) => {
        out.push(`<path d="${d(f.pts, true)}" fill="var(--paper)"/>`);
        const lines = f.pts.map((a, j) => [a, f.pts[(j + 1) % f.pts.length]]).filter(([a, b]) => {
          const o = edges.get(key(b, a)); return o === undefined || !seen[o] || dot(f.n, faces[o].n) < CREASE; });
        if (lines.length) out.push(`<path d="${lines.map(l => d(l, false)).join("")}" stroke="var(--ink)" stroke-width="1.5"/>`);
        if (f.marks.length) out.push(`<path d="${f.marks.map(l => d(l, false)).join("")}" stroke="var(--mid)" stroke-width="1"/>`);
        if (f.accents.length) out.push(`<path d="${f.accents.map(l => d(l, true)).join("")}" stroke="var(--accent)" stroke-width="1.75"/>`);
      });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f2(x0)} ${f2(y0)} ${f2(x1 - x0)} ${f2(y1 - y0)}" ` +
    `width="${Math.round(x1 - x0)}" height="${Math.round(y1 - y0)}" fill="none" stroke-linecap="round" stroke-linejoin="round" role="img">\n` +
    out.join("\n") + "\n</svg>\n";
}

const vak = MODELS["alarm-clock"];
const write = (name, text) => { writeFileSync(new URL(`../assets/vak/${name}.svg`, import.meta.url), text); console.log(name); };
write("front", svg([placed(vak)], -30, 22));
write("back", svg([placed(vak)], 180 - 32, 24));
write("top", svg([placed(vak)], 0, 90));
write("rests", svg([placed(vak, 0, 0), placed(vak, 45, 0)].map((g, i) => g.map(f => ({ ...f,
  pts: f.pts.map(([x, y, z]) => [x, y + i * 125, z]), marks: f.marks.map(l => l.map(([x, y, z]) => [x, y + i * 125, z])),
  accents: f.accents.map(l => l.map(([x, y, z]) => [x, y + i * 125, z])) }))), -90, 0, { ground: true }));
