/**
 * 全部音效都用 WebAudio 实时合成，不依赖任何外部音频文件。
 * 浏览器要求首次交互后才能出声，因此 startGame 时会先 unlock。
 */

type OscillatorType = "sine" | "triangle" | "sawtooth" | "square";

let context: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let chargeVoice: { oscillator: OscillatorNode; gain: GainNode } | null = null;

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!context) {
    const AudioConstructor = window.AudioContext;
    if (!AudioConstructor) return null;
    try {
      context = new AudioConstructor();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(context.destination);
    } catch {
      return null;
    }
  }
  return context;
}

export function unlockAudio() {
  const ctx = ensureContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().catch(() => undefined);
  }
}

export function setMuted(value: boolean) {
  muted = value;
  if (master && context) {
    const now = context.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(value ? 0 : 0.55, now, 0.04);
  }
  if (value) stopCharge();
}

interface ToneOptions {
  from: number;
  to?: number;
  duration: number;
  volume?: number;
  type?: OscillatorType;
  delay?: number;
}

function tone({
  from,
  to,
  duration,
  volume = 0.08,
  type = "sine",
  delay = 0,
}: ToneOptions) {
  const ctx = ensureContext();
  if (!ctx || !master) return;
  try {
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(Math.max(20, from), start);
    if (to && to !== from) {
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, to),
        start + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, volume),
      start + 0.012,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.04);
  } catch {
    // 音频不是游戏必需路径，失败时静默即可。
  }
}

export function playStart() {
  tone({ from: 523.25, duration: 0.16, volume: 0.06, type: "triangle" });
  tone({ from: 659.25, duration: 0.2, volume: 0.06, delay: 0.08, type: "triangle" });
  tone({ from: 783.99, duration: 0.32, volume: 0.055, delay: 0.16, type: "sine" });
}

export function playJump(power: number) {
  tone({
    from: 260 + power * 80,
    to: 560 + power * 120,
    duration: 0.18,
    volume: 0.07,
    type: "sine",
  });
  tone({
    from: 110,
    to: 80,
    duration: 0.12,
    volume: 0.045,
    type: "triangle",
  });
}

export function playLand(perfect: boolean) {
  tone({ from: 160, to: 62, duration: 0.2, volume: 0.12, type: "sine" });
  tone({ from: 92, to: 54, duration: 0.12, volume: 0.05, type: "triangle" });
  if (perfect) {
    tone({ from: 880, duration: 0.24, volume: 0.055, type: "sine", delay: 0.02 });
    tone({ from: 1318.5, duration: 0.42, volume: 0.05, type: "sine", delay: 0.1 });
  }
}

/** 掉落撞到平台侧面/顶面的闷响，比正常落地点更短、更硬。 */
export function playBump() {
  tone({ from: 128, to: 52, duration: 0.16, volume: 0.09, type: "sine" });
  tone({ from: 74, to: 42, duration: 0.12, volume: 0.045, type: "triangle" });
}

export function playFail() {
  tone({ from: 220, to: 70, duration: 0.5, volume: 0.075, type: "sawtooth" });
  tone({ from: 110, to: 42, duration: 0.6, volume: 0.06, type: "triangle", delay: 0.05 });
}

export function startCharge() {
  const ctx = ensureContext();
  if (!ctx || !master || muted) return;
  stopCharge();
  try {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = 150;
    gain.gain.value = 0.0001;
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start();
    gain.gain.exponentialRampToValueAtTime(0.026, ctx.currentTime + 0.08);
    chargeVoice = { oscillator, gain };
  } catch {
    chargeVoice = null;
  }
}

export function setChargeLevel(power: number) {
  if (!chargeVoice || !context) return;
  const p = Math.min(1, Math.max(0, power));
  chargeVoice.oscillator.frequency.setTargetAtTime(
    150 + p * 330,
    context.currentTime,
    0.03,
  );
  chargeVoice.gain.gain.setTargetAtTime(
    0.02 + p * 0.012,
    context.currentTime,
    0.05,
  );
}

export function stopCharge() {
  const voice = chargeVoice;
  chargeVoice = null;
  if (!voice || !context) return;
  try {
    const now = context.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0.0001, now, 0.03);
    voice.oscillator.stop(now + 0.12);
  } catch {
    // 已经停止过了。
  }
}
