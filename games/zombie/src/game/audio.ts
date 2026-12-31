/** 音频管理：ComfyUI ACE-Step 1.5 背景音乐（菜单 / 战斗 / 首领波）+ 离线合成音效 mp3。 */
import { asset } from "../asset";

export type SfxName =
  | "ui"
  | "select"
  | "deny"
  | "plant"
  | "sun"
  | "shoot_bolt"
  | "shoot_shell"
  | "shoot_laser"
  | "shoot_rocket"
  | "omni"
  | "hit"
  | "hit_armor"
  | "explode"
  | "groan1"
  | "groan2"
  | "groan3"
  | "land"
  | "chomp"
  | "plant_die"
  | "mower"
  | "wave"
  | "victory"
  | "defeat";

export type AudioScene = "menu" | "playing" | "paused" | "over";
export type BgmName = "bgm_menu" | "bgm_battle" | "bgm_boss";

const SFX_NAMES: SfxName[] = [
  "ui", "select", "deny", "plant", "sun",
  "shoot_bolt", "shoot_shell", "shoot_laser", "shoot_rocket", "omni",
  "hit", "hit_armor", "explode", "groan1", "groan2", "groan3",
  "land", "chomp", "plant_die", "mower", "wave", "victory", "defeat",
];

const BGM_NAMES: BgmName[] = ["bgm_menu", "bgm_battle", "bgm_boss"];

const SFX_GAIN: Record<SfxName, number> = {
  ui: 0.42,
  select: 0.5,
  deny: 0.55,
  plant: 0.72,
  sun: 0.62,
  shoot_bolt: 0.5,
  shoot_shell: 0.68,
  shoot_laser: 0.34,
  shoot_rocket: 0.62,
  omni: 0.55,
  hit: 0.5,
  hit_armor: 0.55,
  explode: 0.8,
  groan1: 0.55,
  groan2: 0.55,
  groan3: 0.55,
  land: 0.62,
  chomp: 0.55,
  plant_die: 0.68,
  mower: 0.75,
  wave: 0.75,
  victory: 0.85,
  defeat: 0.82,
};

/** 同名音效的最小触发间隔（毫秒），避免加特林 / 激光塔 / 密集命中等场景叠音爆音 */
const MIN_GAP: Partial<Record<SfxName, number>> = {
  shoot_bolt: 45,
  shoot_laser: 70,
  shoot_shell: 60,
  shoot_rocket: 70,
  omni: 100,
  hit: 35,
  hit_armor: 40,
  explode: 45,
  chomp: 110,
  land: 50,
  sun: 25,
  plant_die: 60,
  groan1: 300,
  groan2: 300,
  groan3: 300,
  ui: 30,
  select: 30,
  deny: 90,
  plant: 40,
  wave: 250,
  mower: 150,
  victory: 500,
  defeat: 500,
};

const BGM_GAIN: Record<AudioScene, number> = { menu: 0.4, playing: 0.3, paused: 0.08, over: 0.16 };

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
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxBus.connect(this.master);
      this.bgmBus = c.createGain();
      this.bgmBus.gain.value = BGM_GAIN[this.scene];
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
    await Promise.all(
      [...SFX_NAMES, ...BGM_NAMES].map(async (name) => {
        try {
          const res = await fetch(asset(`audio/${name}.mp3`));
          if (!res.ok) return;
          const raw = await res.arrayBuffer();
          const buf = await c.decodeAudioData(raw);
          this.buffers.set(name, buf);
        } catch {
          // 缺失或解码失败时静默跳过，不影响游戏运行
        }
      })
    );
    this.loading = false;
    const list = this.pending.splice(0, this.pending.length);
    for (const item of list) this.sfx(item.name, item.opts);
    this.applyBgm();
  }

  sfx(name: SfxName, opts?: SfxOptions): void {
    if (this.muted) return;
    const c = this.ctx;
    const bus = this.sfxBus;
    if (!c || !bus) {
      if (this.pending.length < 16) this.pending.push({ name, opts });
      return;
    }
    const buf = this.buffers.get(name);
    if (!buf) {
      if (this.pending.length < 16) this.pending.push({ name, opts });
      return;
    }
    const now = performance.now();
    const gap = MIN_GAP[name] ?? 0;
    const last = this.lastPlay.get(name) ?? -1e9;
    if (gap && now - last < gap) return;
    this.lastPlay.set(name, now);
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.5, Math.min(2.0, opts?.rate ?? 1));
      const g = c.createGain();
      g.gain.value = (SFX_GAIN[name] ?? 0.65) * (opts?.gain ?? 1);
      src.connect(g);
      g.connect(bus);
      src.start();
    } catch {
      // ignore
    }
  }

  /** 切换背景音乐（菜单 / 战斗 / 首领波），旧曲淡出后新曲淡入 */
  setBgm(name: BgmName | null): void {
    if (this.bgmWanted === name) return;
    this.bgmWanted = name;
    this.applyBgm();
  }

  private applyBgm(): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus) return;
    const wanted = this.bgmWanted;
    if (this.bgmCurrent === wanted) return;
    if (this.bgmSource) {
      const old = this.bgmSource;
      const oldGain = this.bgmGain;
      try {
        const now = c.currentTime;
        if (oldGain) {
          oldGain.gain.cancelScheduledValues(now);
          oldGain.gain.setValueAtTime(oldGain.gain.value, now);
          oldGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
        }
        old.stop(now + 0.4);
      } catch {
        // ignore
      }
      this.bgmSource = null;
      this.bgmGain = null;
      this.bgmCurrent = null;
    }
    if (!wanted) return;
    const buf = this.buffers.get(wanted);
    if (!buf) return; // 资源加载完成后会再次 applyBgm
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const g = c.createGain();
      g.gain.value = 0.0001;
      src.connect(g);
      g.connect(bus);
      const now = c.currentTime;
      g.gain.linearRampToValueAtTime(1, now + 0.5);
      src.start();
      this.bgmSource = src;
      this.bgmGain = g;
      this.bgmCurrent = wanted;
    } catch {
      // ignore
    }
  }

  /** 暂停时压低 BGM 音量，进行中恢复；结算时再压低留出空间给胜负音效 */
  setScene(scene: AudioScene): void {
    if (this.scene === scene) return;
    this.scene = scene;
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus) return;
    const now = c.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(BGM_GAIN[scene], now, 0.25);
  }

  /** 胜利 / 失败 / 首领波来袭时短暂压低 BGM */
  duck(seconds = 1.6, level = 0.06): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus || !this.bgmSource) return;
    const now = c.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(level, now, 0.05);
    bus.gain.setTargetAtTime(BGM_GAIN[this.scene], now + seconds, 0.6);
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

  audioInfo(): { unlocked: boolean; muted: boolean; bgm: BgmName | null; scene: AudioScene; buffers: number } {
    return {
      unlocked: this.unlocked,
      muted: this.muted,
      bgm: this.bgmCurrent,
      scene: this.scene,
      buffers: this.buffers.size,
    };
  }
}

export const audio = new AudioManager();
