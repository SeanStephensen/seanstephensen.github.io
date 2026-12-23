// Leonardo's rules, the measuring and the score. No drawing in here.
// Every length is a share of the person's height.

// ideal: Leonardo's fraction from the notes on the drawing (about 1490).
// real: average men / women. Air Force recruits, PMC7284298; arm span from the
// 2012 US Army survey (men only). null = not measured, or a misprint in the paper.
export const RULES = [
  { k: 'span',  name: 'Arm span', ideal: 1,      frac: '1',    real: [1.033, null], note: 'Fingertip to fingertip equals your height.' },
  { k: 'head',  name: 'Head', ideal: 1 / 8,      frac: '1/8',  real: [0.14, 0.15],  note: 'Bottom of the chin to the top of the head.' },
  { k: 'top',   name: 'Top of chest to crown', ideal: 1 / 6, frac: '1/6', real: [null, null], note: 'The notch at the base of the neck to the top of the head.' },
  { k: 'nip',   name: 'Nipples to crown', ideal: 1 / 4, frac: '1/4', real: [0.27, 0.28], note: 'Nipple line to the top of the head.' },
  { k: 'sho',   name: 'Shoulder width', ideal: 1 / 4, frac: '1/4', real: [0.24, 0.25], note: 'Outer edge to outer edge, at the widest.' },
  { k: 'arm',   name: 'Shoulder to elbow', ideal: 1 / 8, frac: '1/8', real: [null, null], note: 'End of the shoulder to the elbow.' },
  { k: 'cub',   name: 'Elbow to fingertip', ideal: 1 / 4, frac: '1/4', real: [null, null], note: 'The old cubit. Some English versions say 1/5, but the Italian says a quarter.' },
  { k: 'hand',  name: 'Hand', ideal: 1 / 10, frac: '1/10', real: [null, null], note: 'Wrist crease to the tip of the middle finger.' },
  { k: 'mid',   name: 'Groin height', ideal: 1 / 2, frac: '1/2', real: [0.45, null], note: 'Floor to groin. Leonardo puts it exactly halfway up.' },
  { k: 'knee',  name: 'Sole to knee', ideal: 1 / 4, frac: '1/4', real: [0.27, 0.27], note: 'Floor to just below the kneecap.' },
  { k: 'thigh', name: 'Knee to groin', ideal: 1 / 4, frac: '1/4', real: [0.18, 0.18], note: 'Just below the kneecap to the groin.' },
];
export const FOOT = { k: 'foot', name: 'Foot', ideal: 1 / 7, frac: '1/7', real: [null, null], note: 'Heel to big toe. Shown for interest, not scored, because a front photo cannot see it.' };
export const IDEAL = Object.fromEntries([...RULES, FOOT].map(r => [r.k, r.ideal]));
IDEAL.hip = 0.19; // for drawing only, Leonardo gives no rule for hips

export const off = (rule, v) => v / rule.ideal - 1;      // +0.05 = 5% longer than his rule
const POINTS_PER_PERCENT = 3;
export const marks = (rule, v) => Math.max(0, 100 - POINTS_PER_PERCENT * 100 * Math.abs(off(rule, v)));

// A percent with one decimal: the plain average of the eleven marks.
export function score(r) {
  return Math.round(RULES.reduce((s, q) => s + marks(q, r[q.k]), 0) / RULES.length * 10) / 10;
}

// Pale chalk when close, darker red the further away.
export const RAMP = [
  { upTo: 0.03, c: '#d9824f', t: 'within 3%' },
  { upTo: 0.08, c: '#c24d2a', t: '3 to 8%' },
  { upTo: 0.15, c: '#9a2a1b', t: '8 to 15%' },
  { upTo: 0.25, c: '#6a1413', t: '15 to 25%' },
  { upTo: Infinity, c: '#37090c', t: 'over 25%' },
];
export const shade = o => RAMP.find(s => Math.round(Math.abs(o) * 100) / 100 <= s.upTo).c;

// The points a person can drag, in the order they are visited.
export const POINTS = [
  ['crown', 'Top of head', 'The top of the skull. Ignore tall hair or a hat.'],
  ['chin', 'Chin', 'The lowest edge of the chin.'],
  ['notch', 'Top of chest', 'The notch at the base of the neck.'],
  ['nipple', 'Nipple line', 'Halfway between the nipples.'],
  ['shoL', 'Left shoulder', 'The outer edge, where the shoulder meets the arm.'],
  ['shoR', 'Right shoulder', 'The outer edge, where the shoulder meets the arm.'],
  ['elbL', 'Left elbow', 'The middle of the elbow crease.'],
  ['elbR', 'Right elbow', 'The middle of the elbow crease.'],
  ['wriL', 'Left wrist', 'The crease where the hand begins.'],
  ['wriR', 'Right wrist', 'The crease where the hand begins.'],
  ['tipL', 'Left fingertip', 'The end of the longest finger.'],
  ['tipR', 'Right fingertip', 'The end of the longest finger.'],
  ['hipL', 'Left hip', 'The widest point of the hips.'],
  ['hipR', 'Right hip', 'The widest point of the hips.'],
  ['groin', 'Groin', 'Where the legs meet.'],
  ['kneL', 'Left knee', 'Just below the kneecap.'],
  ['kneR', 'Right knee', 'Just below the kneecap.'],
  ['sole', 'Soles', 'The floor under the feet, midway between them.'],
].map(([k, name, tip]) => ({ k, name, tip }));

// Points in photo pixels -> shares of height. Up and down is measured along the
// line from crown to soles, so a slightly tilted photo still works.
export function fromPoints(p) {
  const ax = p.sole.x - p.crown.x, ay = p.sole.y - p.crown.y, H = Math.hypot(ax, ay);
  if (!(H > 20)) return null;
  const ux = ax / H, uy = ay / H;
  const down = q => ((q.x - p.crown.x) * ux + (q.y - p.crown.y) * uy) / H;
  const across = (a, b) => Math.abs((b.x - a.x) * uy - (b.y - a.y) * ux) / H;
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / H;
  const avg = (a, b) => (a + b) / 2;
  const armL = d(p.shoL, p.elbL), armR = d(p.shoR, p.elbR);
  const foreL = d(p.elbL, p.wriL), foreR = d(p.elbR, p.wriR);
  const handL = d(p.wriL, p.tipL), handR = d(p.wriR, p.tipR);
  const groin = 1 - down(p.groin), knee = 1 - avg(down(p.kneL), down(p.kneR));
  const r = {
    // Follows the arm through elbow and wrist, so a small bend costs nothing.
    span: d(p.elbL, p.elbR) + foreL + foreR + handL + handR,
    head: down(p.chin), top: down(p.notch), nip: down(p.nipple),
    sho: across(p.shoL, p.shoR), arm: avg(armL, armR),
    hand: avg(handL, handR), cub: avg(foreL + handL, foreR + handR),
    mid: groin, knee, thigh: groin - knee, hip: across(p.hipL, p.hipR),
  };
  const L = armL + foreL + handL, R = armR + foreR + handR;
  r.even = Math.min(L, R) / Math.max(L, R);
  return r;
}

// The tape measure form, in inches.
export const TAPE = [
  ['height', 'Height', 'Barefoot, floor to top of head.', 'height'],
  ['span', 'Arm span', 'Arms straight out, fingertip to fingertip.', 'span'],
  ['head', 'Head', 'Bottom of chin to top of head, straight up.', 'head'],
  ['top', 'Top of chest to crown', 'Notch at the base of the neck to top of head.', 'top'],
  ['nip', 'Nipples to crown', 'Nipple line to top of head.', 'nip'],
  ['sho', 'Shoulder width', 'Outer edge to outer edge, straight across.', 'sho'],
  ['arm', 'Shoulder to elbow', 'End of the shoulder to the elbow, arm out.', 'arm'],
  ['cub', 'Elbow to fingertip', 'Elbow to the tip of the middle finger.', 'cub'],
  ['hand', 'Hand', 'Wrist crease to the tip of the middle finger.', 'hand'],
  ['mid', 'Groin height', 'Floor to groin. A trouser inseam plus the gap to the floor.', 'mid'],
  ['knee', 'Knee height', 'Floor to just below the kneecap.', 'knee'],
  ['hip', 'Hip width', 'Straight across at the widest, not around.', 'hip', true],
  ['foot', 'Foot length', 'Heel to big toe.', 'foot', true],
].map(([k, name, tip, show, optional]) => ({ k, name, tip, show, optional: !!optional }));

export function fromTape(m) {
  const H = m.height, r = {};
  for (const t of TAPE) if (t.k !== 'height' && m[t.k]) r[t.k] = m[t.k] / H;
  r.thigh = r.mid - r.knee;
  return r;
}

// A likely range for each share, used to catch slips and to clean shared scores.
const RANGE = { span: [.6, 1.5], head: [.07, .3], top: [.1, .35], nip: [.15, .45], sho: [.12, .45], arm: [.05, .3],
  cub: [.12, .42], hand: [.05, .2], mid: [.25, .7], knee: [.12, .42], thigh: [.04, .42], hip: [.08, .45], foot: [.07, .28], even: [.5, 1] };
export function unlikely(r) {
  return Object.keys(RANGE).filter(k => r[k] !== undefined && !(r[k] >= RANGE[k][0] && r[k] <= RANGE[k][1]));
}
// Returns only known, sane numbers, or null.
export function clean(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const r = {};
  for (const k of Object.keys(RANGE)) if (typeof raw[k] === 'number' && isFinite(raw[k])) r[k] = Math.round(raw[k] * 1e4) / 1e4;
  if (RULES.some(q => r[q.k] === undefined) || unlikely(r).length) return null;
  return r;
}

export function extras(r, height) {
  const list = [], diff = (r.span - 1) * (height || 0);
  const sign = n => (n > 0 ? '+' : n < 0 ? '\u2212' : '') + Math.abs(n).toFixed(1);
  list.push(['Ape index', r.span.toFixed(3), 'Arm span divided by height. Over 1 means long arms. US Army men average 1.033.']);
  list.push(['Ape index in inches', height ? sign(Math.round(diff * 10) / 10) + '"' : null, 'Arm span minus height, the way climbers and fighters usually quote it.']);
  list.push(['Heads tall', (1 / r.head).toFixed(1), 'How many of your heads stack up to your height. Leonardo draws 8.']);
  list.push(['Legs to upper body', (r.mid / (1 - r.mid)).toFixed(2), 'Leg length divided by everything above the groin. Leonardo wants 1.00.']);
  list.push(['Forearm to upper arm', ((r.cub - r.hand) / r.arm).toFixed(2), 'Elbow to wrist, divided by shoulder to elbow. Leonardo works out at 1.20.']);
  if (r.hip) list.push(['Shoulders to hips', (r.sho / r.hip).toFixed(2), 'Shoulder width divided by hip width. Over 1 means shoulders wider than hips.']);
  if (r.even) list.push(['Left and right arm match', (r.even * 100).toFixed(0) + '%', 'Well below 97% usually means the camera was off centre, not your arms.']);
  return list;
}
export const asFraction = v => v > 0.6 ? v.toFixed(2) : '1/' + (1 / v).toFixed(1);
