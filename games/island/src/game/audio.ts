/** 音频管理：ComfyUI ACE-Step 四轨配乐（菜单 / 探索 / 战斗 / Boss）+ 合成音效 + 海浪丛林环境音。 */
import type { SfxName } from "./types";

export type MusicKey = "menu" | "explore" | "combat" | "boss";
export type AudioScene = "menu" | "explore" | "combat" | "boss" | "paused" | "over" | "dead";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

const SFX_GAIN: Record<SfxName, number> = {
  pistol_fire: 0.72,
  rifle_fire: 0.68,
  shotgun_fire: 0.8,
  sniper_fire: 0.86,
  enemy_shot: 0.5,
  enemy_sniper: 0.72,
  reload: 0.55,
  empty: 0.5,
  switch: 0.4,
  molotov_throw: 0.55,
  molotov_break: 0.72,
  melee_hit: 0.72,
  takedown: 0.68,
  hit: 0.45,
  headshot: 0.52,
  kill: 0.42,
  hurt: 0.68,
  heartbeat: 0.4,
  heal: 0.6,
  pickup: 0.6,
  chest: 0.66,
  alarm: 0.7,
  alarm_break: 0.68,
  explosion: 0.86,
  barrel_ping: 0.5,
  splash: 0.55,
  footstep_1: 0.22,
  footstep_2: 0.22,
  footstep_3: 0.22,
  fire_loop: 0.4,
  fire_ignite: 0.5,
  flag_raise: 0.68,
  outpost_liberated: 0.6,
  levelup: 0.68,
  choose: 0.66,
  victory: 0.72,
  defeat: 0.72,
  ui: 0.45,
  ui_back: 0.45,
};

const TRACK_FILE: Record<MusicKey, string> = {
  menu: "bgm_menu",
  explore: "bgm_explore",
  combat: "bgm_combat",
  boss: "bgm_boss",
};

const AMBIENCE = ["amb_ocean", "amb_jungle"] as const;

/** 各场景下每条音乐轨的目标音量 */
const SCENE_MIX: Record<AudioScene, Record<MusicKey, number>> = {
  menu: { menu: 0.36, explore: 0.0001, combat: 0.0001, boss: 0.0001 },
  explore: { menu: 0.0001, explore: 0.3, combat: 0.0001, boss: 0.0001 },
  combat: { menu: 0.0001, explore: 0.05, combat: 0.34, boss: 0.0001 },
  boss: { menu: 0.0001, explore: 0.0001, combat: 0.1, boss: 0.36 },
  paused: { menu: 0.1, explore: 0.08, combat: 0.08, boss: 0.08 },
  over: { menu: 0.12, explore: 0.0001, combat: 0.0001, boss: 0.0001 },
  dead: { menu: 0.0001, explore: 0.04, combat: 0.04, boss: 0.04 },
};

const SCENE_AMB: Record<AudioScene, number> = {
  menu: 0.16,
  explore: 0.16,
  combat: 0.09,
  boss: 0.07,
  paused: 0.03,
  over: 0.14,
  dead: 0.05,
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambBus: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private musicSources: Partial<Record<MusicKey, AudioBufferSourceNode>> = {};
  private musicGains: Partial<Record<MusicKey, GainNode>> = {};
  private ambGains: GainNode[] = [];
  private pending: { name: SfxName; vol?: number; rate?: number }[] = [];
  private muted = false;
  private unlocked = false;
  private loading = false;
  private started = false;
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
      this.ambBus = c.createGain();
      this.ambBus.gain.value = SCENE_AMB[this.scene];
      this.ambBus.connect(this.master);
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
      [...sfxNames, ...musicNames, ...AMBIENCE].map(async (name) => {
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
    const queued = this.pending.splice(0, this.pending.length);
    queued.forEach((q) => this.sfx(q.name, q.vol, q.rate));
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
    for (const name of AMBIENCE) {
      const buf = this.buffers.get(name);
      if (!buf) continue;
      try {
        const src = c.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const g = c.createGain();
        g.gain.value = 1;
        src.connect(g);
        g.connect(this.ambBus!);
        src.start();
        this.ambGains.push(g);
      } catch {
        // ignore
      }
    }
    this.applyMix(true);
    this.applyAmb(true);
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
      else g.gain.setTargetAtTime(target, now, 0.3);
    });
  }

  private applyAmb(immediate = false): void {
    const c = this.ctx;
    if (!c || !this.ambBus) return;
    const now = c.currentTime;
    this.ambBus.gain.cancelScheduledValues(now);
    if (immediate) this.ambBus.gain.setValueAtTime(SCENE_AMB[this.scene], now);
    else this.ambBus.gain.setTargetAtTime(SCENE_AMB[this.scene], now, 0.4);
  }

  sfx(name: SfxName, vol?: number, rate?: number): void {
    const c = this.ctx;
    const bus = this.sfxBus;
    if (!c || !bus) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      if (this.pending.length < 20) this.pending.push({ name, vol, rate });
      return;
    }
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? -1e9;
    const gap = name.startsWith("footstep") ? 40 : name === "hit" ? 26 : name === "kill" ? 30 : name === "heartbeat" ? 300 : name === "enemy_shot" ? 60 : 0;
    if (gap && now - last < gap) return;
    this.lastPlay.set(name, now);
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      if (rate && rate !== 1) src.playbackRate.value = rate;
      const g = c.createGain();
      g.gain.value = vol ?? SFX_GAIN[name] ?? 0.5;
      src.connect(g);
      g.connect(bus);
      src.start();
    } catch {
      // ignore
    }
  }

  /** 大事件时短暂压低音乐 */
  duck(seconds = 1.0, level = 0.4): void {
    const c = this.ctx;
    if (!c) return;
    const now = c.currentTime;
    const mix = SCENE_MIX[this.scene];
    (Object.keys(mix) as MusicKey[]).forEach((key) => {
      const g = this.musicGains[key];
      if (!g) return;
      g.gain.cancelScheduledValues(now);
      g.gain.setTargetAtTime(mix[key] * level, now, 0.04);
      g.gain.setTargetAtTime(mix[key], now + seconds, 0.36);
    });
  }

  setScene(scene: AudioScene): void {
    if (this.scene === scene) return;
    this.scene = scene;
    this.applyMix(false);
    this.applyAmb(false);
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
