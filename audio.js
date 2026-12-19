// Procedural WebAudio: engine, wind, ring chimes and a small landing fanfare.
// No audio files, no network. Everything starts after the first user gesture.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
    this.oscA = ctx.createOscillator(); this.oscA.type = 'sawtooth'; this.oscA.frequency.value = 62;
    this.oscB = ctx.createOscillator(); this.oscB.type = 'square'; this.oscB.frequency.value = 31;
    this.oscA.connect(lp); this.oscB.connect(lp); lp.connect(this.engineGain); this.engineGain.connect(this.master);
    this.oscA.start(); this.oscB.start();
    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.03 * w) / 1.03; d[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    src.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.master); src.start();
  }
  setFlight(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = flying && !this.muted;
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.11 : 0, t, 0.12);
    this.oscA.frequency.setTargetAtTime(48 + throttle * 74, t, 0.1);
    this.oscB.frequency.setTargetAtTime(24 + throttle * 37, t, 0.1);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.16, speed / 900) : 0, t, 0.2);
  }
  tone(freq, dur, type = 'sine', vol = 0.18, when = 0, slide = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  ring(combo) { const base = 660 * Math.pow(1.059, Math.min(combo, 8)); this.tone(base, 0.35, 'sine', 0.2); this.tone(base * 1.5, 0.45, 'sine', 0.14, 0.07); }
  miss() { this.tone(196, 0.3, 'triangle', 0.12, 0, -60); }
  warn() { this.tone(880, 0.12, 'square', 0.05); }
  thud() { this.tone(70, 0.5, 'sine', 0.35, 0, -35); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.55, 'triangle', 0.18, i * 0.13)); }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 0.5; return this.muted; }
}
