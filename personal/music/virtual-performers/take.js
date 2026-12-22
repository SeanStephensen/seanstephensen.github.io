// A take is a performance that can be played again exactly: the scene it began with, plus everything
// the player did and the simulation step at which they did it. No sound or screen here either.
// Events: [step, 's', changed settings] [step, 'p'] scatter pitches [step, 'r'] scatter places
//         [step, 'h', i] pick up a dot [step, 'm', i, x, y] move it [step, 'l', i] let go
class Take {
  constructor(scene, events = []) { this.start = Take.copy(scene); this.events = events; this.known = Take.copy(scene); this.at = events.length; this.end = 0; }
  static copy(o) { return JSON.parse(JSON.stringify(o)); }
  get replaying() { return this.at < this.events.length || this.tick < this.end; }
  begin(sim) { this.at = 0; this.end = Math.max(this.end, this.events.length ? this.events[this.events.length - 1][0] : 0); this.tick = 0; this.known = Take.copy(this.start); return sim; }

  // Doing something during a replay takes over from that point.
  takeOver(sim) {
    if (!this.replaying) return; this.events.length = this.at; this.end = 0;
    sim.p.forEach((p, i) => { if (p.held) { p.held = false; this.add(sim, 'l', i); } });
  }
  add(sim, type, ...data) {
    const e = [sim.tick, type, ...data], l = this.events[this.events.length - 1];
    if (type === 'm' && l && l[1] === 'm' && l[0] === e[0] && l[2] === e[2]) this.events[this.events.length - 1] = e; else this.events.push(e);
    this.at = this.events.length;
  }
  addScene(sim, scene) {
    const d = {}, k = this.known;
    for (const part of ['group', 'each']) for (const key in scene[part]) if (scene[part][key] !== k[part][key]) (d[part] ||= {})[key] = scene[part][key];
    if (JSON.stringify(scene.own) !== JSON.stringify(k.own)) d.own = scene.own;
    this.known = Take.copy(scene); this.add(sim, 's', Take.copy(d));
  }
  // Apply whatever is due before the next step. Returns the new scene if settings changed.
  due(sim, scene) {
    this.tick = sim.tick; let out = null;
    while (this.at < this.events.length && this.events[this.at][0] <= sim.tick) {
      const [, t, a, x, y] = this.events[this.at++], p = sim.p[a];
      if (t === 's') { const s = out || scene; out = Take.copy({ group: { ...s.group, ...a.group }, each: { ...s.each, ...a.each }, own: a.own || s.own }); this.known = Take.copy(out); sim.set(out); }
      else if (t === 'p') sim.scatterPitch(); else if (t === 'r') sim.scatterPlace();
      else if (p) { if (t === 'h') p.held = true; else if (t === 'l') p.held = false; else if (t === 'm') { p.x = x; p.y = y; } }
    }
    return out;
  }
  save(sim) { return { start: this.start, events: this.events, end: Math.max(sim.tick, this.end) }; }
}
if (typeof module !== 'undefined' && module.exports) module.exports = { Take };
