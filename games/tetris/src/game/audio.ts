/** 音频：WebAudio 实时合成音效与循环背景音乐（零音频资源）。 */
import {
  SynthAudioManager,
  type AudioScene,
  bassNote,
  bellNote,
  chipLeadNote,
  clap,
  hat,
  kick,
  noiseSweep,
  noteFreq,
  padChord,
  pluckNote,
  shaker,
  snare,
  synthNoise,
  synthTone,
} from "@fungame/game-sdk";

export type { AudioScene };
export type SfxName =
  | "move"
  | "rotate"
  | "softdrop"
  | "lock"
  | "harddrop"
  | "hold"
  | "clear1"
  | "clear2"
  | "clear3"
  | "clear4"
  | "levelup"
  | "gameover"
  | "start"
  | "pause"
  | "ui";

/* ------------------------- BGM：Cubefall Folk（D 小调，140 BPM） ------------------------- */
interface Chord {
  root: string;
  arp: string[];
  pad: string[];
}

const CH: Record<string, Chord> = {
  Dm: { root: "D2", arp: ["D4", "F4", "A4", "D5"], pad: ["D3", "F3", "A3"] },
  Gm: { root: "G2", arp: ["G3", "Bb3", "D4", "G4"], pad: ["G3", "Bb3", "D4"] },
  A7: { root: "A2", arp: ["A3", "C#4", "E4", "G4"], pad: ["A3", "C#4", "E4"] },
  Bb: { root: "Bb2", arp: ["Bb3", "D4", "F4", "Bb4"], pad: ["Bb3", "D4", "F4"] },
};
const PROG = ["Dm", "Dm", "Gm", "A7", "Dm", "Dm", "Bb", "A7", "Dm", "Dm", "Gm", "A7", "Dm", "Dm", "Bb", "A7"];
const ARP_PAT = [0, 1, 2, 3, 2, 1, 2, 3, 0, 1, 2, 3, 2, 3, 2, 1];
const BASS_MUL = [1, 1.5, 1, 1.5, 2, 1.5, 1, 1.5];

type Ev = [number, string, number];
const LEAD_EVENTS: Ev[] = [
  [0, "D5", 0.5], [0.5, "F5", 0.5], [1, "A5", 0.5], [1.5, "G5", 0.5], [2, "F5", 0.5], [2.5, "E5", 0.5], [3, "D5", 1],
  [4, "A4", 0.5], [4.5, "D5", 0.5], [5, "F5", 0.5], [5.5, "G5", 0.5], [6, "A5", 1], [7, "G5", 0.5], [7.5, "F5", 0.5],
  [8, "G5", 0.5], [8.5, "Bb5", 0.5], [9, "A5", 0.5], [9.5, "G5", 0.5], [10, "F5", 0.5], [10.5, "G5", 0.5], [11, "D5", 1],
  [12, "E5", 0.5], [12.5, "C#5", 0.5], [13, "E5", 0.5], [13.5, "A5", 0.5], [14, "G5", 0.5], [14.5, "F5", 0.5], [15, "E5", 1],
  [16, "D5", 0.5], [16.5, "F5", 0.5], [17, "A5", 0.5], [17.5, "D6", 0.5], [18, "A5", 0.5], [18.5, "G5", 0.5], [19, "F5", 1],
  [20, "D5", 0.5], [20.5, "E5", 0.5], [21, "F5", 0.5], [21.5, "G5", 0.5], [22, "A5", 1], [23, "F5", 0.5], [23.5, "D5", 0.5],
  [24, "Bb4", 0.5], [24.5, "D5", 0.5], [25, "F5", 0.5], [25.5, "Bb5", 0.5], [26, "A5", 0.5], [26.5, "G5", 0.5], [27, "F5", 1],
  [28, "E5", 0.5], [28.5, "D5", 0.5], [29, "C#5", 0.5], [29.5, "E5", 0.5], [30, "A4", 1], [31, "C#5", 0.5], [31.5, "E5", 0.5],
  [32, "D5", 0.5], [32.5, "F5", 0.5], [33, "A5", 0.5], [33.5, "G5", 0.5], [34, "F5", 0.5], [34.5, "E5", 0.5], [35, "D5", 1],
  [36, "A4", 0.5], [36.5, "D5", 0.5], [37, "F5", 0.5], [37.5, "G5", 0.5], [38, "A5", 1], [39, "G5", 0.5], [39.5, "F5", 0.5],
  [40, "G5", 0.5], [40.5, "Bb5", 0.5], [41, "A5", 0.5], [41.5, "G5", 0.5], [42, "F5", 0.5], [42.5, "G5", 0.5], [43, "D5", 1],
  [44, "E5", 0.5], [44.5, "C#5", 0.5], [45, "E5", 0.5], [45.5, "A5", 0.5], [46, "G5", 0.5], [46.5, "F5", 0.5], [47, "E5", 1],
  [48, "D5", 0.5], [48.5, "F5", 0.5], [49, "A5", 0.5], [49.5, "D6", 0.5], [50, "A5", 0.5], [50.5, "G5", 0.5], [51, "F5", 1],
  [52, "D5", 0.5], [52.5, "E5", 0.5], [53, "F5", 0.5], [53.5, "G5", 0.5], [54, "A5", 1], [55, "F5", 0.5], [55.5, "D5", 0.5],
  [56, "Bb4", 0.5], [56.5, "D5", 0.5], [57, "F5", 0.5], [57.5, "Bb5", 0.5], [58, "A5", 0.5], [58.5, "G5", 0.5], [59, "F5", 1],
  [60, "E5", 0.5], [60.5, "F5", 0.5], [61, "G5", 0.5], [61.5, "A5", 0.5], [62, "Bb5", 0.5], [62.5, "A5", 0.5], [63, "E5", 1],
];

function byStep(events: Ev[]): Map<number, Ev[]> {
  const map = new Map<number, Ev[]>();
  for (const e of events) {
    const s = Math.round(e[0] * 4);
    const list = map.get(s);
    if (list) list.push(e);
    else map.set(s, [e]);
  }
  return map;
}
const LEAD = byStep(LEAD_EVENTS);
const BELLS = new Map<number, string>([
  [0, "D6"],
  [64, "A5"],
  [128, "D6"],
  [192, "A5"],
]);

function scheduleMusic(ctx: AudioContext, out: AudioNode, step: number, time: number, sd: number): void {
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const chord = CH[PROG[bar]];
  const beat = sd * 4;
  const root = noteFreq(chord.root);

  if (s === 0 || s === 8) kick(ctx, out, time, { vol: 0.4, f0: 150, f1: 46, dur: 0.28 });
  if (s === 14 && bar % 2 === 1) kick(ctx, out, time, { vol: 0.22, f0: 140, f1: 55, dur: 0.18 });
  if (s === 4 || s === 12) {
    snare(ctx, out, time, { vol: 0.24, dur: 0.17, tone: 200 });
    clap(ctx, out, time, { vol: 0.13 });
  }
  const shVol = s % 4 === 0 ? 0.12 : s % 2 === 0 ? 0.07 : 0.045;
  shaker(ctx, out, time, { vol: shVol, pan: -0.3 });
  if (s === 2 || s === 6 || s === 10 || s === 14) hat(ctx, out, time, { vol: 0.09, pan: 0.25 });

  if (s % 2 === 0) {
    bassNote(ctx, out, time, { freq: root * BASS_MUL[s / 2], dur: sd * 2 * 0.9, kind: "synth", vol: 0.35 });
  }

  pluckNote(ctx, out, time, {
    freq: noteFreq(chord.arp[ARP_PAT[s]]),
    dur: 0.26,
    vol: 0.16,
    pan: s % 2 ? 0.36 : -0.36,
    bright: 0.75,
  });

  if (s === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 16 * 1.01,
      vol: 0.065,
      cutoff: 800,
      attack: 0.15,
      release: 0.25,
    });
  }

  const hits = LEAD.get(step);
  if (hits) {
    for (const [, name, beats] of hits) {
      chipLeadNote(ctx, out, time, {
        freq: noteFreq(name),
        dur: Math.max(0.08, beats * beat * 0.9 + 0.05),
        vol: 0.25,
        pan: 0.06,
        bright: 6200,
        vibrato: 0.003,
      });
    }
  }

  const bell = BELLS.get(step);
  if (bell) bellNote(ctx, out, time, { freq: noteFreq(bell), dur: 1.0, vol: 0.07, pan: -0.25 });
}

const manager = new SynthAudioManager({
  masterGain: 0.9,
  musicLevel: 0.7,
  bgmGain: { playing: 0.22, paused: 0.08, over: 0.15 },
  scene: "playing",
  music: { bpm: 140, bars: 16, schedule: scheduleMusic },
});

/* ------------------------------ 音效（实时合成） ------------------------------ */
function clearSound(notes: string[], dur: number, sparkle: number, boom: number): void {
  const n = manager.ensure();
  if (!n) return;
  const { ctx } = n;
  const t = ctx.currentTime + 0.01;
  const step = notes.length <= 4 ? 0.05 : 0.042;
  notes.forEach((name, i) => {
    const last = i === notes.length - 1;
    const at = t + i * step;
    const f = noteFreq(name);
    bellNote(ctx, n.sfx, at, { freq: f, dur: last ? 0.75 : 0.35, vol: last ? 0.4 : 0.28 });
    pluckNote(ctx, n.sfx, at, { freq: f, dur: last ? 0.5 : 0.25, vol: last ? 0.16 : 0.12, bright: 0.7 });
  });
  if (sparkle > 0) {
    noiseSweep(ctx, n.sfx, t + 0.02, { dur: dur * 0.75, f0: 4500, f1: 9000, vol: sparkle, q: 1.4, attack: 0.05 });
  }
  if (boom > 0) {
    kick(ctx, n.sfx, t + step * (notes.length - 1), { vol: boom, f0: 110, f1: 48, dur: 0.3 });
  }
}

const SFX: Record<SfxName, () => void> = {
  move() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    synthTone(ctx, n.sfx, ctx.currentTime + 0.01, { freq: 520, dur: 0.045, type: "square", vol: 0.14, attack: 0.003, decay: true, cutoff: 2600 });
  },
  rotate() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 420, to: 660, dur: 0.065, type: "triangle", vol: 0.3, attack: 0.003, decay: true });
    synthTone(ctx, n.sfx, t, { freq: 840, to: 1320, dur: 0.05, type: "sine", vol: 0.1, attack: 0.003, decay: true });
  },
  softdrop() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    synthTone(ctx, n.sfx, ctx.currentTime + 0.01, { freq: 260, to: 200, dur: 0.05, type: "sine", vol: 0.14, attack: 0.003, decay: true });
  },
  lock() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    kick(ctx, n.sfx, t, { vol: 0.4, f0: 150, f1: 65, dur: 0.12 });
    synthNoise(ctx, n.sfx, t, { dur: 0.055, vol: 0.14, type: "bandpass", f0: 1500, q: 0.9, attack: 0.003 });
  },
  harddrop() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    noiseSweep(ctx, n.sfx, t, { dur: 0.1, f0: 1900, f1: 300, vol: 0.22, q: 0.9, attack: 0.01 });
    kick(ctx, n.sfx, t + 0.055, { vol: 0.5, f0: 140, f1: 40, dur: 0.22 });
    synthTone(ctx, n.sfx, t + 0.055, { freq: 80, to: 42, dur: 0.2, type: "sine", vol: 0.2, attack: 0.004, decay: true });
    synthNoise(ctx, n.sfx, t + 0.055, { dur: 0.08, vol: 0.13, type: "bandpass", f0: 1200, f1: 500, attack: 0.004 });
  },
  hold() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 440, to: 620, dur: 0.075, type: "triangle", vol: 0.28, attack: 0.004, decay: true });
    synthTone(ctx, n.sfx, t + 0.06, { freq: 620, to: 880, dur: 0.09, type: "triangle", vol: 0.28, attack: 0.004, decay: true });
  },
  clear1() {
    clearSound(["C5", "E5"], 0.45, 0.1, 0);
  },
  clear2() {
    clearSound(["C5", "E5", "G5"], 0.52, 0.12, 0);
  },
  clear3() {
    clearSound(["C5", "E5", "G5", "C6"], 0.6, 0.14, 0);
  },
  clear4() {
    clearSound(["C5", "E5", "G5", "C6", "E6"], 0.9, 0.2, 0.42);
  },
  levelup() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    ["C5", "D5", "E5", "G5", "A5", "C6", "E6"].forEach((name, i) => {
      const at = t + i * 0.058;
      const f = noteFreq(name);
      bellNote(ctx, n.sfx, at, { freq: f, dur: 0.4, vol: 0.26 });
      synthTone(ctx, n.sfx, at, { freq: f, dur: 0.25, type: "triangle", vol: 0.14, attack: 0.004, release: 0.09 });
    });
    bellNote(ctx, n.sfx, t + 0.4, { freq: noteFreq("C6"), dur: 0.55, vol: 0.3 });
    noiseSweep(ctx, n.sfx, t + 0.36, { dur: 0.35, f0: 4000, f1: 8500, vol: 0.12, q: 1.3, attack: 0.06 });
  },
  gameover() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    const notes: Array<[number, string, number, number]> = [
      [0, "A4", 0.3, 0.34],
      [0.2, "F4", 0.3, 0.3],
      [0.4, "D4", 0.34, 0.32],
      [0.62, "A3", 0.62, 0.44],
    ];
    for (const [off, name, d, vol] of notes) {
      const f = noteFreq(name);
      synthTone(ctx, n.sfx, t + off, { freq: f, to: f * 0.98, dur: d, type: "square", vol: vol * 0.42, attack: 0.006, release: 0.14, cutoff: 1600, vibrato: 0.006 });
      synthTone(ctx, n.sfx, t + off, { freq: f, to: f * 0.98, dur: d, type: "triangle", vol, attack: 0.006, release: 0.14, vibrato: 0.008 });
    }
    kick(ctx, n.sfx, t + 0.62, { vol: 0.4, f0: 82, f1: 34, dur: 0.34 });
    synthNoise(ctx, n.sfx, t + 0.5, { dur: 0.55, vol: 0.09, type: "bandpass", f0: 300, f1: 1100, attack: 0.1 });
  },
  start() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    const notes = ["D5", "F5", "A5", "D6"];
    notes.forEach((name, i) => {
      const last = i === notes.length - 1;
      const at = t + i * 0.065;
      bellNote(ctx, n.sfx, at, { freq: noteFreq(name), dur: last ? 0.55 : 0.25, vol: last ? 0.42 : 0.28 });
      synthTone(ctx, n.sfx, at, { freq: noteFreq(name), dur: 0.28, type: "triangle", vol: 0.14, attack: 0.005, release: 0.11 });
    });
  },
  pause() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 600, dur: 0.08, type: "triangle", vol: 0.24, attack: 0.004, decay: true });
    synthTone(ctx, n.sfx, t + 0.08, { freq: 480, dur: 0.12, type: "triangle", vol: 0.24, attack: 0.004, decay: true });
  },
  ui() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 760, to: 900, dur: 0.06, type: "sine", vol: 0.26, attack: 0.004, decay: true });
    synthNoise(ctx, n.sfx, t, { dur: 0.03, vol: 0.05, type: "highpass", f0: 3000, attack: 0.002 });
  },
};

export const audio = {
  unlock(): void {
    manager.unlock();
  },
  sfx(name: SfxName): void {
    SFX[name]?.();
  },
  startBgm(): void {
    manager.startBgm();
  },
  setScene(scene: AudioScene): void {
    manager.setScene(scene);
  },
  duck(seconds = 0.7, level = 0.07): void {
    manager.duck(seconds, level);
  },
  setMuted(muted: boolean): void {
    manager.setMuted(muted);
  },
  isMuted(): boolean {
    return manager.isMuted();
  },
  audioInfo() {
    return manager.audioInfo();
  },
};

/** 兼容旧接口：浏览器要求首次交互后才能播放声音 */
export function unlockAudio(): void {
  manager.unlock();
}
