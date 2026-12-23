// Draws each project's concept model as a slowly turning line drawing.
// Same projection as the iPhone widgets: turn about the vertical axis, look from 32° above.
// Static (no turning) when the visitor asks for reduced motion.
import { MODELS } from "./models.js";

const PITCH = 32 * Math.PI / 180, SP = Math.sin(PITCH), CP = Math.cos(PITCH);
const CREASE = Math.cos(20 * Math.PI / 180);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const key = (a, b) => [a, b].map(p => p.map(v => v.toFixed(2)).join(",")).join(" ");
// Which face sits on the other side of each edge: edge a->b of one face is b->a of its neighbour.
const edgeMap = faces => { const e = new Map(); faces.forEach((f, i) => f.pts.forEach((a, j) => e.set(key(a, f.pts[(j + 1) % f.pts.length]), i))); return e; };
const SPEED = 2 * Math.PI / 40000;   // one turn every 40 s
const still = matchMedia("(prefers-reduced-motion: reduce)");

function setup(fig) {
  const model = MODELS[fig.dataset.model];
  if (!model) { fig.remove(); return null; }
  const canvas = fig.querySelector("canvas"), cap = fig.querySelector("figcaption");
  cap.textContent = model.caption;
  canvas.setAttribute("aria-label", model.caption + " of " + fig.dataset.title);
  const verts = model.faces.flatMap(f => f.pts);
  const R = Math.max(...verts.map(([x, y, z]) => Math.hypot(x, y, z))) * 1.04;
  const H = Math.max(...verts.map(([x, y, z]) => Math.hypot(x, y) * SP + Math.abs(z) * CP)) * 1.06;  // tallest at any angle
  return { model, canvas, R, H, edges: edgeMap(model.faces) };
}

function draw(m, yaw) {
  const { canvas, R, H } = m, css = getComputedStyle(canvas);
  const ink = css.getPropertyValue("--ink"), paper = css.getPropertyValue("--paper"),
        mid = css.getPropertyValue("--mid"), pine = css.getPropertyValue("--accent");
  const dpr = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  const g = canvas.getContext("2d");
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const k = Math.min(w / (2 * R), h / (2 * H)) * 0.96, c = Math.cos(yaw), s = Math.sin(yaw);
  const pt = ([x, y, z]) => { const X = x * c - y * s, Y = x * s + y * c; return [w / 2 + X * k, h / 2 - (Y * SP + z * CP) * k]; };
  const near = ([x, y, z]) => -(x * s + y * c) * CP + z * SP;
  const shows = ([x, y, z]) => -(x * s + y * c) * CP + z * SP > 0.02;
  const path = (pts, close) => { g.beginPath(); pts.map(pt).forEach(([X, Y], i) => i ? g.lineTo(X, Y) : g.moveTo(X, Y)); if (close) g.closePath(); };
  g.lineCap = g.lineJoin = "round";
  const seen = m.model.faces.map(f => shows(f.n));
  m.model.faces.map((f, i) => [f.pts.reduce((a, p) => a + near(p), 0) / f.pts.length, f, i])
    .filter(([, , i]) => seen[i]).sort((a, b) => a[0] - b[0])
    .forEach(([, f, i]) => {
      path(f.pts, true); g.fillStyle = paper; g.fill();
      // Outline: each edge that is a crease (normals more than 20° apart) or a silhouette (the
      // face on the other side is turned away). Smooth edges inside a curve stay undrawn.
      g.strokeStyle = ink; g.lineWidth = 1.25;
      f.pts.forEach((a, j) => {
        const b = f.pts[(j + 1) % f.pts.length], o = m.edges.get(key(b, a));
        if (o === undefined || !seen[o] || dot(f.n, m.model.faces[o].n) < CREASE) { path([a, b], false); g.stroke(); }
      });
      g.strokeStyle = mid; g.lineWidth = 0.75; f.marks.forEach(l => { path(l, false); g.stroke(); });
      g.strokeStyle = pine; g.lineWidth = 1.5; f.accents.forEach(l => { path(l, true); g.stroke(); });
    });
}

const all = [...document.querySelectorAll("figure.model")].map(setup).filter(Boolean);
const START = -28 * Math.PI / 180;
let t0 = performance.now();
function frame(now) {
  all.forEach(m => draw(m, START + (still.matches ? 0 : (now - t0) * SPEED)));
  if (!still.matches) requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
still.addEventListener("change", () => requestAnimationFrame(frame));
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => requestAnimationFrame(frame));
addEventListener("resize", () => requestAnimationFrame(frame));
