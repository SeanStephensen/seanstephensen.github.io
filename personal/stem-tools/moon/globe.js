// Shared by the tour and the facts page: which way the moon is turned, and the names and rings drawn on it.
const Globe = (() => {
  const D = Math.PI / 180, KM = 1737.4, LIGHT = [-.45, .3, 1];     // light from the upper left of the viewer
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const point = (lat, lon) => [Math.cos(lat * D) * Math.cos(lon * D), Math.cos(lat * D) * Math.sin(lon * D), Math.sin(lat * D)];
  const place = p => [Math.atan2(p[2], Math.hypot(p[0], p[1])) / D, Math.atan2(p[1], p[0]) / D];
  function view(lat, lon) {                      // looking straight down at a place, north up
    const toEye = point(lat, lon), right = [-Math.sin(lon * D), Math.cos(lon * D), 0], up = point(lat + 90, lon), size = Math.hypot(...LIGHT);
    return { toEye, right, up, toSun: [0, 1, 2].map(i => (LIGHT[0] * right[i] + LIGHT[1] * up[i] + LIGHT[2] * toEye[i]) / size) };
  }
  const turned = (v, p) => ({ x: dot(p, v.right), y: -dot(p, v.up), z: dot(p, v.toEye) });
  function middle(list) {
    const s = [0, 0, 0]; for (const p of list) point(p[2], p[3]).forEach((c, i) => { s[i] += c; });
    return place(s);
  }
  const wrap = a => ((a + 180) % 360 + 360) % 360 - 180;
  const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + wrap(b[1] - a[1]) * t];     // turns the short way round
  const ease = t => t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
  const apart = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(point(...a), point(...b))))) / D;
  function sheet(canvas, w, h) {                 // a cleared 2D canvas at screen sharpness
    const k = Math.min(devicePixelRatio || 1, 3), W = Math.round(w * k), H = Math.round(h * k), x = canvas.getContext('2d');
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, w, h); return x;
  }
  function ring(x, v, R, cx, cy, p) {            // the outline of a place as it lies on the ball
    const c = point(p[2], p[3]), t = turned(v, c), half = p[4] / 2 / KM;
    if (half * R < 9) { if (t.z > 0) { x.beginPath(); x.arc(cx + t.x * R, cy + t.y * R, 9, 0, 7); x.stroke(); } return; }
    const n = point(p[2] + 90, p[3]), e = [-Math.sin(p[3] * D), Math.cos(p[3] * D), 0];
    let pen = false; x.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = i * 5 * D, q = turned(v, c.map((k, j) => k * Math.cos(half) + (n[j] * Math.cos(a) + e[j] * Math.sin(a)) * Math.sin(half)));
      if (q.z > 0) x[pen ? 'lineTo' : 'moveTo'](cx + q.x * R, cy + q.y * R);
      pen = q.z > 0;
    }
    x.stroke();
  }
  // Names places in list order, leaving out any name with no free room. Returns what was drawn, for taps.
  // R: radius of the ball in pixels. ring: circle every place. pick: the one chosen place, ringed and always named.
  function mark(x, v, R, w, h, list, { ring: rings = false, pick = null } = {}) {
    const boxes = [], hits = [], font = '13px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
    x.lineJoin = 'round'; x.textBaseline = 'middle';
    if (rings) for (const p of list) { const t = turned(v, point(p[2], p[3])); if (t.z > .02) boxes.push([w / 2 + t.x * R - 10, h / 2 + t.y * R - 10, w / 2 + t.x * R + 10, h / 2 + t.y * R + 10]); }
    for (const p of pick ? [pick, ...list.filter(q => q !== pick)] : list) {
      const t = turned(v, point(p[2], p[3])), X = w / 2 + t.x * R, Y = h / 2 + t.y * R, on = rings || p === pick;
      if (t.z < (on ? .02 : .2) || X < -20 || Y < -20 || X > w + 20 || Y > h + 20) continue;
      x.font = on ? '600 ' + font : font;
      const text = x.measureText(p[0]).width, gap = on ? 14 : 8, tall = 17;
      const spots = [[X + gap, Y], [X - gap - text, Y], [X - text / 2, Y - gap - 7], [X - text / 2, Y + gap + 7]];
      const free = ([a, b]) => a >= 3 && a + text <= w - 3 && b >= 10 && b <= h - 10 && !boxes.some(o => a < o[2] && a + text > o[0] && b - tall / 2 < o[3] && b + tall / 2 > o[1]);
      let spot = spots.find(free);
      if (!spot && on) spot = [Math.max(3, Math.min(w - text - 3, X + gap)), Math.max(10, Math.min(h - 10, Y))];
      if (!spot) continue;
      boxes.push([spot[0] - 4, spot[1] - tall / 2, spot[0] + text + 4, spot[1] + tall / 2], [X - 5, Y - 5, X + 5, Y + 5]);
      hits.push({ p, X, Y, box: boxes[boxes.length - 2] });
      if (on) { x.strokeStyle = '#051230b3'; x.lineWidth = 4; ring(x, v, R, w / 2, h / 2, p); x.strokeStyle = '#eeb480'; x.lineWidth = 2; ring(x, v, R, w / 2, h / 2, p); }
      x.fillStyle = on || p[1] === 'site' ? '#eeb480' : '#eef1f3';
      if (!on || p[4] / KM / 2 * R > 14) { x.beginPath(); x.arc(X, Y, 2.5, 0, 7); x.fill(); }
      x.strokeStyle = '#051230d9'; x.lineWidth = 3.5; x.strokeText(p[0], ...spot); x.fillText(p[0], ...spot);
    }
    return hits;
  }
  return { D, KM, view, point, place, middle, between, ease, apart, wrap, sheet, mark };
})();
