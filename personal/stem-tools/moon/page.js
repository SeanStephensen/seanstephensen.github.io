{
const $ = id => document.getElementById(id), DAY = Moon.DAY;
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const pad = n => String(n).padStart(2, '0');
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// ---- State ----
let cities = [
  ['Toronto, Ontario, Canada', 43.7, -79.42, 'America/Toronto'], ['Vancouver, British Columbia, Canada', 49.273, -123.122, 'America/Vancouver'],
  ['New York, New York, United States of America', 40.75, -73.98, 'America/New_York'], ['London, Westminster, United Kingdom', 51.5, -.117, 'Europe/London'],
  ['Tokyo, Japan', 35.685, 139.751, 'Asia/Tokyo'], ['Sydney, New South Wales, Australia', -33.92, 151.185, 'Australia/Sydney']];
const S = { ms: Date.now(), days: 92, from: null, northUp: false, names: true, pick: null, place: null, chosen: false };
const toPlace = c => ({ name: c[0], lat: c[1], lon: c[2], tz: c[3] });
function homeCity() {
  const now = zone => Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone, tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  // Some zones have two names, so compare the browser's own spelling when there is no direct match.
  const same = cities.some(c => c[3] === tz) ? tz : [...new Set(cities.map(c => c[3]))].find(z => { try { return now(z) === now(tz); } catch { return false; } });
  return toPlace(cities.find(c => c[3] === same) || cities.find(c => c[0].startsWith('Toronto')) || cities[0]);
}
function nearest(lat, lon) {
  const r = Math.PI / 180, d = c => Math.sin(lat * r) * Math.sin(c[1] * r) + Math.cos(lat * r) * Math.cos(c[1] * r) * Math.cos((lon - c[2]) * r);
  return cities.reduce((a, c) => d(c) > d(a) ? c : a);
}
const local = () => { const p = Moon.parts(S.ms, S.place.tz); return { ...p, min: p.hour * 60 + p.minute }; };
const fmt = (ms, o) => new Date(ms).toLocaleString('en-US', { timeZone: S.place.tz, ...o });
const clockText = ms => fmt(ms, { hour: 'numeric', minute: '2-digit' });
const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const compass = az => COMPASS[Math.round(az / 45) % 8];

// ---- The moon picture (WebGL) ----
const canvas = $('gl'), FILL = .92, MAX = .5586, MEAN = .5181;   // degrees across: closest, average
const BACK = [5 / 255, 18 / 255, 48 / 255];     // Deep Indigo
const picture = MoonPicture(canvas, BACK);
picture.ready.then(() => draw(), () => { $('labels').innerHTML = '<text x="16" y="28">The moon map did not load. Reload the page to try again.</text>'; });
let featureTimer, countText = '', fast = false;   // fast: a drag or playback is running
function drawMoon(m) {
  const size = canvas.clientWidth, v = Moon.view(S.ms, S.place, S.northUp), R = FILL * m.size / MAX;
  picture.draw(v, R);
  if (picture.loaded) $('mini').getContext('2d').drawImage(canvas, 0, 0, 88, 88);
  const list = Moon.visible(FEATURES, v), h = size / 2, X = f => h + f.x * R * h, Y = f => h - f.y * R * h;
  if (!list.some(f => f.name === S.pick)) S.pick = null;
  let out = `<circle cx="${h}" cy="${h}" r="${FILL * MEAN / MAX * h}" fill="none" stroke="#97acc8" stroke-dasharray="3 5" opacity=".75"/><text x="10" y="${size - 12}">Dashed ring: average size</text>`;
  const boxes = [[0, size - 28, 175, 28]], picked = list.filter(f => f.name === S.pick);
  const wanted = S.names ? [...picked, ...list.filter(f => f.name !== S.pick)] : picked, limit = size < 380 ? 9 : 15;
  let shown = 0;
  for (const f of wanted) {
    if (shown >= limit) break;
    const w = f.name.length * 6.8 + 10, x = X(f), y = Y(f), on = f.name === S.pick;
    // try right, left, below, above
    const spot = [[x + 7, y - 9], [x - 7 - w, y - 9], [x - w / 2, y + 7], [x - w / 2, y - 25]].map(([a, b]) => [a, b, w, 18])
      .find(b => b[0] > 2 && b[0] + b[2] < size - 2 && b[1] > 2 && b[1] + 18 < size - 2 && !boxes.some(o => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3]));
    if (!spot) continue;
    boxes.push(spot, [x - 5, y - 5, 10, 10]); shown++;
    out += `<circle cx="${x}" cy="${y}" r="${on ? 7 : 2.5}" fill="${on ? 'none' : '#fff'}" stroke="${on ? '#eeb480' : '#051230'}" stroke-width="${on ? 2.5 : .7}"/><text x="${spot[0] + 3}" y="${spot[1] + 14}"${on ? ' font-weight="600"' : ''}>${esc(f.name)}</text>`;
  }
  if (picture.works && !picture.loaded) out += `<text x="${h}" y="${h}" text-anchor="middle">Loading the moon map</text>`;
  if (!picture.works) out += `<text x="16" y="28">This browser cannot draw the moon (WebGL is off).</text>`;
  $('labels').innerHTML = out;

  countText = list.length ? `${list.length} of ${FEATURES.length} listed features are lit and facing you. Pick one to find it.` : 'Nothing listed is in sunlight right now. Try a few days later.';

  clearTimeout(featureTimer); featureTimer = setTimeout(() => drawFeatures(list, picked), fast ? 150 : 0);
}
// The written list waits for a pause in dragging, so the picture and graphs stay smooth.
function drawFeatures(list, picked) {
  const top = list.slice(0, 7), html = [...top, ...picked.filter(f => !top.includes(f))].map(f =>
    `<li><button data-f="${esc(f.name)}" aria-pressed="${f.name === S.pick}"><b>${esc(f.name)}</b> ${f.why ? `<em>${f.why}</em>` : ''}<br>${esc(f.note)}</button></li>`).join('');
  $('count').textContent = countText;
  if ($('feats').dataset.h !== html) { $('feats').dataset.h = html; const had = document.activeElement?.dataset?.f; $('feats').innerHTML = html; if (had) [...$('feats').querySelectorAll('button')].find(b => b.dataset.f === had)?.focus(); }
}
$('feats').onclick = e => { const b = e.target.closest('button'); if (b) { S.pick = S.pick === b.dataset.f ? null : b.dataset.f; draw(); } };

// ---- Cycle graphs ----
const CYCLES = [
  ['light', 'Light and shadow', 'How much of the face is sunlit. Repeats every 29.5 days.', 92],
  ['distance', 'Distance from Earth', 'Closer means bigger. Repeats every 27.6 days.', 92],
  ['face', 'Which part faces us', 'The small rocking that tips each edge into view. About 27 days.', 104],
  ['height', 'Highest point in the sky', 'How high it climbs each day from here. Repeats every 27.3 days.', 84],
  ['hours', 'Hours it is up', 'Pale bars show when the moon is above the horizon. The bars shift about 50 minutes later each day, in step with light and shadow. Tap to set date and time.', 178]];
$('cycles').innerHTML = CYCLES.map(([id, name, note]) => `<div class="cycle"><header><h3>${name}</h3><output id="o-${id}"></output></header><p>${note}</p><div class="plot" data-id="${id}"><svg id="g-${id}" role="img" aria-label="${name} over time"></svg></div></div>`).join('');
const LEFT = 46, RIGHT = 8, BASE = 20;
let G = null;            // what the graphs currently show
const RANGE = { light: [0, 1], distance: [355000, 408000], face: [-9, 9] };
const yOf = (id, v) => { const H = CYCLES.find(c => c[0] === id)[3] - BASE, [a, b] = id === 'height' ? G.high : RANGE[id]; return 7 + (H - 14) * (1 - (v - a) / (b - a)); };

function drawGraphs() {
  const W = $('g-light').clientWidth, key = [W, S.from, S.days, S.place.lat, S.place.lon, S.place.tz].join();
  if (G?.key === key) return;
  const d = new Date(S.from), day = i => Moon.fromLocal(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate() + i, 0, S.place.tz);
  const t0 = day(0), t1 = day(S.days), x = ms => LEFT + (W - LEFT - RIGHT) * (ms - t0) / (t1 - t0);
  const pts = Moon.curves(t0, t1, Math.min(500, Math.max(160, S.days * 3)), S.place.lat);
  const peaks = pts.map(p => p.peak), lo = Math.min(...peaks), hi = Math.max(...peaks);
  G = { key, t0, t1, W, x, points: Moon.turningPoints(t0, t1), high: [Math.floor(lo / 10) * 10, Math.max(Math.ceil(hi / 10) * 10, Math.floor(lo / 10) * 10 + 10)] };
  const full = Moon.fullMoons(t0, t1).filter(f => f.ms < t1);
  const near = Moon.apsides(t0, S.days, 0).filter(p => p.ms < t1);
  const line = (id, f, c, dash = '') => `<path d="M${pts.map(p => x(p.ms).toFixed(1) + ' ' + yOf(id, f(p)).toFixed(1)).join('L')}" fill="none" stroke="${c}" stroke-width="2" ${dash}/>`;
  const tick = (id, v, t) => `<text x="${LEFT - 7}" y="${yOf(id, v) + 4.5}" text-anchor="end">${t}</text>`;
  // date ticks: months for long spans, every 5th day for one month
  const ticks = []; let edge = -99;
  for (let i = 0; i < S.days; i++) {
    const ms = day(i), p = Moon.parts(ms + DAY / 2, S.place.tz);
    if (S.days < 40 ? i % 5 === 0 : S.days < 100 ? p.day === 1 || p.day === 15 : p.day === 1)
      if (x(ms) - edge > (S.days < 100 ? 58 : 36)) edge = x(ms), ticks.push([x(ms), fmt(ms + DAY / 2, S.days < 100 ? { month: 'short', day: 'numeric' } : { month: 'short' })]);
  }
  const frame = (id, H, body) => {
    const h = H - BASE, el = $('g-' + id);
    el.setAttribute('height', H); el.setAttribute('viewBox', `0 0 ${W} ${H}`);
    el.innerHTML = `<rect x="${LEFT}" width="${W - LEFT - RIGHT}" height="${h}" fill="var(--plot)"/>` + (id === 'hours' ? body : '')
      + full.map(f => `<path d="M${x(f.ms)} 0V${h}" stroke="${id === 'hours' ? '#fff' : 'var(--soft)'}" opacity=".45"/>`).join('') + (id === 'hours' ? '' : body)
      + ticks.map(([a, t]) => a > W - 34 ? '' : `<path d="M${a} ${h}v4" stroke="var(--soft)"/><text x="${a}" y="${H - 3}" text-anchor="${a < LEFT + 14 ? 'start' : 'middle'}">${t}</text>`).join('')
      + `<g id="m-${id}"></g>`;
  };
  const zero = yOf('light', 0), blue = 'var(--accent)';
  frame('light', 92, `<path d="M${x(t0)} ${zero}L${pts.map(p => x(p.ms).toFixed(1) + ' ' + yOf('light', p.lit).toFixed(1)).join('L')}L${x(t1)} ${zero}Z" fill="${blue}" opacity=".16"/>` + line('light', p => p.lit, blue) + tick('light', 1, 'Full') + tick('light', 0, 'New'));
  frame('distance', 92, line('distance', p => p.km, blue) + tick('distance', 405000, 'Far') + tick('distance', 357500, 'Near')
    + near.map(p => `<circle cx="${x(p.ms)}" cy="${yOf('distance', p.km)}" r="3" fill="${blue}"/>`).join(''));
  frame('face', 104, `<path d="M${LEFT} ${yOf('face', 0)}H${W - RIGHT}" stroke="var(--line)"/>` + line('face', p => p.east, blue) + line('face', p => p.north, 'var(--soft)', 'stroke-dasharray="5 4"')
    + tick('face', 6.5, '+6.5°') + tick('face', 0, '0°') + tick('face', -6.5, '−6.5°'));
  frame('height', 84, line('height', p => p.peak, blue) + tick('height', G.high[1], G.high[1] + '°') + tick('height', G.high[0], G.high[0] + '°'));
  // hours chart: one column per day
  const H = 178 - BASE, rows = Moon.hours(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), S.days, S.place), cw = (W - LEFT - RIGHT) / S.days;
  G.rows = rows;
  const col = (i, s, inset) => s.map(([a, b]) => `M${(LEFT + i * cw + inset).toFixed(2)} ${(a / 24 * H).toFixed(1)}h${(cw - 2 * inset).toFixed(2)}V${(b / 24 * H).toFixed(1)}h${(-(cw - 2 * inset)).toFixed(2)}z`).join('');
  const all = (k, c) => `<path d="${rows.map((r, i) => col(i, r[k], -.2)).join('')}" fill="${c}"/>`, gapx = cw > 9 ? 1.2 : cw > 5 ? .6 : 0;
  frame('hours', 178, `<rect x="${LEFT}" width="${W - LEFT - RIGHT}" height="${H}" fill="var(--dusk)"/>` + all('day', 'var(--day)') + all('dark', 'var(--night)')
    + rows.map((r, i) => `<path d="${col(i, r.up, gapx)}" fill="var(--up)" opacity="${(.22 + .74 * r.lit).toFixed(2)}"/>`).join('')
    + [[0, '12 AM', 11], [6, '6 AM', 4], [12, 'Noon', 4], [18, '6 PM', 4], [24, '12 AM', -1]].map(([h, t, dy]) => `<text x="${LEFT - 6}" y="${h / 24 * H + dy}" text-anchor="end">${t}</text>`).join(''));
}

function drawMarkers(m) {
  const x = G.x(S.ms), l = local(), H = id => CYCLES.find(c => c[0] === id)[3] - BASE;
  const put = (id, ys) => { $('m-' + id).innerHTML = `<path d="M${x} 0V${H(id)}" stroke="var(--mark)" stroke-width="1.5"/>` + ys.map(y => `<circle cx="${x}" cy="${y}" r="5" fill="var(--mark)" stroke="var(--bg)" stroke-width="1.5"/>`).join(''); };
  const peak = Moon.peakAt(S.ms, S.place.lat), pos = Moon.position(S.ms, G.points);
  put('light', [yOf('light', (1 - Math.cos(m.angle * Math.PI / 180)) / 2)]); put('distance', [yOf('distance', m.km)]);
  put('face', [yOf('face', m.east), yOf('face', m.north)]); put('height', [yOf('height', peak)]); put('hours', [l.min / 1440 * H('hours')]);
  const day = p => `day ${Math.floor(p.day) + 1} of ${p.of.toFixed(1)}`;
  $('o-light').textContent = `${m.name}, ${Math.round(m.lit * 100)}% lit, ${day(pos.light)}`;
  $('o-distance').textContent = `${Math.round(m.km).toLocaleString('en-US')} km, ${day(pos.distance)}`;
  $('o-face').innerHTML = `<span style="color:var(--accent)">${Math.abs(m.east).toFixed(1)}° ${m.east >= 0 ? 'east' : 'west'}</span>, ${Math.abs(m.north).toFixed(1)}° ${m.north >= 0 ? 'north' : 'south'} (dashed)`;
  $('o-height').textContent = peak > 0 ? `${Math.round(peak)}° today` : 'Never rises today';
  const row = G.rows.find((r, i) => S.ms >= r.ms && (i === G.rows.length - 1 || S.ms < G.rows[i + 1].ms));
  const hm = h => { const t = Math.round(h * 60) % 1440; return `${Math.floor(t / 60) % 12 || 12}:${pad(t % 60)} ${t < 720 ? 'AM' : 'PM'}`; };
  $('o-hours').textContent = !row?.up.length ? 'Not up today' : row.up[0][0] === 0 && row.up[0][1] === 24 ? 'Up all day'
    : 'Up ' + row.up.map(([a, b], i) => a === 0 ? `until ${hm(b)}` : b === 24 && i ? `then from ${hm(a)}` : b === 24 ? `from ${hm(a)}` : `${hm(a)} to ${hm(b)}`).join(', ');
}

// ---- Sky ----
function drawSky(m) {
  const box = $('skyplot'), W = box.clientWidth, H = Math.round(clamp(W * .42, 200, 300)), ground = H - 34, l = local();
  const mid = S.place.lat >= 0 ? 180 : 0, X = az => ((az - mid + 540) % 360) / 360 * W, Y = alt => ground - alt / 95 * (ground - 8);
  const t0 = Moon.fromLocal(l.year, l.month, l.day, 0, S.place.tz), key = [W, t0, S.place.lat, S.place.lon].join();
  if (drawSky.key !== key) {
    drawSky.key = key;
    let d = '', last = null; const marks = [];
    for (let i = 0; i <= 72; i++) {
      const h = Moon.horizon(Astronomy.Body.Moon, t0 + i * 12e5, S.place), x = X(h.az), y = Y(h.alt);
      if (h.alt < -1) { last = null; continue; }
      d += `${last === null || Math.abs(x - last) > W / 3 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`; last = x;
      if (i % 9 === 0 && i < 72 && h.alt > 3) marks.push([x, y, clockText(t0 + i * 12e5).replace(':00', '')]);
    }
    drawSky.path = `<path d="${d}" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8"/>` + marks.map(([x, y, t]) => `<circle cx="${x}" cy="${y}" r="2.5" fill="#fff"/><text x="${clamp(x, 24, W - 24)}" y="${y < 30 ? y + 19 : y - 9}" text-anchor="middle" style="fill:#fff">${t}</text>`).join('');
  }
  const s = m.sun.alt, sky = s > 0 ? '#5d7596' : s > -6 ? '#3d5076' : s > -12 ? '#1d2c54' : '#030a1d', r = 9;
  const dirs = [0, 45, 90, 135, 180, 225, 270, 315].filter((a, i) => W > 480 || i % 2 === 0).map(a => { const x = X(a); return `<text x="${clamp(x, 8, W - 8)}" y="${H - 11}" text-anchor="${x < 20 ? 'start' : x > W - 20 ? 'end' : 'middle'}" style="fill:#fff">${{ 0: 'North', 45: 'NE', 90: 'East', 135: 'SE', 180: 'South', 225: 'SW', 270: 'West', 315: 'NW' }[a]}</text>`; }).join('');
  const body = (p, fill, name) => p.alt < -1 ? '' : `<circle cx="${X(p.az)}" cy="${Y(p.alt)}" r="${r}" fill="${fill}" stroke="${name === 'Moon' ? '#cc1236' : 'none'}" stroke-width="2.5"/>` + (name === 'Sun' ? `<text x="${X(p.az)}" y="${Y(p.alt) + 25}" text-anchor="middle" style="fill:#fff">Sun</text>` : '');
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Path of the moon across the sky on this day"><rect width="${W}" height="${H}" fill="${sky}"/>${drawSky.path}${body(m.sun, '#eeb480', 'Sun')}${body(m.moon, '#f1f3f4', 'Moon')}<rect y="${ground}" width="${W}" height="${H - ground}" fill="#16223f"/>${dirs}</svg>`;
  $('skysay').textContent = m.moon.alt > 0 ? `At ${clockText(S.ms)}: ${Math.round(m.moon.alt)}° up in the ${compass(m.moon.az)}${m.sun.alt > 0 ? ', in daylight' : ''}. The dashed line is its path today.` : `Below the horizon at ${clockText(S.ms)}. The dashed line is its path today.`;
}

// ---- Events ----
let eventTimer, eventKey;
function drawEvents() {
  const key = [S.ms, S.place.lat, S.place.lon].join(); if (key === eventKey) return; eventKey = key;
  const year = local().year;
  $('events').innerHTML = Moon.events(S.ms, S.place).map(e => {
    const other = Moon.parts(e.ms, S.place.tz).year !== year;
    return `<li><button data-ms="${e.ms}"><span>${e.name}</span><span>${fmt(e.ms, { month: 'short', day: 'numeric', ...(other ? { year: 'numeric' } : { weekday: 'short' }) })}, ${clockText(e.ms)}</span><span>${e.note}</span></button></li>`;
  }).join('');
}
// Round up so the moment is just past the event and the next one shows.
$('events').onclick = e => { const b = e.target.closest('button'); if (b) go(Math.ceil(b.dataset.ms / 6e4) * 6e4); };

// ---- Everything ----
let queued = false, skySeen = true;       // the sky is only redrawn while it is on screen
function draw() { if (!queued && !$('page').hidden) { queued = true; requestAnimationFrame(() => { queued = false; paint(); }); } }
function paint() {
  const l = local(), today = Date.UTC(l.year, l.month - 1, l.day);
  if (S.from === null || today < S.from || today >= S.from + S.days * DAY) S.from = today - Math.round(S.days * .25) * DAY;
  const m = Moon.moment(S.ms, S.place), set = (id, v) => { if (document.activeElement !== $(id) || !$(id).dataset.typing) $(id).value = v; };
  set('date', `${l.year}-${pad(l.month)}-${pad(l.day)}`); set('time', `${pad(l.hour)}:${pad(l.minute)}`); $('clock').value = l.min;
  set('city', S.place.name); set('lat', S.place.lat); set('lon', S.place.lon);
  drawMoon(m); drawGraphs(); drawMarkers(m); if (skySeen) drawSky(m);
  const pct = Math.round((m.size / MEAN - 1) * 100);
  $('say').textContent = `${m.name}, ${Math.round(m.lit * 100)}% lit, ${pct === 0 ? 'average size' : `${Math.abs(pct)}% ${pct > 0 ? 'bigger' : 'smaller'} than average`}. ${m.moon.alt > 0 ? `${Math.round(m.moon.alt)}° up in the ${compass(m.moon.az)}.` : 'Below the horizon right now.'}`;
  clearTimeout(eventTimer); if (!playing) eventTimer = setTimeout(drawEvents, 200);
  document.querySelectorAll('#span button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.days === S.days));
  $('tilt').setAttribute('aria-pressed', !S.northUp); $('north').setAttribute('aria-pressed', S.northUp); $('names').setAttribute('aria-pressed', S.names);
}
const LOW = Date.UTC(1900, 1, 1), HIGH = Date.UTC(2099, 10, 1);
function go(ms) { if (Number.isFinite(ms)) { S.ms = clamp(ms, LOW, HIGH); draw(); } }
function shiftDays(n) { const l = local(); go(Moon.fromLocal(l.year, l.month, l.day + n, l.min, S.place.tz)); }

for (const id of ['date', 'time', 'city', 'lat', 'lon']) {
  $(id).addEventListener('input', () => $(id).dataset.typing = 1);
  $(id).addEventListener('blur', () => { delete $(id).dataset.typing; draw(); });
}
const typed = () => { const [y, mo, d] = $('date').value.split('-').map(Number), [h, mi] = $('time').value.split(':').map(Number); if (y > 1899 && y < 2100 && $('time').value) { stop(); go(Moon.fromLocal(y, mo, d, h * 60 + mi, S.place.tz)); } };
$('date').onchange = $('time').onchange = typed;
$('clock').oninput = e => { stop(); const l = local(); go(Moon.fromLocal(l.year, l.month, l.day, +e.target.value, S.place.tz)); };
$('now').onclick = () => { stop(); S.from = null; go(Date.now()); };
document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => { stop(); const n = +b.dataset.step; Math.abs(n) === 1440 ? shiftDays(n / 1440) : go(S.ms + n * 6e4); });
document.querySelectorAll('#span button').forEach(b => b.onclick = () => { S.days = +b.dataset.days; S.from = null; draw(); });
$('tilt').onclick = () => { S.northUp = false; draw(); }; $('north').onclick = () => { S.northUp = true; draw(); };
$('names').onclick = () => { S.names = !S.names; draw(); };

let playing = 0;
function stop() { clearInterval(playing); playing = 0; $('play').textContent = 'Play'; fast = false; }
$('play').onclick = () => { if (playing) { stop(); draw(); } else { playing = setInterval(() => shiftDays(1), 140); $('play').textContent = 'Pause'; fast = true; } };

// Place
// Tells anything outside this file, such as the app, which place is in use.
const placed = () => dispatchEvent(new CustomEvent('moon-place', { detail: S.place }));
function setPlace(p) { S.place = p; S.chosen = true; placed(); try { localStorage.setItem('moon-place', JSON.stringify(p)); } catch {} draw(); }
// Search ignores accents and punctuation, and knows short forms: "Vernon bc", "Portland OR", "York UK".
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase().replace(/[^\p{L}\p{N}\n]+/gu, ' ');
let index = null, shorts = null;
function buildIndex() {
  const names = plain(cities.map(c => c[0].replace(/\n/g, ' ')).join('\n')).split('\n');
  index = names.map((n, i) => ` ${n.trim()} ${shorts ? shorts[i] : ''} `);
}
function matches(text) {
  const words = plain(text).trim().split(' ').filter(Boolean); if (words.join('').length < 2) return [];
  if (!index) buildIndex();
  const first = [], inName = [], rest = [], whole = ' ' + words[0] + ' ';
  for (let i = 0; i < index.length; i++) {
    const t = index[i]; if (!words.every(w => t.includes(' ' + w))) continue;
    if (t.startsWith(' ' + words[0])) (t.startsWith(whole) ? first : inName).push(i); else rest.push(i);
  }
  return [...first, ...inName, ...rest].slice(0, 8).map(i => cities[i]);
}
$('city').addEventListener('input', e => {
  const exact = cities.find(c => c[0] === e.target.value);
  if (exact) { delete $('city').dataset.typing; return setPlace(toPlace(exact)); }
  suggest(matches(e.target.value));
});
$('city').addEventListener('focus', e => { e.target.select(); if (!index) setTimeout(buildIndex, 50); });
let options = [], active = 0;
function suggest(list) {
  options = list; active = 0; const box = $('cities'), open = list.length > 0;
  box.hidden = !open; $('city').setAttribute('aria-expanded', open);
  box.innerHTML = list.map((c, i) => `<li role="option" id="city-${i}" aria-selected="${i === 0}">${esc(c[0])}</li>`).join('');
  open ? $('city').setAttribute('aria-activedescendant', 'city-0') : $('city').removeAttribute('aria-activedescendant');
}
function choose(i) { const c = options[i]; suggest([]); delete $('city').dataset.typing; if (c) setPlace(toPlace(c)); $('city').blur(); }
$('city').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); choose(active); }
  else if (e.key === 'Escape') $('city').blur();
  else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length) {
    e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    [...$('cities').children].forEach((li, i) => { li.setAttribute('aria-selected', i === active); if (i === active) li.scrollIntoView({ block: 'nearest' }); });
    $('city').setAttribute('aria-activedescendant', 'city-' + active);
  }
});
$('city').addEventListener('blur', () => suggest([]));
$('cities').addEventListener('pointerdown', e => e.preventDefault());   // keep focus until the tap lands
$('cities').addEventListener('click', e => { const li = e.target.closest('li'); if (li) choose([...$('cities').children].indexOf(li)); });
$('lat').onchange = $('lon').onchange = () => {
  const lat = parseFloat($('lat').value), lon = parseFloat($('lon').value);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return;
  delete $('lat').dataset.typing; delete $('lon').dataset.typing;
  const c = nearest(lat, lon); setPlace({ name: 'Near ' + c[0], lat, lon, tz: c[3] });
};

// Location. Browsers refuse it inside another page's frame, so the button only appears when this page is on its own site.
if (window.top === window.self && window.isSecureContext && navigator.geolocation) $('gps').hidden = false;
const note = text => { $('placenote').textContent = text; $('placenote').hidden = !text; };
$('gps').onclick = () => {
  note('Finding your location'); $('gps').disabled = true;
  const done = text => { note(text); $('gps').disabled = false; };
  navigator.geolocation.getCurrentPosition(p => {
    const lat = +p.coords.latitude.toFixed(3), lon = +p.coords.longitude.toFixed(3), c = nearest(lat, lon);
    done(''); setPlace({ name: 'Near ' + c[0], lat, lon, tz: c[3] });
  }, e => done(e.code === 1 ? 'Location is turned off for this page. Allow it in your browser settings, or type a town.' : 'Your location could not be found. Try again, or type a town.'), { timeout: 12000, maximumAge: 3e5 });
};

// Graph dragging: side to side changes the date and keeps the clock time.
$('cycles').addEventListener('pointerdown', e => {
  const plot = e.target.closest('.plot'); if (!plot || e.button) return;
  stop(); const box = plot.getBoundingClientRect(), hours = plot.dataset.id === 'hours', touch = e.pointerType === 'touch', start = local().min;
  const x0 = e.clientX; let moved = false;
  const move = (ev, tap) => {
    const i = clamp(Math.floor((ev.clientX - box.left - LEFT) / (box.width - LEFT - RIGHT) * S.days), 0, S.days - 1), d = new Date(S.from + i * DAY);
    const min = hours && (tap || !touch) ? clamp(Math.round((ev.clientY - plot.getBoundingClientRect().top) / (178 - BASE) * 288) * 5, 0, 1435) : start;
    go(Moon.fromLocal(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), min, S.place.tz));
  };
  if (!touch) { move(e, true); e.preventDefault(); }
  const on = ev => { if (Math.abs(ev.clientX - x0) > 4) moved = true; if (moved) { fast = true; move(ev); } };
  const off = ev => { fast = false; draw(); if (touch && !moved && ev.type === 'pointerup') move(ev, true); removeEventListener('pointermove', on); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); };
  addEventListener('pointermove', on); addEventListener('pointerup', off); addEventListener('pointercancel', off);
});

function start(d) {
  let saved; try { saved = JSON.parse(localStorage.getItem('moon-place')); } catch {}
  const good = p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && typeof p.tz === 'string';
  if (d && good(d.place)) Object.assign(S, d); else if (good(saved)) { S.place = saved; S.chosen = true; }
  S.place ||= homeCity(); placed();
  paint(); route();
  new IntersectionObserver(es => { skySeen = es[es.length - 1].isIntersecting; if (skySeen) draw(); }, { rootMargin: '150px' }).observe($('sky'));
  const resize = new ResizeObserver(draw); resize.observe($('disc')); resize.observe($('cycles'));
  // cities.txt: line 1 time zones, line 2 regions with short forms, then name|region|latitude|longitude|zone, largest first.
  const list = fetch('moon/cities.txt').then(r => r.ok ? r.text() : Promise.reject()).then(t => {
    const lines = t.trim().split('\n'), zones = lines[0].split(';'), regions = lines[1].split(';').map(r => r.split('='));
    shorts = [];
    cities = lines.slice(2).map(l => { const [n, r, lat, lon, z] = l.split('|'); shorts.push(regions[r][1].toLowerCase()); return [`${n}, ${regions[r][0]}`, +lat, +lon, zones[z]]; });
    index = null; if (!S.chosen) { S.place = homeCity(); placed(); draw(); }
    if (!$('cities').hidden || $('city').dataset.typing) suggest(matches($('city').value));
  }).catch(() => {});
  Promise.all([picture.ready, S.chosen ? null : list]).then(() => requestAnimationFrame(() => requestAnimationFrame(Loading.ready)));
}
// ---- Moon facts page ----
// The moon turns slowly. When a fact is about a place, the moon turns to it, stops, and rings it.
const spin = { picture: null, lat: 0, lon: 0, last: 0, on: false, places: [], from: null, began: 0, drawn: '' };
const still = matchMedia('(prefers-reduced-motion: reduce)');
const TURN = 120;                                // seconds for one full turn
function spinFrame(now) {
  if (!spin.on) return;
  const step = Math.min(100, now - spin.last) / 1000, goal = spin.places.length && Globe.middle(spin.places);
  spin.last = now;
  let part = 1;
  if (goal) {
    part = still.matches ? 1 : clamp((now - spin.began) / 1400, 0, 1);
    [spin.lat, spin.lon] = Globe.between(spin.from, goal, Globe.ease(part));
  } else if (!still.matches) { spin.lon -= step * 360 / TURN; spin.lat *= Math.exp(-step * 1.5); } else spin.lat = 0;
  const key = [spin.lat.toFixed(3), spin.lon.toFixed(3), $('globe').clientWidth, spin.picture.loaded, part, spin.places.map(p => p[0])].join();
  if (key !== spin.drawn) {
    spin.drawn = key;
    const v = Globe.view(spin.lat, spin.lon), size = $('globe').clientWidth;
    spin.picture.draw(v, .97);
    const x = Globe.sheet($('rings'), size, size);
    x.globalAlpha = clamp(part * 3 - 2, 0, 1);
    Globe.mark(x, v, size / 2 * .97, size, size, spin.places, { ring: true });
  }
  requestAnimationFrame(spinFrame);
}
function nextFact() {
  const f = Facts.next(), box = $('fact');
  $('fact-kind').textContent = f.kind; $('fact-text').textContent = f.text;
  spin.places = f.places.map(n => PLACES.find(p => p[0] === n)); spin.from = [spin.lat, spin.lon]; spin.began = performance.now();
  $('fact-tour').hidden = !f.places.length;
  box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
}
// ---- Find moon now ----
function moonNow(ms, place) {                    // a small round picture of the moon as it looks from there
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 180;
  x.beginPath(); x.arc(90, 90, 89, 0, 7); x.clip(); x.fillStyle = '#b6bfc1'; x.fillRect(0, 0, 180, 180);
  if (picture.loaded) { picture.draw(Moon.view(ms, place, false), .985, 180); x.drawImage(canvas, 0, 0, 180, 180); }
  return c;
}
const finder = FindMoon({
  place: () => S.place, picture: moonNow,
  near(lat, lon) { const c = nearest(lat, lon); return { name: 'your location', lat, lon, tz: c[3] }; }
});

// ---- Moon tour ----
const tour = MoonTour({ back: BACK, still });

// ---- Views: the tool, #moon-facts, #moon-tour and #find-moon ----
const VIEWS = { '#moon-facts': ['facts', 'Moon facts'], '#moon-tour': ['tour', 'Moon tour'], '#find-moon': ['finder', 'Find moon now'], '': ['page', 'Moon cycles'] };
let backTo = 0, showing = '';
function route() {
  const want = location.hash in VIEWS ? location.hash : '';
  if (want === showing) return;
  if (!showing) { backTo = scrollY; stop(); }
  if (showing === '#find-moon') finder.close();
  if (showing === '#moon-tour') tour.close();
  showing = want; spin.on = want === '#moon-facts';
  for (const view of ['#moon-facts', '#moon-tour', '']) $(VIEWS[view][0]).hidden = want !== view;
  document.title = VIEWS[want][1];
  if (want === '#find-moon') finder.open();
  if (want === '#moon-tour') tour.open();
  scrollTo(0, want ? 0 : backTo);
  if (!want) return draw();
  if (!spin.on) return;
  if (!$('fact-text').textContent) nextFact();
  if (!spin.picture) {
    spin.picture = MoonPicture($('globe'), BACK);
    spin.picture.ready.catch(() => {}).then(() => { $('globe').classList.add('in'); });
  }
  spin.last = performance.now(); requestAnimationFrame(spinFrame);
}
$('next').onclick = nextFact;
$('fact-tour').onclick = () => tour.visit(spin.places[0]);
addEventListener('hashchange', route);

start();
}
