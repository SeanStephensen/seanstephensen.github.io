// Finds a first guess for the points. Runs entirely in the browser: the photo is
// handed to a model that has already been downloaded, and nothing is sent anywhere.
const HERE = new URL('./vendor/', import.meta.url).href;
const SIZE = { 'vision_wasm_internal.wasm': 11153617, 'pose_landmarker_full.txt': 12530932 };
let kit = null;

async function grab(name, onBytes) {
  const res = await fetch(HERE + name);
  if (!res.ok) throw new Error(name + ' ' + res.status);
  if (!res.body) { const b = new Uint8Array(await res.arrayBuffer()); onBytes(b.length); return b; }
  const reader = res.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; onBytes(value.length); }
  const out = new Uint8Array(n); let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

// The model is stored as base64 text, because some hosts will not serve unknown binary files.
function unpack(b) {
  const code = new Uint8Array(123); [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'].forEach((c, i) => { code[c.charCodeAt(0)] = i; });
  let n = b.length; while (n && (b[n - 1] === 61 || b[n - 1] < 33)) n--;
  const out = new Uint8Array(Math.floor(n * 3 / 4));
  for (let i = 0, o = 0; i < n; i += 4) {
    const v = code[b[i]] << 18 | code[b[i + 1]] << 12 | (i + 2 < n ? code[b[i + 2]] << 6 : 0) | (i + 3 < n ? code[b[i + 3]] : 0);
    out[o++] = v >> 16; if (o < out.length) out[o++] = v >> 8; if (o < out.length) out[o++] = v;
  }
  return out;
}

// Downloads once per visit. progress gets 0 to 1.
let seen = 0; const watchers = new Set();
export function load(progress) {
  if (progress) { watchers.add(progress); progress(seen); }
  if (!kit) {
    const total = Object.values(SIZE).reduce((a, b) => a + b); let got = 0;
    const tick = n => { got += n; seen = Math.min(1, got / total); watchers.forEach(w => w(seen)); };
    kit = Promise.all([
      import(HERE + 'vision_bundle.js'),
      grab('pose_landmarker_full.txt', tick).then(unpack),
      grab('vision_wasm_internal.wasm', tick), // warms the cache for the library's own request
    ]).then(([lib, model]) => ({ lib, model }));
    kit.catch(() => { kit = null; seen = 0; });
  }
  return kit;
}

export async function find(canvas) {
  const { lib, model } = await load();
  const marker = await lib.PoseLandmarker.createFromOptions(
    { wasmLoaderPath: HERE + 'vision_wasm_internal.js', wasmBinaryPath: HERE + 'vision_wasm_internal.wasm' },
    { baseOptions: { modelAssetBuffer: model.slice(), delegate: 'CPU' }, runningMode: 'IMAGE', numPoses: 1, outputSegmentationMasks: true });
  try {
    const out = marker.detect(canvas), lm = out.landmarks[0];
    if (!lm) return null;
    const m = out.segmentationMasks?.[0];
    const mask = m ? { w: m.width, h: m.height, a: m.getAsFloat32Array().slice() } : null;
    m?.close();
    return place(lm, mask, canvas.width, canvas.height);
  } finally { marker.close(); } // drops the model's working copy of the photo
}

function place(lm, mask, W, H) {
  const P = i => ({ x: lm[i].x * W, y: lm[i].y * H });
  const mid = (a, b, t = .5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const body = (x, y) => {
    if (!mask || x < 0 || y < 0 || x >= W || y >= H) return false;
    return mask.a[Math.floor(y / H * mask.h) * mask.w + Math.floor(x / W * mask.w)] > .5;
  };
  // Left and right mean left and right in the picture.
  const pair = (a, b) => { const p = P(a), q = P(b); return p.x <= q.x ? [p, q] : [q, p]; };
  const S = pair(11, 12), E = pair(13, 14), R = pair(15, 16), F = pair(19, 20), I = pair(23, 24), K = pair(25, 26), A = pair(27, 28);
  const s = mid(...S), hip = mid(...I), nose = P(0), mouth = mid(P(9), P(10));
  const torso = Math.hypot(hip.x - s.x, hip.y - s.y);

  let sole = Math.max(P(29).y, P(30).y, P(31).y, P(32).y);
  for (const foot of [P(29), P(30), P(31), P(32)]) for (let y = foot.y; y < Math.min(H, foot.y + torso * .25) && body(foot.x, y); y++) sole = Math.max(sole, y);

  const ears = Math.max(Math.abs(P(7).x - P(8).x), torso * .2);
  let crown = nose.y - (mouth.y - nose.y) * 3.6;
  if (mask) {
    let best = Infinity;
    for (let x = nose.x - ears * .35; x <= nose.x + ears * .35; x += 2) {
      let y = nose.y; while (y > 0 && body(x, y)) y--;
      best = Math.min(best, y);
    }
    if (best < nose.y - torso * .1) crown = best;
  }
  const tall = sole - crown;
  // The model marks joints; the rules want edges, so step outward from each joint.
  const out = (a, b, d) => { const L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: b.x + (b.x - a.x) / L * d, y: b.y + (b.y - a.y) / L * d }; };
  const tip = i => {
    const L = Math.hypot(F[i].x - R[i].x, F[i].y - R[i].y) || 1, ux = (F[i].x - R[i].x) / L, uy = (F[i].y - R[i].y) / L;
    let d = 0; while (d < tall * .07 && body(F[i].x + ux * d, F[i].y + uy * d)) d++;
    return { x: F[i].x + ux * d, y: F[i].y + uy * d };
  };
  const side = dir => {
    const y = hip.y + torso * .08; let x = hip.x;
    while (Math.abs(x - hip.x) < tall * .16 && body(x, y)) x += dir;
    return Math.abs(x - hip.x) > tall * .05 ? { x, y } : { x: hip.x + dir * tall * .095, y };
  };
  const down = (p, d) => ({ x: p.x, y: p.y + d });
  const p = {
    crown: { x: (nose.x + hip.x) / 2, y: crown },
    chin: { x: mouth.x, y: mouth.y + (mouth.y - nose.y) * 1.35 },
    notch: { x: s.x, y: s.y - tall * .008 },
    nipple: mid(s, hip, .33),
    shoL: out(S[1], S[0], tall * .02), shoR: out(S[0], S[1], tall * .02),
    elbL: E[0], elbR: E[1], wriL: R[0], wriR: R[1], tipL: tip(0), tipR: tip(1),
    hipL: side(-1), hipR: side(1), groin: down(hip, tall * .045),
    kneL: down(K[0], tall * .025), kneR: down(K[1], tall * .025),
    sole: { x: mid(...A).x, y: sole },
  };
  for (const q of Object.values(p)) { q.x = Math.max(0, Math.min(W, q.x)); q.y = Math.max(0, Math.min(H, q.y)); }

  const tips = [];
  const slope = Math.max(...[0, 1].map(i => Math.abs(p[i ? 'tipR' : 'tipL'].y - S[i].y) / tall));
  if (slope > .07) tips.push('Your arms are not level.');
  if (Math.abs(A[1].x - A[0].x) > tall * .16) tips.push('Your feet are apart, which shortens your measured height.');
  if (sole > H * .995 || crown < H * .005 || p.tipL.x < W * .005 || p.tipR.x > W * .995) tips.push('Part of you is cut off by the edge of the photo.');
  return { points: p, tips };
}

// Used when no body is found or the finder cannot run here.
export function standard(W, H) {
  const h = Math.min(H * .84, W * .9), x = W / 2, y = (H - h) / 2, q = (a, b) => ({ x: x + a * h, y: y + b * h });
  return { crown: q(0, 0), chin: q(0, .125), notch: q(0, .167), nipple: q(0, .25), shoL: q(-.125, .19), shoR: q(.125, .19), elbL: q(-.25, .19), elbR: q(.25, .19),
    wriL: q(-.4, .19), wriR: q(.4, .19), tipL: q(-.5, .19), tipR: q(.5, .19), hipL: q(-.095, .47), hipR: q(.095, .47), groin: q(0, .5), kneL: q(-.05, .75), kneR: q(.05, .75), sole: q(0, 1) };
}
