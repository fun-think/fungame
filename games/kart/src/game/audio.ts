/** 音频管理：ComfyUI ACE-Step 背景音乐 + 离线合成音效（mp3）+ 轻量 WebAudio 引擎声。 */

export type SfxName =
  | "ui"
  | "select"
  | "start"
  | "countdown"
  | "go"
  | "lap"
  | "finalLap"
  | "finish"
  | "win"
  | "lose"
  | "coin"
  | "box"
  | "itemGet"
  | "itemUse"
  | "mushroom"
  | "star"
  | "bolt"
  | "horn"
  | "rocket"
  | "trap"
  | "hit"
  | "crash"
  | "blocked"
  | "bump"
  | "spinBoost"
  | "driftStart"
  | "driftTier"
  | "driftBoost"
  | "trick"
  | "land"
  | "wall"
  | "pad"
  | "ramp"
  | "explosion";

export type AudioScene = "menu" | "playing" | "paused" | "over";
export type BgmName = "bgm_menu" | "bgm_race1" | "bgm_race2" | "bgm_race3";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

const SFX_NAMES: SfxName[] = [
  "ui", "select", "start", "countdown", "go", "lap", "finalLap", "finish", "win", "lose",
  "coin", "box", "itemGet", "itemUse", "mushroom", "star", "bolt", "horn", "rocket", "trap",
  "hit", "crash", "blocked", "bump", "spinBoost", "driftStart", "driftTier", "driftBoost",
  "trick", "land", "wall", "pad", "ramp", "explosion",
];

const BGM_NAMES: BgmName[] = ["bgm_menu", "bgm_race1", "bgm_race2", "bgm_race3"];

const SFX_GAIN: Record<SfxName, number> = {
  ui: 0.42, select: 0.5, start: 0.75, countdown: 0.78, go: 0.9,
  lap: 0.72, finalLap: 0.8, finish: 0.85, win: 0.9, lose: 0.8,
  coin: 0.55, box: 0.55, itemGet: 0.7, itemUse: 0.68,
  mushroom: 0.82, star: 0.82, bolt: 0.88, horn: 0.82, rocket: 0.78, trap: 0.55,
  hit: 0.78, crash: 0.88, blocked: 0.6, bump: 0.55, spinBoost: 0.7,
  driftStart: 0.34, driftTier: 0.6, driftBoost: 0.78, trick: 0.62, land: 0.5,
  wall: 0.6, pad: 0.68, ramp: 0.62, explosion: 0.85,
};

const BGM_GAIN: Record<AudioScene, number> = { menu: 0.4, playing: 0.3, paused: 0.09, over: 0.26 };

export interface SfxOptions {
  rate?: number;
  gain?: number;
}

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private pending: { name: SfxName; opts?: SfxOptions }[] = [];
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmCurrent: BgmName | null = null;
  private bgmWanted: BgmName | null = null;
  private scene: AudioScene = "menu";
  private muted = false;
  private unlocked = false;
  private loading = false;
  private lastPlay = new Map<string, number>();

  /* 引擎声 */
  private engOsc: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private engActive = false;
  private engRatio = 0;
  private engDrift = false;
  private engBoost = 0;

  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.92;
      this.master.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxBus.connect(this.master);
      this.bgmBus = c.createGain();
      this.bgmBus.gain.value = BGM_GAIN[this.scene];
      this.bgmBus.connect(this.master);
      this.initEngine(c);
      void this.loadAll();
    }
    this.unlocked = true;
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
  }

  private initEngine(c: AudioContext): void {
    try {
      this.engOsc = c.createOscillator();
      this.engOsc.type = "sawtooth";
      this.engOsc.frequency.value = 55;
      this.engOsc2 = c.createOscillator();
      this.engOsc2.type = "square";
      this.engOsc2.frequency.value = 82;
      this.engFilter = c.createBiquadFilter();
      this.engFilter.type = "lowpass";
      this.engFilter.frequency.value = 380;
      this.engFilter.Q.value = 2.2;
      this.engGain = c.createGain();
      this.engGain.gain.value = 0;
      const g2 = c.createGain();
      g2.gain.value = 0.35;
      this.engOsc.connect(this.engFilter);
      this.engOsc2.connect(g2);
      g2.connect(this.engFilter);
      this.engFilter.connect(this.engGain);
      this.engGain.connect(this.master!);
      this.engOsc.start();
      this.engOsc2.start();
    } catch {
      this.engOsc = null;
    }
  }

  private async loadAll(): Promise<void> {
    const c = this.ctx;
    if (!c || this.loading) return;
    this.loading = true;
    await Promise.all(
      [...SFX_NAMES, ...BGM_NAMES].map(async (name) => {
        try {
          const res = await fetch(`${BASE}audio/${name}.mp3`);
          if (!res.ok) return;
          const raw = await res.arrayBuffer();
          const buf = await c.decodeAudioData(raw);
          this.buffers.set(name, buf);
        } catch {
          // 缺失或解码失败时静默跳过
        }
      }),
    );
    this.loading = false;
    const list = this.pending.splice(0, this.pending.length);
    for (const item of list) this.sfx(item.name, item.opts);
    if (this.bgmWanted) this.applyBgm();
  }

  sfx(name: SfxName, opts?: SfxOptions): void {
    const c = this.ctx;
    const bus = this.sfxBus;
    if (!c || !bus) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      if (this.pending.length < 24) this.pending.push({ name, opts });
      return;
    }
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? -1e9;
    const minGap = name === "coin" ? 26 : name === "driftTier" ? 60 : name === "bump" ? 70 : name === "ui" ? 30 : 0;
    if (minGap && now - last < minGap) return;
    this.lastPlay.set(name, now);
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      const rate = Math.max(0.5, Math.min(2.2, opts?.rate ?? 1));
      src.playbackRate.value = rate;
      const g = c.createGain();
      g.gain.value = (SFX_GAIN[name] ?? 0.7) * (opts?.gain ?? 1);
      src.connect(g);
      g.connect(bus);
      src.start();
    } catch {
      // ignore
    }
  }

  /** 切换背景音乐（菜单曲 / 各杯赛曲），淡出旧曲后启动新曲 */
  playBgm(name: BgmName): void {
    if (this.bgmWanted === name && this.bgmCurrent === name) return;
    this.bgmWanted = name;
    this.applyBgm();
  }

  private applyBgm(): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    const wanted = this.bgmWanted;
    if (!c || !bus || !wanted) return;
    if (this.bgmCurrent === wanted && this.bgmSource) return;
    const buf = this.buffers.get(wanted);
    // 旧曲淡出
    if (this.bgmSource) {
      const old = this.bgmSource;
      const oldGain = this.bgmGain;
      try {
        if (oldGain) {
          const now = c.currentTime;
          oldGain.gain.cancelScheduledValues(now);
          oldGain.gain.setValueAtTime(oldGain.gain.value, now);
          oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
        }
        old.stop(c.currentTime + 0.4);
      } catch {
        // ignore
      }
      this.bgmSource = null;
      this.bgmGain = null;
    }
    this.bgmCurrent = wanted;
    if (!buf) return; // 加载完会再次 applyBgm
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = c.createGain();
      g.gain.value = 0.0001;
      src.connect(g);
      g.connect(bus);
      const now = c.currentTime;
      g.gain.linearRampToValueAtTime(1, now + 0.45);
      src.start();
      this.bgmSource = src;
      this.bgmGain = g;
    } catch {
      // ignore
    }
  }

  setScene(scene: AudioScene): void {
    if (this.scene === scene) return;
    this.scene = scene;
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus) return;
    const now = c.currentTime;
    const target = BGM_GAIN[scene];
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
    bus.gain.linearRampToValueAtTime(target, now + 0.4);
  }

  /** 受击 / 冲刺时短暂压低 BGM */
  duck(seconds = 1.2, level = 0.45): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus) return;
    const now = c.currentTime;
    const target = BGM_GAIN[this.scene] * level;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), now);
    bus.gain.linearRampToValueAtTime(target, now + 0.08);
    bus.gain.linearRampToValueAtTime(BGM_GAIN[this.scene], now + seconds + 0.35);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const c = this.ctx;
    const m = this.master;
    if (!c || !m) return;
    const now = c.currentTime;
    m.gain.cancelScheduledValues(now);
    m.gain.setTargetAtTime(muted ? 0 : 0.92, now, 0.04);
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** 每帧更新引擎声（仅在比赛中且未静音时发声） */
  setEngine(active: boolean, speedRatio: number, drifting: boolean, boost: number): void {
    this.engActive = active;
    this.engRatio = Math.max(0, Math.min(1.4, speedRatio));
    this.engDrift = drifting;
    this.engBoost = boost;
  }

  /** 每帧调用：平滑更新引擎声参数 */
  updateEngine(): void {
    const c = this.ctx;
    const g = this.engGain;
    const o = this.engOsc;
    const o2 = this.engOsc2;
    const f = this.engFilter;
    if (!c || !g || !o || !o2 || !f) return;
    const now = c.currentTime;
    const on = this.engActive && this.scene === "playing" && !this.muted;
    const baseFreq = 48 + this.engRatio * 122 + (this.engBoost > 0 ? 26 : 0);
    const targetGain = on ? 0.045 + this.engRatio * 0.05 + (this.engDrift ? 0.018 : 0) : 0;
    try {
      o.frequency.setTargetAtTime(baseFreq, now, 0.06);
      o2.frequency.setTargetAtTime(baseFreq * 1.503 + (this.engDrift ? 14 : 0), now, 0.06);
      f.frequency.setTargetAtTime(320 + this.engRatio * 950 + (this.engBoost > 0 ? 480 : 0), now, 0.08);
      f.Q.setTargetAtTime(this.engDrift ? 5.2 : 2.2, now, 0.1);
      g.gain.setTargetAtTime(targetGain, now, 0.08);
    } catch {
      // ignore
    }
  }

  info(): { unlocked: boolean; muted: boolean; bgm: string | null; buffers: number; scene: AudioScene } {
    return { unlocked: this.unlocked, muted: this.muted, bgm: this.bgmCurrent, buffers: this.buffers.size, scene: this.scene };
  }
}

export const audio = new AudioManager();
