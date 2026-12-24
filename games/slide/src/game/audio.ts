type OscType = "sine" | "triangle" | "square" | "sawtooth";

/**
 * Tiny procedural audio kit: no assets, everything is synthesised from noise and
 * oscillators so the game stays a single self-contained bundle.
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume = 0.75;
  private muted = false;

  get ready(): boolean {
    return this.ctx !== null;
  }

  init(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.volume;
    master.connect(ctx.destination);
    this.master = master;

    // shared white noise buffer
    const length = Math.floor(ctx.sampleRate * 2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    this.noise = buffer;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 600;
    filter.Q.value = 0.7;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    this.windGain = gain;
    this.windFilter = filter;

    void ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.08);
    }
  }

  update(speed: number, airborne: boolean, _dt: number): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const normalized = Math.min(1, Math.max(0, (speed - 6) / 42));
    const target = normalized * (airborne ? 0.16 : 0.3);
    this.windGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    this.windFilter.frequency.setTargetAtTime(
      380 + normalized * 1500,
      this.ctx.currentTime,
      0.15,
    );
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    gain: number,
    type: OscType = "sine",
    delay = 0,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env).connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  private burst(
    duration: number,
    f0: number,
    f1: number,
    gain: number,
    delay = 0,
    q = 1.2,
  ): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noise) return;
    const now = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    filter.frequency.setValueAtTime(f0, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, f1), now + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + duration * 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(env).connect(master);
    source.start(now);
    source.stop(now + duration + 0.05);
  }

  jump(): void {
    this.burst(0.34, 900, 240, 0.16, 0, 0.8);
    this.tone(300, 520, 0.18, 0.05, "triangle");
  }

  launch(boost: boolean): void {
    this.burst(0.7, 700, 140, boost ? 0.24 : 0.16, 0, 0.7);
    if (boost) this.tone(220, 700, 0.35, 0.07, "sawtooth");
  }

  rail(): void {
    this.burst(0.12, 2400, 3200, 0.05, 0, 2.5);
  }

  land(quality: "perfect" | "good" | "rough"): void {
    this.burst(0.22, 500, 120, 0.14, 0, 0.6);
    this.tone(150, 52, 0.3, 0.2, "sine");
    if (quality === "perfect") {
      [660, 880, 1320].forEach((freq, i) => this.tone(freq, freq, 0.16, 0.075, "triangle", 0.03 + i * 0.055));
    } else if (quality === "good") {
      [520, 780].forEach((freq, i) => this.tone(freq, freq, 0.14, 0.055, "triangle", 0.03 + i * 0.06));
    } else {
      this.tone(90, 60, 0.24, 0.12, "square");
    }
  }

  fall(): void {
    this.tone(520, 60, 1.6, 0.12, "sawtooth");
    this.burst(1.4, 1200, 120, 0.08);
  }

  dead(): void {
    this.tone(120, 34, 0.9, 0.22, "sine");
    this.burst(0.9, 400, 80, 0.1);
  }

  finish(): void {
    [523, 659, 784, 1046].forEach((freq, i) =>
      this.tone(freq, freq, 0.32, 0.09, "triangle", i * 0.11),
    );
  }

  click(): void {
    this.tone(880, 1320, 0.08, 0.06, "triangle");
  }
}

export const audio = new AudioEngine();
