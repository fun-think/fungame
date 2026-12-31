/**
 * WebAudio 实时合成引擎（零音频资源）：
 * - SynthAudioManager：管理 AudioContext / 主增益 / 静音 / 场景 BGM 增益 / 步进音序器；
 * - 基础音色函数：鼓组、贝斯、拨弦、木琴、八音盒、电钢、长笛、钢鼓、芯片主音、Pad、和弦 stab 等；
 * - 全部 BGM 与音效均在浏览器里实时合成，不加载任何 mp3。
 */

export type AudioScene = "menu" | "playing" | "paused" | "over";

export interface SynthNodes {
  ctx: AudioContext;
  master: GainNode;
  sfx: GainNode;
  bgm: GainNode;
}

export type StepSchedule = (
  ctx: AudioContext,
  out: AudioNode,
  step: number,
  time: number,
  stepDur: number,
) => void;

export interface MusicDef {
  bpm: number;
  /** 默认 16 小节（4/4） */
  bars?: number;
  /** 默认每拍 4 步（16 分音符） */
  stepsPerBeat?: number;
  schedule: StepSchedule;
}

export interface SynthManagerOptions {
  music?: MusicDef;
  /** 取消静音时主增益（默认 0.9） */
  masterGain?: number;
  /** BGM 各场景增益（作于背景总线） */
  bgmGain?: Partial<Record<AudioScene, number>>;
  /** 合成器输出到 BGM 总线的固定缩放，默认 0.32 */
  musicLevel?: number;
  scene?: AudioScene;
}

const DEFAULT_BGM_GAIN: Record<AudioScene, number> = { menu: 0.26, playing: 0.22, paused: 0.08, over: 0.15 };

export class SynthAudioManager {
  private ctx: AudioContext | null = null;
  private masterGainNode: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private musicOut: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private scene: AudioScene;
  private masterGain: number;
  private bgmGains: Record<AudioScene, number>;
  private musicLevel: number;
  private music: MusicDef | null;
  private bgmWanted = false;
  private timer: number | null = null;
  private step = 0;
  private nextTime = 0;
  private stepDur = 0.125;
  private loopSteps = 256;

  constructor(options: SynthManagerOptions = {}) {
    this.music = options.music ?? null;
    this.masterGain = options.masterGain ?? 0.9;
    this.bgmGains = { ...DEFAULT_BGM_GAIN, ...(options.bgmGain ?? {}) };
    this.musicLevel = options.musicLevel ?? 0.32;
    this.scene = options.scene ?? "menu";
  }

  /** 解锁 / 创建音频上下文（应在用户手势里调用）；返回各总线节点 */
  unlock(): SynthNodes | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const w = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
      const c = this.ctx;
      this.masterGainNode = c.createGain();
      this.masterGainNode.gain.value = this.muted ? 0 : this.masterGain;
      this.masterGainNode.connect(c.destination);
      this.sfxBus = c.createGain();
      this.sfxBus.gain.value = 1;
      this.sfxBus.connect(this.masterGainNode);
      this.bgmBus = c.createGain();
      this.bgmBus.gain.value = this.bgmGains[this.scene];
      this.bgmBus.connect(this.masterGainNode);
      this.musicOut = c.createGain();
      this.musicOut.gain.value = this.musicLevel;
      this.musicOut.connect(this.bgmBus);
      this.unlocked = true;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume().catch(() => {});
    if (this.bgmWanted) this.startScheduler();
    return this.nodes();
  }

  /** 供音效按需解锁（首次触发时创建上下文） */
  ensure(): SynthNodes | null {
    return this.unlock();
  }

  nodes(): SynthNodes | null {
    if (!this.ctx || !this.masterGainNode || !this.sfxBus || !this.bgmBus) return null;
    return { ctx: this.ctx, master: this.masterGainNode, sfx: this.sfxBus, bgm: this.bgmBus };
  }

  startBgm(): void {
    this.bgmWanted = true;
    if (this.ctx) this.startScheduler();
  }

  private startScheduler(): void {
    if (!this.music || !this.ctx || this.timer !== null) return;
    const spb = this.music.stepsPerBeat ?? 4;
    const bars = this.music.bars ?? 16;
    this.stepDur = 60 / this.music.bpm / spb;
    this.loopSteps = bars * 4 * spb;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
    this.tick();
    this.timer = window.setInterval(() => this.tick(), 50);
  }

  private tick = (): void => {
    const c = this.ctx;
    const out = this.musicOut;
    const music = this.music;
    if (!c || !out || !music) return;
    if (c.state !== "running") return;
    const now = c.currentTime;
    // 切后台 / 长时间卡顿后重新对齐，避免一次性补发大量过期音符
    if (this.nextTime < now - 0.12) this.nextTime = now + 0.05;
    while (this.nextTime < now + 0.28) {
      music.schedule(c, out, this.step, this.nextTime, this.stepDur);
      this.step = (this.step + 1) % this.loopSteps;
      this.nextTime += this.stepDur;
    }
  };

  private applySceneGain(immediate = false): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus) return;
    const target = this.bgmGains[this.scene];
    const now = c.currentTime;
    bus.gain.cancelScheduledValues(now);
    if (immediate) bus.gain.setValueAtTime(target, now);
    else bus.gain.setTargetAtTime(target, now, 0.3);
  }

  setScene(scene: AudioScene): void {
    this.scene = scene;
    this.applySceneGain();
  }

  getScene(): AudioScene {
    return this.scene;
  }

  setMuted(muted: boolean): void {
    this.muted = Boolean(muted);
    const c = this.ctx;
    const m = this.masterGainNode;
    if (!c || !m) return;
    const now = c.currentTime;
    m.gain.cancelScheduledValues(now);
    m.gain.setTargetAtTime(this.muted ? 0 : this.masterGain, now, 0.05);
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** 短暂压低 BGM（消行 / 结束等）后恢复 */
  duck(seconds = 0.8, level = 0.08): void {
    const c = this.ctx;
    const bus = this.bgmBus;
    if (!c || !bus) return;
    const now = c.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(level, now, 0.05);
    bus.gain.setTargetAtTime(this.bgmGains[this.scene], now + seconds, 0.5);
  }

  audioInfo(): { unlocked: boolean; muted: boolean; bgm: boolean; scene: AudioScene } {
    return { unlocked: this.unlocked, muted: this.muted, bgm: this.timer !== null, scene: this.scene };
  }
}

/* -------------------------------------------------------------------------- */
/* 基础音色                                                                    */
/* -------------------------------------------------------------------------- */

const NOTE_RE = /^([A-G])([#b]?)(-?\d+)$/;
const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const freqCache = new Map<string, number>();

/** 音名（如 "A4" / "C#5" / "Bb3"）转频率 */
export function noteFreq(name: string): number {
  const cached = freqCache.get(name);
  if (cached !== undefined) return cached;
  const m = NOTE_RE.exec(name);
  if (!m) throw new Error(`bad note: ${name}`);
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  const midi = 12 * (Number(m[3]) + 1) + SEMI[m[1]] + acc;
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  freqCache.set(name, f);
  return f;
}

function panNode(ctx: AudioContext, out: AudioNode, pan: number): AudioNode {
  if (!pan) return out;
  const p = ctx.createStereoPanner();
  p.pan.value = Math.max(-1, Math.min(1, pan));
  p.connect(out);
  return p;
}

export interface ToneOpts {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  attack?: number;
  release?: number;
  /** true：指数衰减（拨弦 / 敲击）；false：保持到 dur 末尾再释放 */
  decay?: boolean;
  pan?: number;
  detune?: number;
  vibrato?: number;
  vibratoRate?: number;
  cutoff?: number;
  cutoffEnd?: number;
}

/** 单个振荡器音色（带包络、可选低通与颤音） */
export function synthTone(ctx: AudioContext, out: AudioNode, time: number, o: ToneOpts): void {
  const {
    freq,
    to = freq,
    dur,
    type = "sine",
    vol = 0.2,
    attack = 0.005,
    release = 0.03,
    decay = false,
    pan = 0,
    detune = 0,
    vibrato = 0,
    vibratoRate = 5.2,
    cutoff,
    cutoffEnd,
  } = o;
  const t0 = time;
  const end = Math.max(attack + 0.03, dur);
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), t0);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + end);
  if (detune) osc.detune.value = detune;

  const g = ctx.createGain();
  const peak = Math.max(0.0002, vol);
  const att = Math.max(0.002, attack);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + att);
  if (decay) {
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + end);
  } else {
    const rel = Math.max(0.008, Math.min(release, end - att - 0.01));
    g.gain.setValueAtTime(peak, t0 + end - rel);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + end);
  }

  let tail: AudioNode = g;
  if (cutoff) {
    const flt = ctx.createBiquadFilter();
    flt.type = "lowpass";
    flt.Q.value = 0.7;
    flt.frequency.setValueAtTime(Math.max(40, cutoff), t0);
    if (cutoffEnd && cutoffEnd !== cutoff) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, cutoffEnd), t0 + end);
    }
    g.connect(flt);
    tail = flt;
  }
  osc.connect(g);
  tail.connect(panNode(ctx, out, pan));

  if (vibrato) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = vibratoRate;
    const depth = ctx.createGain();
    depth.gain.value = freq * vibrato;
    lfo.connect(depth);
    depth.connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + end + 0.06);
  }
  osc.start(t0);
  osc.stop(t0 + end + 0.06);
}

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuffer(ctx: AudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    const len = Math.floor(ctx.sampleRate);
    buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buf);
  }
  return buf;
}

export interface NoiseOpts {
  dur: number;
  vol?: number;
  type?: BiquadFilterType;
  f0?: number;
  f1?: number;
  q?: number;
  attack?: number;
  release?: number;
  decay?: boolean;
  pan?: number;
  rate?: number;
}

/** 滤波噪声（鼓 / 打击 / 气流 / 爆炸等） */
export function synthNoise(ctx: AudioContext, out: AudioNode, time: number, o: NoiseOpts): void {
  const {
    dur,
    vol = 0.2,
    type = "bandpass",
    f0 = 1800,
    f1 = f0,
    q = 0.9,
    attack = 0.004,
    release = 0.02,
    decay = true,
    pan = 0,
    rate = 1,
  } = o;
  const t0 = time;
  const end = Math.max(attack + 0.02, dur);
  const src = ctx.createBufferSource();
  const buf = noiseBuffer(ctx);
  src.buffer = buf;
  src.loop = true;
  src.playbackRate.value = rate;
  const flt = ctx.createBiquadFilter();
  flt.type = type;
  flt.Q.value = q;
  flt.frequency.setValueAtTime(Math.max(40, f0), t0);
  if (f1 !== f0) flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + end);
  const g = ctx.createGain();
  const peak = Math.max(0.0002, vol);
  const att = Math.max(0.002, attack);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + att);
  if (decay) {
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + end);
  } else {
    const rel = Math.max(0.008, Math.min(release, end - att - 0.01));
    g.gain.setValueAtTime(peak, t0 + end - rel);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + end);
  }
  src.connect(flt);
  flt.connect(g);
  g.connect(panNode(ctx, out, pan));
  src.start(t0, Math.random() * 0.8);
  src.stop(t0 + end + 0.04);
}

/* ------------------------------- 鼓组 ------------------------------------- */

export function kick(ctx: AudioContext, out: AudioNode, time: number, o: { vol?: number; pan?: number; f0?: number; f1?: number; dur?: number } = {}): void {
  const { vol = 0.8, pan = 0, f0 = 150, f1 = 45, dur = 0.32 } = o;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(f0, time);
  osc.frequency.exponentialRampToValueAtTime(f1, time + Math.min(0.11, dur * 0.5));
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), time + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(g);
  g.connect(panNode(ctx, out, pan));
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

export function snare(ctx: AudioContext, out: AudioNode, time: number, o: { vol?: number; pan?: number; dur?: number; tone?: number } = {}): void {
  const { vol = 0.5, pan = 0, dur = 0.2, tone = 185 } = o;
  synthNoise(ctx, out, time, { dur, vol, type: "bandpass", f0: 1700, q: 0.7, pan });
  synthTone(ctx, out, time, { freq: tone, to: tone * 0.9, dur: dur * 0.45, type: "triangle", vol: vol * 0.55, attack: 0.003, decay: true, pan });
}

export function clap(ctx: AudioContext, out: AudioNode, time: number, o: { vol?: number; pan?: number; dur?: number } = {}): void {
  const { vol = 0.45, pan = 0, dur = 0.2 } = o;
  synthNoise(ctx, out, time, { dur: 0.045, vol, type: "bandpass", f0: 1400, q: 0.8, attack: 0.002, pan });
  synthNoise(ctx, out, time + 0.012, { dur: 0.05, vol: vol * 0.9, type: "bandpass", f0: 1450, q: 0.8, attack: 0.002, pan });
  synthNoise(ctx, out, time + 0.024, { dur, vol: vol * 0.75, type: "bandpass", f0: 1350, q: 0.7, attack: 0.004, pan });
}

export function hat(ctx: AudioContext, out: AudioNode, time: number, o: { vol?: number; pan?: number; open?: boolean } = {}): void {
  const { vol = 0.2, pan = 0, open = false } = o;
  synthNoise(ctx, out, time, { dur: open ? 0.18 : 0.05, vol, type: "highpass", f0: 7000, q: 0.7, attack: 0.002, pan });
}

export function shaker(ctx: AudioContext, out: AudioNode, time: number, o: { vol?: number; pan?: number } = {}): void {
  const { vol = 0.15, pan = 0 } = o;
  synthNoise(ctx, out, time, { dur: 0.07, vol, type: "bandpass", f0: 5200, q: 0.8, attack: 0.012, decay: true, pan });
}

export function rim(ctx: AudioContext, out: AudioNode, time: number, o: { vol?: number; pan?: number } = {}): void {
  const { vol = 0.25, pan = 0 } = o;
  synthTone(ctx, out, time, { freq: 820, dur: 0.035, type: "triangle", vol, attack: 0.002, decay: true, pan });
  synthTone(ctx, out, time, { freq: 1320, dur: 0.025, type: "sine", vol: vol * 0.45, attack: 0.002, decay: true, pan });
}

export function woodblock(ctx: AudioContext, out: AudioNode, time: number, o: { freq?: number; vol?: number; pan?: number; dur?: number } = {}): void {
  const { freq = 1050, vol = 0.22, pan = 0, dur = 0.065 } = o;
  synthTone(ctx, out, time, { freq, dur, type: "sine", vol, attack: 0.002, decay: true, pan });
  synthTone(ctx, out, time, { freq: freq * 2.4, dur: dur * 0.5, type: "sine", vol: vol * 0.35, attack: 0.002, decay: true, pan });
}

export function tom(ctx: AudioContext, out: AudioNode, time: number, o: { freq?: number; vol?: number; pan?: number; dur?: number } = {}): void {
  const { freq = 110, vol = 0.5, pan = 0, dur = 0.24 } = o;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, time);
  osc.frequency.exponentialRampToValueAtTime(freq * 0.65, time + dur * 0.5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), time + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(g);
  g.connect(panNode(ctx, out, pan));
  osc.start(time);
  osc.stop(time + dur + 0.03);
}

/* ------------------------------ 旋律音色 ----------------------------------- */

export type BassKind = "sine" | "tri" | "synth" | "funk";

export function bassNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; kind?: BassKind; vol?: number; pan?: number },
): void {
  const { freq, dur, kind = "synth", vol = 0.35, pan = 0 } = o;
  const d = Math.max(0.08, dur);
  if (kind === "sine") {
    synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol, attack: 0.008, release: 0.07, pan });
  } else if (kind === "tri") {
    synthTone(ctx, out, time, { freq, dur: d, type: "triangle", vol, attack: 0.006, release: 0.07, pan });
  } else if (kind === "funk") {
    synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol: vol * 0.58, attack: 0.004, release: 0.06, pan });
    synthTone(ctx, out, time, { freq, dur: d, type: "square", vol: vol * 0.42, attack: 0.004, release: 0.06, cutoff: 820, pan });
  } else {
    synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol: vol * 0.62, attack: 0.008, release: 0.06, pan });
    synthTone(ctx, out, time, { freq, dur: d, type: "sawtooth", vol: vol * 0.38, attack: 0.008, release: 0.06, cutoff: 760, pan });
  }
}

/** 拨弦 / 尤克里里 / 琶音：滤波锯齿 + 三角波双振荡器 */
export function pluckNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number; bright?: number },
): void {
  const { freq, dur, vol = 0.15, pan = 0, bright = 0.65 } = o;
  const d = Math.max(0.1, dur);
  synthTone(ctx, out, time, {
    freq,
    dur: d,
    type: "sawtooth",
    vol: vol * 0.72,
    attack: 0.004,
    decay: true,
    cutoff: 450 + bright * 3200,
    cutoffEnd: 700,
    pan,
  });
  synthTone(ctx, out, time, { freq, dur: d * 0.8, type: "triangle", vol: vol * 0.42, attack: 0.004, decay: true, pan });
}

/** 马林巴 / 木琴 */
export function marimbaNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number; bright?: number },
): void {
  const { freq, dur, vol = 0.2, pan = 0, bright = 1 } = o;
  const d = Math.max(0.12, dur);
  synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol, attack: 0.003, decay: true, pan });
  if (freq * 4 < 10000) {
    synthTone(ctx, out, time, { freq: freq * 4, dur: d * 0.42, type: "sine", vol: vol * 0.3 * bright, attack: 0.002, decay: true, pan });
  }
}

/** 钢鼓（热带主音） */
export function steelNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number },
): void {
  const { freq, dur, vol = 0.2, pan = 0 } = o;
  const d = Math.max(0.14, dur);
  synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol, attack: 0.003, decay: true, pan });
  if (freq * 2 < 10000) synthTone(ctx, out, time, { freq: freq * 2, dur: d * 0.55, type: "sine", vol: vol * 0.4, attack: 0.003, decay: true, pan });
  if (freq * 3 < 10000) synthTone(ctx, out, time, { freq: freq * 3.01, dur: d * 0.32, type: "sine", vol: vol * 0.18, attack: 0.003, decay: true, pan });
}

/** 八音盒 */
export function musicboxNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number },
): void {
  const { freq, dur, vol = 0.2, pan = 0 } = o;
  const d = Math.max(0.16, dur);
  synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol, attack: 0.003, decay: true, pan });
  if (freq * 2 < 10000) synthTone(ctx, out, time, { freq: freq * 2, dur: d * 0.4, type: "sine", vol: vol * 0.3, attack: 0.002, decay: true, pan });
  if (freq * 3 < 10000) synthTone(ctx, out, time, { freq: freq * 3, dur: d * 0.22, type: "sine", vol: vol * 0.12, attack: 0.002, decay: true, pan });
}

/** 电钢琴（Rhodes 风） */
export function epianoNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number },
): void {
  const { freq, dur, vol = 0.15, pan = 0 } = o;
  const d = Math.max(0.15, dur);
  synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol, attack: 0.008, release: 0.28, pan });
  if (freq * 2 < 10000) {
    synthTone(ctx, out, time, { freq: freq * 2, dur: Math.min(d, 0.5), type: "sine", vol: vol * 0.26, attack: 0.008, decay: true, pan });
  }
}

/** 钟琴 / 铃音 */
export function bellNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number },
): void {
  const { freq, dur, vol = 0.18, pan = 0 } = o;
  const d = Math.max(0.2, dur);
  synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol, attack: 0.003, decay: true, pan });
  if (freq * 2.76 < 11000) synthTone(ctx, out, time, { freq: freq * 2.76, dur: d * 0.5, type: "sine", vol: vol * 0.4, attack: 0.002, decay: true, pan });
  if (freq * 5.4 < 11000) synthTone(ctx, out, time, { freq: freq * 5.4, dur: d * 0.26, type: "sine", vol: vol * 0.15, attack: 0.002, decay: true, pan });
}

/** 长笛 / 口哨 */
export function fluteNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number; vibrato?: number },
): void {
  const { freq, dur, vol = 0.2, pan = 0, vibrato = 0.005 } = o;
  const d = Math.max(0.14, dur);
  synthTone(ctx, out, time, { freq, dur: d, type: "sine", vol, attack: 0.045, release: 0.11, vibrato, vibratoRate: 5.1, pan });
  synthTone(ctx, out, time, { freq, dur: d, type: "triangle", vol: vol * 0.22, attack: 0.05, release: 0.11, pan });
}

/** 芯片主音（脉冲 / 方波经低通柔化） */
export function chipLeadNote(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freq: number; dur: number; vol?: number; pan?: number; bright?: number; vibrato?: number; type?: OscillatorType },
): void {
  const { freq, dur, vol = 0.2, pan = 0, bright = 5200, vibrato = 0.004, type = "square" } = o;
  const d = Math.max(0.1, dur);
  synthTone(ctx, out, time, {
    freq,
    dur: d,
    type,
    vol,
    attack: 0.005,
    release: 0.045,
    vibrato,
    vibratoRate: 5.4,
    cutoff: bright,
    pan,
  });
  synthTone(ctx, out, time, { freq: freq * 0.5, dur: d, type: "triangle", vol: vol * 0.22, attack: 0.006, release: 0.045, pan });
}

/** 柔和铺底和弦（每个音符双锯齿失谐，慢起音） */
export function padChord(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freqs: number[]; dur: number; vol?: number; cutoff?: number; attack?: number; release?: number; pan?: number },
): void {
  const { freqs, dur, vol = 0.12, cutoff = 950, attack = 0.2, release = 0.3, pan = 0 } = o;
  const t0 = time;
  const end = Math.max(attack + 0.15, dur);
  const g = ctx.createGain();
  const peak = Math.max(0.0002, vol);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + Math.max(0.02, attack));
  const rel = Math.max(0.06, Math.min(release, end - attack - 0.02));
  g.gain.setValueAtTime(peak, t0 + end - rel);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + end);
  const flt = ctx.createBiquadFilter();
  flt.type = "lowpass";
  flt.frequency.value = Math.max(120, cutoff);
  flt.Q.value = 0.5;
  flt.connect(g);
  g.connect(panNode(ctx, out, pan));
  const voice = ctx.createGain();
  voice.gain.value = 0.55 / Math.sqrt(Math.max(1, freqs.length * 2));
  voice.connect(flt);
  for (const f of freqs) {
    for (const det of [-7, 7]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      osc.detune.value = det;
      osc.connect(voice);
      osc.start(t0);
      osc.stop(t0 + end + 0.06);
    }
  }
}

/** 和弦 stab（短促切分） */
export function stabChord(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { freqs: number[]; dur: number; vol?: number; cutoff?: number; pan?: number },
): void {
  const { freqs, dur, vol = 0.14, cutoff = 2200, pan = 0 } = o;
  const t0 = time;
  const end = Math.max(0.08, dur);
  const g = ctx.createGain();
  const peak = Math.max(0.0002, vol);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + end);
  const flt = ctx.createBiquadFilter();
  flt.type = "lowpass";
  flt.frequency.value = Math.max(120, cutoff);
  flt.Q.value = 0.6;
  flt.connect(g);
  g.connect(panNode(ctx, out, pan));
  const voice = ctx.createGain();
  voice.gain.value = 0.7 / Math.sqrt(Math.max(1, freqs.length * 2));
  voice.connect(flt);
  for (const f of freqs) {
    for (const det of [-5, 5]) {
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      osc.detune.value = det;
      osc.connect(voice);
      osc.start(t0);
      osc.stop(t0 + end + 0.04);
    }
  }
}

/** 鸟鸣 / 短促滑音 */
export function chirp(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { f0: number; f1: number; dur: number; vol?: number; pan?: number },
): void {
  const { f0, f1, dur, vol = 0.1, pan = 0 } = o;
  synthTone(ctx, out, time, { freq: f0, to: f1, dur, type: "sine", vol, attack: Math.min(0.02, dur * 0.3), release: dur * 0.5, pan });
}

/** 噪声扫频（whoosh / 爆炸 / 消行闪烁等） */
export function noiseSweep(
  ctx: AudioContext,
  out: AudioNode,
  time: number,
  o: { dur: number; f0: number; f1: number; vol?: number; q?: number; type?: BiquadFilterType; pan?: number; attack?: number },
): void {
  const { dur, f0, f1, vol = 0.2, q = 1.1, type = "bandpass", pan = 0, attack = dur * 0.4 } = o;
  synthNoise(ctx, out, time, { dur, vol, type, f0, f1, q, attack, release: dur * 0.35, decay: false, pan });
}
