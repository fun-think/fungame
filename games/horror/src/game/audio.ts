import { asset } from "../asset";
// 真实音效素材（Mixkit，免费可商用）驱动的音频引擎。
const FILES = {
  ambience: "ambience.mp3",
  growl: "zombie_growl.mp3",
  roar: "zombie_roar.mp3",
  breath: "zombie_breath.mp3",
  gasp: "zombie_gasp.mp3",
  pain: "zombie_pain.mp3",
  footstep: "footstep.mp3",
  heartbeat: "heartbeat.mp3",
  door: "door_metal.mp3",
  power: "power_up.mp3",
  hum: "power_hum.mp3",
  pickup: "pickup.mp3",
  scream: "death_scream.mp3",
  stinger: "stinger.mp3",
} as const;

type SampleName = keyof typeof FILES;

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private buffers = new Map<SampleName, AudioBuffer>();
  private loops = new Map<SampleName, GainNode>();
  private heartTimer = 0;
  private breathTimer = 4;
  private loading = false;

  start(): void {
    if (typeof window === "undefined") return;
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    this.ctx = ctx;
    this.master = master;
    this.load();
  }

  private load(): void {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    for (const [name, file] of Object.entries(FILES) as [SampleName, string][]) {
      fetch(asset(`/audio/${file}`))
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(file))))
        .then((data) => this.ctx!.decodeAudioData(data))
        .then((buffer) => {
          this.buffers.set(name, buffer);
          if (name === "ambience") this.startAmbience();
        })
        .catch(() => undefined);
    }
  }

  private startAmbience(): void {
    const { ctx, master } = this;
    const buffer = this.buffers.get("ambience");
    if (!ctx || !master || !buffer || this.ambienceGain) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0.26;
    source.connect(gain);
    gain.connect(master);
    source.start();
    this.ambienceGain = gain;
  }

  private one(
    name: SampleName,
    volume: number,
    rate = 1,
    duration?: number,
    delay = 0,
  ): void {
    const { ctx, master } = this;
    const buffer = this.buffers.get(name);
    if (!ctx || !master || !buffer) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(master);
    const offset = duration ? Math.random() * Math.max(0, buffer.duration - duration) : 0;
    source.start(ctx.currentTime + delay, offset, duration);
  }

  private loop(name: SampleName, volume: number, fade: number): void {
    const { ctx, master } = this;
    const buffer = this.buffers.get(name);
    if (!ctx || !master || !buffer) return;
    if (this.loops.has(name)) {
      const existing = this.loops.get(name)!;
      existing.gain.setTargetAtTime(volume, ctx.currentTime, fade);
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.setTargetAtTime(volume, ctx.currentTime, fade);
    source.connect(gain);
    gain.connect(master);
    source.start();
    this.loops.set(name, gain);
  }

  private tone(freq: number, freqEnd: number, duration: number, type: OscillatorType, gain: number, delay = 0): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + Math.min(0.08, duration * 0.2));
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(env);
    env.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  update(dt: number, fear: number): void {
    if (!this.ctx) return;
    if (this.ambienceGain) {
      this.ambienceGain.gain.setTargetAtTime(0.24 + fear * 0.14, this.ctx.currentTime, 0.6);
    }
    if (fear > 0.18) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) {
        this.one("heartbeat", 0.3 + fear * 0.35, 0.94 + Math.random() * 0.12);
        window.setTimeout(() => this.one("heartbeat", 0.2 + fear * 0.25, 0.98), 200);
        this.heartTimer = 1.05 - 0.5 * fear;
      }
    } else {
      this.heartTimer = 0.5;
    }
    if (fear > 0.4) {
      this.breathTimer -= dt;
      if (this.breathTimer <= 0) {
        this.one("breath", 0.16 + fear * 0.14, 0.82 + Math.random() * 0.2);
        this.breathTimer = 5 + Math.random() * 6;
      }
    } else {
      this.breathTimer = 3;
    }
  }

  footstep(intensity: number): void {
    this.one("footstep", 0.34 * intensity, 0.86 + Math.random() * 0.24, 0.32);
  }

  pickup(): void {
    this.one("pickup", 0.5, 1 + Math.random() * 0.1, 0.4);
  }

  denied(): void {
    this.tone(150, 96, 0.16, "square", 0.05);
    this.tone(90, 60, 0.2, "sine", 0.05, 0.02);
  }

  power(): void {
    this.one("power", 0.8);
    this.loop("hum", 0.1, 0.8);
  }

  stinger(): void {
    this.one("stinger", 0.7);
    this.one("gasp", 0.45, 1.04, 2.2);
  }

  growl(): void {
    this.one("growl", 0.6, 0.88 + Math.random() * 0.28);
  }

  roar(): void {
    this.one("roar", 0.75, 0.94 + Math.random() * 0.1);
  }

  breath(): void {
    this.one("breath", 0.5, 0.9 + Math.random() * 0.2);
  }

  pain(): void {
    this.one("pain", 0.55, 0.96 + Math.random() * 0.1);
  }

  door(): void {
    this.one("door", 0.7);
  }

  scream(): void {
    this.one("scream", 0.85);
    this.tone(620, 68, 1.1, "sawtooth", 0.18);
  }

  win(): void {
    this.door();
    for (const [freq, delay] of [
      [220, 0],
      [277.2, 0.25],
      [329.6, 0.5],
    ] as const) {
      this.tone(freq, freq, 2.4, "sine", 0.06, delay);
    }
  }
}

export const audio = new AudioEngine();
