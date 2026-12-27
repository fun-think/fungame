import { Vector3, type Camera } from "three";
import { asset } from "./assets/asset";
import { WEAPONS } from "./config/weapons";
import type { GamePhase, WeaponId } from "./types";

/**
 * 采样音效组：由本地 ComfyUI（LTX-2.5）生成枪声 / 命中 / 爆炸原始素材，
 * 再经离线脚本（.comfy-work/sfx3_design.py）裁切、包络整形、叠加瞬态与混响后导出为 MP3（public/audio）。
 * 运行时随机挑选变体并做微小的音高 / 力度浮动，避免连发机械重复；未加载完成时回退到合成音。
 */
type SampleGroup =
  | "weapon_rifle"
  | "weapon_pistol"
  | "weapon_shotgun"
  | "hit_metal"
  | "hit_headshot"
  | "impact_concrete"
  | "impact_metal"
  | "kill_robot"
  | "reload_mag_out"
  | "reload_mag_in"
  | "reload_bolt"
  | "pistol_mag_in"
  | "pistol_slide"
  | "shell_insert"
  | "pump_back"
  | "pump_fwd"
  | "shell_drop"
  | "dry_fire"
  | "weapon_switch";

const SAMPLE_FILES: Record<SampleGroup, string[]> = {
  weapon_rifle: ["audio/weapon_rifle_1.mp3", "audio/weapon_rifle_2.mp3", "audio/weapon_rifle_3.mp3"],
  weapon_pistol: ["audio/weapon_pistol_1.mp3", "audio/weapon_pistol_2.mp3", "audio/weapon_pistol_3.mp3"],
  weapon_shotgun: ["audio/weapon_shotgun_1.mp3", "audio/weapon_shotgun_2.mp3"],
  hit_metal: ["audio/hit_metal_1.mp3", "audio/hit_metal_2.mp3", "audio/hit_metal_3.mp3"],
  hit_headshot: ["audio/hit_headshot_1.mp3", "audio/hit_headshot_2.mp3"],
  impact_concrete: ["audio/impact_concrete_1.mp3", "audio/impact_concrete_2.mp3", "audio/impact_concrete_3.mp3"],
  impact_metal: ["audio/impact_metal_1.mp3", "audio/impact_metal_2.mp3", "audio/impact_metal_3.mp3"],
  kill_robot: ["audio/kill_robot_1.mp3", "audio/kill_robot_2.mp3"],
  reload_mag_out: ["audio/reload_mag_out.mp3"],
  reload_mag_in: ["audio/reload_mag_in.mp3"],
  reload_bolt: ["audio/reload_bolt.mp3"],
  pistol_mag_in: ["audio/pistol_mag_in.mp3"],
  pistol_slide: ["audio/pistol_slide.mp3"],
  shell_insert: ["audio/shell_insert.mp3"],
  pump_back: ["audio/pump_back.mp3"],
  pump_fwd: ["audio/pump_fwd.mp3"],
  shell_drop: ["audio/shell_drop_1.mp3", "audio/shell_drop_2.mp3"],
  dry_fire: ["audio/dry_fire_1.mp3"],
  weapon_switch: ["audio/weapon_switch_1.mp3"],
};

export type ImpactSurface = "concrete" | "metal";

type ToneOptions = {
  frequency: number;
  endFrequency?: number;
  duration: number;
  gain?: number;
  type?: OscillatorType;
  when?: number;
  spatial?: Vector3;
  /** 起音时间（秒），默认 0.008；枪爆类冲击音用更短的 1~4ms 起音 */
  attack?: number;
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
  /** 起音时间（秒），默认 0.005 */
  attack?: number;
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
  private samples: Partial<Record<SampleGroup, AudioBuffer[]>> = {};
  private sampleLoading: Promise<void> | null = null;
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
      // 采样音效在后台解码，不阻塞进入游戏；加载失败时继续使用合成音回退
      void this.loadSamples();
    } catch {
      this.initialized = false;
      this.ctx = null;
    }
  }

  private loadSamples(): Promise<void> {
    if (this.sampleLoading) return this.sampleLoading;
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    const tasks: Promise<void>[] = [];
    for (const [group, files] of Object.entries(SAMPLE_FILES) as [SampleGroup, string[]][]) {
      for (const file of files) {
        tasks.push(
          fetch(asset(file))
            .then((res) => {
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              return res.arrayBuffer();
            })
            .then((data) => ctx.decodeAudioData(data))
            .then((buffer) => {
              const list = this.samples[group] ?? [];
              list.push(buffer);
              this.samples[group] = list;
            })
            .catch((err) => {
              console.warn(`[fungame/fps] 音效 ${file} 加载失败，回退合成音`, err);
            }),
        );
      }
    }
    this.sampleLoading = Promise.all(tasks).then(() => undefined);
    return this.sampleLoading;
  }

  /** 播放一次采样：随机变体 + 音高/力度微差，可选 HRTF 空间化 */
  private playSample(
    group: SampleGroup,
    options: {
      volume?: number;
      pitchMin?: number;
      pitchMax?: number;
      spatial?: Vector3;
      lowpass?: number;
      when?: number;
    } = {},
  ): boolean {
    const ctx = this.ctx;
    if (!ctx) return false;
    const list = this.samples[group];
    if (!list || list.length === 0) return false;
    const output = this.makeOutput(options.spatial);
    if (!output) return false;
    const buffer = list[Math.floor(Math.random() * list.length)];
    if (!buffer) return false;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const pitchMin = options.pitchMin ?? 0.95;
    const pitchMax = options.pitchMax ?? 1.05;
    source.playbackRate.value = pitchMin + Math.random() * (pitchMax - pitchMin);
    const gain = ctx.createGain();
    gain.gain.value = (options.volume ?? 1) * (0.9 + Math.random() * 0.2);
    let tail: AudioNode = gain;
    if (options.lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = options.lowpass;
      filter.Q.value = 0.6;
      filter.connect(gain);
      tail = filter;
    }
    source.connect(tail);
    gain.connect(output);
    source.start(options.when ?? ctx.currentTime);
    source.onended = () => {
      source.disconnect();
      tail.disconnect();
      gain.disconnect();
      if (output !== this.sfx) output.disconnect();
    };
    return true;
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

  /** 分组是否已解码就绪（用于在换弹 / 切枪等多段音效前判断能否整组播放） */
  private hasGroup(group: SampleGroup): boolean {
    const list = this.samples[group];
    return !!list && list.length > 0;
  }

  /** 写实枪声：优先播放 ComfyUI 生成的枪声采样（内含物理建模的爆裂 / 低频冲击 / 机件声 / 仓库混响），未就绪时回退到分层合成 */
  playWeapon(id: WeaponId): void {
    if (!this.ctx) return;
    const volume = id === "shotgun" ? 1.0 : id === "pistol" ? 0.84 : 0.9;
    if (this.playSample(`weapon_${id}`, { volume, pitchMin: 0.955, pitchMax: 1.045 })) return;
    this.synthWeapon(id);
  }

  private synthWeapon(id: WeaponId): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const v = 0.93 + Math.random() * 0.14; // 每发音高/力度微差，连发不机械重复
    if (id === "rifle") {
      // 5.56 步枪：短促爆裂 + 紧实枪身 + 低频后坐 + 闭锁机件声 + 室内尾音
      this.noise({ duration: 0.05, gain: 0.36 * v, filter: "highpass", frequency: 1700 * v, q: 0.7, attack: 0.0015, when: now });
      this.noise({ duration: 0.12, gain: 0.27 * v, filter: "bandpass", frequency: 640 * v, endFrequency: 260, q: 0.7, attack: 0.003, when: now });
      this.tone({ frequency: 155 * v, endFrequency: 48, duration: 0.095, type: "triangle", gain: 0.28 * v, attack: 0.002, when: now });
      this.noise({ duration: 0.34, gain: 0.08, filter: "lowpass", frequency: 1100, endFrequency: 200, q: 0.5, attack: 0.02, when: now + 0.012 });
      this.noise({ duration: 0.022, gain: 0.065, filter: "bandpass", frequency: 3600 * v, q: 2.2, attack: 0.001, when: now + 0.03 });
    } else if (id === "pistol") {
      // 9mm 手枪：更脆更高的枪口爆音 + 套筒后坐金属动作声
      this.noise({ duration: 0.045, gain: 0.32 * v, filter: "highpass", frequency: 2200 * v, q: 0.7, attack: 0.0015, when: now });
      this.noise({ duration: 0.1, gain: 0.22 * v, filter: "bandpass", frequency: 980 * v, endFrequency: 380, q: 0.75, attack: 0.003, when: now });
      this.tone({ frequency: 210 * v, endFrequency: 62, duration: 0.085, type: "triangle", gain: 0.22 * v, attack: 0.002, when: now });
      this.noise({ duration: 0.26, gain: 0.055, filter: "lowpass", frequency: 1000, endFrequency: 220, q: 0.5, attack: 0.02, when: now + 0.01 });
      this.noise({ duration: 0.03, gain: 0.07, filter: "bandpass", frequency: 2900 * v, q: 1.8, attack: 0.001, when: now + 0.028 });
      this.tone({ frequency: 1250 * v, endFrequency: 900, duration: 0.03, type: "square", gain: 0.011, when: now + 0.03 });
    } else {
      // 12 号霰弹枪：宽频轰鸣 + 重低频 + 长室内回响 + 泵动护木后拉/前推两声
      this.noise({ duration: 0.06, gain: 0.3 * v, filter: "highpass", frequency: 1100 * v, q: 0.6, attack: 0.0015, when: now });
      this.noise({ duration: 0.26, gain: 0.44 * v, filter: "lowpass", frequency: 2000, endFrequency: 170, q: 0.7, attack: 0.004, when: now });
      this.tone({ frequency: 96 * v, endFrequency: 32, duration: 0.24, type: "triangle", gain: 0.4 * v, attack: 0.003, when: now });
      this.noise({ duration: 0.52, gain: 0.11, filter: "lowpass", frequency: 700, endFrequency: 150, q: 0.5, attack: 0.03, when: now + 0.02 });
      this.noise({ duration: 0.05, gain: 0.07, filter: "bandpass", frequency: 1500, endFrequency: 900, q: 2.4, attack: 0.004, when: now + 0.27 });
      this.noise({ duration: 0.055, gain: 0.08, filter: "bandpass", frequency: 1100, endFrequency: 1700, q: 2.4, attack: 0.004, when: now + 0.4 });
    }
  }

  /** 子弹击中场景表面：混凝土闷响 / 钢板金属叮响 + 跳弹；优先播放 ComfyUI 生成的采样 */
  playImpact(position?: Vector3, surface: ImpactSurface = "concrete"): void {
    if (!this.ctx) return;
    const metal = surface === "metal";
    if (
      this.playSample(metal ? "impact_metal" : "impact_concrete", {
        volume: metal ? 0.66 : 0.62,
        pitchMin: 0.92,
        pitchMax: 1.08,
        spatial: position,
      })
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const v = 0.88 + Math.random() * 0.24;
    this.noise({ duration: 0.032, gain: 0.085, filter: "bandpass", frequency: 2500 * v, q: 1.6, attack: 0.001, spatial: position, when: now });
    this.noise({ duration: 0.05, gain: 0.05, filter: "lowpass", frequency: 520, endFrequency: 220, attack: 0.002, spatial: position, when: now });
    this.tone({ frequency: 1750 * v, endFrequency: 1300 * v, duration: 0.08, type: "triangle", gain: 0.018, spatial: position, when: now + 0.004 });
    if (Math.random() < 0.55) {
      // 跳弹：高频啸叫快速滑落
      this.tone({ frequency: 3900 * v, endFrequency: 1400 * v, duration: 0.15, type: "sine", gain: 0.012, spatial: position, when: now + 0.025 });
      this.noise({ duration: 0.14, gain: 0.022, filter: "highpass", frequency: 3200 * v, endFrequency: 1500 * v, q: 1.2, attack: 0.004, spatial: position, when: now + 0.03 });
    }
  }

  /**
   * 换弹拟音：按换弹动画进度（0~1）在对应时间点排程退弹匣 / 插弹匣 / 拉栓 / 泵动采样，
   * 让声音与枪身下沉、弹匣动作、上膛动作严格同步；采样缺失时回退到合成音。
   */
  playReload(id: WeaponId, duration: number = WEAPONS[id].reloadDuration): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const at = (fraction: number) => now + duration * fraction;
    if (id === "shotgun") {
      if (this.hasGroup("shell_insert") && this.hasGroup("pump_back") && this.hasGroup("pump_fwd")) {
        // 逐发压入 3 发弹壳，最后泵动护木后拉 / 前推
        this.playSample("shell_insert", { volume: 0.68, pitchMin: 0.95, pitchMax: 1.04, when: at(0.1) });
        this.playSample("shell_insert", { volume: 0.66, pitchMin: 0.98, pitchMax: 1.07, when: at(0.27) });
        this.playSample("shell_insert", { volume: 0.7, pitchMin: 0.94, pitchMax: 1.03, when: at(0.44) });
        this.playSample("pump_back", { volume: 0.72, pitchMin: 0.96, pitchMax: 1.04, when: at(0.68) });
        this.playSample("pump_fwd", { volume: 0.76, pitchMin: 0.96, pitchMax: 1.04, when: at(0.82) });
        return;
      }
    } else if (id === "pistol") {
      if (this.hasGroup("reload_mag_out") && this.hasGroup("pistol_mag_in") && this.hasGroup("pistol_slide")) {
        this.playSample("reload_mag_out", { volume: 0.6, pitchMin: 0.97, pitchMax: 1.05, when: at(0.08) });
        this.playSample("pistol_mag_in", { volume: 0.72, pitchMin: 0.97, pitchMax: 1.05, when: at(0.52) });
        this.playSample("pistol_slide", { volume: 0.78, pitchMin: 0.96, pitchMax: 1.05, when: at(0.84) });
        return;
      }
    } else if (this.hasGroup("reload_mag_out") && this.hasGroup("reload_mag_in") && this.hasGroup("reload_bolt")) {
      this.playSample("reload_mag_out", { volume: 0.66, pitchMin: 0.96, pitchMax: 1.05, when: at(0.1) });
      this.playSample("reload_mag_in", { volume: 0.72, pitchMin: 0.96, pitchMax: 1.05, when: at(0.5) });
      this.playSample("reload_bolt", { volume: 0.8, pitchMin: 0.96, pitchMax: 1.05, when: at(0.84) });
      return;
    }
    // 合成回退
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
    if (this.playSample("weapon_switch", { volume: 0.58, pitchMin: 0.96, pitchMax: 1.05 })) return;
    this.tone({ frequency: 500, endFrequency: 320, duration: 0.04, type: "square", gain: 0.035 });
  }

  playDryFire(): void {
    if (!this.ctx) return;
    if (this.playSample("dry_fire", { volume: 0.62, pitchMin: 0.96, pitchMax: 1.05 })) return;
    this.tone({ frequency: 900, endFrequency: 500, duration: 0.03, type: "square", gain: 0.025 });
  }

  /** 弹壳落地：清脆的黄铜叮当声（空间化，轻量） */
  playShellDrop(position?: Vector3): void {
    if (!this.ctx) return;
    this.playSample("shell_drop", {
      volume: 0.3,
      pitchMin: 0.9,
      pitchMax: 1.12,
      spatial: position,
      lowpass: 7000,
    });
  }

  /** 命中反馈：打中机械敌人是金属撞击声，爆头是更清脆的钢壳叮声（ComfyUI 采样 + 瞬时合成回退） */
  playHit(headshot: boolean, kill = false): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    // 命中确认的瞬时"嗒"声：先于采样起音，保证任何情况下反馈都干脆利落
    this.noise({
      duration: 0.018,
      gain: headshot ? 0.075 : 0.052,
      filter: "bandpass",
      frequency: headshot ? 3400 : 2300,
      q: 2.2,
      attack: 0.0006,
      when: now,
    });
    if (headshot) {
      this.tone({ frequency: 2650, endFrequency: 2150, duration: 0.09, type: "triangle", gain: 0.034, when: now + 0.004 });
    }
    if (kill) {
      // 击杀确认：短促低频"咚" + 细微的高频提示音
      this.tone({ frequency: 185, endFrequency: 70, duration: 0.13, type: "triangle", gain: 0.085, when: now });
      this.tone({ frequency: 1320, endFrequency: 1560, duration: 0.075, type: "square", gain: 0.011, when: now + 0.01 });
    }
    if (
      this.playSample(headshot ? "hit_headshot" : "hit_metal", {
        volume: headshot ? 0.82 : 0.72,
        pitchMin: 0.94,
        pitchMax: 1.06,
      })
    ) {
      return;
    }
    const v = 0.9 + Math.random() * 0.2;
    if (headshot) {
      this.noise({ duration: 0.05, gain: 0.095, filter: "bandpass", frequency: 3200 * v, q: 2.0, attack: 0.001, when: now });
      this.tone({ frequency: 2650 * v, endFrequency: 2150 * v, duration: 0.11, type: "triangle", gain: 0.045, when: now });
      this.tone({ frequency: 4100 * v, endFrequency: 3600 * v, duration: 0.06, type: "sine", gain: 0.02, when: now + 0.004 });
    } else {
      this.noise({ duration: 0.045, gain: 0.08, filter: "bandpass", frequency: 1900 * v, q: 1.6, attack: 0.001, when: now });
      this.tone({ frequency: 520 * v, endFrequency: 300, duration: 0.05, type: "triangle", gain: 0.03, when: now });
      this.tone({ frequency: 2350 * v, endFrequency: 2000 * v, duration: 0.05, type: "sine", gain: 0.014, when: now + 0.006 });
    }
  }

  playKill(): void {
    if (!this.ctx) return;
    if (this.playSample("kill_robot", { volume: 0.62, pitchMin: 0.95, pitchMax: 1.08 })) return;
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
      // 远处精确射手开火：带距离衰减的步枪爆音 + 中频枪身 + 低频
      if (
        this.playSample("weapon_rifle", {
          volume: 0.6,
          pitchMin: 0.82,
          pitchMax: 0.9,
          spatial: position,
          lowpass: 4200,
        })
      ) {
        return;
      }
      this.noise({ duration: 0.05, gain: 0.07, filter: "highpass", frequency: 1600, q: 0.7, attack: 0.002, spatial: position });
      this.noise({ duration: 0.14, gain: 0.06, filter: "bandpass", frequency: 560, endFrequency: 220, q: 0.7, attack: 0.004, spatial: position });
      this.tone({ frequency: 130, endFrequency: 45, duration: 0.12, type: "triangle", gain: 0.05, attack: 0.003, spatial: position });
    } else {
      this.noise({ duration: 0.11, gain: 0.06, filter: "bandpass", frequency: kind === "runner" ? 1600 : 800, spatial: position });
    }
  }

  playEnemyDeath(position?: Vector3): void {
    if (!this.ctx) return;
    if (
      this.playSample("kill_robot", {
        volume: 0.5,
        pitchMin: 1.05,
        pitchMax: 1.18,
        spatial: position,
      })
    ) {
      return;
    }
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
    gain.gain.linearRampToValueAtTime(peak, when + (options.attack ?? 0.008));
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
    source.loop = true; // 随机起点后循环，保证不同发次/不同来源的噪声纹理不重复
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
    gain.gain.linearRampToValueAtTime(peak, when + (options.attack ?? 0.005));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + options.duration);
    source.connect(filter).connect(gain).connect(output);
    source.start(when, Math.random() * 0.6);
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
