// All sound is synthesized with WebAudio: a puttering radial engine whose note
// follows the throttle, wind that rises with airspeed, gate chimes, a stall
// horn, touchdown thumps and a little two-note mail horn for the landing.
// Nothing is loaded; the context starts on the first user gesture.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.85;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, chopped by a putter LFO.
    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    const putter = ctx.createOscillator();
    putter.type = 'square';
    putter.frequency.value = 23;
    const putterGain = ctx.createGain();
    putterGain.gain.value = 0.35;
    putter.connect(putterGain);
    putterGain.connect(engineGain.gain);
    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(this.master);
    oscA.start(); oscB.start(); putter.start();
    this.engine = { oscA, oscB, filter, gain: engineGain, putter };

    // Wind: filtered noise, gain follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    const windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(this.master);
    noise.start();
    this.wind = { gain: windGain, filter: windFilter };
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.85;
  }

  /** Called every frame while flying. */
  updateEngine(throttle, speed, running) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = running ? 52 + throttle * 88 : 0;
    this.engine.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engine.oscB.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.08);
    this.engine.putter.frequency.setTargetAtTime(11 + throttle * 21, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(300 + throttle * 750, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.075 : 0, t, 0.12);
    this.wind.gain.gain.setTargetAtTime(running ? Math.min(0.14, speed / 620) : 0, t, 0.2);
    this.wind.filter.frequency.setTargetAtTime(420 + speed * 7, t, 0.2);
  }

  tone(freq, when, dur, type = 'sine', gain = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + when);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  gate(bullseye) {
    this.tone(880, 0, 0.22, 'sine', 0.18);
    this.tone(1318, 0.09, 0.3, 'sine', 0.16);
    if (bullseye) this.tone(1760, 0.18, 0.42, 'triangle', 0.18);
  }

  stallHorn() {
    this.tone(392, 0, 0.16, 'square', 0.055);
    this.tone(392, 0.2, 0.16, 'square', 0.055);
  }

  thump(hard) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hard ? 72 : 96, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.28);
    g.gain.setValueAtTime(hard ? 0.5 : 0.3, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  }

  scrape() {
    this.tone(180, 0, 0.3, 'sawtooth', 0.07);
    this.tone(141, 0.05, 0.34, 'sawtooth', 0.06);
  }

  mailHorn() {
    this.tone(523, 0, 0.24, 'triangle', 0.2);
    this.tone(659, 0.16, 0.24, 'triangle', 0.2);
    this.tone(784, 0.32, 0.55, 'triangle', 0.22);
  }

  click() {
    this.tone(660, 0, 0.07, 'triangle', 0.1);
  }
}
