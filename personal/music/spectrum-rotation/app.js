const VERSION = '6'; // must match data-version in the page
// A saved copy of an older page can meet this newer script. Then fetch the matching page, once.
if (document.documentElement.dataset.version !== VERSION && !location.search.includes('fresh=' + VERSION)) location.replace(location.pathname + '?fresh=' + VERSION);
else {
const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D = Math.PI / 180;
const store = { get() { try { return JSON.parse(localStorage.getItem('spectrum-rotation-v1')) || {}; } catch { return {}; } }, set(v) { try { localStorage.setItem('spectrum-rotation-v1', JSON.stringify(v)); } catch {} } };
const AXES = [
  { k: 'ax', name: 'Frequency axis', note: 'Tips it over, top to bottom' },
  { k: 'ay', name: 'Amplitude axis', note: 'Swings it round, left to right' },
  { k: 'az', name: 'In the page', note: 'Spins it like a pinwheel' }
];
const hzText = v => v >= 1000 ? (v / 1000).toFixed(v < 10000 ? 2 : 1) + ' kHz' : Math.round(v) + ' Hz';
const SETTINGS = [
  { k: 'scale', name: 'Frequency spacing', opts: { log: 'Musical (octaves)', lin: 'Even in Hz' }, note: 'What mirroring means: flipped intervals, or flipped Hz.' },
  { k: 'amp', name: 'Amplitude spacing', opts: { db: 'Decibels', lin: 'Plain amplitude' } },
  { k: 'lo', name: 'Lowest frequency', min: 20, max: 1000, log: 1, text: hzText },
  { k: 'hi', name: 'Highest frequency', min: 2000, max: 20000, log: 1, text: hzText },
  { k: 'floor', name: 'Quietest level shown', min: -120, max: -40, step: 1, text: v => v + ' dB', need: p => p.amp === 'db' },
  { k: 'pivot', name: 'Frequency it turns about', opts: { track: 'Average of the sound, live', middle: 'Middle of the range', fixed: 'One you choose' }, note: 'The amplitude it turns about is always the live average.' },
  { k: 'glide', name: 'How slowly the average moves', min: 0, max: 3, step: 0.05, text: v => v.toFixed(2) + ' s', need: p => p.pivot === 'track' },
  { k: 'pivotHz', name: 'Chosen frequency', min: 40, max: 12000, log: 1, text: hzText, need: p => p.pivot === 'fixed' },
  { k: 'fit', name: 'When it leaves the range', opts: { rescale: 'Shrink and slide to fit', cut: 'Cut off what leaves' } },
  { k: 'overlap', name: 'Two amplitudes at one frequency', opts: { high: 'Take the higher', low: 'Take the lower', mean: 'Take the average' } },
  { k: 'shape', name: 'Page shape', min: 0.5, max: 4, step: 0.1, text: v => v.toFixed(1) + ' × wider than tall', note: 'Changes the sound only when turning in the page.' },
  { k: 'phase', name: 'Phase', opts: { auto: 'Automatic', source: 'Always the source’s', random: 'Always random' } },
  { k: 'match', name: 'Loudness', opts: { true: 'Match the source', false: 'Exactly as drawn' }, bool: 1 },
  ...AXES.map(a => ({ k: 's' + a.k, name: `Spin time, ${a.name.toLowerCase()}`, min: 2, max: 120, log: 1, text: v => Math.round(v) + ' s a turn', page: 1 }))
];
const GRAPHS = [
  { k: 'source', name: 'Source audio', color: '#a9e0b2' },
  { k: 'raw', name: 'Rotated, raw', color: '#e0a860' },
  { k: 'scaled', name: 'Rotated, scaled', color: '#9cc4da' },
  { k: 'output', name: 'Actual output', color: '#a9e0b2' }
];
const FRESH = { ...ROTATION_DEFAULTS, sax: 16, say: 16, saz: 24 };
const p = { ...FRESH }, saved = store.get();
for (const s of SETTINGS) { const v = saved[s.k]; if (s.bool ? typeof v === 'boolean' : s.opts ? v in s.opts : Number.isFinite(v)) p[s.k] = s.opts ? v : clamp(v, s.min, s.max); }
const spin = { ax: false, ay: false, az: false };
let ctx = null, node = null, amp = null, meter = null, player = null, quiet = null, playing = false, busy = false, startedAt = 0, buffer = null, custom = null, view = null, needle = 0, cam = -28;
const RATE = 44100, made = {}, example = (id, rate) => made[id + rate] ||= EXAMPLES.find(e => e.id === id).make(rate);

// While stopped, the page runs one still moment through the same engine, so the screens are always true.
let still = null;
function freshStill() {
  const x = custom ? custom.getChannelData(0) : example($('source').value, RATE), rate = custom ? custom.sampleRate : RATE;
  still = new SpectrumRotator(rate); still.set({ ...engineParams(), glide: 0 }); const h = still.hop, a = new Float32Array(h), o = new Float32Array(h), at = Math.min(Math.floor(rate * 1.1), Math.max(0, x.length - 8 * h));
  for (let i = 0; i < 8; i++) { for (let j = 0; j < h; j++) a[j] = x[(at + i * h + j) % x.length]; still.process(a, o); }
  still.set(engineParams());
  view = still.view();
}
function engineParams() { const q = { ...p }; for (const a of AXES) delete q['s' + a.k]; return q; }
let last = '';
function send() {
  const q = engineParams(), now = JSON.stringify(q); if (now === last) return; last = now;
  if (node && playing) node.port.postMessage(q); else if (still) { still.set(q); still.place(); still.draw(); still.gain = still.loudness(); view = still.view(); }
}

function warn(t) { $('warn').textContent = t || ''; $('warn').hidden = !t; }
// Call from a tap. iPhones silence page sound when the ringer is off unless the page counts as media playback.
function wake() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
  if (/iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
    if (!quiet) {
      const n = 8000, b = new DataView(new ArrayBuffer(44 + n)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); b.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); w(36, 'data'); b.setUint32(40, n, true);
      for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
      quiet = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); quiet.loop = true; quiet.setAttribute('playsinline', '');
    }
    quiet.play().catch(() => {});
  }
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'playback' });
  return ctx.resume();
}
let setup = null;
const build = () => setup ||= (async () => {
  if (!ctx.audioWorklet) throw new Error('This browser is too old to run the sound engine.');
  const dir = 'spectrum-rotation/'; await ctx.audioWorklet.addModule(dir + 'engine.js?v=' + VERSION); await ctx.audioWorklet.addModule(dir + 'worklet.js?v=' + VERSION);
  node = new AudioWorkletNode(ctx, 'spectrum-rotation', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
  node.port.onmessage = e => { if (playing) view = e.data; if (take && e.data.sound) { take.push(Wav.short(e.data.sound)); if (take.length * e.data.sound.length > LONGEST * ctx.sampleRate) finish(); } };
  amp = ctx.createGain(); amp.gain.value = 0; meter = ctx.createAnalyser(); meter.fftSize = 2048;
  node.connect(amp); amp.connect(meter); meter.connect(ctx.destination);
})().catch(e => { setup = null; throw e; });
function feed() { // start the chosen sound from its beginning
  if (player) { player.stop(); player.disconnect(); }
  if (custom) buffer = custom; else { const x = example($('source').value, ctx.sampleRate); buffer = ctx.createBuffer(1, x.length, ctx.sampleRate); buffer.copyToChannel(x, 0); }
  player = ctx.createBufferSource(); player.buffer = buffer; player.loop = true; player.connect(node); player.start();
}
async function play() {
  if (busy) return; busy = true; warn();
  try { const up = wake(); await build(); await up; feed(); playing = true; last = ''; send(); level(); }
  catch (e) { playing = false; warn('The sound could not start. ' + (e && e.message || '')); }
  busy = false; buttons();
}
function stop() { finish(); playing = false; level(); if (player) { const s = player; player = null; s.stop(ctx.currentTime + 0.1); } if (quiet) quiet.pause(); p.freeze = false; last = ''; freshStill(); buttons(); }
// Saving: record what is heard, or run the whole sound through at once.
const LONGEST = 600; let take = null, working = false, halt = false, url = null; // recordings stop by themselves after ten minutes
const fileName = () => ($('source').selectedOptions[0].text.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'sound') + ' rotated.wav';
function offer(parts, rate) {
  if (!parts || !parts.length) return; const f = Wav.file(parts, rate, fileName()), share = $('share'); if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f);
  $('result').hidden = false; $('listen').src = url; $('download').href = url; $('download').download = f.name; $('size').textContent = `${f.name}, ${f.size < 1e6 ? Math.ceil(f.size / 1000) + ' KB' : (f.size / 1e6).toFixed(1) + ' MB'}`;
  let can = false; try { can = !!navigator.canShare && navigator.canShare({ files: [f] }); } catch {}
  share.hidden = !can; share.onclick = () => navigator.share({ files: [f] }).catch(e => { if (e.name !== 'AbortError') warn('Sharing did not work here. Try Download.'); });
}
function finish() { if (!take) return; const parts = take; take = null; node.port.postMessage({ record: false }); offer(parts, ctx.sampleRate); buttons(); }
async function record() {
  if (take) return finish(); if (!playing) await play(); if (!playing) return;
  take = []; node.port.postMessage({ record: true }); buttons();
}
async function whole() {
  if (working) { halt = true; return; } working = true; halt = false; warn(); buttons();
  const rate = custom ? custom.sampleRate : RATE, x = custom ? custom.getChannelData(0) : example($('source').value, RATE), from = { ...engineParams(), freeze: false }, turning = AXES.filter(a => spin[a.k]).map(a => [a.k, p['s' + a.k]]);
  try { offer(await Wav.render(x, rate, t => { const q = { ...from }; for (const [k, turn] of turning) q[k] = (from[k] + 360 * t / turn) % 360; return q; }, v => { $('whole').textContent = `Cancel, ${Math.round(v * 100)}%`; }, () => halt), rate); }
  catch { warn('That sound is too long to save in one go here. Try Record instead.'); }
  working = false; buttons();
}
function level() { if (amp) amp.gain.setTargetAtTime(playing ? $('vol').value ** 2 * 1.2 : 0, ctx.currentTime, 0.03); }
function buttons() {
  $('power').setAttribute('aria-pressed', playing); $('power').textContent = playing ? 'Stop' : 'Play'; $('rec').setAttribute('aria-pressed', !!take); if (!take) $('rec').textContent = 'Record'; if (!working) $('whole').textContent = 'Save whole sound';
  $('hold').setAttribute('aria-pressed', p.freeze); $('hold').disabled = !playing; $('dry').setAttribute('aria-pressed', p.bypass);
}

// Controls
$('source').append(...EXAMPLES.map(e => new Option(e.name, e.id)));
$('source').onchange = () => { custom = null; $('fname').textContent = 'Use your own file'; $('source').options.length > EXAMPLES.length && $('source').lastChild.remove(); p.freeze = false; if (playing) feed(); else freshStill(); buttons(); };
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return; warn(); $('fname').textContent = 'Opening…';
  try {
    wake().catch(() => {}); const b = await ctx.decodeAudioData(await f.arrayBuffer()), m = ctx.createBuffer(1, b.length, b.sampleRate), x = m.getChannelData(0);
    for (let c = 0; c < b.numberOfChannels; c++) { const y = b.getChannelData(c); for (let i = 0; i < x.length; i++) x[i] += y[i] / b.numberOfChannels; }
    custom = m; if ($('source').options.length > EXAMPLES.length) $('source').lastChild.remove(); $('source').append(new Option(f.name, 'own', true, true)); $('fname').textContent = 'Change file'; p.freeze = false; if (playing) feed(); else freshStill(); buttons();
  } catch { warn('That file could not be read as audio. MP3, WAV and M4A usually work.'); $('fname').textContent = 'Use your own file'; }
};
$('power').onclick = () => playing ? stop() : play();
$('rec').onclick = record; $('whole').onclick = whole; $('listen').onplay = () => { if (playing) stop(); };
$('hold').onclick = () => { p.freeze = !p.freeze; buttons(); };
$('dry').onclick = () => { p.bypass = !p.bypass; buttons(); };
$('zero').onclick = () => { for (const a of AXES) { p[a.k] = 0; spin[a.k] = false; } };
$('vol').oninput = level;
$('graphs').append(...GRAPHS.map(q => {
  const f = document.createElement('figure'); f.innerHTML = `<figcaption><span>${q.name}</span><button class="grow" aria-expanded="false" aria-label="Enlarge ${q.name}">Enlarge</button></figcaption><canvas role="img" aria-label="${q.name}: frequency across, amplitude up"></canvas>`;
  const b = f.querySelector('button'); q.canvas = f.querySelector('canvas');
  b.onclick = q.canvas.onclick = () => { const big = f.classList.toggle('big'); b.textContent = big ? 'Shrink' : 'Enlarge'; b.setAttribute('aria-expanded', big); b.setAttribute('aria-label', `${b.textContent} ${q.name}`); };
  return f;
}));

const point = (deg, r) => [(80 + r * Math.sin(deg * D)).toFixed(1), (80 - r * Math.cos(deg * D)).toFixed(1)];
for (const a of AXES) {
  const box = document.createElement('div'); box.className = 'turn';
  const ticks = Array.from({ length: 36 }, (_, i) => { const m = i % 9 === 0; return m ? '' : `<path d="M${point(i * 10, 58)}L${point(i * 10, i % 3 ? 62 : 65)}" stroke="#77786f" stroke-width="1"/>`; }).join('');
  box.innerHTML = `<h3 id="h-${a.k}">${a.name}</h3><p>${a.note}</p>
<svg class="dial" viewBox="-8 -4 176 168" id="${a.k}" role="slider" tabindex="0" aria-labelledby="h-${a.k}" aria-valuemin="0" aria-valuemax="360">
<g fill="none">${ticks}</g>${[0, 90, 180, 270].map(d => { const [x, y] = point(d, 68); return `<text data-d="${d}" x="${x}" y="${+y + 5}" text-anchor="middle">${d}</text>`; }).join('')}
<g class="turning"><circle cx="80" cy="80" r="50" fill="#1b1c1a" stroke="#55564f"/><circle cx="80" cy="80" r="37" fill="#30312e"/><path d="M80 34V58" stroke="#f3f0e8" stroke-width="3" stroke-linecap="round"/></g></svg><output id="o-${a.k}"></output><div class="jump"><button id="reset-${a.k}" aria-label="Reset ${a.name}">Reset</button><button id="back-${a.k}" aria-label="${a.name}, back 45 degrees">−45°</button><button id="on-${a.k}" aria-label="${a.name}, forward 45 degrees">+45°</button><button class="lamp" id="spin-${a.k}" aria-pressed="false">Spin</button></div>`;
  $('turns').append(box);
  const dial = $(a.k); let from = 0, grab = false;
  const angle = e => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) / D; };
  dial.onpointerdown = e => { if (e.target.dataset.d) { spin[a.k] = false; p[a.k] = +e.target.dataset.d; return; } grab = true; spin[a.k] = false; from = angle(e); dial.setPointerCapture(e.pointerId); };
  dial.onpointermove = e => { if (!grab) return; const n = angle(e), d = ((n - from + 540) % 360) - 180; from = n; p[a.k] = (p[a.k] + d + 360) % 360; };
  dial.onpointerup = dial.onpointercancel = () => { if (!grab) return; grab = false; const q = Math.round(p[a.k] / 90) * 90; if (Math.abs(q - p[a.k]) < 2.5) p[a.k] = q % 360; }; // settles on the quarter marks
  dial.onkeydown = e => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (s) p[a.k] = (Math.round(p[a.k]) + s + 360) % 360; else if (e.key === 'Home') p[a.k] = 0; else return; spin[a.k] = false; e.preventDefault(); };
  // Jumps land on the next multiple of 45, wherever the knob is.
  const go = v => { spin[a.k] = false; p[a.k] = (v + 360) % 360; };
  $('on-' + a.k).onclick = () => go((Math.floor(p[a.k] / 45 + 0.01) + 1) * 45); $('back-' + a.k).onclick = () => go((Math.ceil(p[a.k] / 45 - 0.01) - 1) * 45); $('reset-' + a.k).onclick = () => go(0);
  $('spin-' + a.k).onclick = () => { spin[a.k] = !spin[a.k]; };
}

// The blend knob sweeps from 7 o'clock (0) to 5 o'clock (100).
{
  const box = document.createElement('div'), SWEEP = 270, at = v => (v - 0.5) * SWEEP; box.className = 'turn blend';
  const ticks = Array.from({ length: 21 }, (_, i) => i % 10 ? `<path d="M${point(at(i / 20), 58)}L${point(at(i / 20), i % 5 ? 62 : 65)}" stroke="#77786f" stroke-width="1"/>` : '').join('');
  box.innerHTML = `<h3 id="h-blend">Blend</h3><p>Original and transformed together</p>
<svg class="dial" viewBox="-8 -4 176 168" id="blend" role="slider" tabindex="0" aria-labelledby="h-blend" aria-valuemin="0" aria-valuemax="100">
<g fill="none">${ticks}</g>${[0, 50, 100].map(v => { const [x, y] = point(at(v / 100), 70); return `<text data-d="${v}" x="${x}" y="${+y + 5}" text-anchor="middle">${v}</text>`; }).join('')}
<g class="turning"><circle cx="80" cy="80" r="50" fill="#1b1c1a" stroke="#55564f"/><circle cx="80" cy="80" r="37" fill="#30312e"/><path d="M80 34V58" stroke="#f3f0e8" stroke-width="3" stroke-linecap="round"/></g></svg><output id="o-blend"></output><div class="jump"><button id="reset-blend" aria-label="Reset blend to transformed only">Reset</button><button id="blend-0" aria-label="Original only">Original</button><button id="blend-50" aria-label="Half and half">Half</button></div>`;
  $('turns').append(box); const dial = $('blend'); let from = 0, grab = false;
  const angle = e => { const r = dial.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) / D; };
  const set = v => { p.blend = clamp(v, 0, 1); dial.querySelector('.turning').setAttribute('transform', `rotate(${at(p.blend).toFixed(1)} 80 80)`); const n = Math.round(p.blend * 100), t = n === 100 ? 'Transformed' : n === 0 ? 'Original' : n + '%'; $('o-blend').textContent = t; dial.setAttribute('aria-valuenow', n); dial.setAttribute('aria-valuetext', n + ' percent transformed'); };
  dial.onpointerdown = e => { if (e.target.dataset.d) return set(e.target.dataset.d / 100); grab = true; from = angle(e); dial.setPointerCapture(e.pointerId); };
  dial.onpointermove = e => { if (!grab) return; const n = angle(e), d = ((n - from + 540) % 360) - 180; from = n; set(p.blend + d / SWEEP); };
  dial.onpointerup = dial.onpointercancel = () => { grab = false; };
  dial.onkeydown = e => { const s = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (s) set(p.blend + s / 100); else if (e.key === 'Home') set(0); else if (e.key === 'End') set(1); else return; e.preventDefault(); };
  $('reset-blend').onclick = () => set(1); $('blend-0').onclick = () => set(0); $('blend-50').onclick = () => set(0.5); set(1);
}

function settings() {
  $('set').replaceChildren(...SETTINGS.filter(s => !s.need || s.need(p)).map(s => {
    const l = document.createElement('label'), top = document.createElement('span'), val = document.createElement('b'); top.append(s.name, val); l.append(top); let c;
    if (s.opts) { c = document.createElement('select'); c.append(...Object.entries(s.opts).map(([v, t]) => new Option(t, v))); c.value = String(p[s.k]); c.onchange = () => { p[s.k] = s.bool ? c.value === 'true' : c.value; keep(); settings(); $('set-' + s.k).focus(); }; }
    else {
      c = document.createElement('input'); c.type = 'range'; const to = v => s.log ? Math.log(v / s.min) / Math.log(s.max / s.min) * 200 : v, back = v => s.log ? s.min * (s.max / s.min) ** (v / 200) : v;
      c.min = s.log ? 0 : s.min; c.max = s.log ? 200 : s.max; c.step = s.log ? 1 : s.step; c.value = to(p[s.k]); val.textContent = c.ariaValueText = s.text(p[s.k]);
      c.oninput = () => { p[s.k] = back(+c.value); val.textContent = c.ariaValueText = s.text(p[s.k]); keep(); };
    }
    c.id = 'set-' + s.k; l.append(c); if (s.note) { const n = document.createElement('small'); n.textContent = s.note; l.append(n); } return l;
  }));
}
function keep() { store.set(Object.fromEntries(SETTINGS.map(s => [s.k, p[s.k]]))); }
$('reset').onclick = () => { for (const s of SETTINGS) p[s.k] = FRESH[s.k]; keep(); settings(); };

// Screens
const deep = $('deep'), size = c => { const r = Math.min(2, devicePixelRatio || 1), w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); return [g, w / r, h / r]; };
function beam(g, pts, t, fade = 1) { // a dim wide pass under a bright thin one, like light spreading in the glass
  if (pts.length < 1) return; g.beginPath(); let pen = false; for (const q of pts) { if (!q) { pen = false; continue; } pen ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); pen = true; }
  g.lineJoin = 'round'; g.lineCap = 'butt'; g.strokeStyle = t.color; g.setLineDash(t.dash);
  if (!t.dash.length) { g.globalAlpha = 0.1 * fade; g.lineWidth = t.width * 3; g.stroke(); } g.globalAlpha = fade; g.lineWidth = t.width; g.stroke(); g.globalAlpha = 1; g.setLineDash([]);
}
function hzMarks(few) { const m = p.scale === 'log' ? few ? [100, 1000, 10000] : [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000] : Array.from({ length: 10 }, (_, i) => (i + 1) * (p.hi > 8000 ? few ? 5000 : 2000 : few ? 2000 : 500)); return m.filter(f => f >= p.lo && f <= p.hi); }
const toU = f => p.scale === 'log' ? Math.log(f / p.lo) / Math.log(p.hi / p.lo) : (f - p.lo) / (p.hi - p.lo);
// The turned curve is drawn along its upper edge: peaks while upright, valleys once upside down, sliding between the two.
function column(i, M) { const c = view.curve, w = (1 + M.d) / 2; return [c[i], c[i + 2] + (c[i + 1] - c[i + 2]) * w]; }
let box = null;
function drawGraph(q, M) {
  const [g, W, H] = size(q.canvas), s = p.shape, raw = q.k === 'raw', few = W < 300, { curve: c, heard, pu, mean, sx, ox, sy, oy } = view;
  // Only the raw graph shows what is outside the output range. Turning in the page also needs equal scales there, so the shape stays rigid.
  let area = [-(few ? 32 : 34) / W, 1 + (few ? 6 : 12) / W, -22 / H, 1 + 6 / H];
  if (raw) {
    if (!p.bypass && (p.az !== 0 || spin.az)) { const hh = s * 0.5 + 0.08, hw = Math.max(hh * W / H / s, 0.56); area = [0.5 - hw, 0.5 + hw, 0.5 - hh, 0.5 + hh]; }
    else if (!p.bypass && Math.cos(p.ax * D) < 0) area[2] = -0.6;
    area = box = box && !calm ? box.map((v, i) => v + (area[i] - v) * 0.14) : area;
  }
  const X = u => (u - area[0]) / (area[1] - area[0]) * W, Y = y => H - (y - area[2]) / (area[3] - area[2]) * H, L = X(0), R = X(1), top = Y(1), base = Y(0);
  g.fillStyle = '#0b130e'; g.globalAlpha = playing && !calm ? 0.6 : 1; g.fillRect(0, 0, W, H); g.globalAlpha = 1; // part-clearing leaves a short afterglow
  g.fillStyle = '#101c14'; g.fillRect(L, top, R - L, base - top);
  g.strokeStyle = '#26382c'; g.lineWidth = 1; g.fillStyle = '#93a898'; g.font = '12px system-ui,sans-serif'; g.beginPath(); g.textAlign = 'center'; let used = -99; const bare = few && raw && base - top < 100; // too small a box for labels
  for (const f of hzMarks(few)) { const x = X(toU(f)); g.moveTo(x, base); g.lineTo(x, top); if (!bare && x - used > 34 && x > 12 && x < W - 12) { g.fillText(f >= 1000 ? f / 1000 + 'k' : f, x, Math.min(H - 5, base + 15)); used = x; } }
  g.textAlign = 'right'; if (p.amp === 'db') { const step = few || base - top < 130 ? 40 : 20; for (let d = 0; d > p.floor; d -= step) { const y = Y(1 - d / p.floor); g.moveTo(L, y); g.lineTo(R, y); if (!bare) g.fillText(d, Math.max(24, L - 4), y + (d ? 4 : 10)); } }
  else for (let i = 1; i < 5; i++) { g.moveTo(L, Y(i / 5)); g.lineTo(R, Y(i / 5)); }
  g.stroke(); g.strokeStyle = '#4b6a55'; g.strokeRect(L, top, R - L, base - top);
  const line = [];
  if (q.k === 'output') {
    const n = heard.length, on = heard.filter(v => v >= 0).length;
    for (let i = 0; i < n; i++) { const x = X((i + 0.5) / n); if (on < 3) { if (heard[i] >= 0) line.push([x, base], [x, Y(heard[i])]); } else line.push(heard[i] < 0 ? null : [x, Y(heard[i])]); }
  } else for (let i = 0; i < c.length; i += 3) {
    if (q.k === 'source') { line.push([X(c[i]), Y(c[i + 1])]); continue; }
    const [a, b] = column(i, M), dx = a - pu, dy = b - mean, u = pu + M.a * dx + M.b * dy / s, y = mean + M.c * dx * s + M.d * dy;
    line.push(raw ? [X(u), Y(y)] : [X(u * sx + ox), Y(y * sy + oy)]);
  }
  g.save(); if (!raw) { g.beginPath(); g.rect(L - 1, top - 1, R - L + 2, base - top + 2); g.clip(); }
  if (q.k === 'source' || q.k === 'output') { // these two are true graphs, one height per frequency, so they can be filled
    g.fillStyle = q.color + '22'; g.beginPath(); let from = null, prev = null; for (const v of [...line, null]) { if (v) { if (!from) { from = v; g.moveTo(v[0], base); } g.lineTo(...v); prev = v; } else if (from) { g.lineTo(prev[0], base); g.closePath(); from = null; } } g.fill();
  }
  beam(g, line, { color: q.color, dash: [], width: few ? 1.3 : 1.6 }); g.restore();
  if (raw || q.k === 'source') { g.strokeStyle = '#f3f0e8'; g.lineWidth = 1.2; const x = X(pu), y = Y(mean); g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + 6, y); g.moveTo(x, y - 6); g.lineTo(x, y + 6); g.stroke(); }
}
function drawDeep(M) {
  const [g, W, H] = size(deep), s = p.shape, cy = Math.cos(cam * D), sy = Math.sin(cam * D), tilt = 0.3, reach = Math.max(s * 0.62, 0.75), k = Math.min(W / (2 * reach + 0.25), H / 1.75);
  // x across, y up, z toward the observer, seen from a little to one side and above
  const P = (x, y, z) => { x -= s / 2; y -= 0.5; const a = x * cy + z * sy, d = z * cy - x * sy; return [W / 2 + a * k, H / 2 - (y * Math.cos(tilt) - d * Math.sin(tilt)) * k]; };
  g.fillStyle = '#0b130e'; g.fillRect(0, 0, W, H);
  const path = (q, close) => { g.beginPath(); q.forEach((v, i) => i ? g.lineTo(...v) : g.moveTo(...v)); if (close) g.closePath(); };
  path([P(0, 0, 0), P(s, 0, 0), P(s, 1, 0), P(0, 1, 0)], true); g.fillStyle = '#16261b99'; g.fill(); g.strokeStyle = '#4b6a55'; g.lineWidth = 1; g.stroke();
  const { curve: c, pu, mean } = view, a = [], ghost = [], fall = [];
  for (let i = 0; i < c.length; i += 3) {
    const [across, up] = column(i, M), dx = (across - pu) * s, dy = up - mean, x = pu * s + M.a * dx + M.b * dy, y = mean + M.c * dx + M.d * dy, z = M.e * dx + M.f * dy;
    a.push(P(x, y, z)); ghost.push(P(x, y, 0)); if (i % 12 === 0) fall.push([P(x, y, z), P(x, y, 0)]);
  }
  g.strokeStyle = '#e0a86044'; g.beginPath(); for (const [u, v] of fall) { g.moveTo(...u); g.lineTo(...v); } g.stroke();
  g.strokeStyle = '#f3f0e8aa'; g.setLineDash([3, 5]); g.beginPath();
  const on = k => p[k] !== 0 || spin[k], none = !AXES.some(q => on(q.k)), line = (u, v) => { g.moveTo(...u); g.lineTo(...v); };
  if (on('ax') || none) line(P(-0.1, mean, 0), P(s + 0.1, mean, 0)); if (on('ay') || none) line(P(pu * s, -0.12, 0), P(pu * s, 1.12, 0)); if (on('az') || none) line(P(pu * s, mean, -0.6), P(pu * s, mean, 0.6)); g.stroke(); g.setLineDash([]);
  beam(g, ghost, { color: '#e0a860', dash: [9, 6], width: 1.3 }, 0.6); beam(g, a, { color: '#a9e0b2', dash: [], width: 1.3 });
}
let hold = null; deep.onpointerdown = e => { hold = [e.clientX, cam]; deep.setPointerCapture(e.pointerId); }; deep.onpointermove = e => { if (hold) cam = clamp(hold[1] + (e.clientX - hold[0]) * 0.4, -85, 85); }; deep.onpointerup = deep.onpointercancel = () => { hold = null; };

function describe() {
  if (p.bypass) return 'The original sound, no rotation.';
  const at = (a, t, w = 4) => Math.abs(((p[a] - t + 540) % 360) - 180) < w, side = (a, w) => at(a, 90, w) || at(a, 270, w), pivot = hzText(view.pivotHz), avg = 'Turning about ' + pivot;
  if (side('ay', 1)) return p.az === 0 ? `Edge on. Only one frequency is left: a sine wave at ${pivot}${p.pivot === 'track' ? ', following the average of the sound' : ''}.` : `Edge on, then tilted. ${avg}.`;
  if (side('ax', 2) && p.az === 0) return 'Flat line. Every frequency is equally loud: white noise.';
  if (AXES.every(a => at(a.k, 0, 0.5))) return `The original sound. Average frequency ${pivot}.`;
  if (at('ax', 180) && at('ay', 0) && at('az', 0)) return 'Upside down. Loud frequencies are now quiet, and quiet ones loud.';
  if (at('ay', 180) && at('ax', 0) && at('az', 0)) return `Mirrored. Low and high frequencies have swapped sides of ${pivot}.`;
  if (at('az', 180) && at('ax', 0) && at('ay', 0)) return 'Half a turn: upside down and mirrored together.';
  return `${avg}.${view.sx < 0.98 || view.sy < 0.98 ? ` Rescaled to ${Math.round(view.sx * 100)}% wide and ${Math.round(view.sy * 100)}% tall to stay in range.` : ''}`;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let then = 0, said = 0; const buf = new Uint8Array(2048);
function frame(t) {
  const dt = Math.min(0.1, (t - then) / 1000); then = t;
  for (const a of AXES) {
    if (spin[a.k]) p[a.k] = (p[a.k] + 360 * dt / p['s' + a.k]) % 360;
    const v = Math.round(p[a.k]) % 360; $(a.k).querySelector('.turning').setAttribute('transform', `rotate(${p[a.k].toFixed(1)} 80 80)`);
    if ($('o-' + a.k).textContent !== v + '°') { $('o-' + a.k).textContent = v + '°'; $(a.k).setAttribute('aria-valuenow', v); $(a.k).setAttribute('aria-valuetext', v + ' degrees'); }
    $('spin-' + a.k).setAttribute('aria-pressed', spin[a.k]);
  }
  send(); const M = p.bypass ? rotationMatrix(0, 0, 0) : rotationMatrix(p.ax, p.ay, p.az); for (const q of GRAPHS) drawGraph(q, M); drawDeep(M);
  let db = -60; if (playing && meter) { meter.getByteTimeDomainData(buf); let s = 0; for (const x of buf) s += (x - 128) ** 2; db = 20 * Math.log10(Math.sqrt(s / buf.length) / 128 * 1.414 + 1e-4); }
  needle += (clamp((db + 40) / 40, 0, 1) - needle) * Math.min(1, dt * 9); $('needle').style.transform = `scaleX(${needle.toFixed(3)})`;
  if (t - said > 200) { said = t; if (take) { const n = Math.floor(take.length * 1024 / ctx.sampleRate); $('rec').textContent = `Stop recording ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; } const mixed = Math.round((1 - p.blend) * 100), d = describe() + (mixed && !p.bypass ? ` Mixed with ${mixed}% original.` : ''); if ($('say').textContent !== d) $('say').textContent = d; }
  requestAnimationFrame(frame);
}
settings(); freshStill(); buttons(); requestAnimationFrame(t => { then = t; frame(t); });
}
