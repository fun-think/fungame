/** 音频管理：ComfyUI ACE-Step 1.5 配乐三轨交叉淡入淡出 + 离线合成 30 个街机音效 */
export type SfxName =
  | "hit_light1" | "hit_light2" | "hit_light3"
  | "hit_heavy1" | "hit_heavy2"
  | "kick1" | "kick2"
  | "block1" | "block2"
  | "whoosh1" | "whoosh2" | "whoosh3"
  | "jump" | "land" | "fireball_cast" | "fireball_hit"
  | "uppercut" | "super_charge"
  | "super_hit1" | "super_hit2" | "super_hit3"
  | "ko" | "gong" | "bell" | "ui" | "ui_select"
  | "round_start" | "victory" | "defeat" | "fire_loop";

export type MusicKey = "menu" | "fight" | "final";
export type AudioScene = "menu" | "fight" | "final" | "paused" | "over";

const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

const SFX_GAIN: Record<SfxName, number> = {
  hit_light1: 0.62, hit_light2: 0.62, hit_light3: 0.62,
  hit_heavy1: 0.86, hit_heavy2: 0.86,
  kick1: 0.68, kick2: 0.68,
  block1: 0.5, block2: 0.5,
  whoosh1: 0.28, whoosh2: 0.28, whoosh3: 0.3,
  jump: 0.36, land: 0.42, fireball_cast: 0.72, fireball_hit: 0.82,
  uppercut: 0.8, super_charge: 0.86,
  super_hit1: 0.82, super_hit2: 0.82, super_hit3: 0.86,
  ko: 0.95, gong: 0.72, bell: 0.56, ui: 0.34, ui_select: 0.55,
  round_start: 0.72, victory: 0.8, defeat: 0.78, fire_loop: 0.22,
};

const TRACK_FILE: Record<MusicKey, string> = { menu: "bgm_menu", fight: "bgm_fight", final: "bgm_final" };

const SCENE_MIX: Record<AudioScene, Record<MusicKey, number>> = {
  menu: { menu: 0.42, fight: 0.0001, final: 0.0001 },
  fight: { menu: 0.0001, fight: 0.3, final: 0.0001 },
  final: { menu: 0.0001, fight: 0.0001, final: 0.32 },
  paused: { menu: 0.05, fight: 0.07, final: 0.07 },
  over: { menu: 0.06, fight: 0.0001, final: 0.0001 },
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
      try { this.ctx = new Ctor(); } catch { return; }
      const c = this.ctx;
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.92;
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
    const names = [...(Object.keys(SFX_GAIN) as SfxName[]), ...Object.values(TRACK_FILE)];
    await Promise.all(
      names.map(async (name) => {
        try {
          const res = await fetch(`${BASE}audio/${name}.mp3`);
          if (!res.ok) return;
          const raw = await res.arrayBuffer();
          const buf = await c.decodeAudioData(raw);
          this.buffers.set(name, buf);
        } catch {
          // 缺失或解码失败静默跳过
        }
      }),
    );
    this.loading = false;
    const pend = this.pending.splice(0);
    pend.forEach((n) => this.sfx(n));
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
      } catch { /* ignore */ }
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
      else g.gain.setTargetAtTime(target, now, 0.24);
    });
  }

  sfx(name: SfxName): void {
    const c = this.ctx;
    const bus = this.sfxBus;
    if (!c || !bus) return;
    const buf = this.buffers.get(name);
    if (!buf) {
      if (this.pending.length < 16) this.pending.push(name);
      return;
    }
    const now = performance.now();
    const last = this.lastPlay.get(name) ?? -1e9;
    const gap = name.startsWith("hit_light") ? 24 : name.startsWith("hit_heavy") ? 30 : name.startsWith("whoosh") ? 40 : name.startsWith("block") ? 35 : 0;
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
    } catch { /* ignore */ }
  }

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
      g.gain.setTargetAtTime(mix[key], end, 0.3);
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
    m.gain.setTargetAtTime(muted ? 0 : 0.92, now, 0.05);
  }

  isMuted(): boolean { return this.muted; }
  isUnlocked(): boolean { return this.unlocked; }
}

export const audio = new AudioManager();
