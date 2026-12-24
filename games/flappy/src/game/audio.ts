/**
 * 纯 WebAudio 合成的音效，零外部资源。
 * AudioContext 延迟到第一次调用（必然是用户手势）时创建，符合浏览器自动播放策略。
 */

type Ctx = AudioContext;

let ctx: Ctx | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;

function audioCtor(): typeof AudioContext | undefined {
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext;
}

function ensure(): Ctx | null {
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  }
  const Ctor = audioCtor();
  if (!Ctor) return null;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);
  return ctx;
}

function noise(ac: Ctx): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const len = Math.floor(ac.sampleRate * 0.6);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return buf;
}

function gain(ac: Ctx, to: AudioNode, peak: number, attack: number, decay: number, at = 0): GainNode {
  const g = ac.createGain();
  const t0 = ac.currentTime + at;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  g.connect(to);
  return g;
}

function burst(ac: Ctx, out: AudioNode, opts: {
  at?: number;
  dur: number;
  peak: number;
  type: BiquadFilterType;
  f0: number;
  f1: number;
  q?: number;
}): void {
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  src.playbackRate.value = 1;
  const filter = ac.createBiquadFilter();
  filter.type = opts.type;
  filter.Q.value = opts.q ?? 0.9;
  const t0 = ac.currentTime + (opts.at ?? 0);
  filter.frequency.setValueAtTime(opts.f0, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.f1), t0 + opts.dur);
  const g = gain(ac, out, opts.peak, Math.min(0.02, opts.dur * 0.25), opts.dur, opts.at ?? 0);
  src.connect(filter).connect(g);
  src.start(t0);
  src.stop(t0 + opts.dur + 0.05);
}

function tone(ac: Ctx, out: AudioNode, opts: {
  at?: number;
  dur: number;
  peak: number;
  type: OscillatorType;
  f0: number;
  f1: number;
}): void {
  const osc = ac.createOscillator();
  osc.type = opts.type;
  const t0 = ac.currentTime + (opts.at ?? 0);
  osc.frequency.setValueAtTime(opts.f0, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, opts.f1), t0 + opts.dur);
  const g = gain(ac, out, opts.peak, Math.min(0.015, opts.dur * 0.2), opts.dur, opts.at ?? 0);
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + opts.dur + 0.05);
}

function play(fn: (ac: Ctx, out: AudioNode) => void): void {
  if (muted) return;
  const ac = ensure();
  if (!ac || !master) return;
  try {
    fn(ac, master);
  } catch {
    /* 音频失败绝不影响游戏 */
  }
}

export const sfx = {
  setMuted(value: boolean): void {
    muted = value;
    if (value && ctx && ctx.state === "running") void ctx.suspend();
    if (!value) ensure();
  },
  isMuted(): boolean {
    return muted;
  },
  /** 拍翅：短促的下扫气流声 + 一点点「噗」的胸腔音 */
  flap(): void {
    play((ac, out) => {
      burst(ac, out, { dur: 0.14, peak: 0.16, type: "bandpass", f0: 1300, f1: 320, q: 1.1 });
      tone(ac, out, { dur: 0.1, peak: 0.07, type: "triangle", f0: 420, f1: 200 });
    });
  },
  /** 过关计分：两个上行音 */
  score(): void {
    play((ac, out) => {
      tone(ac, out, { dur: 0.09, peak: 0.12, type: "sine", f0: 990, f1: 990 });
      tone(ac, out, { at: 0.08, dur: 0.12, peak: 0.12, type: "sine", f0: 1320, f1: 1320 });
    });
  },
  /** 撞击：闷响 + 低频撞击 */
  hit(): void {
    play((ac, out) => {
      burst(ac, out, { dur: 0.16, peak: 0.3, type: "lowpass", f0: 1600, f1: 180 });
      tone(ac, out, { dur: 0.22, peak: 0.24, type: "square", f0: 170, f1: 52 });
    });
  },
  /** 死亡下坠音 */
  die(): void {
    play((ac, out) => {
      tone(ac, out, { at: 0.14, dur: 0.55, peak: 0.13, type: "sawtooth", f0: 620, f1: 80 });
    });
  },
  /** 开局 */
  start(): void {
    play((ac, out) => {
      tone(ac, out, { dur: 0.1, peak: 0.1, type: "triangle", f0: 660, f1: 990 });
    });
  },
  /** 打破最高分 */
  best(): void {
    play((ac, out) => {
      [880, 1174, 1568].forEach((f, i) =>
        tone(ac, out, { at: i * 0.09, dur: 0.18, peak: 0.11, type: "sine", f0: f, f1: f }),
      );
    });
  },
  /** 解锁：预热音频上下文（在第一次用户手势里调用） */
  unlock(): void {
    ensure();
  },
};
