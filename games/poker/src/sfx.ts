/** WebAudio 合成的牌桌音效，不依赖外部音频资源。 */
let ctx: AudioContext | null = null;
let muted = false;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function ready(): AudioContext | null {
  if (muted) return null;
  const ac = getContext();
  return ac && ac.state === "running" ? ac : null;
}

/** 浏览器要求首次交互后才能出声 */
export function unlockAudio(): void {
  getContext();
}

export function setMuted(value: boolean): void {
  muted = value;
}

export function isMuted(): boolean {
  return muted;
}

interface ToneOptions {
  freq: number;
  to?: number;
  duration: number;
  type?: OscillatorType;
  volume?: number;
  delay?: number;
}

function tone(ac: AudioContext, { freq, to, duration, type = "triangle", volume = 0.2, delay = 0 }: ToneOptions): void {
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to !== undefined) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + Math.min(0.015, duration / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

interface NoiseOptions {
  duration: number;
  frequency: number;
  q?: number;
  volume?: number;
  delay?: number;
}

function noise(ac: AudioContext, { duration, frequency, q = 1, volume = 0.2, delay = 0 }: NoiseOptions): void {
  const start = ac.currentTime + delay;
  const length = Math.max(1, Math.floor(ac.sampleRate * duration));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(frequency, start);
  filter.Q.setValueAtTime(q, start);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  source.connect(filter).connect(gain).connect(ac.destination);
  source.start(start);
  source.stop(start + duration + 0.02);
}

export function playSelect(): void {
  const ac = ready();
  if (!ac) return;
  tone(ac, { freq: 880, to: 660, duration: 0.05, volume: 0.06 });
}

export function playBid(): void {
  const ac = ready();
  if (!ac) return;
  tone(ac, { freq: 520, duration: 0.08, volume: 0.1, type: "sine" });
  tone(ac, { freq: 780, duration: 0.1, volume: 0.1, type: "sine", delay: 0.07 });
}

export function playDeal(): void {
  const ac = ready();
  if (!ac) return;
  for (let i = 0; i < 6; i += 1) {
    noise(ac, { frequency: 1800 + i * 220, q: 1.4, duration: 0.05, volume: 0.08, delay: i * 0.045 });
  }
}

export function playCard(): void {
  const ac = ready();
  if (!ac) return;
  noise(ac, { frequency: 2200, q: 1.2, duration: 0.1, volume: 0.16 });
  tone(ac, { freq: 240, to: 160, duration: 0.07, volume: 0.08, type: "sine" });
}

export function playPass(): void {
  const ac = ready();
  if (!ac) return;
  tone(ac, { freq: 420, to: 300, duration: 0.12, volume: 0.06, type: "sine" });
}

export function playBomb(): void {
  const ac = ready();
  if (!ac) return;
  noise(ac, { frequency: 600, q: 0.6, duration: 0.42, volume: 0.32 });
  tone(ac, { freq: 110, to: 42, duration: 0.45, volume: 0.3, type: "sawtooth" });
}

export function playRocket(): void {
  const ac = ready();
  if (!ac) return;
  tone(ac, { freq: 320, to: 1400, duration: 0.32, volume: 0.18, type: "sawtooth" });
  noise(ac, { frequency: 3000, q: 0.8, duration: 0.35, volume: 0.16, delay: 0.12 });
  tone(ac, { freq: 90, to: 40, duration: 0.4, volume: 0.28, type: "sine", delay: 0.22 });
  tone(ac, { freq: 560, to: 70, duration: 0.3, volume: 0.16, type: "square", delay: 0.24 });
}

export function playWin(): void {
  const ac = ready();
  if (!ac) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    tone(ac, { freq, duration: 0.24, volume: 0.16, delay: i * 0.1 });
  });
}

export function playLose(): void {
  const ac = ready();
  if (!ac) return;
  [392, 329.63, 261.63].forEach((freq, i) => {
    tone(ac, { freq, duration: 0.3, volume: 0.14, type: "sine", delay: i * 0.14 });
  });
}
