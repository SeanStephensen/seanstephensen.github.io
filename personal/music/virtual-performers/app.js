{
const { Sim, PRESETS, VOICES, GROUP, EACH, DT, toMidi, toHz, readMicro, notesBetween } = Performers;
const $ = id => document.getElementById(id), copy = o => JSON.parse(JSON.stringify(o));
const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; };
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

// Make any scene complete and safe, whatever version or person it came from.
function clean(s) {
  const out = { group: { ...GROUP, ...SOUND_DEFAULTS }, each: { ...EACH }, own: {} };
  const ok = (d, v) => {
    if (d.opts) return String(v) in d.opts ? (d.num ? +v : String(v)) : undefined;
    if (d.check) return !!v; if (d.text || d.area) return String(v).slice(0, 4000);
    const x = +v; if (!Number.isFinite(x)) return undefined;
    if (d.freq) return Math.min(12000, Math.max(16, x));
    const y = Math.min(d.hard || d.max, Math.max(d.min, x)); return d.step === 1 ? Math.round(y) : y;
  };
  const take = (to, from, at) => { for (const d of SETTINGS) if (d.at === at && !d.voice && from && from[d.key] !== undefined) { const v = ok(d, from[d.key]); if (v !== undefined) to[d.key] = v; } };
  take(out.group, s.group, 'group'); take(out.each, s.each, 'each');
  if (s.group && s.group.assign === 'shuffle' && s.each && s.each.swapEvery === undefined && +s.group.reassign > 0) out.each.swapEvery = +s.group.reassign; // scenes saved before each singer had an interval
  for (const [i, o] of Object.entries(s.own || {})) if (/^\d+$/.test(i) && +i < 64) { const t = {}; take(t, o, 'each'); if (Object.keys(t).length) out.own[i] = t; }
  return out;
}

const keep = store.get('performers-v1') || {};
let work = keep.work || {}, mine = {}; // work: your edited copy of each starting point. mine: favourites, filled in by storage.js.
let current = PRESETS.some(p => p.id === keep.current) ? keep.current : 'neighbours';
const original = id => { const p = PRESETS.find(x => x.id === id); return p ? clean(p.scene) : mine[id] ? clean(mine[id].scene) : null; };
let scene = clean(work[current] || original(current)), sim = new Sim(scene), take = new Take(scene);
let sel = new Set([0]), tab = 'group', ears = -1, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, soundOn = false, sound = null;
let undo = [], last = JSON.stringify(scene), traces = [], span = 40;
const persist = () => store.set('performers-v1', { work, current });

function changed(d) { // after any edit
  take.takeOver(sim); sim.set(scene); if (d && d.restart) restart(); else take.addScene(sim, scene);
  sel = new Set([...sel].filter(i => i < scene.group.n)); if (!sel.size) sel.add(0); if (ears >= scene.group.n) ears = -1;
  roster(); feedback();
}
function commit() {
  const now = JSON.stringify(scene); if (now === last) return;
  undo.push(last); if (undo.length > 100) undo.shift(); last = now; $('undo').disabled = false;
  if (now === JSON.stringify(original(current))) delete work[current]; else if (!mine[current]) work[current] = copy(scene);
  persist(); about();
}
function restart() { sim.restart(); traces = []; take = new Take(scene); }
// Play a take from its first moment, with everything that was done during it.
function start(t) { t = Take.copy(t); scene = clean(t.start); sim = new Sim(scene); take = new Take(scene, t.events); take.end = t.end; take.begin(sim); traces = []; sel = new Set([0]); ears = -1; playing = true; buttons(); roster(); panel(); }
function goodTake(t) { return t && t.start && t.start.group && t.start.each && Array.isArray(t.events) && t.events.length < 100000 && t.events.every(e => Array.isArray(e) && Number.isFinite(e[0]) && (e[1] !== 's' || (e[2] && typeof e[2] === 'object'))) ? { start: t.start, events: t.events, end: Math.min(1e7, +t.end || 0) } : null; }
function open(id) {
  if (!original(id)) return; current = id; undo = []; $('undo').disabled = true; const v = goodTake(mine[id]?.take);
  scene = clean(work[id] || original(id)); last = JSON.stringify(scene);
  if (v) start(v); else { sel = new Set([0]); ears = -1; sim = new Sim(scene); take = new Take(scene); traces = []; roster(); panel(); }
  persist(); about();
}
function about() {
  const p = PRESETS.find(x => x.id === current), edited = !!work[current] || (!!mine[current] && last !== JSON.stringify(original(current)));
  $('about').replaceChildren((p ? p.note : 'One of your favourites.') + (edited ? ' You have changed this scene. ' : ''));
  if (edited) $('about').append(el('button', { className: 'link', textContent: 'Reset it', onclick() { if (mine[current]) return open(current); undo.push(JSON.stringify(scene)); scene = original(current); delete work[current]; last = JSON.stringify(scene); $('undo').disabled = false; persist(); sim.set(scene); restart(); changed(); about(); panel(); } }));
  scenes();
}
function scenes() {
  const s = $('scene'), grp = (label, list) => { const g = el('optgroup', { label }); list.forEach(([id, name]) => g.append(el('option', { value: id, textContent: name }))); return g; };
  s.replaceChildren(grp('Starting points', PRESETS.map(p => [p.id, p.name])));
  const m = Object.entries(mine).map(([id, x]) => [id, x.name]); if (m.length) s.append(grp('Favourites', m));
  s.value = current;
}

// ---- names and colors
const dark = () => getComputedStyle(document.documentElement).colorScheme === 'dark' || (document.documentElement.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
const color = i => `hsl(${(205 + i * 137.5) % 360} ${dark() ? 58 : 62}% ${dark() ? 66 - (i % 3) * 5 : 36 + (i % 3) * 5}%)`;
const named = m => { const n = Math.round(m), c = Math.round((m - n) * 100); return NOTE[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1) + (c ? (c > 0 ? ' +' : ' −') + Math.abs(c) : ''); };
const clock = v => Math.floor(v / 60) + ':' + String(Math.floor(v % 60)).padStart(2, '0');
const hz = v => v >= 1000 ? v.toFixed(0) : v.toFixed(1);
const fmt = (v, d) => String(+(+v).toFixed(d.step >= 1 ? 0 : 2));

// ---- settings panel
const firstSel = () => Math.min(...sel);
const valueOf = d => d.at === 'group' ? scene.group[d.key] : tab === 'own' ? (scene.own[firstSel()] || {})[d.key] ?? scene.each[d.key] : scene.each[d.key];
const ctx = () => tab === 'own' ? { ...scene.each, ...(scene.own[firstSel()] || {}) } : scene.each;
function write(d, v) {
  if (d.at === 'group') scene.group[d.key] = v;
  else if (tab === 'own') for (const i of sel) (scene.own[i] ||= {})[d.key] = v;
  else scene.each[d.key] = v;
}
const isOwn = key => tab === 'own' && [...sel].some(i => scene.own[i] && key in scene.own[i]);
// On the Everyone tab a rule-specific setting also shows if any performer uses it.
const visible = d => !(d.key === 'startHz' && tab === 'group') && (d.at === 'each' || tab === 'group') && (!d.when || d.when(scene.group, ctx()) ||
  (tab === 'group' && d.at === 'group' && sim.cfg.some(c => d.when(scene.group, c))));

function control(d) {
  const id = 's-' + d.key, v = valueOf(d), box = el('div', { className: 'row' });
  const lab = el('label', { htmlFor: id }, el('span', {}, d.label, d.unit ? el('span', { className: 'unit', textContent: ', ' + d.unit }) : ''));
  if (isOwn(d.key) || (d.voice && (isOwn('lo') || isOwn('hi')))) {
    box.classList.add('own'); lab.append(el('button', { className: 'link', type: 'button', textContent: 'Match everyone', onclick(e) { e.preventDefault(); for (const i of sel) if (scene.own[i]) { for (const k of d.voice ? ['lo', 'hi'] : [d.key]) delete scene.own[i][k]; if (!Object.keys(scene.own[i]).length) delete scene.own[i]; } changed(); commit(); panel(); } }));
  }
  const pick = fn => () => { fn(); changed(d); commit(); panel(); };
  if (d.check) { const c = el('input', { id, type: 'checkbox', checked: !!v }); c.onchange = pick(() => write(d, c.checked)); box.classList.add('ck'); lab.prepend(c); box.append(lab); }
  else if (d.voice) {
    const c = ctx(), now = Object.keys(VOICES).find(k => VOICES[k][0] === c.lo && VOICES[k][1] === c.hi) || '', s = el('select', { id });
    for (const [k, t] of [['', 'My own range'], ['bass', 'Bass'], ['tenor', 'Tenor'], ['alto', 'Alto'], ['soprano', 'Soprano'], ['any', 'Wide']]) s.append(el('option', { value: k, textContent: t }));
    s.value = now; s.onchange = pick(() => { if (s.value) { write({ at: 'each', key: 'lo' }, VOICES[s.value][0]); write({ at: 'each', key: 'hi' }, VOICES[s.value][1]); } }); box.append(lab, s);
  }
  else if (d.opts) { const s = el('select', { id }); for (const [k, t] of Object.entries(d.opts)) s.append(el('option', { value: k, textContent: t })); s.value = String(v); s.onchange = pick(() => { if (d.key === 'start' && s.value === 'manual') fillStarts(new Sim(scene), true); write(d, d.num ? +s.value : s.value); }); box.append(lab, s); }
  else if (d.text || d.area) { const t = el(d.area ? 'textarea' : 'input', d.area ? { id, rows: 3 } : { id, type: 'text' }); t.value = v; t.spellcheck = false; t.oninput = () => { write(d, t.value.slice(0, 4000)); changed(); }; t.onchange = () => { commit(); if (tab === 'own') panel(); }; box.append(lab, t); if (d.area) box.append(el('small', { id: 'micro' })); }
  else {
    // A slider for playing and a number box for exact values.
    const f = d.freq, lg = d.log, up = x => f ? toMidi(x, 440) : lg ? Math.log(x) : +x, dn = x => f ? toHz(+x, 440) : lg ? Math.exp(+x) : +x;
    const lo = f ? toMidi(27.5) : up(d.min), hi = f ? toMidi(4186) : up(d.max), snap = x => f ? +x.toFixed(2) : lg ? +x.toPrecision(3) : x;
    const r = el('input', { id: id + '-r', type: 'range', min: lo, max: hi, step: f ? 1 : lg ? 0.01 : d.step }); r.setAttribute('aria-label', d.label); r.value = up(v);
    const n = el('input', { id, type: 'number', step: 'any', value: f ? +(+v).toFixed(2) : fmt(v, d) }), tip = f ? el('span', { className: 'unit' }) : null;
    const put = x => { write(d, x); if (tip) tip.textContent = named(toMidi(x, scene.group.a4)) + ', Hz'; changed(d); };
    r.oninput = () => { const x = snap(dn(r.value)); n.value = f ? x : fmt(x, d); put(x); };
    n.onchange = () => { let x = +n.value; if (n.value === '' || !Number.isFinite(x)) x = valueOf(d); x = f ? Math.min(12000, Math.max(16, x)) : Math.min(d.hard || d.max, Math.max(d.min, x)); if (d.step === 1) x = Math.round(x); n.value = f ? +x.toFixed(2) : fmt(x, d); r.value = up(x); put(x); commit(); panel(); };
    r.onchange = () => { commit(); panel(); };
    if (tip) { tip.textContent = named(toMidi(v, scene.group.a4)) + ', Hz'; lab.append(tip); }
    box.append(lab, el('div', { className: 'pair' }, r, n));
  }
  if (d.hint) box.append(el('small', { textContent: d.hint }));
  return box;
}

function feedback() { // how the typed scale was read
  const m = $('micro'); if (!m) return; const g = scene.group, { notes, bad } = readMicro(g);
  m.className = bad.length || !notes.length ? 'bad' : '';
  m.textContent = (notes.length ? notes.length + (notes.length === 1 ? ' note: ' : ' notes: ') + notes.slice(0, 12).map(x => hz(toHz(x, g.a4))).join(', ') + (notes.length > 12 ? ' and more' : '') + ' Hz.' : 'No notes yet, so performers stay in the middle of their range.') + (bad.length ? ' Could not read: ' + bad.join(' ') + '.' : '');
}
// Starting pitches chosen by hand. Switching to them begins from wherever the performers were starting already.
function fillStarts(from, onlyMissing) { from.p.forEach((p, i) => { const o = scene.own[i] ||= {}; if (sim.cfg[i].rule !== 'lock' && !(onlyMissing && 'startHz' in o)) o.startHz = +toHz(p.pitch, scene.group.a4).toFixed(2); if (!Object.keys(o).length) delete scene.own[i]; }); }
function startList() {
  const box = el('div', { className: 'row' }, el('div', { className: 'lab', textContent: 'Starting pitch of each performer, Hz' })), grid = el('div', { className: 'starts' });
  sim.cfg.forEach((c, i) => {
    const say = el('small'), n = el('input', { id: 'start-' + i, type: 'number', step: 'any', value: +(+(c.rule === 'lock' ? c.lockHz : c.startHz)).toFixed(2), disabled: c.rule === 'lock' }); n.setAttribute('aria-label', 'Starting pitch of performer ' + (i + 1));
    const tell = () => { const cc = sim.cfg[i]; say.textContent = cc.rule === 'lock' ? 'locked' : named(sim.fit(toMidi(cc.startHz, scene.group.a4), cc)); }; tell();
    n.onchange = () => { const x = +n.value; if (n.value !== '' && Number.isFinite(x)) (scene.own[i] ||= {}).startHz = Math.min(12000, Math.max(16, x)); n.value = +sim.cfg[i].startHz.toFixed(2); changed({ restart: 1 }); n.value = +sim.cfg[i].startHz.toFixed(2); tell(); commit(); };
    grid.append(el('label', { htmlFor: n.id }, el('span', { className: 'dot', style: 'background:' + color(i) }), String(i + 1)), n, say);
  });
  box.append(grid, el('small', { textContent: 'The note name shows where each one really starts, after its range and scale are applied.' }), el('div', { className: 'btns' }, el('button', { type: 'button', textContent: 'Use the pitches they have now', onclick() { fillStarts(sim); changed({ restart: 1 }); commit(); panel(); } })));
  return box;
}
const closed = new Set(['Motion in the room', 'Sound']);
function panel() {
  const P = $('panel'), focus = document.activeElement?.id, top = P.parentNode.scrollTop; P.replaceChildren();
  document.querySelectorAll('[role=tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
  if (tab === 'saved') return savedPanel(P);
  if (tab === 'own') {
    const chips = el('div', { className: 'btns', id: 'chips' });
    for (let i = 0; i < scene.group.n; i++) { const b = el('button', { type: 'button', onclick() { sel.has(i) && sel.size > 1 ? sel.delete(i) : sel.add(i); roster(); panel(); } }, el('span', { className: 'dot', style: 'background:' + color(i) }), String(i + 1)); b.setAttribute('aria-pressed', sel.has(i)); chips.append(b); }
    const some = (t, f) => el('button', { className: 'link', type: 'button', textContent: t, onclick() { const s = [...Array(scene.group.n).keys()].filter(f); if (s.length) { sel = new Set(s); roster(); panel(); } } });
    const one = sel.size === 1 ? firstSel() : -1, box = el('div', { className: 'pad' }, el('h2', { textContent: sel.size === 1 ? 'Performer ' + (one + 1) : sel.size + ' performers selected' }), el('p', { textContent: 'Changes here apply only to the performers you select. Anything you leave alone follows the Everyone tab.' }), chips,
      el('div', { className: 'btns' }, some('All', () => true), some('Odd', i => i % 2 === 0), some('Even', i => i % 2 === 1), ...[...sel].length === 1 ? [] : [some('Only the first', i => i === firstSel())]));
    if (one >= 0) box.append(el('div', { className: 'btns' }, (() => { const b = el('button', { type: 'button', textContent: 'Listen through their headphones', onclick() { ears = ears === one ? -1 : one; if (ears >= 0 && !soundOn) toggleSound(); panel(); } }); b.setAttribute('aria-pressed', ears === one); return b; })()));
    P.append(box);
  }
  for (const sec of [...new Set(SETTINGS.map(d => d.sec))]) {
    const list = SETTINGS.filter(d => d.sec === sec && visible(d)); if (!list.length) continue;
    const inn = el('div', { className: 'in' }, ...list.map(control)), D = el('details', { open: !closed.has(sec) }, el('summary', { textContent: sec }), inn);
    if (sec === 'Group' && tab === 'group' && scene.group.start === 'manual') inn.children[2].after(startList());
    D.ontoggle = () => D.open ? closed.delete(sec) : closed.add(sec);
    const spreadOut = (title, text, key, f) => el('div', { className: 'btns' }, el('button', { type: 'button', textContent: text, title, onclick() { for (let i = 0; i < scene.group.n; i++) (scene.own[i] ||= {})[key] = f(i, scene.group.n); changed(); commit(); panel(); } }));
    if (sec === 'Who hears whom' && tab === 'group' && shuf(scene.group)) inn.append(spreadOut('Set a random interval for each singer, from half to nearly double the shared one', 'Give each singer their own interval', 'swapEvery', () => +(scene.each.swapEvery * (0.5 + Math.random() * 1.4)).toFixed(1)));
    if (sec === 'Rule' && tab === 'group' && sim.cfg.some(c => c.rule === 'choose')) inn.append(spreadOut('Set a random taste for each singer', 'Give each singer their own taste', 'taste', () => Math.round((Math.random() * 2 - 1) * 20) / 20));
    if (sec === 'Range' && tab === 'group') inn.append(el('div', { className: 'btns' },
      el('button', { type: 'button', textContent: 'Split into four voices', title: 'Give a quarter of the group each of bass, tenor, alto and soprano', onclick() { const s = Performers.satb(scene.group.n); for (const i in s) if ((scene.own[i] || {}).rule !== 'lock') scene.own[i] = { ...(scene.own[i] || {}), ...s[i] }; changed(); commit(); panel(); } })));
    if (sec === 'Pitch' && tab === 'group' && disc(scene.group) && scene.group.micro) {
      const n = el('input', { id: 'equal', type: 'number', min: 1, max: 100, value: 19 }); n.style.width = '76px';
      const fill = (text, unit, more = {}) => { Object.assign(scene.group, { microText: text, microUnit: unit, microRepeat: 'octave', ...more }); changed(); commit(); panel(); };
      inn.append(el('p', { className: 'unit', textContent: 'You can mix units: 330hz, 702c and 3/2 all work. Or start from one of these:' }), el('div', { className: 'btns' },
        el('button', { type: 'button', textContent: 'Just intonation', onclick: () => fill('1/1, 9/8, 5/4, 4/3, 3/2, 5/3, 15/8', 'ratio') }),
        el('button', { type: 'button', textContent: 'Harmonics 8 to 16', onclick: () => fill('8/8, 9/8, 10/8, 11/8, 12/8, 13/8, 14/8, 15/8', 'ratio') }),
        el('button', { type: 'button', textContent: 'Bohlen-Pierce', onclick: () => fill(Array.from({ length: 13 }, (_, i) => (i * 146.304).toFixed(1)).join(', '), 'cents', { microRepeat: 'period', microPeriod: 1901.96 }) })),
        el('div', { className: 'btns' }, n, el('button', { type: 'button', textContent: 'equal steps per octave', onclick: () => { const k = Math.min(100, Math.max(1, Math.round(+n.value) || 12)); fill(Array.from({ length: k }, (_, i) => +(i * 1200 / k).toFixed(2)).join(', '), 'cents'); } })));
    }
    P.append(D);
  }
  const over = Object.keys(scene.own).filter(i => +i < scene.group.n && Object.keys(scene.own[i]).some(k => k !== 'startHz'));
  if (tab === 'group' && over.length) P.append(el('div', { className: 'pad' }, el('p', { textContent: (over.length === 1 ? 'Performer ' : 'Performers ') + over.map(i => +i + 1).join(', ') + ' have their own settings, which win over these.' }), el('button', { type: 'button', textContent: 'Make everyone the same', onclick() { for (const i in scene.own) { const h = scene.own[i].startHz; if (h === undefined) delete scene.own[i]; else scene.own[i] = { startHz: h }; } changed(); commit(); panel(); } })));
  feedback(); P.parentNode.scrollTop = top; if (focus && $(focus) && document.activeElement !== $(focus)) $(focus).focus({ preventScroll: true });
}

// ---- favourites: a scene plus the take that led to it
const MAXTAKE = 400000;
function snapshot(name) { const t = Take.copy(take.save(sim)), item = { name, when: new Date().toISOString(), scene: copy(scene), take: t }; if (JSON.stringify(t).length > MAXTAKE) delete item.take; return item; }
async function keepIt() {
  const from = PRESETS.find(x => x.id === current)?.name || mine[current]?.name || 'Favourite', names = new Set(Object.values(mine).map(m => m.name)); let n = 1; const base = from.replace(/ \d+$/, ''); while (names.has(base + ' ' + n)) n++;
  const id = 'm' + Date.now().toString(36), item = snapshot(base + ' ' + n); mine[id] = item; tab = 'saved'; scenes(); roster(); panel();
  const where = await FavouriteStore.save(id, item), m = $('savemsg');
  if (m) m.textContent = `Saved as “${item.name}”` + (where === 'nowhere' ? ', but only until you close this page.' : where === 'browser' ? ' in this browser.' : '.') + (item.take ? '' : ' It was too long to replay exactly, so only the settings were kept.');
}
$('save').onclick = keepIt;
function savedPanel(P) {
  const list = el('div', { id: 'favs' }), box = el('textarea', { id: 'code', rows: 5, spellcheck: false }); box.style.width = '100%'; box.value = JSON.stringify(snapshot('Shared scene'));
  const entries = Object.entries(mine).sort((a, b) => String(b[1].when).localeCompare(String(a[1].when)));
  for (const [id, m] of entries) {
    const name = el('input', { type: 'text', id: 'fav-' + id, value: m.name, maxLength: 60 }); name.setAttribute('aria-label', 'Name');
    name.onchange = () => { m.name = name.value.trim() || m.name; name.value = m.name; FavouriteStore.save(id, m); scenes(); };
    const del = el('button', { type: 'button', textContent: 'Delete', async onclick() { if (del.textContent !== 'Sure?') { del.textContent = 'Sure?'; setTimeout(() => { del.textContent = 'Delete'; }, 3000); return; }
      try { await FavouriteStore.remove(id); delete mine[id]; if (current === id) open('neighbours'); scenes(); panel(); } catch { $('savemsg').textContent = 'It could not be deleted. Try again when you are online.'; } } });
    const d = new Date(m.when), info = [isNaN(d) ? '' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }), m.take ? clock(m.take.end * DT) + ' recorded' : 'settings only'].filter(Boolean).join(', ');
    list.append(el('div', { className: 'saved' }, name, el('button', { type: 'button', textContent: 'Play', onclick() { open(id); playing = true; buttons(); } }), del), el('small', { className: 'unit', textContent: info }));
  }
  if (!entries.length) list.append(el('p', { textContent: 'Nothing saved yet. When you hear something you love, press Save. It keeps what you just heard from its first second, including every change you made along the way.' }));
  P.append(el('div', { className: 'pad' }, el('h2', { textContent: 'Favourites' }), el('p', { id: 'savemsg', role: 'status', textContent: entries.length ? 'Play one to hear the same performance again. After the recorded part it carries on by itself.' : '' }), list),
  el('div', { className: 'pad' }, el('h2', { textContent: 'Copy or paste a performance' }), el('p', { textContent: 'What is playing now, as text, to keep or send to someone.' }), box, el('div', { className: 'btns' },
    el('button', { type: 'button', textContent: 'Copy', async onclick() { try { await navigator.clipboard.writeText(box.value); this.textContent = 'Copied'; } catch { box.select(); this.textContent = 'Press Ctrl or ⌘ C'; } } }),
    el('button', { type: 'button', textContent: 'Use this text', onclick() { try { const j = JSON.parse(box.value), it = j.scene ? j : { scene: j }; if (!it.scene.group || !it.scene.each) throw 0; const v = goodTake(it.take); if (v) { start(v); this.textContent = 'Playing'; } else { scene = clean(it.scene); sim.set(scene); restart(); roster(); this.textContent = 'Loaded'; } commit(); } catch { this.textContent = 'That is not a performance'; } } }))));
}
for (const [id, m] of Object.entries(keep.mine || {})) if (m && m.scene) FavouriteStore.save(id, { name: m.name, scene: m.scene }); // from the first version
FavouriteStore.load(items => {
  mine = {}; for (const [id, m] of Object.entries(items)) if (m && m.scene) mine[id] = { ...m, name: String(m.name || 'Favourite').slice(0, 60) };
  scenes(); if (tab === 'saved' && !$('favs')?.contains(document.activeElement)) panel();
});

// ---- roster
const rows = [];
function roster() {
  const B = $('roster').tBodies[0], n = scene.group.n;
  while (rows.length > n) rows.pop().tr.remove();
  while (rows.length < n) { const i = rows.length, b = el('button', { type: 'button' }), c = [0, 1, 2, 3].map(() => el('td')), tr = el('tr', {}, el('td', {}, b), ...c); tr.onclick = e => choose(i, e.shiftKey); B.append(tr); rows.push({ tr, b, c }); }
  rows.forEach((r, i) => { r.b.replaceChildren(el('span', { className: 'dot', style: 'background:' + color(i) }), String(i + 1)); r.tr.className = tab === 'own' && sel.has(i) ? 'on' : ''; r.c[2].textContent = RULES[sim.cfg[i].rule]; });
  live();
}
function live() {
  rows.forEach((r, i) => { const p = sim.p[i]; if (!p) return; r.c[0].textContent = named(p.pitch); r.c[1].textContent = hz(toHz(p.pitch, scene.group.a4)); const q = listens(sim.cfg[i]) ? p.hears.map(j => j + 1).join(', ') : ''; r.c[3].textContent = q || '–';
    if (sim.cfg[i].rule === 'triad') { const t = sim.chordOf(i); r.c[2].textContent = t ? 'In ' + NOTE[((Math.round(t.root) % 12) + 12) % 12] + ' ' + t.type : 'Looking for a triad'; } });
  const tri = sim.cfg.flatMap((c, i) => c.rule === 'triad' ? [i] : []);
  const s = sim.stats(), m = clock;
  const notes = s.notes === 1 ? 'one note' : s.notes + ' different notes';
  $('status').textContent = m(sim.t) + (take.replaying ? ' of ' + m(take.end * DT) + ', replaying.' : '') + (s.settledAt !== null ? `  Settled on ${notes} after ${s.settledAt.toFixed(0)} s` : `  Moving. ${notes[0].toUpperCase() + notes.slice(1)} across ${s.width.toFixed(1)} semitones`)
    + (tri.length ? `. ${tri.filter(i => sim.chordOf(i)).length} of ${tri.length} hear a complete triad` : '');
}
function choose(i, add) { if (add && tab === 'own') sel.has(i) && sel.size > 1 ? sel.delete(i) : sel.add(i); else sel = new Set([i]); tab = 'own'; if (ears >= 0) ears = i; roster(); panel(); }

// ---- drawing
let look = {}, lookAt = 0;
function theme() { const now = performance.now(); if (now - lookAt < 400) return look; lookAt = now; const e = document.createElement('i'); document.body.append(e); const g = v => { e.style.color = `var(${v})`; return getComputedStyle(e).color; }; const d = dark(); look = { ink: g('--ink'), soft: g('--soft'), line: g('--line'), field: g('--field'), ac: g('--ac'), d }; e.remove(); return look; }
function fit(c) { const r = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight; if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); } const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); return [x, w, h]; }
const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
function drawRoom() {
  const [x, W] = fit($('room')), T = theme(), P = sim.p, R = P.length > 24 ? 9 : 13, focus = tab === 'own', wrap = scene.group.walls === 'wrap';
  P.forEach((p, i) => { if (!listens(sim.cfg[i])) return; const hot = focus && sel.has(i); x.globalAlpha = focus ? (hot ? 1 : .15) : P.length > 16 ? .35 : .55; x.lineWidth = hot ? 2.5 : 1.5; x.strokeStyle = x.fillStyle = color(i);
    for (const j of p.hears) { const q = P[j]; if (!q) continue; let dx = p.x - q.x, dy = p.y - q.y; if (wrap && (Math.abs(dx) > .5 || Math.abs(dy) > .5)) continue; dx *= W; dy *= W; const d = Math.hypot(dx, dy); if (d < 2 * R + 6) continue; const ux = dx / d, uy = dy / d;
      // curve a little so two-way pairs show both lines
      const ax = q.x * W + ux * R, ay = q.y * W + uy * R, bx = p.x * W - ux * (R + 3), by = p.y * W - uy * (R + 3), b = Math.min(16, d * .09), mx = (ax + bx) / 2 - uy * b, my = (ay + by) / 2 + ux * b;
      x.beginPath(); x.moveTo(ax, ay); x.quadraticCurveTo(mx, my, bx, by); x.stroke();
      const a = Math.atan2(by - my, bx - mx); x.beginPath(); x.moveTo(bx, by); x.lineTo(bx - 8 * Math.cos(a - .45), by - 8 * Math.sin(a - .45)); x.lineTo(bx - 8 * Math.cos(a + .45), by - 8 * Math.sin(a + .45)); x.fill(); } });
  x.globalAlpha = 1; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `600 ${R}px ${FONT}`;
  P.forEach((p, i) => { const X = p.x * W, Y = p.y * W; x.fillStyle = color(i); x.beginPath(); if (sim.cfg[i].rule === 'lock') x.rect(X - R, Y - R, 2 * R, 2 * R); else x.arc(X, Y, R, 0, 7); x.fill();
    if ((focus && sel.has(i)) || ears === i) { x.strokeStyle = T.ink; x.lineWidth = 2; x.beginPath(); x.arc(X, Y, R + 6, 0, 7); x.stroke(); }
    x.fillStyle = T.d ? '#111' : '#fff'; x.fillText(i + 1, X, Y + .5); });
}
function drawTrace() {
  const [x, W, H] = fit($('trace')), T = theme(), g = scene.group, L = 62, RR = 26, B = 24; let a = Infinity, b = -Infinity;
  sim.cfg.forEach((c, i) => { const p = sim.p[i].pitch; if (c.rule !== 'lock') { a = Math.min(a, c.min); b = Math.max(b, c.max); } a = Math.min(a, p); b = Math.max(b, p); }); a -= 1.5; b += 1.5; if (b - a < 6) { a -= 3; b += 3; }
  const y = m => 8 + (b - m) / (b - a) * (H - B - 8), t1 = Math.max(sim.t, span), X = t => L + (t - (t1 - span)) / span * (W - L - RR);
  x.font = `12px ${FONT}`; x.textBaseline = 'middle'; x.textAlign = 'right'; x.lineWidth = 1;
  if (disc(g)) { const N = notesBetween(g, a, b); if (N.length < H / 4) { x.strokeStyle = T.line; x.globalAlpha = .55; for (const m of N) { x.beginPath(); x.moveTo(L, y(m)); x.lineTo(W - RR, y(m)); x.stroke(); } x.globalAlpha = 1; } }
  if (tab === 'own') { const c = sim.cfg[firstSel()]; if (c.rule !== 'lock') { x.fillStyle = T.ac; x.globalAlpha = .1; x.fillRect(L, y(c.max), W - L - RR, y(c.min) - y(c.max)); x.globalAlpha = 1; } }
  const gap = (b - a) > 60 ? 12 : (b - a) > 26 ? 6 : 3; x.fillStyle = T.soft; x.strokeStyle = T.line;
  for (let m = Math.ceil(a / gap) * gap; m <= b; m += gap) { x.beginPath(); x.moveTo(L - 5, y(m)); x.lineTo(disc(g) ? L : W - RR, y(m)); x.stroke(); x.fillText(NOTE[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1) + ' ' + toHz(m, g.a4).toFixed(0), L - 8, y(m)); }
  x.textAlign = 'center'; for (let t = Math.ceil((t1 - span) / 10) * 10; t <= t1; t += 10) x.fillText(t + ' s', Math.min(W - 16, X(t)), H - 10);
  const from = traces.findIndex(q => q.t >= t1 - span), v = from < 0 ? [] : traces.slice(from), focus = tab === 'own'; x.lineJoin = 'round';
  sim.p.forEach((p, i) => { const hot = !focus || sel.has(i); x.globalAlpha = hot ? 1 : .28; x.strokeStyle = color(i); x.lineWidth = focus && hot ? 3 : 2; x.beginPath(); let was = null;
    for (const q of v) { const m = q.p[i]; if (m === undefined) { was = null; continue; } const s = disc(g) || Math.abs(m - was) > 5; if (was === null) x.moveTo(X(q.t), y(m)); else { if (disc(g)) x.lineTo(X(q.t), y(was)); s && !disc(g) ? x.moveTo(X(q.t), y(m)) : x.lineTo(X(q.t), y(m)); } was = m; }
    x.stroke(); x.fillStyle = color(i); x.beginPath(); x.arc(X(sim.t) + 4, y(p.pitch), 4.5, 0, 7); x.fill(); x.textAlign = 'left'; if (sim.p.length <= 16 || (focus && hot)) x.fillText(i + 1, X(sim.t) + 11, y(p.pitch)); });
  x.globalAlpha = 1;
}
function draw() { drawRoom(); drawTrace(); }

// ---- clock: a worker keeps time so sound carries on in a background tab
let stale = false, met = 0, asked = 0, hinted = null;
function hint(on) { if (hinted === on) return; hinted = on; $('hint').textContent = on ? (navigator.maxTouchPoints ? 'Bar moving but nothing to hear? Turn the phone volume up, check silent mode, and check it isn’t sending sound to a Bluetooth device.' : '') : 'Sound is being blocked here. Tap “Try sound again”. If that fails, open this page in Safari or Chrome.'; $('hint').hidden = !$('hint').textContent; buttons(); }
let lastTick = performance.now(), owed = 0, slow = 0;
function tick() {
  const now = performance.now(), el = Math.min(1.5, (now - lastTick) / 1000); lastTick = now;
  if (playing) { owed += el * +$('speed').value; let k = 0; while (owed >= DT && k++ < 1600) { const s = take.due(sim, scene); if (s) { scene = s; stale = true; } sim.step(); owed -= DT; if (sim.tick % 5 === 0) traces.push({ t: sim.t, p: sim.p.map(p => p.pitch) }); } if (owed > 1) owed = 0; if (traces.length > 3000) traces.splice(0, 1500); }
  if (sound) sound.update(sim, soundOn && playing, (+$('vol').value) ** 2 * 1.3, ears >= 0 ? new Set([ears, ...sim.p[ears].hears]) : null);
  if (now - slow > 200) { slow = now; if (stale) { stale = false; roster(); if (tab !== 'saved') panel(); } live(); }
  if (soundOn && now - met > 60) { met = now; const on = sound.ctx.state === 'running'; $('level').style.width = (on ? Math.min(100, Math.sqrt(sound.loudness()) * 160) : 0) + '%'; if (now - asked > 1200) hint(on); }
}
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),20)'], { type: 'text/javascript' }))); let ok = false; w.onmessage = () => { ok = true; tick(); }; setTimeout(() => { if (!ok) setInterval(tick, 20); }, 1500); } catch { setInterval(tick, 20); }
(function loop() { draw(); requestAnimationFrame(loop); })();

// ---- buttons
function buttons() { $('play').textContent = playing ? 'Pause' : 'Play'; $('sound').textContent = soundOn ? (hinted === false ? 'Try sound again' : 'Sound is on') : 'Turn sound on'; $('bar').hidden = !soundOn; if (!soundOn) $('hint').hidden = true; $('sound').setAttribute('aria-pressed', soundOn); }
function toggleSound() {
  const retry = soundOn && sound.ctx.state !== 'running'; soundOn = retry || !soundOn; asked = performance.now(); hinted = null;
  if (soundOn) { try { sound ||= new Sound(); sound.wake()?.catch(() => {}); playing = true; } catch { soundOn = false; $('hint').textContent = 'This browser can’t make sound here. Open the page in Safari or Chrome.'; } } else sound.rest();
  buttons(); if (!sound) $('hint').hidden = false;
}
// Phones stop sound after a call, a lock or an app switch. The next tap brings it back.
addEventListener('pointerup', e => { if (soundOn && sound.ctx.state !== 'running' && e.target !== $('sound')) sound.wake()?.catch(() => {}); }, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && soundOn && sound.ctx.state !== 'running') sound.wake()?.catch(() => {}); });
$('sound').onclick = toggleSound; $('play').onclick = () => { playing = !playing; buttons(); };
$('again').onclick = restart; 
$('replay').onclick = () => start({ start: take.start, events: take.events, end: Math.max(take.end, sim.tick) });
$('fresh').onclick = () => { scene.group.seed = 1 + Math.floor(Math.random() * 99999); changed({ restart: 1 }); commit(); panel(); };
$('mixp').onclick = () => { take.takeOver(sim); sim.scatterPitch(); take.add(sim, 'p'); }; $('mixr').onclick = () => { take.takeOver(sim); sim.scatterPlace(); take.add(sim, 'r'); };
$('undo').onclick = () => { if (!undo.length) return; scene = JSON.parse(undo.pop()); last = JSON.stringify(scene); $('undo').disabled = !undo.length; if (last === JSON.stringify(original(current))) delete work[current]; else if (!mine[current]) work[current] = copy(scene); persist(); changed(); about(); panel(); };
$('scene').onchange = e => open(e.target.value);
document.querySelectorAll('[role=tab]').forEach(b => { b.onclick = () => { tab = b.dataset.tab; roster(); panel(); }; });
addEventListener('keydown', e => { if (e.code === 'Space' && !/^(INPUT|SELECT|TEXTAREA|BUTTON|SUMMARY)$/.test(e.target.tagName)) { e.preventDefault(); $('play').click(); } });
{ const c = $('room'); let held = null, moved = false, sx = 0, sy = 0;
  const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width]; };
  c.onpointerdown = e => { const [x, y, w] = at(e); let b = 26 / w; held = null; for (const p of sim.p) { const d = Math.hypot(p.x - x, p.y - y); if (d < b) { b = d; held = p; } } if (held) { c.setPointerCapture(e.pointerId); moved = false; sx = e.clientX; sy = e.clientY; } else if (tab === 'own') { tab = 'group'; roster(); panel(); } };
  c.onpointermove = e => { if (!held) return; if (Math.hypot(e.clientX - sx, e.clientY - sy) > 4 && !moved) { moved = true; take.takeOver(sim); held.held = true; take.add(sim, 'h', sim.p.indexOf(held)); } if (moved && sim.p.includes(held)) { const [x, y] = at(e), r = v => Math.round(Math.min(.97, Math.max(.03, v)) * 1e4) / 1e4; held.x = r(x); held.y = r(y); take.add(sim, 'm', sim.p.indexOf(held), held.x, held.y); } };
  c.onpointerup = c.onpointercancel = e => { if (!held) return; const i = sim.p.indexOf(held); if (held.held && i >= 0) { held.held = false; take.add(sim, 'l', i); } held = null; if (!moved && i >= 0 && e.type === 'pointerup') choose(i, e.shiftKey); }; }
for (let i = 0; i < 300; i++) { sim.step(); if (sim.tick % 5 === 0) traces.push({ t: sim.t, p: sim.p.map(p => p.pitch) }); } // open mid-performance
buttons(); about(); roster(); panel();
}
