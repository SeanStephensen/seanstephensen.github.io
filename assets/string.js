// Home page: a plucked string. Touch it, or run the pointer across it, and it rings and settles.
// Real string behaviour, simplified: a pluck is a sum of standing waves, and the higher ones die first.
// Silent, and still for visitors who ask for less motion.
(() => {
  const cv = document.getElementById("string"), ctx = cv.getContext("2d"), N = 14;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let w, h, amp = new Float32Array(N), t0 = 0, running = false, last = null;
  const at = t => { // height of the string along its length, t seconds after the pluck
    ctx.clearRect(0, 0, w, h); ctx.beginPath();
    for (let x = 0; x <= w; x += 3) {
      let y = 0;
      for (let k = 0; k < N; k++) y += amp[k] * Math.exp(-t * (.75 + .32 * k)) * Math.cos(t * 11 * (k + 1)) * Math.sin(Math.PI * (k + 1) * x / w);
      x ? ctx.lineTo(x, h / 2 + y) : ctx.moveTo(x, h / 2 + y);
    }
    ctx.strokeStyle = getComputedStyle(cv).color; ctx.lineWidth = 2; ctx.stroke();
  };
  const run = now => {
    const t = (now - t0) / 1000;
    at(t); running = t < 6; if (running) requestAnimationFrame(run); else { amp.fill(0); at(0); }
  };
  const pluck = (px, size) => { // a triangle with its corner at px, as standing waves
    if (still.matches) return;
    const a = Math.min(.93, Math.max(.07, px / w));
    for (let k = 1; k <= N; k++) amp[k - 1] = size * 2 / (k * k * Math.PI * Math.PI * a * (1 - a)) * Math.sin(k * Math.PI * a);
    t0 = performance.now(); if (!running) { running = true; requestAnimationFrame(run); }
  };
  const fit = () => {
    const d = devicePixelRatio || 1; w = cv.clientWidth; h = cv.clientHeight;
    cv.width = w * d; cv.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); if (!running) at(0);
  };
  const side = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top - h / 2]; };
  cv.addEventListener("pointerdown", e => pluck(side(e)[0], h * .36));
  cv.addEventListener("pointermove", e => { // crossing the line plucks it
    const [x, y] = side(e);
    if (last !== null && (last < 0) !== (y < 0)) pluck(x, Math.sign(y - last) * h * .3);
    last = y;
  });
  cv.addEventListener("pointerleave", () => { last = null; });
  addEventListener("resize", fit);
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (!running) at(0); });
  fit(); setTimeout(() => pluck(w * .22, h * .26), 500);
})();
