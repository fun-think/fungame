/** 音频管理：本地离线合成的 mp3（13 个音效 + 116 BPM 热带水上乐园循环 BGM）。 */

export type SfxName =
  | "jump"
  | "land"
  | "lane"
  | "collect"
  | "duck"
  | "hit"
  | "crash"
  | "speedup"
  | "ui"
  | "start"
  | "combo"
  | "gameover"
  | "record";

export type AudioScene = "menu" | "playing" | "paused" | "over";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

const SFX_GAIN: Record<SfxName, number> = {
  jump: 0.58,
  land: 0.52,
  lane: 0.34,
  collect: 0.62,
  duck: 0.78,
  hit: 0.8,
  crash: 0.86,
  speedup: 0.72,
  ui: 0.48,
  start: 0.78,
  combo: 0.66,
  gameover: 0.82,
  record: 0.82,
};

const BGM_GAIN: Record<AudioScene, number> = { menu: 0.24, playing: 0.3, paused: 0.09, over: 0.13 };

export interface SfxOptions {
  /** 播放速率（收集连击逐级升调） */
  rate?: number;
  /** 额外音量倍率 */
  gain?: number;
}

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private pending: Array<{ name: SfxName; opts?: SfxOptions }> = [];
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmWanted = false;
  private muted = false;
  private unlocked = false;
  private loading = false;
  private scene: AudioScene = "menu";
  private lastPlay = new Map<string, number>();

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
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxBus.connect(this.master);
      this.bgmBus = c.createGain();
      this.bgmBus.gain.value = 0.0001;
      this.bgmBus.connect(this.master);
      void this.loadAll();
    }
    this.unlocked = true;
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
  }

  private async loadAll(): Promise<void> {
    const c = this.ctx;
    if (!c || this.loading) return;
    this.loading = true;
    const names = Object.keys(SFX_GAIN);
    await Promise.all(
      [...names, "bgm"].map(async (name) => {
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
    this.tryStartBgm();
  }

  sfx(name: SfxName, opts?: SfxOptions): void {
    const c = this.ctx;
    const bus = this.sfxBus;
    if (!c || !bus) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      if (this.pending.length < 12) this.pending.push({ name, opts });
      return;
    }
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? -1e9;
    const minGap = name === "collect" ? 14 : name === "lane" ? 45 : name === "land" ? 40 : 0;
    if (minGap && now - last < minGap) return;
    this.lastPlay.set(name, now);
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.5, Math.min(2.2, opts?.rate ?? 1));
      const g = c.createGain();
      g.gain.value = (SFX_GAIN[name] ?? 0.7) * (opts?.gain ?? 1);
      src.connect(g);
      g.connect(bus);
      src.start();
    } catch {
      // ignore
    }
  }

  startBgm(): void {
    this.bgmWanted = true;
    this.tryStartBgm();
  }

  private tryStartBgm(): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus || !this.bgmWanted) return;
    const buf = this.buffers.get("bgm");
    if (!buf) return;
    if (!this.bgmSource) {
      try {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(bus);
        src.start();
        this.bgmSource = src;
      } catch {
        return;
      }
    }
    this.applySceneGain(true);
  }

  private applySceneGain(immediate = false): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus) return;
    const target = BGM_GAIN[this.scene];
    const now = c.currentTime;
    bus.gain.cancelScheduledValues(now);
    if (immediate) bus.gain.setValueAtTime(target, now);
    else bus.gain.setTargetAtTime(target, now, 0.35);
  }

  /** 受伤 / 结束时短暂压低 BGM */
  duck(seconds = 1.6, level = 0.06): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus || !this.bgmSource) return;
    const now = c.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(level, now, 0.05);
    bus.gain.setTargetAtTime(BGM_GAIN[this.scene], now + seconds, 0.6);
  }

  setScene(scene: AudioScene): void {
    this.scene = scene;
    this.applySceneGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const c = this.ctx;
    const m = this.master;
    if (!c || !m) return;
    const now = c.currentTime;
    m.gain.cancelScheduledValues(now);
    m.gain.setTargetAtTime(muted ? 0 : 0.9, now, 0.05);
  }

  isMuted(): boolean {
    return this.muted;
  }

  audioInfo(): { unlocked: boolean; muted: boolean; bgm: boolean; buffers: number; scene: AudioScene } {
    return { unlocked: this.unlocked, muted: this.muted, bgm: this.bgmSource !== null, buffers: this.buffers.size, scene: this.scene };
  }
}

export const audio = new AudioManager();
