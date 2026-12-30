/** 音频管理：ComfyUI ACE-Step 配乐（菜单 / 主战 / 首领三轨交叉淡入淡出）+ 离线合成 28 个音效。 */
import type { SfxName } from "./constants";

export type MusicKey = "menu" | "main" | "boss";
export type AudioScene = "menu" | "playing" | "boss" | "paused" | "over";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

const SFX_GAIN: Record<SfxName, number> = {
  slice1: 0.4,
  slice2: 0.4,
  slice3: 0.4,
  bolt: 0.28,
  hit: 0.28,
  kill1: 0.52,
  kill2: 0.52,
  kill3: 0.52,
  explode: 0.72,
  dash: 0.5,
  hurt: 0.8,
  ult: 0.88,
  levelup: 0.62,
  choose: 0.58,
  gem: 0.2,
  heal: 0.62,
  pickup: 0.56,
  bossroar: 0.72,
  bossdie: 0.88,
  victory: 0.72,
  gameover: 0.78,
  ui: 0.4,
  boss_warn: 0.52,
  enemy_shot: 0.26,
  nova_ready: 0.58,
  combo: 0.42,
  nova: 0.52,
  meteor: 0.42,
};

const TRACK_FILE: Record<MusicKey, string> = {
  menu: "bgm_menu",
  main: "bgm_main",
  boss: "bgm_boss",
};

/** 各场景下每条 BGM 轨的目标音量 */
const SCENE_MIX: Record<AudioScene, Record<MusicKey, number>> = {
  menu: { menu: 0.34, main: 0.0001, boss: 0.0001 },
  playing: { menu: 0.0001, main: 0.27, boss: 0.0001 },
  boss: { menu: 0.0001, main: 0.07, boss: 0.3 },
  paused: { menu: 0.07, main: 0.06, boss: 0.06 },
  over: { menu: 0.1, main: 0.0001, boss: 0.0001 },
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private musicSources: Partial<Record<MusicKey, AudioBufferSourceNode>> = {};
  private musicGains: Partial<Record<MusicKey, GainNode>> = {};
  private pending: SfxName[] = [];
  private muted = false;
  private unlocked = false;
  private loading = false;
  private started = false;
  private scene: AudioScene = "menu";
  private lastPlay = new Map<string, number>();
  private duckUntil = 0;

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
      void this.loadAll();
    }
    this.unlocked = true;
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
  }

  private async loadAll(): Promise<void> {
    const c = this.ctx;
    if (!c || this.loading) return;
    this.loading = true;
    const sfxNames = Object.keys(SFX_GAIN) as SfxName[];
    const musicNames = Object.values(TRACK_FILE);
    await Promise.all(
      [...sfxNames, ...musicNames].map(async (name) => {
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
    this.pending.splice(0, this.pending.length).forEach((n) => this.sfx(n));
    this.startMusic();
  }

  private startMusic(): void {
    const c = this.ctx;
    if (!c || this.started) return;
    this.started = true;
    (Object.keys(TRACK_FILE) as MusicKey[]).forEach((key) => {
      const buf = this.buffers.get(TRACK_FILE[key]);
      if (!buf) return;
      try {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = c.createGain();
        g.gain.value = 0.0001;
        src.connect(g);
        g.connect(this.master!);
        src.start();
        this.musicSources[key] = src;
        this.musicGains[key] = g;
      } catch {
        // ignore
      }
    });
    this.applyMix(true);
  }

  private applyMix(immediate = false): void {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    const mix = SCENE_MIX[this.scene];
    (Object.keys(mix) as MusicKey[]).forEach((key) => {
      const g = this.musicGains[key];
      if (!g) return;
      const target = mix[key];
      g.gain.cancelScheduledValues(now);
      if (immediate) g.gain.setValueAtTime(target, now);
      else g.gain.setTargetAtTime(target, now, 0.28);
    });
  }

  sfx(name: SfxName): void {
    const c = this.ctx;
    const bus = this.sfxBus;
    if (!c || !bus) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      if (this.pending.length < 14) this.pending.push(name);
      return;
    }
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? -1e9;
    const gap = name === "gem" ? 34 : name === "hit" ? 26 : name.startsWith("slice") ? 28 : name.startsWith("kill") ? 26 : name === "bolt" ? 30 : name === "enemy_shot" ? 55 : 0;
    if (gap && now - last < gap) return;
    this.lastPlay.set(name, now);
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      const g = c.createGain();
      g.gain.value = SFX_GAIN[name] ?? 0.5;
      src.connect(g);
      g.connect(bus);
      src.start();
    } catch {
      // ignore
    }
  }

  /** 大招 / 首领 / 结算时短暂压低音乐，并在窗口结束后自动恢复当前场景混音。 */
  duck(seconds = 1.0, level = 0.4): void {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    const end = Math.max(this.duckUntil, now + seconds);
    this.duckUntil = end;
    const mix = SCENE_MIX[this.scene];
    (Object.keys(mix) as MusicKey[]).forEach((key) => {
      const g = this.musicGains[key];
      if (!g) return;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(mix[key] * level, now, 0.04);
      g.gain.setTargetAtTime(mix[key], end, 0.32);
    });
  }

  setScene(scene: AudioScene): void {
    if (this.scene === scene) return;
    this.scene = scene;
    this.applyMix(false);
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

  isUnlocked(): boolean {
    return this.unlocked;
  }
}

export const audio = new AudioManager();
