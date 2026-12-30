/** 音频：WebAudio 实时合成的武器 / 受击 / 界面音效 + 本地 ACE-Step 生成的循环 BGM。 */
const BASE = (import.meta.env.BASE_URL || "/").replace(/\/?$/, "/");

export type SfxName =
  | "shot"
  | "hit"
  | "crit"
  | "kill"
  | "hurt"
  | "dash"
  | "reloadStart"
  | "reloadEnd"
  | "empty"
  | "enemyShoot"
  | "spawn"
  | "waveStart"
  | "waveClear"
  | "victory"
  | "defeat"
  | "ui"
  | "room"
  | "roomClear"
  | "select"
  | "pickup"
  | "switch"
  | "explode"
  | "shield"
  | "shieldBreak"
  | "bossIntro"
  | "bossPhase"
  | "buy"
  | "deny"
  | "floorClear"
  | "revive";

export type AudioScene = "menu" | "playing" | "paused" | "over";

const BGM_FILES: Record<string, string> = {
  menu: `${BASE}audio/bgm_menu.mp3`,
  floor1: `${BASE}audio/bgm_floor1.mp3`,
  floor2: `${BASE}audio/bgm_floor2.mp3`,
  floor3: `${BASE}audio/bgm_floor3.mp3`,
  boss: `${BASE}audio/bgm_boss.mp3`,
};

const SCENE_VOLUME: Record<AudioScene, number> = {
  menu: 0.3,
  playing: 0.24,
  paused: 0.07,
  over: 0.13,
};

class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private scene: AudioScene = "menu";
  private bgm: HTMLAudioElement | null = null;
  private bgmKey = "";
  private floor = 1;
  private boss = false;

  unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AC: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.82;
        this.sfxBus.connect(this.master);
        this.master.connect(this.ctx.destination);
        const len = Math.floor(this.ctx.sampleRate * 1.0);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      } catch {
        this.ctx = null;
        return;
      }
    }
    void this.ctx.resume?.();
    this.syncBgm();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
    this.applyBgmVolume();
  }

  setScene(scene: AudioScene): void {
    this.scene = scene;
    this.syncBgm();
    this.applyBgmVolume();
  }

  setFloor(floor: number): void {
    const f = Math.min(3, Math.max(1, Math.floor(floor)));
    if (f === this.floor) return;
    this.floor = f;
    this.syncBgm();
  }

  setBoss(on: boolean): void {
    if (on === this.boss) return;
    this.boss = on;
    this.syncBgm();
  }

  private trackKey(): string {
    if (this.scene === "menu") return "menu";
    return this.boss ? "boss" : `floor${this.floor}`;
  }

  private syncBgm(): void {
    if (typeof Audio === "undefined") return;
    const key = this.trackKey();
    if (key === this.bgmKey && this.bgm) {
      if (this.bgm.paused) void this.bgm.play().catch(() => {});
      return;
    }
    try {
      this.bgm?.pause();
    } catch {
      /* ignore */
    }
    this.bgmKey = key;
    try {
      const el = new Audio(BGM_FILES[key] ?? BGM_FILES.floor1);
      el.loop = true;
      el.preload = "auto";
      this.bgm = el;
      void el.play().catch(() => {});
    } catch {
      this.bgm = null;
    }
    this.applyBgmVolume();
  }

  private applyBgmVolume(): void {
    if (!this.bgm) return;
    const v = this.muted ? 0 : SCENE_VOLUME[this.scene];
    try {
      this.bgm.volume = v;
    } catch {
      /* ignore */
    }
  }

  audioInfo(): { ctx: boolean; scene: AudioScene; muted: boolean; bgm: string; bgmPaused: boolean } {
    return { ctx: !!this.ctx, scene: this.scene, muted: this.muted, bgm: this.bgmKey, bgmPaused: this.bgm ? this.bgm.paused : true };
  }

  // ------------------------------------------------------------- synthesis ---

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, gain: number, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, f0), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  private noise(dur: number, gain: number, filterType: BiquadFilterType, f0: number, f1: number, q = 1, delay = 0): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuf) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const flt = ctx.createBiquadFilter();
    flt.type = filterType;
    flt.Q.value = q;
    flt.frequency.setValueAtTime(Math.max(20, f0), t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxBus);
    src.start(t0, Math.random() * 0.4);
    src.stop(t0 + dur + 0.03);
  }

  play(name: SfxName): void {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case "shot":
        this.noise(0.09, 0.42, "bandpass", 1500, 520, 0.8);
        this.tone("square", 190, 65, 0.09, 0.3);
        this.tone("triangle", 1350, 760, 0.03, 0.18);
        break;
      case "hit":
        this.tone("triangle", 1500, 950, 0.05, 0.28);
        this.noise(0.03, 0.14, "highpass", 2500, 3200);
        break;
      case "crit":
        this.tone("triangle", 1900, 2500, 0.06, 0.3);
        this.tone("sine", 2700, 3100, 0.09, 0.2, 0.025);
        break;
      case "kill":
        this.tone("sawtooth", 520, 110, 0.2, 0.3);
        this.noise(0.18, 0.28, "lowpass", 1800, 300);
        break;
      case "hurt":
        this.tone("sine", 130, 55, 0.22, 0.5);
        this.noise(0.16, 0.32, "lowpass", 700, 200);
        break;
      case "dash":
        this.noise(0.22, 0.32, "bandpass", 500, 2600, 1.2);
        break;
      case "reloadStart":
        this.tone("square", 880, 620, 0.04, 0.16);
        this.noise(0.05, 0.12, "highpass", 1800, 1200);
        break;
      case "reloadEnd":
        this.tone("square", 520, 700, 0.04, 0.18);
        this.tone("square", 1050, 1250, 0.05, 0.18, 0.07);
        this.noise(0.05, 0.16, "bandpass", 900, 500);
        break;
      case "empty":
        this.tone("square", 1500, 1300, 0.02, 0.14);
        break;
      case "enemyShoot":
        this.tone("sawtooth", 760, 240, 0.16, 0.16);
        this.noise(0.1, 0.1, "bandpass", 1500, 700);
        break;
      case "spawn":
        this.tone("sine", 200, 520, 0.3, 0.12);
        this.tone("sine", 300, 700, 0.3, 0.07, 0.05);
        break;
      case "waveStart":
        this.tone("triangle", 523, 523, 0.28, 0.18);
        this.tone("triangle", 659, 659, 0.28, 0.18, 0.09);
        this.tone("triangle", 784, 784, 0.4, 0.2, 0.18);
        break;
      case "waveClear":
        this.tone("triangle", 523, 523, 0.15, 0.18);
        this.tone("triangle", 659, 659, 0.15, 0.18, 0.08);
        this.tone("triangle", 784, 784, 0.15, 0.18, 0.16);
        this.tone("triangle", 1046, 1046, 0.34, 0.2, 0.24);
        break;
      case "victory":
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone("triangle", f, f, 0.3, 0.2, i * 0.1));
        this.tone("sine", 1568, 1568, 0.6, 0.16, 0.52);
        break;
      case "defeat":
        this.tone("sawtooth", 330, 110, 0.7, 0.22);
        this.tone("sawtooth", 247, 82, 0.9, 0.18, 0.15);
        break;
      case "ui":
        this.tone("triangle", 980, 1180, 0.05, 0.12);
        break;
      case "room":
        this.tone("sine", 392, 523, 0.3, 0.16);
        this.tone("sine", 523, 659, 0.35, 0.12, 0.08);
        this.noise(0.35, 0.1, "bandpass", 300, 1400, 0.8);
        break;
      case "roomClear":
        [659, 880, 1318].forEach((f, i) => this.tone("triangle", f, f, 0.22, 0.16, i * 0.07));
        break;
      case "select":
        [523, 659, 784].forEach((f) => this.tone("triangle", f, f, 0.32, 0.16));
        this.tone("sine", 1568, 1568, 0.4, 0.1, 0.08);
        break;
      case "pickup":
        [440, 660, 990].forEach((f, i) => this.tone("triangle", f, f * 1.02, 0.14, 0.16, i * 0.08));
        this.noise(0.08, 0.1, "highpass", 2200, 3000);
        break;
      case "switch":
        this.noise(0.06, 0.16, "bandpass", 1400, 600, 0.9);
        this.tone("square", 520, 360, 0.05, 0.14);
        break;
      case "explode":
        this.noise(0.45, 0.5, "lowpass", 1100, 90);
        this.tone("sine", 95, 38, 0.42, 0.45);
        this.tone("sawtooth", 160, 50, 0.2, 0.2);
        break;
      case "shield":
        this.tone("square", 1250, 820, 0.05, 0.1);
        this.noise(0.05, 0.12, "bandpass", 2600, 1800, 1.4);
        break;
      case "shieldBreak":
        this.noise(0.35, 0.32, "highpass", 3200, 700);
        this.tone("sawtooth", 900, 180, 0.3, 0.2);
        this.tone("triangle", 1500, 600, 0.18, 0.12, 0.03);
        break;
      case "bossIntro":
        this.tone("sawtooth", 62, 52, 1.3, 0.34);
        this.tone("square", 98, 80, 1.1, 0.14, 0.15);
        this.noise(0.9, 0.16, "lowpass", 500, 120);
        break;
      case "bossPhase":
        this.tone("sawtooth", 110, 220, 0.55, 0.24);
        this.tone("sawtooth", 165, 330, 0.55, 0.16, 0.06);
        this.noise(0.6, 0.24, "bandpass", 400, 2400, 0.8);
        break;
      case "buy":
        this.tone("triangle", 880, 1175, 0.1, 0.18);
        this.tone("triangle", 1318, 1568, 0.16, 0.16, 0.07);
        this.noise(0.05, 0.08, "highpass", 3000, 4000);
        break;
      case "deny":
        this.tone("square", 220, 160, 0.12, 0.14);
        this.tone("square", 180, 130, 0.14, 0.12, 0.1);
        break;
      case "floorClear":
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => this.tone("triangle", f, f, 0.32, 0.18, i * 0.09));
        this.tone("sine", 2093, 2093, 0.7, 0.1, 0.55);
        break;
      case "revive":
        this.tone("sine", 220, 660, 0.4, 0.26);
        this.tone("sine", 330, 990, 0.45, 0.2, 0.08);
        this.tone("triangle", 1320, 1760, 0.35, 0.18, 0.2);
        this.noise(0.5, 0.22, "bandpass", 400, 3000, 0.9);
        break;
    }
  }
}

export const audio = new AudioManager();
