/** WebAudio 音效 + 背景音乐管理：所有音频均为本地离线合成素材，不依赖网络。 */
import { asset } from "../asset.ts";

export type SfxName =
  | "select"
  | "move"
  | "capture"
  | "check"
  | "hint"
  | "undo"
  | "invalid"
  | "start"
  | "win"
  | "lose"
  | "draw";

export type AudioScene = "menu" | "playing" | "paused" | "over";

const SFX_FILES: Record<SfxName, string> = {
  select: "audio/select.mp3",
  move: "audio/move.mp3",
  capture: "audio/capture.mp3",
  check: "audio/check.mp3",
  hint: "audio/hint.mp3",
  undo: "audio/undo.mp3",
  invalid: "audio/invalid.mp3",
  start: "audio/check.mp3",
  win: "audio/win.mp3",
  lose: "audio/lose.mp3",
  draw: "audio/draw.mp3",
};

const SFX_GAIN: Record<SfxName, number> = {
  select: 0.5,
  move: 0.85,
  capture: 1.0,
  check: 0.9,
  hint: 0.6,
  undo: 0.55,
  invalid: 0.4,
  start: 0.65,
  win: 0.95,
  lose: 0.95,
  draw: 0.85,
};

const BGM_GAIN: Record<AudioScene, number> = {
  menu: 0.46,
  playing: 0.32,
  paused: 0.1,
  over: 0.36,
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private pending: SfxName[] = [];
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmWanted = false;
  private muted = false;
  private scene: AudioScene = "menu";
  private unlocked = false;

  /** 必须在用户手势（pointerdown / keydown / click）中调用以解锁浏览器音频 */
  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try {
        this.ctx = new Ctor();
      } catch {
        return;
      }
      const ctx = this.ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxBus.connect(this.master);
      this.bgmBus = ctx.createGain();
      this.bgmBus.gain.value = 0.0001;
      this.bgmBus.connect(this.master);
      void this.loadAll();
    }
    this.unlocked = true;
    if (this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {});
    }
  }

  private async loadAll(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx) return;
    const entries = new Map<string, string>();
    for (const [name, file] of Object.entries(SFX_FILES)) entries.set(name, file);
    entries.set("bgm", "audio/bgm.mp3");
    await Promise.all(
      [...entries.entries()].map(async ([name, file]) => {
        try {
          const res = await fetch(asset(file));
          if (!res.ok) return;
          const raw = await res.arrayBuffer();
          const buf = await ctx.decodeAudioData(raw);
          this.buffers.set(name, buf);
        } catch {
          // 缺失或解码失败时静默跳过，不影响游戏运行
        }
      }),
    );
    this.flushPending();
    this.tryStartBgm();
  }

  private flushPending(): void {
    if (!this.pending.length) return;
    const list = this.pending.splice(0, this.pending.length);
    for (const name of list) this.sfx(name);
  }

  sfx(name: SfxName): void {
    const ctx = this.ctx;
    const bus = this.sfxBus;
    if (!ctx || !bus) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      if (this.pending.length < 6) this.pending.push(name);
      return;
    }
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = SFX_GAIN[name] ?? 0.7;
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

  stopBgm(): void {
    this.bgmWanted = false;
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch {
        // ignore
      }
      this.bgmSource.disconnect();
      this.bgmSource = null;
    }
  }

  private tryStartBgm(): void {
    const ctx = this.ctx;
    const bus = this.bgmBus;
    if (!ctx || !bus || !this.bgmWanted) return;
    const buf = this.buffers.get("bgm");
    if (!buf) return;
    if (!this.bgmSource) {
      try {
        const src = ctx.createBufferSource();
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
    const ctx = this.ctx;
    const bus = this.bgmBus;
    if (!ctx || !bus) return;
    const target = BGM_GAIN[this.scene];
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    if (immediate) {
      bus.gain.setValueAtTime(target, now);
    } else {
      bus.gain.setTargetAtTime(target, now, 0.35);
    }
  }

  setScene(scene: AudioScene): void {
    this.scene = scene;
    this.applySceneGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(muted ? 0 : 0.9, now, 0.05);
  }

  isMuted(): boolean {
    return this.muted;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  buffersLoaded(): number {
    return this.buffers.size;
  }

  isBgmPlaying(): boolean {
    return this.bgmSource !== null;
  }

  /** 暂停/恢复后台时调用（可选） */
  async suspend(): Promise<void> {
    if (this.ctx && this.ctx.state === "running") await this.ctx.suspend().catch(() => {});
  }

  async resume(): Promise<void> {
    if (this.ctx && this.ctx.state === "suspended") await this.ctx.resume().catch(() => {});
  }
}

export const audio = new AudioManager();
