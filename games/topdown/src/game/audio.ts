/** Tiny WebAudio synth — no asset downloads, all SFX generated on the fly. */
export type SfxName =
  | "shoot"
  | "hit"
  | "kill"
  | "hurt"
  | "gem"
  | "heal"
  | "level"
  | "nova"
  | "chain"
  | "dash"
  | "death"
  | "victory"
  | "ui"
  | "boss"
  | "combo"
  | "frenzy"
  | "chest"
  | "evolve"
  | "enrage"
  | "vacuum";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted = false;
const lastAt: Partial<Record<SfxName, number>> = {};

export function initAudio(): void {
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return;
  ctx = new Ctor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);

  const length = Math.floor(ctx.sampleRate * 0.4);
  noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
}

export function setMuted(value: boolean): void {
  muted = value;
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.5, ctx.currentTime, 0.02);
}

function tone(
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gain: number,
  delay = 0,
): void {
  if (!ctx || !master) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(amp);
  amp.connect(master);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function noise(duration: number, gain: number, filterFreq: number, delay = 0): void {
  if (!ctx || !master || !noiseBuffer) return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(filterFreq, t0);
  filter.Q.value = 0.9;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter);
  filter.connect(amp);
  amp.connect(master);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

export function playSfx(name: SfxName): void {
  if (!ctx || muted) return;
  const now = performance.now();
  const throttle: Partial<Record<SfxName, number>> = { hit: 45, shoot: 55, gem: 40, kill: 45 };
  const gap = throttle[name] ?? 0;
  if (gap && lastAt[name] && now - lastAt[name]! < gap) return;
  lastAt[name] = now;

  switch (name) {
    case "shoot":
      tone(760, 380, 0.09, "square", 0.035);
      break;
    case "hit":
      noise(0.05, 0.05, 1800);
      break;
    case "kill":
      tone(240, 70, 0.14, "sawtooth", 0.05);
      noise(0.12, 0.04, 900);
      break;
    case "hurt":
      tone(170, 60, 0.22, "square", 0.09);
      noise(0.2, 0.07, 500);
      break;
    case "gem":
      tone(1180, 1500, 0.06, "sine", 0.03);
      break;
    case "heal":
      [660, 990, 1320].forEach((f, i) => tone(f, f, 0.12, "sine", 0.045, i * 0.05));
      break;
    case "level":
      [520, 660, 880, 1180].forEach((f, i) => tone(f, f * 1.01, 0.16, "triangle", 0.06, i * 0.07));
      break;
    case "nova":
      tone(420, 80, 0.34, "sine", 0.09);
      noise(0.3, 0.05, 700);
      break;
    case "chain":
      tone(1800, 700, 0.1, "square", 0.04);
      noise(0.09, 0.04, 3200);
      break;
    case "dash":
      noise(0.18, 0.06, 1100);
      tone(300, 900, 0.12, "sine", 0.03);
      break;
    case "boss":
      tone(90, 55, 1.1, "sawtooth", 0.09);
      [220, 275].forEach((f, i) => tone(f, f * 0.99, 0.9, "triangle", 0.04, i * 0.1));
      break;
    case "death":
      tone(300, 40, 1.1, "sawtooth", 0.11);
      noise(0.9, 0.08, 400);
      break;
    case "victory":
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.4, "triangle", 0.06, i * 0.12));
      break;
    case "ui":
      tone(660, 880, 0.06, "triangle", 0.04);
      break;
    case "combo":
      // 连杀里程碑：清脆上扬的双音
      tone(880, 1320, 0.1, "triangle", 0.045);
      tone(1320, 1760, 0.12, "triangle", 0.035, 0.06);
      break;
    case "frenzy":
      // 狂暴启动：上行琶音 + 冲击
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f * 1.01, 0.18, "sawtooth", 0.04, i * 0.05));
      noise(0.35, 0.06, 1600);
      break;
    case "chest":
      [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.2, "triangle", 0.05, i * 0.06));
      break;
    case "evolve":
      [392, 523, 659, 784, 1046, 1568].forEach((f, i) => tone(f, f * 1.02, 0.3, "sawtooth", 0.045, i * 0.06));
      noise(0.5, 0.07, 1200);
      break;
    case "enrage":
      tone(140, 70, 0.7, "sawtooth", 0.1);
      noise(0.6, 0.08, 500);
      break;
    case "vacuum":
      tone(280, 1200, 0.22, "sine", 0.04);
      tone(420, 1600, 0.22, "triangle", 0.025, 0.04);
      break;
  }
}
