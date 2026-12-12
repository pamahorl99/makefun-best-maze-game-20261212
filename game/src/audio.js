// Synthesised sound with WebAudio — no audio files. Soft footsteps, shard chimes, a warden
// sting, and a win arpeggio. Starts on first user gesture; M toggles mute.

export class GameAudio {
  constructor() { this.ctx = null; this.muted = false; this.stepT = 0; }
  ensure() {
    if (!this.ctx && typeof AudioContext !== "undefined") {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  }
  tone(freq, dur = 0.15, type = "sine", gain = 0.16, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator(), g = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + dur + 0.02);
  }
  footstep(sprinting) { this.tone(sprinting ? 150 : 120, 0.05, "triangle", 0.035, 0, 80); }
  bump() { this.tone(90, 0.07, "square", 0.03, 0, 60); }
  shard() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.22, "sine", 0.14, i * 0.07)); }
  flask() { this.tone(520, 0.16, "sine", 0.12, 0, 780); }
  heart() { this.tone(660, 0.14, "sine", 0.12); this.tone(990, 0.2, "sine", 0.12, 0.1); }
  trap() { this.tone(300, 0.18, "sawtooth", 0.07, 0, 140); }
  warden() { this.tone(196, 0.35, "sawtooth", 0.13, 0, 98); this.tone(147, 0.4, "square", 0.06, 0.05, 73); }
  sealed() { this.tone(220, 0.25, "triangle", 0.12); this.tone(208, 0.3, "triangle", 0.12, 0.12); }
  hint() { this.tone(1046, 0.3, "sine", 0.09, 0, 1568); }
  chalk() { this.tone(1400, 0.05, "triangle", 0.05, 0, 900); }
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.42, "triangle", 0.16, i * 0.13)); }
  lost() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, "sine", 0.13, i * 0.2)); }
  click() { this.tone(740, 0.06, "triangle", 0.08); }
}
