// Opening screen: the moon runs through its phases above a fact.
// Shown for at least MIN_TIME even when the page is ready sooner. A tap or key skips it.
const Loading = (() => {
  const MIN_TIME = 5000, CYCLE = 5000;          // milliseconds
  const box = document.getElementById('load'), page = document.getElementById('page'), born = performance.now();
  if (['#moon-facts', '#moon-tour', '#find-moon'].includes(location.hash)) { box.remove(); return { ready() {} }; }    // these views open directly
  const fact = Facts.next();
  document.getElementById('load-kind').textContent = fact.kind;
  document.getElementById('load-fact').textContent = fact.text;
  page.inert = true;

  // The shaded part of a disc of radius 100, from new (0) through full (180) and back (360).
  function shade(angle) {
    const waxing = angle < 180, x = (waxing ? 1 : -1) * 100 * Math.cos(angle * Math.PI / 180);
    return `M0-101A101 101 0 0 ${waxing ? 0 : 1} 0 101A${Math.abs(x) * 1.01} 101 0 0 ${x > 0 ? 0 : 1} 0-101Z`;
  }
  const shades = box.querySelectorAll('.shade'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let open = true, skipped = false, done = false;
  // Ten slightly offset layers soften the edge of the shadow.
  function show(angle) { shades.forEach((p, i) => p.setAttribute('d', shade(Math.max(0, Math.min(359.9, angle + (i - 4.5) * 2))))); }
  function frame(now) { if (!open) return; show(Math.max(0, now - born) % CYCLE / CYCLE * 360); requestAnimationFrame(frame); }
  still ? show(100) : frame(born);
  function close() {
    if (!open || !done || !(skipped || performance.now() - born >= MIN_TIME)) return;
    open = false; page.inert = false; box.classList.add('out'); setTimeout(() => box.remove(), still ? 0 : 400);
    removeEventListener('keydown', skip);
  }
  function skip() { skipped = true; close(); }
  box.addEventListener('click', skip); addEventListener('keydown', skip);
  setTimeout(close, MIN_TIME);
  setTimeout(() => { done = true; close(); }, 12000);                        // never hold the page back for long
  return { ready() { done = true; close(); } };
})();
