// Lantern Skies — synthesized sound: engine hum, wind, ring chimes and UI ticks. No audio files.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.engine = null; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain(); this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    this.osc1 = this.ctx.createOscillator(); this.osc1.type = 'sawtooth'; this.osc1.frequency.value = 62;
    this.osc2 = this.ctx.createOscillator(); this.osc2.type = 'square'; this.osc2.frequency.value = 31;
    this.engineFilter = this.ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
    this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
    this.osc1.connect(this.engineFilter); this.osc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
    this.osc1.start(); this.osc2.start();
    // Wind: filtered noise, level follows airspeed.
    const len = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.wind = this.ctx.createBufferSource(); this.wind.buffer = buf; this.wind.loop = true;
    this.windFilter = this.ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700;
    this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);
    this.wind.start();
  }
  setFlight(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = flying && !this.muted;
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + throttle * 0.11 : 0, t, 0.12);
    this.osc1.frequency.setTargetAtTime(52 + throttle * 88 + speed * 0.12, t, 0.1);
    this.osc2.frequency.setTargetAtTime(26 + throttle * 44, t, 0.1);
    this.engineFilter.frequency.setTargetAtTime(320 + throttle * 900, t, 0.15);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.14, speed / 900) : 0, t, 0.2);
    this.windFilter.frequency.setTargetAtTime(480 + speed * 7, t, 0.2);
  }
  tone(freq, dur = 0.18, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  ring(combo) { const base = 660 * Math.pow(1.059, Math.min(combo, 8)); this.tone(base, 0.35, 'sine', 0.2); this.tone(base * 1.5, 0.4, 'sine', 0.14, 0.07); }
  lantern() { this.tone(1180, 0.22, 'triangle', 0.14); this.tone(1560, 0.3, 'triangle', 0.1, 0.06); }
  click() { this.tone(840, 0.07, 'triangle', 0.1); }
  warn() { this.tone(196, 0.16, 'square', 0.07); }
  thud(hard) { this.tone(hard ? 58 : 82, 0.4, 'sine', 0.32); this.tone(41, 0.55, 'triangle', 0.24, 0.03); }
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.16, i * 0.13)); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
