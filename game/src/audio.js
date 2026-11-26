// Sound design for Island Wings: every sound in the game is synthesized live
// with the Web Audio API. Two continuous layers (turboprop drone + wind rush)
// track the flight model, and short one-shot voices cover the ring chime, the
// gear servo, warning beeps, touchdown thump and the crash burst.

class SoundEngine {
  constructor() {
    this.context = null;
    this.ready = false;
    this.muted = false;
    this.propOscA = null;
    this.propOscB = null;
    this.propFilter = null;
    this.propGain = null;
    this.windFilter = null;
    this.windGain = null;
    this.warnStamp = 0;
  }

  // The context can only start from a user gesture, so construction of the
  // graph is deferred until the first mission launch asks for it.
  boot() {
    if (this.ready) {
      if (this.context && this.context.state === 'suspended') this.context.resume();
      return;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return;
    try {
      this.context = new Ctor();
      const ctx = this.context;

      // Propeller drone: a sawtooth fundamental plus a triangle harmonic,
      // both squeezed through one lowpass whose cutoff follows RPM.
      this.propOscA = ctx.createOscillator();
      this.propOscA.type = 'sawtooth';
      this.propOscA.frequency.value = 42;
      this.propOscB = ctx.createOscillator();
      this.propOscB.type = 'triangle';
      this.propOscB.frequency.value = 84;
      this.propFilter = ctx.createBiquadFilter();
      this.propFilter.type = 'lowpass';
      this.propFilter.frequency.value = 140;
      this.propFilter.Q.value = 3.5;
      this.propGain = ctx.createGain();
      this.propGain.gain.value = 0;
      this.propOscA.connect(this.propFilter);
      this.propOscB.connect(this.propFilter);
      this.propFilter.connect(this.propGain);
      this.propGain.connect(ctx.destination);
      this.propOscA.start();
      this.propOscB.start();

      // Wind: two seconds of white noise looped through a bandpass.
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 320;
      this.windFilter.Q.value = 1.2;
      this.windGain = ctx.createGain();
      this.windGain.gain.value = 0;
      noise.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(ctx.destination);
      noise.start();

      this.ready = true;
    } catch (err) {
      console.warn('Audio unavailable:', err);
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.ready) {
      const t = this.context.currentTime;
      this.propGain.gain.setTargetAtTime(0, t, 0.05);
      this.windGain.gain.setTargetAtTime(0, t, 0.05);
    }
    return !this.muted;
  }

  // Called every frame from the physics step.
  update(rpm, knots, flying) {
    if (!this.ready || !this.context) return;
    const t = this.context.currentTime;
    if (this.muted || !flying) {
      this.propGain.gain.setTargetAtTime(0, t, 0.08);
      this.windGain.gain.setTargetAtTime(0, t, 0.08);
      return;
    }
    const fundamental = 36 + rpm * 58;
    this.propOscA.frequency.setTargetAtTime(fundamental, t, 0.08);
    this.propOscB.frequency.setTargetAtTime(fundamental * 2.01, t, 0.08);
    this.propFilter.frequency.setTargetAtTime(110 + rpm * 340, t, 0.08);
    this.propGain.gain.setTargetAtTime(0.03 + rpm * 0.085, t, 0.08);

    const speedRatio = Math.min(1, Math.max(0, knots / 180));
    this.windFilter.frequency.setTargetAtTime(240 + speedRatio * 650, t, 0.1);
    this.windGain.gain.setTargetAtTime(speedRatio * 0.075, t, 0.1);
  }

  // One shared voice builder for the short effects below.
  blip(type, fromHz, toHz, seconds, peak, when = 0, curve = 'exp') {
    if (!this.ready || this.muted) return;
    const ctx = this.context;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(fromHz, t0);
    if (curve === 'exp') osc.frequency.exponentialRampToValueAtTime(Math.max(1, toHz), t0 + seconds);
    else osc.frequency.linearRampToValueAtTime(toHz, t0 + seconds);
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds + 0.02);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  ringChime() {
    if (!this.ready || this.muted) return;
    const scale = [523.25, 659.25, 783.99, 1046.5];
    scale.forEach((freq, i) => {
      const ctx = this.context;
      const t0 = ctx.currentTime + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.48);
    });
  }

  gearServo(deploying) {
    this.blip('sawtooth', deploying ? 180 : 240, deploying ? 110 : 320, 0.45, 0.06, 0, 'lin');
  }

  warningBeep() {
    if (!this.ready || this.muted) return;
    const t = this.context.currentTime;
    if (t - this.warnStamp < 0.7) return;
    this.warnStamp = t;
    const ctx = this.context;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.setValueAtTime(660, t + 0.12);
    gain.gain.setValueAtTime(0.045, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.26);
  }

  touchdownThump() {
    this.blip('triangle', 140, 45, 0.25, 0.18);
  }

  crashBurst() {
    this.blip('sawtooth', 110, 24, 0.9, 0.28);
  }
}
