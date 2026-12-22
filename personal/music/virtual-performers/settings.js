// Every setting the panel shows. Add a line here to expose a new one.
// at: 'group' (one value for all) or 'each' (a value for everyone that individuals can override)
// when(g, c): show it only if it matters. g = group settings, c = the performer's settings.
const RULES = { center: 'Move to center', away: 'Move away', contrary: 'Mirror their movement', interval: 'Keep an interval', consonant: 'Find a consonant note', choose: 'Choose their own note', triad: 'Form a triad', follow: 'Follow one voice', wander: 'Wander freely', lock: 'Lock on a pitch', hold: 'Hold the starting note' };
const WAVES = { sine: 'Sine', triangle: 'Triangle', choir: 'Choir (soft vowel)', organ: 'Organ', sawtooth: 'Sawtooth', square: 'Square' };
const NOTE = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const listens = c => !['wander', 'lock', 'hold'].includes(c.rule);
const disc = g => g.pitchMode === 'discrete', dyn = g => g.assign !== 'static', shuf = g => g.assign === 'shuffle';
const usesK = g => dyn(g) || !['everyone', 'custom'].includes(g.pattern);
const SETTINGS = [
  { sec: 'Group', at: 'group', key: 'n', label: 'Number of performers', min: 1, max: 32, hard: 64, step: 1 },
  { sec: 'Group', at: 'group', key: 'layout', label: 'Starting places', opts: { circle: 'Circle', line: 'Line', grid: 'Grid', random: 'Random' }, restart: 1 },
  { sec: 'Group', at: 'group', key: 'start', label: 'Starting pitches', opts: { random: 'Random in each range', spread: 'Spread evenly, low to high', manual: 'Chosen by me for each performer', same: 'All in the middle' }, restart: 1 },
  { sec: 'Group', at: 'each', key: 'startHz', label: 'Starting pitch', freq: 1, restart: 1, hint: 'Moved to the nearest note allowed by the range and scale.', when: (g, c) => g.start === 'manual' && c.rule !== 'lock' },
  { sec: 'Group', at: 'group', key: 'seed', label: 'Random seed', min: 1, max: 100, hard: 99999, step: 1, restart: 1, hint: 'The same seed always gives the same performance.' },

  { sec: 'Who hears whom', at: 'group', key: 'assign', label: 'Assignment', opts: { static: 'Static: fixed connections', space: 'Dynamic: nearest in the room', pitch: 'Dynamic: closest in pitch', blend: 'Dynamic: room and pitch combined', shuffle: 'Dynamic: random people, reshuffled' } },
  { sec: 'Who hears whom', at: 'group', key: 'pattern', label: 'Connections', opts: { right: 'The ones to your right', left: 'The ones to your left', sides: 'Both sides', across: 'Across the circle', chain: 'A chain from performer 1', leader: 'The first performers lead', random: 'Random, then fixed', everyone: 'Everyone hears everyone', custom: 'My own list for each performer' }, when: g => !dyn(g) },
  { sec: 'Who hears whom', at: 'each', key: 'custom', label: 'Hears performers', text: 1, hint: 'Numbers with commas, such as 2, 5', when: g => !dyn(g) && g.pattern === 'custom' },
  { sec: 'Who hears whom', at: 'each', key: 'k', label: 'How many each one hears', min: 0, max: 12, hard: 63, step: 1, when: usesK },
  { sec: 'Who hears whom', at: 'group', key: 'blend', label: 'Room to pitch balance', min: 0, max: 1, step: 0.01, hint: '0 is room only, 1 is pitch only. An octave counts as much as the width of the room.', when: g => g.assign === 'blend' },
  { sec: 'Who hears whom', at: 'group', key: 'prefer', label: 'Prefer', opts: { near: 'The closest', far: 'The farthest' }, when: g => dyn(g) && !shuf(g) },
  { sec: 'Who hears whom', at: 'each', key: 'reach', label: 'Hearing distance', unit: 'room widths', min: 0.05, max: 1.5, step: 0.01, when: dyn },
  { sec: 'Who hears whom', at: 'group', key: 'reassign', label: 'Choose again every', unit: 's', min: 0.02, max: 20, hard: 600, step: 0.02, when: g => dyn(g) && !shuf(g) },
  { sec: 'Who hears whom', at: 'each', key: 'swapEvery', label: 'Headphones change every', unit: 's', min: 0.2, max: 30, hard: 3600, step: 0.1, when: shuf },
  { sec: 'Who hears whom', at: 'group', key: 'shuffle', label: 'When the headphones change', opts: { phase: 'Spread out, one singer after another', offset: 'At the offset I set for each singer', own: 'Loosely, a little early or late', together: 'All on the same pulse' }, when: shuf },
  { sec: 'Who hears whom', at: 'each', key: 'swapOffset', label: 'Offset', unit: 'fraction of the interval', min: 0, max: 1, step: 0.01, hint: 'Set this for each singer under Individuals.', when: g => shuf(g) && g.shuffle === 'offset' },

  { sec: 'Rule', at: 'each', key: 'rule', label: 'What they do with what they hear', opts: RULES },
  { sec: 'Rule', at: 'each', key: 'taste', label: 'Taste', min: -1, max: 1, step: 0.05, hint: '−1 blends, 0 is purely random, 1 clashes. It leans their choices and never forbids a note.', when: (g, c) => c.rule === 'choose' },
  { sec: 'Rule', at: 'each', key: 'chooseWhen', label: 'When they reconsider', opts: { heard: 'When anything they hear changes', swap: 'Only when their headphones change' }, when: (g, c) => c.rule === 'choose' },
  { sec: 'Rule', at: 'each', key: 'restless', label: 'Chance they move', min: 0, max: 1, step: 0.01, hint: '0 always keeps the note, 1 always picks a new one.', when: (g, c) => c.rule === 'choose' },
  { sec: 'Rule', at: 'each', key: 'leap', label: 'Farthest leap', unit: 'semitones', min: 1, max: 36, hard: 96, step: 1, when: (g, c) => c.rule === 'choose' },
  { sec: 'Rule', at: 'each', key: 'doubles', label: 'May double a note they hear', check: 1, when: (g, c) => c.rule === 'choose' },
  { sec: 'Rule', at: 'each', key: 'triads', label: 'Which triads count', opts: { basic: 'Major and minor', all: 'Major, minor, diminished, augmented' }, when: (g, c) => c.rule === 'triad' },
  { sec: 'Rule', at: 'each', key: 'noTriad', label: 'If no triad is possible', opts: { hold: 'Hold their note and wait', one: 'Fit with one of them', search: 'Try a random note' }, hint: 'For example, F♯ and G belong to no major or minor triad.', when: (g, c) => c.rule === 'triad' },
  { sec: 'Rule', at: 'each', key: 'lockHz', label: 'Locked pitch', freq: 1, hint: 'Held exactly, whatever the range or scale.', when: (g, c) => c.rule === 'lock' },
  { sec: 'Rule', at: 'each', key: 'interval', label: 'Interval from what they hear', unit: 'semitones', min: -24, max: 24, hard: 60, step: 0.01, when: (g, c) => c.rule === 'interval' },
  { sec: 'Rule', at: 'each', key: 'gap', label: 'Move away until this far', unit: 'semitones', min: 0.5, max: 48, step: 0.5, when: (g, c) => c.rule === 'away' },
  { sec: 'Rule', at: 'group', key: 'average', label: 'What center means', opts: { musical: 'Musical midpoint', hz: 'Average of the Hz values', median: 'Middle voice (median)' }, when: (g, c) => ['center', 'interval', 'away'].includes(c.rule) },
  { sec: 'Rule', at: 'each', key: 'delay', label: 'Hearing delay', unit: 's', min: 0, max: 5, hard: 10, step: 0.02, when: (g, c) => listens(c) && c.rule !== 'contrary' },
  { sec: 'Rule', at: 'each', key: 'tolerance', label: 'Close enough', unit: 'cents', min: 0, max: 200, hard: 1200, step: 1, when: (g, c) => !['lock', 'hold'].includes(c.rule) },
  { sec: 'Rule', at: 'each', key: 'wobble', label: 'Unsteadiness', unit: 'cents', min: 0, max: 200, hard: 1200, step: 1, when: (g, c) => !['lock', 'hold'].includes(c.rule) },

  { sec: 'Pitch', at: 'group', key: 'pitchMode', label: 'Pitch movement', opts: { continuous: 'Continuous: glide anywhere', discrete: 'Discrete: steps on a scale' } },
  { sec: 'Pitch', at: 'each', key: 'pitchSpeed', label: 'Pitch adjustment speed', unit: 'semitones/s', min: 0.05, max: 24, hard: 200, step: 0.05, log: 1, when: g => !disc(g) },
  { sec: 'Pitch', at: 'each', key: 'stepRate', label: 'Pitch adjustment speed', unit: 'steps/s', min: 0.05, max: 10, hard: 20, step: 0.05, log: 1, when: disc },
  { sec: 'Pitch', at: 'each', key: 'maxStep', label: 'Largest step', unit: 'scale notes', min: 1, max: 12, hard: 60, step: 1, hint: 'Set it to 60 to jump straight to the target.', when: disc },
  { sec: 'Pitch', at: 'group', key: 'timing', label: 'When they step', opts: { free: 'Each in their own time', together: 'All together', turns: 'Taking turns' }, when: disc },
  { sec: 'Pitch', at: 'group', key: 'micro', label: 'Microtonal: type my own notes', check: 1, when: disc },
  { sec: 'Pitch', at: 'group', key: 'scale', label: 'Scale', opts: { chromatic: 'Chromatic', major: 'Major', minor: 'Natural minor', harmonicMinor: 'Harmonic minor', dorian: 'Dorian', phrygian: 'Phrygian', lydian: 'Lydian', mixolydian: 'Mixolydian', pentatonic: 'Major pentatonic', minorPentatonic: 'Minor pentatonic', blues: 'Blues', wholeTone: 'Whole tone', octatonic: 'Octatonic', majorTriad: 'Major triad', minorTriad: 'Minor triad' }, when: g => disc(g) && !g.micro },
  { sec: 'Pitch', at: 'group', key: 'keyNote', label: 'Key', opts: Object.fromEntries(NOTE.map((x, i) => [i, x])), num: 1, when: g => disc(g) && !g.micro },
  { sec: 'Pitch', at: 'group', key: 'microText', label: 'Notes', area: 1, when: g => disc(g) && g.micro },
  { sec: 'Pitch', at: 'group', key: 'microUnit', label: 'Plain numbers are', opts: { hz: 'Frequencies in Hz', cents: 'Cents above the base', ratio: 'Ratios to the base' }, when: g => disc(g) && g.micro },
  { sec: 'Pitch', at: 'group', key: 'microBase', label: 'Base pitch', freq: 1, hint: 'Cents and ratios count from here.', when: g => disc(g) && g.micro },
  { sec: 'Pitch', at: 'group', key: 'microRepeat', label: 'Repeat the notes', opts: { octave: 'Every octave', period: 'Every interval I choose', none: 'No, use exactly these notes' }, when: g => disc(g) && g.micro },
  { sec: 'Pitch', at: 'group', key: 'microPeriod', label: 'Repeat every', unit: 'cents', min: 50, max: 2400, hard: 9600, step: 0.01, when: g => disc(g) && g.micro && g.microRepeat === 'period' },
  { sec: 'Pitch', at: 'group', key: 'a4', label: 'Tuning of A4', unit: 'Hz', min: 400, max: 480, step: 0.1 },

  { sec: 'Range', at: 'each', key: 'voice', label: 'Voice', voice: 1, when: (g, c) => c.rule !== 'lock' },
  { sec: 'Range', at: 'each', key: 'lo', label: 'Lowest', freq: 1, when: (g, c) => c.rule !== 'lock' },
  { sec: 'Range', at: 'each', key: 'hi', label: 'Highest', freq: 1, when: (g, c) => c.rule !== 'lock' },
  { sec: 'Range', at: 'each', key: 'edge', label: 'If the target is out of range', opts: { stop: 'Stop at the edge', turn: 'Turn back inside', wrap: 'Jump to the other end', octave: 'Sing it in my own octave' }, when: (g, c) => c.rule !== 'lock' },

  { sec: 'Motion in the room', at: 'each', key: 'motion', label: 'Motion', opts: { still: 'Still', random: 'Random walk', drift: 'Straight lines', orbit: 'Orbit the middle', gather: 'Toward those they hear', scatter: 'Away from those they hear' } },
  { sec: 'Motion in the room', at: 'each', key: 'motionSpeed', label: 'Motion speed', unit: 'widths/s', min: 0.01, max: 1, hard: 5, step: 0.01, when: (g, c) => c.motion !== 'still' },
  { sec: 'Motion in the room', at: 'each', key: 'turn', label: 'How sharply they turn', min: 0, max: 8, hard: 30, step: 0.1, when: (g, c) => c.motion === 'random' },
  { sec: 'Motion in the room', at: 'group', key: 'walls', label: 'At the walls', opts: { bounce: 'Bounce', wrap: 'Come out the other side' }, when: (g, c) => c.motion !== 'still' },

  { sec: 'Sound', at: 'each', key: 'wave', label: 'Wave', opts: WAVES },
  { sec: 'Sound', at: 'each', key: 'level', label: 'Loudness', min: 0, max: 1, step: 0.01 },
  { sec: 'Sound', at: 'group', key: 'glide', label: 'Glide between notes', unit: 'ms', min: 1, max: 1000, hard: 5000, step: 1, log: 1 },
  { sec: 'Sound', at: 'group', key: 'accent', label: 'Accent on each new note', min: 0, max: 1, step: 0.01, when: disc },
  { sec: 'Sound', at: 'group', key: 'reverb', label: 'Reverb', min: 0, max: 1, step: 0.01 },
  { sec: 'Sound', at: 'group', key: 'width', label: 'Stereo width', min: 0, max: 1, step: 0.01, hint: 'Left and right follow each dot.' }
];
// Sound settings the simulation does not need to know about.
const SOUND_DEFAULTS = { glide: 40, accent: 0.35, reverb: 0.25, width: 0.8 };
