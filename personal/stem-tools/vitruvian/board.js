// The leaderboard. It needs a shared store; without one it says "coming soon".
// To open it, set `store` in start() to an object with watch, add and remove.
// Only initials, the ratios, photo or tape, and the date are stored.
import { clean, score } from './ratios.js';

const MINE = 'vitruvian-mine';
const read = () => { try { return JSON.parse(localStorage.getItem(MINE)) || []; } catch { return []; } };
const write = v => { try { localStorage.setItem(MINE, JSON.stringify(v)); } catch {} };
const BLOCKED = 'LEO ASS CUM FUC FUK FUX FCK FAG KKK NIG NGR SEX TIT WTF CNT COK DIK DIC DYK JIZ KUM KYS PIS POO PUS RAP SHT SLT STD TWT VAG WOP JAP GOK NAZ SS. .SS'.split(' ');
export const allowed = n => /^[A-Z0-9.]{3}$/.test(n) && n !== '...' && !BLOCKED.includes(n);

let store = null, rows = [], tell = () => {};
export let state = 'loading'; // loading | open | offline | soon

// Never trust a stored score: check the ratios and work the score out again.
function tidy(list) {
  return list.map(e => {
    const r = clean(e?.r);
    if (!r || !allowed(String(e.n))) return null;
    return { n: e.n, how: e.how === 'tape' ? 'tape' : 'photo', at: +e.at || 0, r, s: score(r) };
  }).filter(Boolean).sort((a, b) => b.s - a.s || a.at - b.at);
}
const set = st => { state = st; tell(); };

export async function start(onChange) {
  tell = onChange;
  set('soon');
}
export const list = () => rows;
export const mine = n => read().includes(n);
export const taken = n => rows.some(e => e.n === n);

export async function save(n, how, ratios) {
  const r = clean(ratios);
  if (!store || !r || !allowed(n)) throw new Error('bad entry');
  if (taken(n)) throw new Error('taken');
  await store.add({ n, how, r, s: score(r), at: Date.now() });
  write([...read(), n]);
}
export async function remove(n) { await store.remove(n); write(read().filter(x => x !== n)); }
