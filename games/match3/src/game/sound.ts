/** 纯 Web Audio 合成的音效（无需任何音频资源文件）。 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    if (!ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio(): void {
  if (muted) return;
  ensureContext();
}

export function setAudioMuted(value: boolean): void {
  muted = value;
  if (master) master.gain.value = value ? 0 : 0.6;
}

export function isAudioMuted(): boolean {
  return muted;
}

interface ToneOptions {
  freq: number;
  to?: number;
  dur?: number;
  type?: OscillatorType;
  vol?: number;
  delay?: number;
}

function tone({ freq, to, dur = 0.12, type = "sine", vol = 0.16, delay = 0 }: ToneOptions): void {
  if (muted) return;
  const ac = ensureContext();
  if (!ac || !master) return;
  try {
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  } catch {
    // 音频失败不影响游戏
  }
}

/** 拾取进收纳盒：短促的泡泡音，槽位越靠后音调略高 */
export function playPick(trayLength: number): void {
  const base = 480 + Math.min(trayLength, 6) * 32;
  tone({ freq: base, to: base * 1.5, dur: 0.09, type: "sine", vol: 0.14 });
  tone({ freq: base * 2, to: base * 2.4, dur: 0.05, type: "triangle", vol: 0.05, delay: 0.01 });
}

/** 三消归位：上行琶音，连击越高整体升调 */
export function playClear(combo: number): void {
  const shift = Math.pow(2, Math.min(combo - 1, 4) * 2 / 12);
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    tone({ freq: freq * shift, dur: 0.22, type: "triangle", vol: 0.17, delay: i * 0.055 });
    tone({ freq: freq * shift * 2, dur: 0.12, type: "sine", vol: 0.05, delay: i * 0.055 });
  });
}

/** 点到被压住的物品：低沉的「不行」提示 */
export function playDenied(): void {
  tone({ freq: 190, to: 130, dur: 0.12, type: "triangle", vol: 0.16 });
  tone({ freq: 150, to: 105, dur: 0.14, type: "triangle", vol: 0.12, delay: 0.1 });
}

/** 按钮 / 界面点击 */
export function playClick(): void {
  tone({ freq: 720, to: 880, dur: 0.05, type: "sine", vol: 0.07 });
}

/** 通过一间房 */
export function playRoomClear(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((freq, i) => {
    tone({ freq, dur: 0.3, type: "triangle", vol: 0.16, delay: i * 0.09 });
    tone({ freq: freq / 2, dur: 0.32, type: "sine", vol: 0.08, delay: i * 0.09 });
  });
}

/** 全部整理完成 */
export function playWin(): void {
  const sequence: Array<[number, number]> = [
    [523.25, 0],
    [659.25, 0.11],
    [783.99, 0.22],
    [1046.5, 0.33],
    [1318.5, 0.44],
    [1046.5, 0.6],
    [1318.5, 0.71],
    [1567.98, 0.82],
  ];
  for (const [freq, delay] of sequence) {
    tone({ freq, dur: 0.42, type: "triangle", vol: 0.17, delay });
    tone({ freq: freq / 2, dur: 0.42, type: "sine", vol: 0.09, delay });
  }
}

/** 收纳盒放满，挑战失败 */
export function playLose(): void {
  const notes = [392, 329.63, 261.63, 196];
  notes.forEach((freq, i) => {
    tone({ freq, to: freq * 0.94, dur: 0.28, type: "triangle", vol: 0.15, delay: i * 0.13 });
  });
}
