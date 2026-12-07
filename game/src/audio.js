// Synthesized match-day sound: whistle, kicks, crowd and the goal horn.
// No audio files — every noise is built from oscillators and filtered
// noise so the game stays a handful of static files.

export class MatchAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.crowdGain = null;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === 'undefined') return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startCrowd();
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.value = this.enabled ? 0.5 : 0;
    return this.enabled;
  }

  noiseBuffer(seconds = 1) {
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  startCrowd() {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(2);
    src.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 700;
    filter.Q.value = 0.4;
    this.crowdGain = this.ctx.createGain();
    this.crowdGain.gain.value = 0.035;
    src.connect(filter).connect(this.crowdGain).connect(this.master);
    src.start();
  }

  swell(amount = 0.22, seconds = 1.6) {
    if (!this.ctx || !this.crowdGain) return;
    const t = this.ctx.currentTime;
    this.crowdGain.gain.cancelScheduledValues(t);
    this.crowdGain.gain.setValueAtTime(this.crowdGain.gain.value, t);
    this.crowdGain.gain.linearRampToValueAtTime(amount, t + 0.15);
    this.crowdGain.gain.exponentialRampToValueAtTime(0.035, t + seconds);
  }

  tone(freq, seconds, type = 'sine', gain = 0.2, slideTo = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  whistle(long = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = 2350;
    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 38;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 160;
    lfo.connect(lfoGain).connect(osc.frequency);
    const dur = long ? 0.65 : 0.22;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
    g.gain.setValueAtTime(0.12, t + dur - 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t); lfo.start(t);
    osc.stop(t + dur + 0.02); lfo.stop(t + dur + 0.02);
  }

  kick(power = 0.5) {
    this.tone(120 + power * 60, 0.12, 'sine', 0.25 + power * 0.25, 55);
  }

  post() {
    this.tone(1180, 0.35, 'triangle', 0.18);
    this.tone(1760, 0.22, 'sine', 0.08);
  }

  goal() {
    this.swell(0.3, 2.6);
    this.tone(196, 0.9, 'sawtooth', 0.10);
    this.tone(294, 0.9, 'sawtooth', 0.08);
    this.tone(392, 1.1, 'sawtooth', 0.07);
    setTimeout(() => this.whistle(false), 120);
  }

  nearMiss() {
    // The collective "ooh" when a shot shaves the post.
    this.swell(0.16, 1.1);
    this.tone(520, 0.3, 'sine', 0.05, 380);
  }

  click() { this.tone(660, 0.06, 'triangle', 0.12); }
  tackle() { this.tone(90, 0.1, 'square', 0.1, 60); }

  // Skill move: a quick rising whoosh as the carrier spins past.
  skill() {
    this.tone(320, 0.22, 'sine', 0.12, 880);
    this.swell(0.14, 0.9);
  }

  // Perfect strike: a bright two-note chime over the kick.
  perfect() {
    this.tone(880, 0.18, 'triangle', 0.14);
    setTimeout(() => this.tone(1318, 0.24, 'triangle', 0.12), 70);
  }
}
