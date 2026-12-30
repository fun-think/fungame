/** 音频管理：Web Audio 播放歌曲 mp3 与 13 个离线合成音效（直读引擎事件，不阻塞主循环）。 */
import { assetUrl } from "./chart";

export type SfxName =
  | "hit0"
  | "hit1"
  | "hit2"
  | "hit3"
  | "perfect"
  | "miss"
  | "star"
  | "fever"
  | "count"
  | "go"
  | "ui"
  | "win"
  | "fail";

const SFX_GAIN: Record<SfxName, number> = {
  hit0: 0.5,
  hit1: 0.52,
  hit2: 0.46,
  hit3: 0.46,
  perfect: 0.28,
  miss: 0.42,
  star: 0.78,
  fever: 0.72,
  count: 0.55,
  go: 0.62,
  ui: 0.4,
  win: 0.7,
  fail: 0.66,
};

export type AudioScene = "menu" | "playing" | "paused" | "over";

const SONG_GAIN: Record<AudioScene, number> = { menu: 0.32, playing: 0.8, paused: 0.0, over: 0.55 };

const SFX_NAMES: SfxName[] = ["hit0", "hit1", "hit2", "hit3", "perfect", "miss", "star", "fever", "count", "go", "ui", "win", "fail"];

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private songBus: GainNode | null = null;
  private sfxBuffers = new Map<SfxName, AudioBuffer>();
  private songBuffers = new Map<string, AudioBuffer>();
  private songLoading = new Map<string, Promise<AudioBuffer>>();
  private sfxLoading: Promise<void> | null = null;
  private songSource: AudioBufferSourceNode | null = null;
  private previewSource: AudioBufferSourceNode | null = null;
  private previewId: string | null = null;
  private previewTokens = new Map<string, number>();
  private muted = false;
  private unlocked = false;
  private scene: AudioScene = "menu";
  private lastPlay = new Map<string, number>();

  get unlockedFlag(): boolean {
    return this.unlocked;
  }

  unlock(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxBus.connect(this.master);
      this.songBus = c.createGain();
      this.songBus.gain.value = SONG_GAIN[this.scene];
      this.songBus.connect(this.master);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
    this.unlocked = true;
    void this.ensureSfx();
    return this.ctx;
  }

  now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  /** 输出延迟（用于让画面 / 判定对齐耳朵听到的时刻） */
  latency(): number {
    if (!this.ctx) return 0;
    const out = typeof this.ctx.outputLatency === "number" && isFinite(this.ctx.outputLatency) ? this.ctx.outputLatency : 0;
    const base = typeof this.ctx.baseLatency === "number" && isFinite(this.ctx.baseLatency) ? this.ctx.baseLatency : 0;
    return Math.max(0, Math.min(0.25, out > 0 ? out : base));
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.015);
    }
  }

  setScene(scene: AudioScene): void {
    this.scene = scene;
    if (this.songBus && this.ctx) {
      this.songBus.gain.setTargetAtTime(SONG_GAIN[scene], this.ctx.currentTime, 0.03);
    }
  }

  private async fetchDecode(url: string): Promise<AudioBuffer> {
    const ctx = this.ctx;
    if (!ctx) throw new Error("audio locked");
    const res = await fetch(url);
    if (!res.ok) throw new Error(`audio ${res.status} ${url}`);
    const ab = await res.arrayBuffer();
    return await ctx.decodeAudioData(ab);
  }

  async ensureSfx(): Promise<void> {
    if (!this.ctx) return;
    if (!this.sfxLoading) {
      const ctx = this.ctx;
      this.sfxLoading = Promise.all(
        SFX_NAMES.map(async (name) => {
          if (this.sfxBuffers.has(name)) return;
          try {
            const buf = await this.fetchDecode(assetUrl(`audio/${name}.mp3`));
            this.sfxBuffers.set(name, buf);
          } catch {
            // 单个音效缺失不影响游戏
          }
        }),
      ).then(() => {
        void ctx;
      });
    }
    await this.sfxLoading;
  }

  sfx(name: SfxName, gain = 1): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus || this.muted) return;
    const buf = this.sfxBuffers.get(name);
    if (!buf) return;
    // 同一音效 20 ms 内只播一次，避免叠音爆音
    const t = performance.now();
    const last = this.lastPlay.get(name) ?? -1e9;
    if (t - last < 20) return;
    this.lastPlay.set(name, t);
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = SFX_GAIN[name] * gain;
      src.connect(g).connect(bus);
      src.start();
    } catch {
      // ignore
    }
  }

  loadSong(id: string): Promise<AudioBuffer> {
    const cached = this.songBuffers.get(id);
    if (cached) return Promise.resolve(cached);
    let p = this.songLoading.get(id);
    if (!p) {
      this.unlock();
      p = this.fetchDecode(assetUrl(`audio/${id}.mp3`)).then((buf) => {
        this.songBuffers.set(id, buf);
        this.songLoading.delete(id);
        return buf;
      });
      p.catch(() => this.songLoading.delete(id));
      this.songLoading.set(id, p);
    }
    return p;
  }

  hasSong(id: string): boolean {
    return this.songBuffers.has(id);
  }

  /** 在 ctx.currentTime + lead 时刻开始播放 buffer 的 offset 处；返回 playAt（ctx 时间轴上 offset 对应的时刻） */
  startSong(buf: AudioBuffer, offset = 0, lead = 0.05): number {
    const ctx = this.unlock();
    if (!ctx) return 0;
    this.stopSong();
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.songBus!);
    const at = ctx.currentTime + lead;
    const off = Math.max(0, Math.min(buf.duration - 0.02, offset));
    src.start(at, off);
    this.songSource = src;
    return at - off;
  }

  stopSong(): void {
    this.previewId = null;
    if (this.previewSource) {
      try {
        this.previewSource.stop();
      } catch {
        // ignore
      }
      this.previewSource.disconnect();
      this.previewSource = null;
    }
    if (this.songSource) {
      try {
        this.songSource.stop();
      } catch {
        // ignore
      }
      this.songSource.disconnect();
      this.songSource = null;
    }
  }

  /** 菜单里低音量循环预览当前曲目（首次交互后才允许发声） */
  async preview(id: string | null): Promise<void> {
    if (this.previewId === id) return;
    this.previewId = id;
    const token = (this.previewTokens.get(id ?? "") ?? 0) + 1;
    this.previewTokens.set(id ?? "", token);
    if (this.previewSource) {
      try {
        this.previewSource.stop();
      } catch {
        // ignore
      }
      this.previewSource.disconnect();
      this.previewSource = null;
    }
    if (!id || !this.unlocked || !this.ctx) return;
    try {
      const buf = await this.loadSong(id);
      if (this.previewId !== id || this.previewTokens.get(id) !== token) return;
      const ctx = this.ctx;
      if (!ctx) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(this.songBus!);
      const off = Math.min(buf.duration * 0.3, 18);
      src.start(ctx.currentTime + 0.05, off);
      this.previewSource = src;
    } catch {
      // ignore
    }
  }

  audioInfo(): { unlocked: boolean; muted: boolean; scene: AudioScene; songs: string[]; sfx: number; latency: number } {
    return {
      unlocked: this.unlocked,
      muted: this.muted,
      scene: this.scene,
      songs: [...this.songBuffers.keys()],
      sfx: this.sfxBuffers.size,
      latency: Math.round(this.latency() * 1000) / 1000,
    };
  }
}

export const audio = new AudioManager();
