// Moon tour: turn the moon, zoom in, and tap a place to read about it. Needs Globe, MoonPicture, Facts and PLACES.
function MoonTour({ back, still }) {
  const $ = id => document.getElementById(id), stage = $('stage'), top = $('tour-names');
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const STOPS = ['Mare Tranquillitatis', 'Apollo 11 site', 'Mare Imbrium', 'Montes Apenninus', 'Apollo 15 site', 'Copernicus', 'Aristarchus', 'Oceanus Procellarum', 'Rupes Recta',
    'Tycho', 'Clavius', 'Mare Crisium', 'Tsiolkovskiy', 'Mare Moscoviense', 'South Pole-Aitken basin', "Chang'e 4 site", 'Shackleton', 'Mare Orientale'];
  const MOST = 8, CLOSE = 2.2;                   // largest zoom; zoom where the close-up map begins to show
  const named = n => PLACES.find(p => p[0] === n), far = p => Math.abs(p[3]) > 90;
  // Larger places are named first. Landing sites wait until there is room.
  const order = [...PLACES].sort((a, b) => weight(b) - weight(a));
  function weight(p) { return p[4] * (p[1] === 'ray' ? 6 : p[1] === 'sea' ? 1.5 : 1) + (p[1] === 'site' ? 60 : 0) + (STOPS.includes(p[0]) ? 150 : 0); }
  const KINDS = { sea: 'Sea', edge: 'Sea', crater: 'Crater', ray: 'Crater with bright rays', site: 'Landing site' };
  const kind = p => KINDS[p[1]] || (/^Montes/.test(p[0]) ? 'Mountains' : /^Rupes/.test(p[0]) ? 'Cliff' : /^(Vallis|Rima)/.test(p[0]) ? 'Valley' : /Gamma/.test(p[0]) ? 'Bright swirl' : 'Hollow');
  const where = p => p[1] === 'edge' ? 'on the edge of the side we see' : far(p) ? 'far side' : 'near side';
  const size = p => p[4] ? `, ${p[0].startsWith('South Pole') ? 'about ' : ''}${p[4].toLocaleString('en-US')} km ${/Montes|Rupes|Vallis|Rima/.test(p[0]) ? 'long' : 'across'}` : '';

  const at = { lat: 8, lon: 0, zoom: 1 };        // the place facing you; zoom 1 shows the whole moon
  let open = false, asked = 0, picture = null, pick = null, stop = -1, shown = '', flight = null, glide = null, hits = [], filter = '';
  const tiles = new Map();
  const box = () => ({ w: stage.clientWidth, h: stage.clientHeight });
  const radius = () => Math.min(stage.clientWidth, stage.clientHeight) / 2 * .94 * at.zoom;
  const wake = () => { if (open && !asked) asked = requestAnimationFrame(frame); };

  // ---- Close-up map: 32 tiles of 45 degrees, fetched when they come into view ----
  function closeUps(v, now) {
    const strength = clamp((at.zoom - CLOSE) / .8, 0, 1), { w, h } = box(), R = radius(), need = new Set();
    if (!strength) return [];
    for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
      const x = (i / 10 - .5) * w / R, y = (.5 - j / 10) * h / R, r = x * x + y * y;
      if (r >= .98) continue;
      const z = Math.sqrt(1 - r), [lat, lon] = Globe.place([0, 1, 2].map(k => v.right[k] * x + v.up[k] * y + v.toEye[k] * z));
      need.add(`${clamp(Math.floor((90 - lat) / 45), 0, 3)}-${clamp(Math.floor((lon + 180) / 45), 0, 7)}`);
    }
    const ready = [];
    for (const key of need) {
      let t = tiles.get(key);
      if (!t) {
        if (flight) continue;                    // do not fetch what is only flown over
        const [row, col] = key.split('-');
        t = { lon: col * 45 - 180, lat: 90 - row * 45, texture: null, born: 0, used: now }; tiles.set(key, t);
        picture.tile(`moon/map/${key}.jpg`).then(x => { t.texture = x; t.born = performance.now(); wake(); }, () => { setTimeout(() => tiles.delete(key), 5000); });
      }
      t.used = now;
      if (!t.texture) continue;
      const age = clamp((now - t.born) / 350, 0, 1); if (age < 1) wake();
      ready.push({ ...t, fade: strength * age });
    }
    const spare = [...tiles].filter(([k, t]) => t.texture && !need.has(k)).sort((a, b) => a[1].used - b[1].used);
    while (tiles.size > 14 && spare.length) { const [k, t] = spare.shift(); picture.drop(t.texture); tiles.delete(k); }
    return ready;
  }

  function frame(now) {
    asked = 0; if (!open) return;
    if (flight) {
      const t = still.matches ? 1 : clamp((now - flight.began) / flight.time, 0, 1), e = Globe.ease(t);
      [at.lat, at.lon] = Globe.between(flight.from, flight.to, e);
      at.zoom = Math.exp(Math.log(flight.zoom) * (1 - e) + Math.log(flight.goal) * e - Math.sin(Math.PI * e) * flight.dip);
      if (t === 1) flight = null;
      wake();
    } else if (glide) {
      const dt = Math.min(50, now - glide.last); glide.last = now;
      turn(glide.x * dt, glide.y * dt); const k = Math.exp(-dt / 280); glide.x *= k; glide.y *= k;
      if (Math.hypot(glide.x, glide.y) < .01) glide = null;
      wake();
    }
    at.lat = clamp(at.lat, -89, 89); at.lon = Globe.wrap(at.lon); at.zoom = clamp(at.zoom, 1, MOST);
    const v = Globe.view(at.lat, at.lon), { w, h } = box(); if (!w || !h) return;
    picture.draw(v, .94 * at.zoom, w, h, picture.loaded ? closeUps(v, now) : []);
    hits = Globe.mark(Globe.sheet(top, w, h), v, radius(), w, h, order.filter(p => fits(p) && (filter || weight(p) * at.zoom ** 1.5 > 200)), { pick });
    const side = Math.abs(at.lon) > 90 ? 180 : 0;
    for (const b of $('tour-side').children) b.setAttribute('aria-pressed', String(+b.dataset.lon === side));
    $('tour-zoom').children[0].disabled = at.zoom >= MOST - .01; $('tour-zoom').children[1].disabled = at.zoom <= 1.01;
  }
  function turn(dx, dy) { const R = radius() * Globe.D; at.lon -= dx / R / Math.max(.2, Math.cos(at.lat * Globe.D)); at.lat += dy / R; }
  function fly(lat, lon, goal) {
    const from = [at.lat, at.lon], gap = Globe.apart(from, [lat, lon]);
    glide = null; flight = { from, to: [lat, lon], zoom: at.zoom, goal, began: performance.now(), time: 700 + gap * 11, dip: Math.min(at.zoom, goal) > 1.5 ? Math.min(gap / 40, Math.log(Math.min(at.zoom, goal))) : 0 }; wake();
  }
  function zoomBy(k) { fly(at.lat, at.lon, clamp(at.zoom * k, 1, MOST)); flight.time = 250; }

  // ---- The card ----
  function card() {
    const name = pick ? pick[0] : 'Turn the moon'; if (name === shown) return; shown = name;
    $('tour-name').textContent = name;
    $('tour-size').textContent = pick ? `${kind(pick)}${size(pick)}, ${where(pick)}` : '';
    const lines = pick ? [pick[5], ...Facts.about(pick[0])] : ['Drag to turn it, pinch or scroll to zoom, and tap any name to read about it. Or take the tour: 18 stops, from the first landing to the far side.'];
    $('tour-about').replaceChildren(...lines.map(t => Object.assign(document.createElement('p'), { textContent: t })));
    $('tour-text').scrollTop = 0;
    const here = pick ? STOPS.indexOf(pick[0]) : -1; if (here >= 0) stop = here;
    $('tour-stop').textContent = here >= 0 ? `Stop ${here + 1} of ${STOPS.length}` : '';
    $('tour-back').style.visibility = stop > 0 ? '' : 'hidden';
    $('tour-next').textContent = stop < 0 ? 'Start the tour' : stop === STOPS.length - 1 ? 'Start again' : 'Next stop';
  }
  function choose(p, move = true) {
    if (filter && !fits(p)) { $('tour-kind').value = filter = ''; list(); }
    pick = p; card(); wake();
    if (move) fly(p[2], p[3], p[4] ? clamp(.75 * Globe.KM / p[4], 1, 6) : 5);
  }
  $('tour-next').onclick = () => choose(named(STOPS[(stop + 1) % STOPS.length]));
  $('tour-back').onclick = () => choose(named(STOPS[Math.max(0, stop - 1)]));
  for (const b of $('tour-side').children) b.onclick = () => fly(0, +b.dataset.lon, 1);
  $('tour-zoom').children[0].onclick = () => zoomBy(1.7); $('tour-zoom').children[1].onclick = () => zoomBy(1 / 1.7);

  // ---- The list ----
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function fits(p) { return !filter || (filter === 'far' ? far(p) : filter === 'sea' ? /sea|edge/.test(p[1]) : filter === 'crater' ? /crater|ray/.test(p[1]) : p[1] === filter); }
  function list() {
    const q = plain($('tour-search').value.trim()), found = PLACES.filter(p => fits(p) && (plain(p[0]).includes(q) || plain(p[5]).includes(q))).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
    $('tour-all').replaceChildren(...found.map(p => {
      const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span');
      b.type = 'button'; b.textContent = p[0]; s.textContent = `${kind(p)}, ${where(p)}`; b.append(s); b.onclick = () => { panel(false); choose(p); }; li.append(b); return li;
    }));
    if (!found.length) $('tour-all').textContent = 'No place by that name here.';
  }
  function panel(show) {
    if (!show && $('tour-list').contains(document.activeElement)) $('tour-places').focus({ preventScroll: true });
    $('tour-list').hidden = !show; $('tour-places').setAttribute('aria-expanded', String(show)); $('tour-places').textContent = show ? 'Close' : 'Places';
    if (show) { list(); if (matchMedia('(hover:hover)').matches) $('tour-search').focus(); }
  }
  $('tour-places').onclick = () => panel($('tour-list').hidden);
  $('tour-search').oninput = list; $('tour-kind').onchange = e => { filter = e.target.value; list(); wake(); };
  $('tour').addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('tour-list').hidden) panel(false); else if (pick) { pick = null; card(); wake(); } } });

  // ---- Touch, mouse, wheel and keys ----
  const down = new Map(); let moved = 0, spread = 0, track = [];
  const spot = e => { const r = top.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pinch = () => { const [a, b] = [...down.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
  // Zooms while the ground under one point stays put.
  function zoomAt(k, x, y) { const old = at.zoom, { w, h } = box(); at.zoom = clamp(at.zoom * k, 1, MOST); const f = 1 - at.zoom / old; turn((x - w / 2) * f, (y - h / 2) * f); wake(); }
  top.addEventListener('pointerdown', e => {
    if (e.button) return;
    top.setPointerCapture(e.pointerId); if (!down.size) { moved = 0; track = []; } else moved = 99;
    down.set(e.pointerId, spot(e)); flight = glide = null; top.classList.add('held');
  });
  top.addEventListener('pointermove', e => {
    if (!down.has(e.pointerId)) return;
    const was = down.get(e.pointerId), p = spot(e);
    if (down.size === 2) {
      const a = pinch(); down.set(e.pointerId, p); const b = pinch();
      turn(b.x - a.x, b.y - a.y); zoomAt(b.d / a.d, b.x, b.y); return;
    }
    down.set(e.pointerId, p); moved += Math.hypot(p.x - was.x, p.y - was.y);
    if (moved < 6 || down.size > 2) return;
    turn(p.x - was.x, p.y - was.y); track.push({ t: e.timeStamp, x: p.x, y: p.y }); if (track.length > 6) track.shift(); wake();
  });
  function up(e) {
    if (!down.delete(e.pointerId) || down.size) { track = []; return; }
    top.classList.remove('held');
    const a = track[0], b = track[track.length - 1];
    if (e.type === 'pointerup' && moved < 6) tap(spot(e), e.pointerType === 'mouse' ? 12 : 24);
    else if (!still.matches && a && b.t - a.t > 8 && e.timeStamp - b.t < 60) { glide = { x: (b.x - a.x) / (b.t - a.t), y: (b.y - a.y) / (b.t - a.t), last: performance.now() }; wake(); }
  }
  top.addEventListener('pointerup', up); top.addEventListener('pointercancel', up);
  function tap(s, reach) {
    const gap = o => Math.min(Math.hypot(s.x - o.X, s.y - o.Y), Math.hypot(Math.max(o.box[0] - s.x, 0, s.x - o.box[2]), Math.max(o.box[1] - s.y, 0, s.y - o.box[3])));
    const best = hits.map(o => [gap(o), o.p]).sort((a, b) => a[0] - b[0])[0];
    if (best && best[0] <= reach) choose(best[1]);
  }
  top.addEventListener('wheel', e => { e.preventDefault(); flight = glide = null; const s = spot(e); zoomAt(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -120, 120) * (e.ctrlKey ? .01 : .0025)), s.x, s.y); }, { passive: false });
  for (const g of ['gesturestart', 'gesturechange']) stage.addEventListener(g, e => e.preventDefault());       // no page zoom in Safari
  top.addEventListener('keydown', e => {
    const step = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key];
    if (step) { flight = glide = null; turn(...step); wake(); } else if (e.key === '+' || e.key === '=') zoomBy(1.5); else if (e.key === '-') zoomBy(1 / 1.5); else return;
    e.preventDefault();
  });
  new ResizeObserver(wake).observe(stage);

  return {
    visit(p) { pick = p; [at.lat, at.lon, at.zoom] = [p[2] * .6, p[3] - 30, 1]; if (open) choose(p); else { shown = ''; this.next = p; } },
    open() {
      open = true; card();
      if (!picture) {
        picture = MoonPicture($('tour-moon'), back);
        picture.ready.then(() => { $('tour-wait').textContent = picture.works ? '' : 'This browser cannot draw the moon.'; wake(); }, () => { $('tour-wait').textContent = 'The moon map did not load. Check your connection and reload.'; });
      }
      if (this.next) { const p = this.next; this.next = null; choose(p); }
      wake();
    },
    close() { open = false; flight = glide = null; down.clear(); panel(false); }
  };
}
