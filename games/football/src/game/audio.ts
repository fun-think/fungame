/**
 * Tiny zero-asset audio engine: all crowd and SFX are synthesised with WebAudio.
 * The context is created lazily on the first user gesture.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private started = false;
  muted = false;

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const ctx = new Ctor();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.55;
    master.connect(ctx.destination);
    this.master = master;
    return ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.04);
    }
  }

  startAmbience() {
    const ctx = this.ensure();
    if (!ctx || !this.master || this.started) return;
    this.started = true;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 2.6 + white * 0.06;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 620;
    band.Q.value = 0.5;
    const gain = ctx.createGain();
    gain.gain.value = 0.055;
    source.connect(band).connect(gain).connect(this.master);
    source.start();
    this.crowdGain = gain;
  }

  cheer(intensity = 1) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    if (this.crowdGain) {
      const now = ctx.currentTime;
      const g = this.crowdGain.gain;
      g.cancelScheduledValues(now);
      g.setTargetAtTime(0.22 * intensity, now, 0.06);
      g.setTargetAtTime(0.055, now + 1.4, 0.7);
    }
    // airy roar
    const bufferSize = Math.floor(ctx.sampleRate * 1.8);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 900;
    bp.Q.value = 1.2;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, ctx.currentTime);
    env.gain.exponentialRampToValueAtTime(0.2 * intensity, ctx.currentTime + 0.08);
    env.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.6);
    src.connect(bp).connect(env).connect(this.master);
    src.start();
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    slideTo?: number,
    delay = 0,
  ) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  kick(power = 0.7) {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const duration = 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 6);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 700 + power * 900;
    const env = ctx.createGain();
    env.gain.value = 0.22 + power * 0.3;
    src.connect(lp).connect(env).connect(this.master);
    src.start();
    this.tone(120, 0.14, "sine", 0.22 + power * 0.2, 48);
  }

  pass() {
    this.kick(0.35);
  }

  tackle() {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const duration = 0.22;
    const bufferSize = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      const t = i / bufferSize;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 240;
    const env = ctx.createGain();
    env.gain.value = 0.35;
    src.connect(bp).connect(env).connect(this.master);
    src.start();
  }

  post() {
    this.tone(780, 0.35, "triangle", 0.2, 520);
    this.tone(1170, 0.25, "sine", 0.08, 900);
  }

  save() {
    this.tone(300, 0.18, "sine", 0.12, 180);
    this.tone(600, 0.1, "triangle", 0.06, 500, 0.04);
  }

  wall() {
    this.tone(160, 0.08, "square", 0.07, 90);
  }

  whistle(long = false) {
    this.tone(long ? 2350 : 2450, long ? 0.7 : 0.22, "sine", 0.08, long ? 2080 : 2320);
    this.tone(long ? 2350 : 2450, long ? 0.7 : 0.22, "triangle", 0.035, long ? 2080 : 2320);
  }

  goal() {
    this.cheer(1);
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this.tone(f, 0.6, "triangle", 0.09, undefined, i * 0.09));
    this.kick(0.9);
  }

  ui() {
    this.tone(880, 0.08, "sine", 0.05, 1200);
  }

  finalWhistle() {
    this.whistle(true);
    this.cheer(0.5);
  }
}

export const audio = new AudioEngine();
