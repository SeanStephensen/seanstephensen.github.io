import { RULES, FOOT, IDEAL, POINTS, TAPE, RAMP, off, shade, marks, score, fromPoints, fromTape, unlikely, clean, extras, asFraction } from './ratios.js';
import { sheet, guide, wire, measureMap } from './figure.js';
import * as pose from './pose.js';
import * as board from './board.js';

const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// ---------- paper, sound, screens ----------
{ // Parchment grain, painted once.
  const c = el('canvas', { width: 420, height: 420 }), g = c.getContext('2d');
  g.fillStyle = '#ead8b4'; g.fillRect(0, 0, 420, 420);
  for (let i = 0; i < 1500; i++) { g.strokeStyle = `rgba(${i % 3 ? '120,70,30' : '255,248,225'},${Math.random() * .11})`; const x = Math.random() * 420, y = Math.random() * 420; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.random() * 14 - 7, y + Math.random() * 5 - 2); g.stroke(); }
  document.body.style.background = `radial-gradient(ellipse at 50% 30%,transparent 55%,#b07a4355),url(${c.toDataURL('image/png')})`;
}
let ac = null, loud = true;
try { loud = localStorage.getItem('vitruvian-sound') !== 'off'; } catch {}
const showSound = () => { $('sound').textContent = loud ? 'SOUND ON' : 'SOUND OFF'; $('sound').setAttribute('aria-pressed', loud); };
showSound();
$('sound').onclick = () => { loud = !loud; try { localStorage.setItem('vitruvian-sound', loud ? 'on' : 'off'); } catch {} showSound(); beep(660); };
function beep(hz, ms = 80, wait = 0) {
  if (!loud) return;
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume?.();
    const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + wait / 1000;
    o.type = 'square'; o.frequency.value = hz; v.gain.setValueAtTime(.07, t); v.gain.setValueAtTime(0, t + ms / 1000);
    o.connect(v).connect(ac.destination); o.start(t); o.stop(t + ms / 1000 + .02);
  } catch {}
}
let screen = 'title', result = null;
function show(name) {
  if (screen === 'camera' && name !== 'camera') stopCamera();
  if (screen === 'adjust' && name !== 'adjust') wipe();
  screen = name;
  for (const s of document.querySelectorAll('main>section')) s.hidden = s.id !== 's-' + name;
  if (name === 'board') drawBoard();
  if (name === 'tape') pickField('height');
  scrollTo(0, 0);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-to]'); if (b) { beep(520); show(b.dataset.to); } });
$('home').onclick = () => show('title');
$('hero').innerHTML = sheet();
$('pose').innerHTML = guide();

// ---------- the photo: one canvas in memory, nowhere else ----------
const photo = $('photo'), ink = photo.getContext('2d', { willReadFrequently: true });
let pts = null, sel = 0, job = 0, todo = new Set(); // todo: points still sitting where the blank template put them

function wipe() {
  job++;
  ink.clearRect(0, 0, photo.width, photo.height);
  photo.width = photo.height = 0;               // frees the pixels
  const l = $('loupe'); l.width = l.width;      // the close-up too
  pts = null; $('file').value = ''; $('marks').replaceChildren(); $('busy').hidden = true;
  return photo.width === 0;
}
addEventListener('pagehide', () => { wipe(); stopCamera(); });

function takeIn(source, w, h) {
  const k = Math.min(1, 1600 / Math.max(w, h));
  wipe();
  photo.width = Math.round(w * k); photo.height = Math.round(h * k);
  ink.drawImage(source, 0, 0, photo.width, photo.height); // before show(), which turns the camera off
  show('adjust');
  layout(); locate();
}
$('file').onchange = async () => {
  const file = $('file').files[0]; if (!file) return;
  $('guide-msg').textContent = '';
  try {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch {
      const url = URL.createObjectURL(file), img = new Image();
      try { img.src = url; await img.decode(); bmp = await createImageBitmap(img); } finally { URL.revokeObjectURL(url); img.src = ''; }
    }
    takeIn(bmp, bmp.width, bmp.height); bmp.close();
  } catch { $('guide-msg').textContent = 'That file did not open as a picture. Try a JPEG or PNG.'; }
  $('file').value = '';
};

async function locate() {
  const me = ++job, W = photo.width, H = photo.height;
  $('busy').hidden = false; $('adj-msg').textContent = ''; $('calc').disabled = true;
  let found = null, broke = false;
  const bar = p => { $('busy-b').style.width = p * 100 + '%'; $('busy-t').textContent = p < 1 ? `Sharpening the chalk, ${Math.round(p * 100)}%` : 'Finding your joints'; };
  try { await pose.load(bar); if (me !== job) return; await new Promise(r => setTimeout(r, 60)); found = await pose.find(photo); }
  catch (e) { broke = true; console.warn('Point finder unavailable:', e); }
  if (me !== job) return;
  pts = found ? found.points : pose.standard(W, H);
  $('busy').hidden = true; $('calc').disabled = false;
  $('adj-msg').textContent = found ? (found.tips.length ? found.tips.join(' ') + ' You can carry on, but a new photo will score more fairly.' : '')
    : broke ? 'The automatic point finder could not run here. Drag each point into place.' : 'No body found in this photo. Drag each point into place, or try another photo.';
  todo = new Set(found ? [] : POINTS.map(p => p.k));
  sel = 0; drawMarks(); beep(780); beep(1040, 90, 100);
}

// ---------- dragging ----------
const stage = $('stage'), svg = $('marks');
const BONES = [['crown', 'chin'], ['chin', 'notch'], ['notch', 'nipple'], ['shoL', 'shoR'], ['shoL', 'elbL'], ['elbL', 'wriL'], ['wriL', 'tipL'], ['shoR', 'elbR'], ['elbR', 'wriR'], ['wriR', 'tipR'], ['nipple', 'groin'], ['hipL', 'hipR'], ['groin', 'kneL'], ['groin', 'kneR'], ['kneL', 'sole'], ['kneR', 'sole']];
function layout() {
  if (!photo.width) return;
  const box = stage.parentElement.clientWidth, k = Math.min(box / photo.width, innerHeight * .6 / photo.height);
  stage.style.width = photo.width * k + 'px'; stage.style.height = photo.height * k + 'px';
  if (pts) drawMarks();
}
new ResizeObserver(layout).observe(stage.parentElement);
function drawMarks() {
  if (!pts) return;
  const W = photo.width, H = photo.height, u = W / Math.max(1, stage.clientWidth), at = k => pts[k];
  const c = at('crown'), s = at('sole'), T = Math.hypot(s.x - c.x, s.y - c.y), turn = Math.atan2(c.x - s.x, s.y - c.y) * 180 / Math.PI, cx = (at('tipL').x + at('tipR').x) / 2;
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `<g transform="rotate(${turn} ${s.x} ${s.y})" fill="none" stroke="#fff6e2" stroke-width="${1.5 * u}" opacity=".7"><rect x="${cx - T / 2}" y="${s.y - T}" width="${T}" height="${T}"/><circle cx="${cx}" cy="${s.y - T * .606}" r="${T * .606}"/></g>`
    + BONES.map(([a, b]) => `<path d="M${at(a).x} ${at(a).y}L${at(b).x} ${at(b).y}" stroke="#fff6e2" stroke-width="${4 * u}"/><path d="M${at(a).x} ${at(a).y}L${at(b).x} ${at(b).y}" stroke="#a23a1f" stroke-width="${2 * u}"/>`).join('')
    + POINTS.map((p, i) => i === sel ? '' : `<circle cx="${at(p.k).x}" cy="${at(p.k).y}" r="${5.5 * u}" fill="#fff6e2" stroke="#6a1413" stroke-width="${2 * u}"/>`).join('');
  const q = at(POINTS[sel].k);
  svg.innerHTML += `<circle cx="${q.x}" cy="${q.y}" r="${13 * u}" fill="none" stroke="#3a1c13" stroke-width="${6 * u}"/><circle cx="${q.x}" cy="${q.y}" r="${13 * u}" fill="none" stroke="#ffd9a8" stroke-width="${3 * u}"/><circle cx="${q.x}" cy="${q.y}" r="${2 * u}" fill="#ffd9a8"/>`;
  $('pt-n').textContent = `${sel + 1}/${POINTS.length}`; $('pt-name').textContent = POINTS[sel].name; $('pt-tip').textContent = POINTS[sel].tip;
  const g = $('loupe').getContext('2d'), r = 130 * u / 3.2;
  g.fillStyle = '#3a1c13'; g.fillRect(0, 0, 260, 260);
  g.drawImage(photo, q.x - r / 2, q.y - r / 2, r, r, 0, 0, 260, 260);
  for (const [col, w] of [['#3a1c13', 5], ['#ffd9a8', 2]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(130, 0); g.lineTo(130, 112); g.moveTo(130, 148); g.lineTo(130, 260); g.moveTo(0, 130); g.lineTo(112, 130); g.moveTo(148, 130); g.lineTo(260, 130); g.stroke(); }
}
function move(x, y) { const q = pts[POINTS[sel].k]; q.x = Math.max(0, Math.min(photo.width, x)); q.y = Math.max(0, Math.min(photo.height, y)); todo.delete(POINTS[sel].k); drawMarks(); }
let drag = null;
stage.addEventListener('pointerdown', e => {
  if (!pts || !$('busy').hidden) return;
  const b = stage.getBoundingClientRect(), u = photo.width / stage.clientWidth, x = (e.clientX - b.left) * u, y = (e.clientY - b.top) * u;
  let best = -1, far = 46 * u;
  POINTS.forEach((p, i) => { const d = Math.hypot(pts[p.k].x - x, pts[p.k].y - y) - (i === sel ? 10 * u : 0); if (d < far) { far = d; best = i; } });
  if (best < 0) return;
  sel = best; const q = pts[POINTS[sel].k];
  drag = { x, y, qx: q.x, qy: q.y, u, b }; stage.setPointerCapture(e.pointerId); drawMarks(); e.preventDefault();
});
// The point moves with the finger rather than jumping under it, so it stays visible.
stage.addEventListener('pointermove', e => { if (drag && pts) move(drag.qx + (e.clientX - drag.b.left) * drag.u - drag.x, drag.qy + (e.clientY - drag.b.top) * drag.u - drag.y); });
for (const n of ['pointerup', 'pointercancel']) stage.addEventListener(n, () => { drag = null; });
const nudge = (dx, dy) => { if (!pts) return; const q = pts[POINTS[sel].k], u = Math.max(1, photo.width / stage.clientWidth); move(q.x + dx * u, q.y + dy * u); };
for (const b of document.querySelectorAll('.pad button')) {
  const [x, y] = b.dataset.n.split(',').map(Number); let t;
  b.addEventListener('pointerdown', () => { clearInterval(t); t = setInterval(() => nudge(x, y), 110); });
  for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, () => clearInterval(t));
  b.onclick = () => nudge(x, y);
}
const step = d => { if (!pts) return; sel = (sel + d + POINTS.length) % POINTS.length; beep(d > 0 ? 600 : 480, 40); drawMarks(); };
$('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
$('discard').onclick = () => show('guide');
$('calc').onclick = () => {
  if (pts && todo.size) { sel = POINTS.findIndex(p => todo.has(p.k)); drawMarks(); $('adj-msg').textContent = `${todo.size} ${todo.size === 1 ? 'point has' : 'points have'} not been placed yet. Next: ${POINTS[sel].name.toLowerCase()}.`; beep(160, 200); return; }
  const r = pts && fromPoints(pts), bad = r ? unlikely(r) : ['all'];
  if (bad.length) { $('adj-msg').textContent = 'Something looks off with: ' + (r ? bad.map(k => (RULES.find(q => q.k === k) || { name: k === 'hip' ? 'Hips' : 'Arms' }).name.toLowerCase()).join(', ') : 'the points') + '. Check those points and try again.'; beep(160, 200); return; }
  const gone = wipe();
  finish(clean(r), 'photo', 0, gone);
};

// ---------- camera ----------
let stream = null, facing = 'environment', ticking = 0;
function stopCamera() { ticking++; $('count').textContent = ''; stream?.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null; for (const b of ['timer', 'snap', 'flip']) $(b).disabled = false; }
async function openCamera() {
  $('guide-msg').textContent = '';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1920 } } });
    show('camera'); stream = s;
    const v = $('video'); v.srcObject = s; v.classList.toggle('selfie', s.getVideoTracks()[0].getSettings().facingMode === 'user');
    await v.play();
  } catch (e) {
    stopCamera(); show('guide');
    $('guide-msg').textContent = 'The camera is not available here. Take the photo with your phone’s own camera and its timer, then upload it.';
  }
}
$('open-cam').onclick = () => { beep(520); openCamera(); pose.load().catch(() => {}); };
$('flip').onclick = () => { facing = facing === 'user' ? 'environment' : 'user'; stopCamera(); openCamera(); };
$('cam-back').onclick = () => show('guide');
function shoot() {
  const v = $('video'); if (!stream || !v.videoWidth) return;
  beep(1500, 160); takeIn(v, v.videoWidth, v.videoHeight); // leaving the camera screen turns the camera off
}
$('snap').onclick = shoot;
$('timer').onclick = async () => {
  const me = ++ticking; for (const b of ['timer', 'snap', 'flip']) $(b).disabled = true;
  for (let n = 10; n > 0; n--) { $('count').textContent = n; beep(n > 3 ? 520 : 880, n > 3 ? 90 : 220); await new Promise(r => setTimeout(r, 1000)); if (me !== ticking) return; }
  $('count').textContent = ''; shoot();
};

// ---------- tape measure ----------
$('fields').innerHTML = TAPE.map(t => `<div class="f"><label for="t-${t.k}">${t.name}${t.optional ? ' <i>(optional)</i>' : ''}</label><span id="h-${t.k}">${t.tip}</span><input id="t-${t.k}" inputmode="decimal" autocomplete="off" aria-describedby="h-${t.k}"></div>`).join('');
$('fields').addEventListener('input', e => e.target.setAttribute('aria-invalid', false));
function pickField(k) { $('map').innerHTML = measureMap(k); }
$('fields').addEventListener('focusin', e => { if (e.target.id) pickField(e.target.id.slice(2)); });
$('tape-form').onsubmit = e => {
  e.preventDefault();
  const m = {}, wrong = [];
  for (const t of TAPE) {
    const i = $('t-' + t.k), s = i.value.trim().replace(',', '.').replace(/["”]|in(ches)?$/g, ''), v = Number(s);
    const ok = s === '' ? t.optional : v > 0 && v < 120; i.setAttribute('aria-invalid', !ok);
    if (!ok) wrong.push(t); else if (s !== '') m[t.k] = v;
  }
  if (wrong.length) { $('tape-msg').textContent = `Still needed: ${wrong.map(t => t.name.toLowerCase()).join(', ')}.`; $('t-' + wrong[0].k).focus(); return beep(160, 200); }
  const r = fromTape(m), bad = unlikely(r);
  if (bad.length) {
    const ks = bad.map(k => k === 'thigh' ? 'mid' : k); ks.forEach(k => $('t-' + k)?.setAttribute('aria-invalid', true));
    $('tape-msg').textContent = 'These do not fit the height you gave: ' + ks.map(k => TAPE.find(t => t.k === k).name.toLowerCase()).join(', ') + '. Check they are in inches.'; return beep(160, 200);
  }
  $('tape-msg').textContent = ''; finish(clean(r), 'tape', m.height, false);
};

// ---------- results ----------
const TITLES = [[95, 'Straight off the page'], [88, 'Leonardo reaches for his chalk'], [80, 'A careful study'], [70, 'A fine sketch from life'], [55, 'A free interpretation'], [0, 'An original composition']];
const percent = s => (s === 100 ? '100' : s.toFixed(1)) + '%';
const titleFor = s => TITLES.find(t => s >= t[0])[1];
const pct = o => Math.abs(o) < .005 ? 'spot on' : (o > 0 ? '+' : '−') + Math.round(Math.abs(o) * 100) + '%';
const real = q => { const [a, b] = q.real; return a === null && b === null ? '' : b === null ? `Average man: ${asFraction(a)}.` : a === b ? `Average for real men and women: ${asFraction(a)}.` : `Average man: ${asFraction(a)}. Average woman: ${asFraction(b)}.`; };

function drawCard(box, r, height, onHeight) {
  const rules = r.foot ? [...RULES, FOOT] : RULES;
  box.innerHTML = `<div>${wire(r)}<p class="key">${RAMP.map(s => `<span><i style="background:${s.c}"></i>${s.t}</span>`).join('')}</p><p class="why" role="status">Tap a row or a part of the body to match them up.</p><p class="hint">The faint figure is Leonardo’s ideal at the same height.</p></div>
    <div><table class="rules"><thead><tr><th>Share of height</th><th>You</th><th>Leonardo</th><th>Off by</th></tr></thead><tbody>${rules.map(q => {
      const o = off(q, r[q.k]); return `<tr data-k="${q.k}"><td><button aria-pressed="false">${q.name}</button></td><td>${asFraction(r[q.k])}</td><td>${q.frac}</td><td><span class="chip" style="background:${shade(o)};${Math.round(Math.abs(o) * 100) <= 3 ? 'color:#3a1c13' : ''}">${pct(o)}</span></td></tr>`; }).join('')}</tbody></table></div>
    <div class="more"></div>`;
  const why = box.querySelector('.why'), w = box.querySelector('.wire'); let now = '';
  const pick = k => {
    now = now === k ? '' : k; w.classList.toggle('has', !!now && now !== 'foot');
    for (const s of box.querySelectorAll('[data-k]')) s.classList.toggle('on', s.dataset.k === now);
    for (const t of box.querySelectorAll('tr[data-k]')) t.querySelector('button').setAttribute('aria-pressed', t.dataset.k === now);
    const q = rules.find(x => x.k === now);
    box.querySelector('.note')?.remove();
    const text = q ? `${q.note} ${real(q)}${q === FOOT ? '' : ` Marks: ${Math.round(marks(q, r[q.k]))} of 100.`}` : '';
    why.textContent = text;
    if (q) { const td = el('td', { colSpan: 4, textContent: text }), tr = el('tr', { className: 'note' }, td); tr.setAttribute('aria-hidden', 'true'); box.querySelector(`tr[data-k="${now}"]`).after(tr); }
  };
  box.onclick = e => { const t = e.target.closest('[data-k]'); if (t) { pick(t.dataset.k); beep(700, 40); } };
  const more = box.querySelector('.more');
  const fill = h => {
    more.replaceChildren(...extras(r, h).filter(x => x[1] !== null || onHeight).map(([n, v, t]) => {
      const d = el('div', {}, el('strong', { textContent: n }));
      if (v !== null) d.append(el('b', { textContent: v }));
      else { const i = el('input', { id: 'add-h', inputMode: 'decimal', placeholder: 'in' }); i.setAttribute('aria-label', 'Your height in inches'); i.onchange = () => { const x = Number(i.value); if (x > 20 && x < 110) { onHeight(x); fill(x); } }; d.append(el('p', { textContent: 'Your height in inches:' }), i); }
      d.append(el('p', { textContent: t })); return d;
    }));
  };
  fill(height);
}
function finish(r, how, height, wiped) {
  if (!r) return;
  result = { r, how, height, saved: false }; drawResult(wiped); show('result');
  const s = score(r), t0 = performance.now(), out = $('r-score');
  if (calm) return;
  (function run(t) { const k = Math.min(1, Math.max(0, (t - t0) / 1300)); out.textContent = percent(s * (1 - (1 - k) ** 3)); if (k < 1 && result?.r === r) requestAnimationFrame(run); })(t0);
  for (let i = 0; i < 9; i++) beep(330 + i * 70, 45, i * 130); beep(1100, 260, 1250);
}
function drawResult(wiped) {
  const { r, height, saved } = result, s = score(r);
  $('r-title').textContent = titleFor(s); $('r-score').textContent = percent(s); $('wiped').hidden = !wiped;
  $('r-act').replaceChildren(...(saved ? [] : [board.state === 'soon' ? el('button', { textContent: 'LEADERBOARD COMING SOON', disabled: true }) : el('button', { className: 'go', textContent: 'ADD TO LEADERBOARD', onclick: openInitials })]), el('button', { textContent: 'PLAY AGAIN', onclick: () => show('guide') }));
  drawCard($('r-card'), r, height, h => { result.height = h; });
}

// ---------- initials ----------
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.'; let init = [0, 0, 0], slot = 0;
$('slots').innerHTML = [0, 1, 2].map(i => `<div class="slot" data-i="${i}"><button data-d="1" aria-label="Letter ${i + 1} up">▲</button><output aria-label="Letter ${i + 1}"></output><button data-d="-1" aria-label="Letter ${i + 1} down">▼</button></div>`).join('');
function drawSlots() { document.querySelectorAll('.slot').forEach((d, i) => { d.classList.toggle('on', i === slot); d.querySelector('output').textContent = ABC[init[i]]; }); }
function spin(i, d) { slot = i; init[i] = (init[i] + d + ABC.length) % ABC.length; $('i-msg').textContent = ''; beep(440 + init[i] * 12, 35); drawSlots(); }
let hold;
$('slots').addEventListener('pointerdown', e => { const b = e.target.closest('button'), s = e.target.closest('.slot'); if (!s) return; if (!b) { slot = +s.dataset.i; return drawSlots(); } clearTimeout(hold); const go = () => { spin(+s.dataset.i, +b.dataset.d); hold = setTimeout(go, 110); }; hold = setTimeout(go, 420); });
for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => clearTimeout(hold));
$('slots').addEventListener('click', e => { const b = e.target.closest('button'); if (b) spin(+b.closest('.slot').dataset.i, +b.dataset.d); });
function openInitials() { $('i-score').textContent = percent(score(result.r)); $('i-msg').textContent = ''; slot = 0; drawSlots(); show('initials'); }
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const way = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (screen === 'adjust' && way && pts) { e.preventDefault(); nudge(way[0] * (e.shiftKey ? 10 : 1), way[1] * (e.shiftKey ? 10 : 1)); }
  if (screen !== 'initials') return;
  if (way) { e.preventDefault(); if (way[1]) spin(slot, -way[1]); else { slot = (slot + way[0] + 3) % 3; drawSlots(); } }
  else if (e.key === 'Backspace') { slot = Math.max(0, slot - 1); drawSlots(); }
  else if (e.key.length === 1 && ABC.includes(e.key.toUpperCase())) { init[slot] = ABC.indexOf(e.key.toUpperCase()); slot = Math.min(2, slot + 1); beep(700, 40); drawSlots(); }
});
$('i-skip').onclick = () => { drawResult(false); show('result'); };
let fresh = '';
$('i-save').onclick = async () => {
  const n = init.map(i => ABC[i]).join('');
  if (!board.allowed(n)) { $('i-msg').textContent = 'Pick different letters.'; return beep(160, 200); }
  if (board.taken(n)) { $('i-msg').textContent = `${n} is taken. Each set of initials can only be used once.`; return beep(160, 200); }
  if (board.state !== 'open') { $('i-msg').textContent = 'The leaderboard has not loaded yet. Try again in a moment.'; return; }
  $('i-save').disabled = true; $('i-msg').textContent = 'Saving';
  try { await board.save(n, result.how, result.r); fresh = n; result.saved = true; $('i-msg').textContent = ''; [523, 659, 784, 1047].forEach((h, i) => beep(h, 90, i * 100)); show('board'); }
  catch (e) { $('i-msg').textContent = e.message === 'taken' ? `${n} was just taken. Pick different letters.` : 'Your score did not save. Your result is still here, so try again.'; }
  $('i-save').disabled = false;
};

// ---------- leaderboard ----------
function row(rank, e, leo) {
  const b = el('button', { className: 'r' + (leo ? ' leo' : '') + (!leo && e.n === fresh ? ' new' : ''), onclick: () => { beep(520); openEntry(e, leo); } },
    el('span', { textContent: rank }), el('span', { textContent: e.n }), el('span', { textContent: percent(e.s) }), el('small', { textContent: leo ? 'the rule' : e.how }));
  b.setAttribute('aria-label', `${leo ? 'Leonardo’s rule' : 'Rank ' + rank + ', ' + e.n}, ${percent(e.s)}. Show wireframe`); return b;
}
const LEO = { n: 'LEO', s: 100, r: { ...IDEAL }, how: 'rule' };
function drawBoard() {
  $('to-board').textContent = board.state === 'soon' ? 'LEADERBOARD: COMING SOON' : 'LEADERBOARD';
  const all = board.list();
  $('hi').textContent = all[0] ? percent(all[0].s) : '--';
  $('b-note').textContent = { loading: 'Loading scores.', offline: 'The shared scores did not load. Check your connection and reopen the page.', soon: 'Coming soon. Until then, tap Leonardo to see the figure to beat.', open: 'Tap a name to see the wireframe behind the score.' }[board.state]
    + (all.length || board.state !== 'open' ? '' : ' Nobody has played yet, so first place is open.');
  $('rows').replaceChildren(row('✕', LEO, true), ...all.map((e, i) => row(String(i + 1), e)));
}
function openEntry(e, leo) {
    $('e-title').textContent = leo ? 'Leonardo’s own rules, the figure to beat' : `${e.n}, measured by ${e.how}`; $('e-score').textContent = percent(e.s);
  const d = $('e-del'); d.hidden = leo || !board.mine(e.n); d.disabled = false; d.textContent = 'DELETE MY ENTRY'; let sure = false;
  d.onclick = async () => { if (!sure) { sure = true; d.textContent = 'SURE? TAP AGAIN'; return; } d.disabled = true; try { await board.remove(e.n); show('board'); } catch { d.disabled = false; d.textContent = 'DID NOT DELETE. RETRY'; } };
  drawCard($('e-card'), e.r, 0, null);
  $('e-card').querySelector('th:nth-child(2)').textContent = e.n; show('entry');
}

// ---------- start ----------
function boot() { show('title'); board.start(drawBoard); }
boot();
