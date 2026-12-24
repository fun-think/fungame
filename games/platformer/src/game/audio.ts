type SfxName = "jump" | "coin" | "gem" | "hit" | "bounce" | "win" | "checkpoint" | "ui";

interface Note {
  f: number;
  to: number;
  t: number;
  d: number;
  type: OscillatorType;
  g: number;
}

const NOTES: Record<SfxName, Note[]> = {
  jump: [{ f: 300, to: 640, t: 0, d: 0.14, type: "triangle", g: 0.1 }],
  coin: [
    { f: 880, to: 900, t: 0, d: 0.07, type: "square", g: 0.05 },
    { f: 1320, to: 1320, t: 0.07, d: 0.12, type: "square", g: 0.04 },
  ],
  gem: [
    { f: 660, to: 660, t: 0, d: 0.12, type: "triangle", g: 0.1 },
    { f: 880, to: 880, t: 0.1, d: 0.12, type: "triangle", g: 0.1 },
    { f: 1180, to: 1180, t: 0.2, d: 0.22, type: "triangle", g: 0.09 },
  ],
  hit: [{ f: 200, to: 55, t: 0, d: 0.3, type: "sawtooth", g: 0.12 }],
  bounce: [{ f: 150, to: 760, t: 0, d: 0.24, type: "sine", g: 0.16 }],
  win: [
    { f: 523, to: 523, t: 0, d: 0.14, type: "triangle", g: 0.11 },
    { f: 659, to: 659, t: 0.14, d: 0.14, type: "triangle", g: 0.11 },
    { f: 784, to: 784, t: 0.28, d: 0.14, type: "triangle", g: 0.11 },
    { f: 1046, to: 1046, t: 0.42, d: 0.4, type: "triangle", g: 0.12 },
  ],
  checkpoint: [
    { f: 520, to: 520, t: 0, d: 0.1, type: "sine", g: 0.08 },
    { f: 780, to: 780, t: 0.1, d: 0.16, type: "sine", g: 0.08 },
  ],
  ui: [{ f: 480, to: 720, t: 0, d: 0.09, type: "sine", g: 0.06 }],
};

let ctx: AudioContext | null = null;

export function initAudio(): void {
  if (!ctx) ctx = new AudioContext();
  void ctx.resume();
}

export function sfx(name: SfxName): void {
  if (!ctx) return;
  const t0 = ctx.currentTime;
  for (const n of NOTES[name]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = n.type;
    osc.frequency.setValueAtTime(n.f, t0 + n.t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, n.to), t0 + n.t + n.d);
    gain.gain.setValueAtTime(0.0001, t0 + n.t);
    gain.gain.exponentialRampToValueAtTime(n.g, t0 + n.t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.t + n.d);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0 + n.t);
    osc.stop(t0 + n.t + n.d + 0.02);
  }
}
