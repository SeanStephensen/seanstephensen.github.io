// Runs the engine in the audio thread. Sound in, sound out, and a small picture of each step back to the page.
class RotationProcessor extends AudioWorkletProcessor {
  constructor() {
    super(); this.r = new SpectrumRotator(sampleRate); const h = this.r.hop;
    this.in = new Float32Array(h); this.out = new Float32Array(h); this.at = 0; this.turn = 0;
    this.recording = false;
    this.port.onmessage = e => { if ('record' in e.data) this.recording = e.data.record; else this.r.set(e.data); };
  }
  process(inputs, outputs) {
    const o = outputs[0], x = inputs[0] && inputs[0][0], n = o[0].length;
    for (let i = 0; i < n; i++) {
      o[0][i] = this.out[this.at]; this.in[this.at] = x ? x[i] : 0;
      if (++this.at === this.in.length) { this.at = 0; this.r.process(this.in, this.out); const v = this.r.view(); if (this.recording) v.sound = this.out.slice(); this.port.postMessage(v); }
    }
    for (let c = 1; c < o.length; c++) o[c].set(o[0]);
    return true;
  }
}
registerProcessor('spectrum-rotation', RotationProcessor);
