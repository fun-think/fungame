import { Vector3, type Camera } from "three";
import type { GamePhase, WeaponId } from "./types";

type ToneOptions = {
  frequency: number;
  endFrequency?: number;
  duration: number;
  gain?: number;
  type?: OscillatorType;
  when?: number;
  spatial?: Vector3;
};

type NoiseOptions = {
  duration: number;
  gain?: number;
  filter?: BiquadFilterType;
  frequency?: number;
  endFrequency?: number;
  q?: number;
  when?: number;
  spatial?: Vector3;
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private bossGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientSource: AudioBufferSourceNode | null = null;
  private bossSources: AudioScheduledSourceNode[] = [];
  private volume = 0.7;
  private paused = false;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) {
      if (this.ctx?.state === "suspended") await this.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.paused ? 0.0001 : this.volume;
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.25;
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 0.75;
      this.ambientGain = this.ctx.createGain();
      this.ambientGain.gain.value = 0.16;
      this.bossGain = this.ctx.createGain();
      this.bossGain.gain.value = 0;
      this.sfx.connect(this.master);
      this.ambientGain.connect(this.master);
      this.bossGain.connect(this.master);
      this.master.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoiseBuffer(1.2);
      this.initialized = true;
      if (this.ctx.state === "suspended") await this.ctx.resume().catch(() => undefined);
    } catch {
      this.initialized = false;
      this.ctx = null;
    }
  }

  get isReady(): boolean {
    return this.initialized && this.ctx !== null;
  }

  setMasterVolume(value: number): void {
    this.volume = Math.min(1, Math.max(0, value / 100));
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(this.paused ? 0.0001 : this.volume, this.ctx.currentTime, 0.05);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (!this.ctx || !this.master) return;
    this.master.gain.setTargetAtTime(paused ? 0.0001 : this.volume, this.ctx.currentTime, 0.08);
  }

  setGamePhase(phase: GamePhase): void {
    if (!this.ctx) return;
    if (phase === "paused") {
      this.setPaused(true);
    } else if (phase === "playing" || phase === "countdown") {
      this.setPaused(false);
      this.startAmbient();
    } else {
      this.setPaused(false);
      this.stopAmbient();
      this.setBossLayer(false);
    }
  }

  updateListener(camera: Camera): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    const position = camera.position;
    const forward = camera.getWorldDirection(this.listenerForward);
    const up = this.listenerUp;
    if (listener.positionX && listener.forwardX) {
      const t = this.ctx.currentTime;
      listener.positionX.setTargetAtTime(position.x, t, 0.02);
      listener.positionY.setTargetAtTime(position.y, t, 0.02);
      listener.positionZ.setTargetAtTime(position.z, t, 0.02);
      listener.forwardX.setTargetAtTime(forward.x, t, 0.02);
      listener.forwardY.setTargetAtTime(forward.y, t, 0.02);
      listener.forwardZ.setTargetAtTime(forward.z, t, 0.02);
      listener.upX.setTargetAtTime(up.x, t, 0.02);
      listener.upY.setTargetAtTime(up.y, t, 0.02);
      listener.upZ.setTargetAtTime(up.z, t, 0.02);
    } else {
      listener.setPosition(position.x, position.y, position.z);
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  playWeapon(id: WeaponId): void {
    if (!this.ctx) return;
    if (id === "pistol") {
      this.noise({ duration: 0.075, gain: 0.22, filter: "highpass", frequency: 650 });
      this.tone({ frequency: 190, endFrequency: 75, duration: 0.075, type: "triangle", gain: 0.12 });
    } else if (id === "rifle") {
      this.noise({ duration: 0.055, gain: 0.18, filter: "bandpass", frequency: 950, q: 0.8 });
      this.tone({ frequency: 130, endFrequency: 58, duration: 0.06, type: "sawtooth", gain: 0.1 });
    } else {
      this.noise({ duration: 0.24, gain: 0.34, filter: "lowpass", frequency: 1300, endFrequency: 160 });
      this.tone({ frequency: 85, endFrequency: 38, duration: 0.24, type: "sine", gain: 0.26 });
    }
  }

  playReload(id: WeaponId): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.noise({ duration: 0.035, gain: 0.07, filter: "highpass", frequency: 1600, when: now });
    this.noise({
      duration: 0.05,
      gain: 0.06,
      filter: "bandpass",
      frequency: 900,
      when: now + (id === "shotgun" ? 0.55 : 0.4),
    });
    this.tone({ frequency: 420, endFrequency: 280, duration: 0.045, type: "square", gain: 0.025, when: now + 0.1 });
  }

  playSwitch(): void {
    if (!this.ctx) return;
    this.tone({ frequency: 500, endFrequency: 320, duration: 0.04, type: "square", gain: 0.035 });
  }

  playDryFire(): void {
    if (!this.ctx) return;
    this.tone({ frequency: 900, endFrequency: 500, duration: 0.03, type: "square", gain: 0.025 });
  }

  playHit(headshot: boolean): void {
    if (!this.ctx) return;
    if (headshot) {
      this.tone({ frequency: 1350, endFrequency: 1750, duration: 0.09, type: "sine", gain: 0.055 });
      this.tone({ frequency: 2100, endFrequency: 2600, duration: 0.06, type: "triangle", gain: 0.02 });
    } else {
      this.noise({ duration: 0.035, gain: 0.06, filter: "bandpass", frequency: 1300, q: 1.2 });
      this.tone({ frequency: 650, endFrequency: 420, duration: 0.035, type: "sine", gain: 0.025 });
    }
  }

  playKill(): void {
    if (!this.ctx) return;
    this.tone({ frequency: 140, endFrequency: 65, duration: 0.18, type: "sawtooth", gain: 0.06 });
    this.noise({ duration: 0.1, gain: 0.05, filter: "lowpass", frequency: 700 });
  }

  playPlayerHurt(): void {
    if (!this.ctx) return;
    this.noise({ duration: 0.18, gain: 0.12, filter: "lowpass", frequency: 500 });
    this.tone({ frequency: 95, endFrequency: 48, duration: 0.18, type: "sine", gain: 0.07 });
  }

  playFootstep(sprint = false): void {
    if (!this.ctx) return;
    this.noise({
      duration: 0.055,
      gain: sprint ? 0.055 : 0.035,
      filter: "lowpass",
      frequency: 1100,
    });
  }

  playEnemyTelegraph(kind: "grunt" | "runner" | "marksman", position?: Vector3): void {
    if (!this.ctx) return;
    const base = kind === "runner" ? 420 : kind === "marksman" ? 760 : 120;
    this.tone({
      frequency: base,
      endFrequency: base * 1.35,
      duration: kind === "marksman" ? 0.55 : 0.25,
      type: "sawtooth",
      gain: kind === "marksman" ? 0.025 : 0.04,
      spatial: position,
    });
  }

  playEnemyAttack(kind: "grunt" | "runner" | "marksman", position?: Vector3): void {
    if (!this.ctx) return;
    if (kind === "marksman") {
      this.tone({ frequency: 1200, endFrequency: 240, duration: 0.12, type: "sawtooth", gain: 0.055, spatial: position });
      this.noise({ duration: 0.1, gain: 0.04, filter: "highpass", frequency: 1500, spatial: position });
    } else {
      this.noise({ duration: 0.11, gain: 0.06, filter: "bandpass", frequency: kind === "runner" ? 1600 : 800, spatial: position });
    }
  }

  playEnemyDeath(position?: Vector3): void {
    if (!this.ctx) return;
    this.noise({ duration: 0.3, gain: 0.09, filter: "lowpass", frequency: 1000, endFrequency: 200, spatial: position });
    this.tone({ frequency: 200, endFrequency: 50, duration: 0.25, type: "sawtooth", gain: 0.05, spatial: position });
  }

  playBossTelegraph(kind: "foreman" | "warden"): void {
    if (!this.ctx) return;
    this.tone({
      frequency: kind === "warden" ? 58 : 72,
      endFrequency: kind === "warden" ? 42 : 55,
      duration: 0.65,
      type: "sawtooth",
      gain: 0.08,
    });
    this.noise({ duration: 0.4, gain: 0.035, filter: "lowpass", frequency: 280 });
  }

  playBossAttack(kind: "foreman" | "warden"): void {
    if (!this.ctx) return;
    this.noise({
      duration: 0.38,
      gain: 0.18,
      filter: "lowpass",
      frequency: kind === "warden" ? 900 : 600,
      endFrequency: 120,
    });
    this.tone({
      frequency: kind === "warden" ? 55 : 70,
      endFrequency: 30,
      duration: 0.35,
      type: "sine",
      gain: 0.16,
    });
  }

  playBossDeath(kind: "foreman" | "warden"): void {
    if (!this.ctx) return;
    this.noise({
      duration: 0.9,
      gain: 0.25,
      filter: "lowpass",
      frequency: kind === "warden" ? 1400 : 900,
      endFrequency: 80,
    });
    this.tone({
      frequency: kind === "warden" ? 42 : 55,
      endFrequency: 20,
      duration: 0.8,
      type: "sawtooth",
      gain: 0.2,
    });
    this.tone({
      frequency: 220,
      endFrequency: 60,
      duration: 0.55,
      type: "triangle",
      gain: 0.08,
      when: this.ctx.currentTime + 0.12,
    });
  }

  playWaveStart(): void {
    if (!this.ctx) return;
    this.tone({ frequency: 220, duration: 0.35, type: "sawtooth", gain: 0.03 });
    this.tone({ frequency: 330, duration: 0.42, type: "triangle", gain: 0.02, when: this.ctx.currentTime + 0.08 });
  }

  playWaveClear(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [440, 554, 660].forEach((frequency, i) => {
      this.tone({
        frequency,
        duration: 0.55,
        type: "triangle",
        gain: 0.035,
        when: now + i * 0.11,
      });
    });
  }

  setBossLayer(active: boolean): void {
    if (!this.ctx || !this.bossGain) return;
    if (active && this.bossSources.length === 0) {
      const droney = this.ctx.createOscillator();
      const droneGain = this.ctx.createGain();
      droney.type = "sawtooth";
      droney.frequency.value = 46;
      droneGain.gain.value = 0.03;
      droney.connect(droneGain).connect(this.bossGain);
      droney.start();
      const pulse = this.ctx.createOscillator();
      const pulseGain = this.ctx.createGain();
      pulse.type = "square";
      pulse.frequency.value = 92;
      pulseGain.gain.value = 0.006;
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.value = 2.2;
      lfoGain.gain.value = 0.004;
      lfo.connect(lfoGain).connect(pulseGain.gain);
      lfo.start();
      pulse.connect(pulseGain).connect(this.bossGain);
      pulse.start();
      this.bossSources = [droney, lfo, pulse];
    }
    this.bossGain.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.35);
    if (!active && this.bossSources.length > 0) {
      const sources = this.bossSources;
      this.bossSources = [];
      window.setTimeout(() => {
        for (const source of sources) {
          try {
            source.stop();
          } catch {
            // Already stopped.
          }
        }
      }, 400);
    }
  }

  private readonly listenerForward = new Vector3(0, 0, -1);
  private readonly listenerUp = new Vector3(0, 1, 0);

  private startAmbient(): void {
    if (!this.ctx || !this.ambientGain || this.ambientSource) return;
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 320;
    filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.04;
    noise.connect(filter).connect(gain).connect(this.ambientGain);
    noise.start();
    this.ambientSource = noise;
  }

  private stopAmbient(): void {
    if (!this.ambientSource) return;
    try {
      this.ambientSource.stop();
    } catch {
      // Already stopped.
    }
    this.ambientSource = null;
  }

  private makeNoiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private makeOutput(spatial?: Vector3): AudioNode | null {
    if (!this.ctx || !this.sfx) return null;
    if (!spatial) return this.sfx;
    const panner = this.ctx.createPanner();
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 2.5;
    panner.rolloffFactor = 1.4;
    panner.maxDistance = 45;
    if (panner.positionX) {
      panner.positionX.value = spatial.x;
      panner.positionY.value = spatial.y;
      panner.positionZ.value = spatial.z;
    }
    panner.connect(this.sfx);
    return panner;
  }

  private tone(options: ToneOptions): void {
    if (!this.ctx) return;
    const output = this.makeOutput(options.spatial);
    if (!output) return;
    const when = options.when ?? this.ctx.currentTime;
    const oscillator = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    oscillator.type = options.type ?? "sine";
    oscillator.frequency.setValueAtTime(Math.max(20, options.frequency), when);
    if (options.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFrequency), when + options.duration);
    }
    const peak = options.gain ?? 0.04;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + options.duration);
    oscillator.connect(gain).connect(output);
    oscillator.start(when);
    oscillator.stop(when + options.duration + 0.02);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
      if (output !== this.sfx) output.disconnect();
    };
  }

  private noise(options: NoiseOptions): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const output = this.makeOutput(options.spatial);
    if (!output) return;
    const when = options.when ?? this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = options.filter ?? "lowpass";
    filter.frequency.setValueAtTime(Math.max(60, options.frequency ?? 1200), when);
    if (options.endFrequency) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(60, options.endFrequency), when + options.duration);
    }
    filter.Q.value = options.q ?? 0.6;
    const gain = this.ctx.createGain();
    const peak = options.gain ?? 0.05;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + options.duration);
    source.connect(filter).connect(gain).connect(output);
    source.start(when);
    source.stop(when + options.duration + 0.02);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      if (output !== this.sfx) output.disconnect();
    };
  }
}

export const audio = new AudioEngine();
