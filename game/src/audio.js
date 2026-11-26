// Sound for Island Wings, synthesized live with the Web Audio API —
// nothing is sampled. A turboprop layer (two detuned oscillators through
// an RPM-tracking lowpass) and a wind layer (looped noise through a
// speed-tracking bandpass) run continuously; short effects are fired as
// one-shot voices on top.

class SoundEngine {
  constructor() {
    this.context = null;
    this.ready = false;
    this.muted = false;
    this.warnStamp = 0;
    this.drone = null; // { a, b, filter, gain }
    this.wind = null; // { filter, gain }
  }

  // Browsers only allow an AudioContext after a user gesture, so the
  // graph is built lazily on the first mission launch.
  boot() {
    if (this.ready) {
      if (this.context && this.context.state === 'suspended') this.context.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      this.context = new Ctor();
      this.drone = this.buildDrone();
      this.wind = this.buildWind();
      this.ready = true;
    } catch (err) {
      console.warn('Audio unavailable:', err);
    }
  }

  wire(nodes) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  }

  silentGain() {
    const g = this.context.createGain();
    g.gain.value = 0;
    g.connect(this.context.destination);
    return g;
  }

  buildDrone() {
    const ctx = this.context;
    const a = ctx.createOscillator();
    a.type = 'sawtooth';
    a.frequency.value = 42;
    const b = ctx.createOscillator();
    b.type = 'triangle';
    b.frequency.value = 84;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;
    filter.Q.value = 3.5;
    const gain = this.silentGain();
    this.wire([a, filter]);
    this.wire([b, filter]);
    this.wire([filter, gain]);
    a.start();
    b.start();
    return { a, b, filter, gain };
  }

  buildWind() {
    const ctx = this.context;
    const seconds = 2;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 1.2;
    const gain = this.silentGain();
    this.wire([src, filter, gain]);
    src.start();
    return { filter, gain };
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.ready) {
      const t = this.context.currentTime;
      this.drone.gain.gain.setTargetAtTime(0, t, 0.05);
      this.wind.gain.gain.setTargetAtTime(0, t, 0.05);
    }
    return !this.muted;
  }

  // Called every frame from the physics step.
  update(rpm, knots, flying) {
    if (!this.ready || !this.context) return;
    const t = this.context.currentTime;
    const idle = this.muted || !flying;
    const propTarget = idle ? 0 : 0.03 + rpm * 0.085;
    this.drone.gain.gain.setTargetAtTime(propTarget, t, 0.08);
    if (!idle) {
      const fundamental = 36 + rpm * 58;
      this.drone.a.frequency.setTargetAtTime(fundamental, t, 0.08);
      this.drone.b.frequency.setTargetAtTime(fundamental * 2.01, t, 0.08);
      this.drone.filter.frequency.setTargetAtTime(110 + rpm * 340, t, 0.08);
    }
    const ratio = Math.min(1, Math.max(0, knots / 180));
    this.wind.filter.frequency.setTargetAtTime(240 + ratio * 650, t, 0.1);
    this.wind.gain.gain.setTargetAtTime(idle ? 0 : ratio * 0.075, t, 0.1);
  }

  // A single swept oscillator with an exponential decay envelope.
  sweep(spec) {
    if (!this.ready || this.muted) return;
    const ctx = this.context;
    const t0 = ctx.currentTime + (spec.delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.from, t0);
    const glide = spec.linear
      ? 'linearRampToValueAtTime'
      : 'exponentialRampToValueAtTime';
    osc.frequency[glide](Math.max(1, spec.to), t0 + spec.seconds);
    gain.gain.setValueAtTime(spec.peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + spec.seconds + 0.02);
    this.wire([osc, gain, ctx.destination]);
    osc.start(t0);
    osc.stop(t0 + spec.seconds + 0.05);
  }

  // A struck sine note with a fast attack and long tail (ring chime voice).
  ping(freq, delay) {
    if (!this.ready || this.muted) return;
    const ctx = this.context;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
    this.wire([osc, gain, ctx.destination]);
    osc.start(t0);
    osc.stop(t0 + 0.48);
  }

  ringChime() {
    const scale = [523.25, 659.25, 783.99, 1046.5];
    scale.forEach((freq, i) => this.ping(freq, i * 0.055));
  }

  gearServo(deploying) {
    this.sweep({
      type: 'sawtooth',
      from: deploying ? 180 : 240,
      to: deploying ? 110 : 320,
      seconds: 0.45,
      peak: 0.06,
      linear: true
    });
  }

  warningBeep() {
    if (!this.ready || this.muted) return;
    const now = this.context.currentTime;
    if (now - this.warnStamp < 0.7) return;
    this.warnStamp = now;
    this.sweep({ type: 'square', from: 880, to: 880, seconds: 0.12, peak: 0.045 });
    this.sweep({ type: 'square', from: 660, to: 660, seconds: 0.13, peak: 0.045, delay: 0.12 });
  }

  touchdownThump() {
    this.sweep({ type: 'triangle', from: 140, to: 45, seconds: 0.25, peak: 0.18 });
  }

  crashBurst() {
    this.sweep({ type: 'sawtooth', from: 110, to: 24, seconds: 0.9, peak: 0.28 });
  }
}
