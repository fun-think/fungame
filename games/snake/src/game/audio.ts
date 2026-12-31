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
  noteFreq,
  padChord,
  pluckNote,
  shaker,
  snare,
  stabChord,
  synthNoise,
  synthTone,
} from "@fungame/game-sdk";

export type { AudioScene };
export type SfxName = "eat" | "die" | "turn" | "start" | "pause" | "ui";

/* ------------------------- BGM：Neon Slither（E 小调，118 BPM） ------------------------- */
interface Chord {
  root: string;
  pad: string[];
  stab: string[];
  arp: string[];
}

const CH: Record<string, Chord> = {
  Em: { root: "E2", pad: ["E3", "G3", "B3"], stab: ["E4", "G4", "B4"], arp: ["E5", "G5", "B5", "E5"] },
  C: { root: "C2", pad: ["C3", "E3", "G3"], stab: ["C4", "E4", "G4"], arp: ["C5", "E5", "G5", "C5"] },
  Am: { root: "A2", pad: ["A3", "C4", "E4"], stab: ["A3", "C4", "E4"], arp: ["A4", "C5", "E5", "A4"] },
  B7: { root: "B2", pad: ["B3", "D#4", "F#4"], stab: ["B3", "D#4", "F#4", "A4"], arp: ["B4", "D#5", "F#5", "B4"] },
};
const PROG = ["Em", "Em", "C", "C", "Am", "Am", "B7", "B7", "Em", "Em", "C", "C", "Am", "Am", "B7", "B7"];
const ARP_PAT = [0, 2, 1, 3, 2, 1, 3, 2, 0, 2, 3, 1, 2, 3, 1, 0];

type Ev = [number, string, number];
const LEAD_EVENTS: Ev[] = [
  [0, "B4", 0.5], [0.5, "E5", 0.5], [1, "G5", 1], [2, "E5", 0.5], [2.5, "D5", 0.5], [3, "B4", 1],
  [4, "E5", 0.5], [4.5, "G5", 0.5], [5, "A5", 1], [6, "G5", 0.5], [6.5, "E5", 0.5], [7, "D5", 1],
  [8, "E5", 0.5], [8.5, "G5", 0.5], [9, "C6", 1], [10, "B5", 0.5], [10.5, "G5", 0.5], [11, "E5", 1],
  [12, "E5", 0.5], [12.5, "D5", 0.5], [13, "C5", 1], [14, "D5", 0.5], [14.5, "E5", 0.5], [15, "G5", 1],
  [16, "A5", 0.5], [16.5, "E5", 0.5], [17, "C5", 0.5], [17.5, "E5", 0.5], [18, "A5", 1], [19, "G5", 0.5], [19.5, "E5", 0.5],
  [20, "E5", 0.5], [20.5, "G5", 0.5], [21, "A5", 1], [22, "G5", 0.5], [22.5, "E5", 0.5], [23, "D5", 1],
  [24, "B4", 0.5], [24.5, "D#5", 0.5], [25, "F#5", 1], [26, "E5", 0.5], [26.5, "D#5", 0.5], [27, "B4", 1],
  [28, "F#5", 0.5], [28.5, "E5", 0.5], [29, "D#5", 1], [30, "B4", 1], [31, "D#5", 0.5], [31.5, "F#5", 0.5],
  [32, "B4", 0.5], [32.5, "E5", 0.5], [33, "G5", 1], [34, "E5", 0.5], [34.5, "D5", 0.5], [35, "B4", 1],
  [36, "E5", 0.5], [36.5, "G5", 0.5], [37, "A5", 1], [38, "G5", 0.5], [38.5, "E5", 0.5], [39, "D5", 1],
  [40, "E5", 0.5], [40.5, "G5", 0.5], [41, "C6", 1], [42, "B5", 0.5], [42.5, "G5", 0.5], [43, "E5", 1],
  [44, "E5", 0.5], [44.5, "D5", 0.5], [45, "C5", 1], [46, "D5", 0.5], [46.5, "E5", 0.5], [47, "G5", 1],
  [48, "A5", 0.5], [48.5, "E5", 0.5], [49, "C5", 0.5], [49.5, "E5", 0.5], [50, "A5", 1], [51, "G5", 0.5], [51.5, "E5", 0.5],
  [52, "E5", 0.5], [52.5, "G5", 0.5], [53, "A5", 1], [54, "G5", 0.5], [54.5, "E5", 0.5], [55, "D5", 1],
  [56, "F#5", 0.5], [56.5, "A5", 0.5], [57, "B5", 1], [58, "A5", 0.5], [58.5, "F#5", 0.5], [59, "D#5", 1],
  [60, "B4", 0.5], [60.5, "D#5", 0.5], [61, "F#5", 0.5], [61.5, "B5", 0.5], [62, "A5", 0.5], [62.5, "F#5", 0.5], [63, "D#5", 1],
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

const BASS_PATTERN: Array<[number, number, number]> = [
  [0, 1, 0.34],
  [2, 1, 0.28],
  [3, 2, 0.24],
  [6, 1, 0.3],
  [8, 1.5, 0.28],
  [9, 2, 0.24],
  [11, 1, 0.26],
  [14, 1.5, 0.3],
];
const BASS_BY_STEP = new Map(BASS_PATTERN.map(([s, mul, beats]) => [s, { mul, beats }]));

function scheduleMusic(ctx: AudioContext, out: AudioNode, step: number, time: number, sd: number): void {
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const chord = CH[PROG[bar]];
  const beat = sd * 4;
  const root = noteFreq(chord.root);

  if (s === 0 || s === 6 || s === 10) kick(ctx, out, time, { vol: 0.42, f0: 150, f1: 46, dur: 0.3 });
  if (s === 4 || s === 12) {
    snare(ctx, out, time, { vol: 0.22 });
    clap(ctx, out, time, { vol: 0.13 });
  }
  const hatVol = s % 4 === 0 ? 0.16 : s % 2 === 0 ? 0.09 : 0.06;
  if (s === 14 && bar % 2 === 1) hat(ctx, out, time, { vol: 0.17, open: true, pan: 0.25 });
  else hat(ctx, out, time, { vol: hatVol, pan: 0.25 });
  if (s === 2 || s === 6 || s === 10 || s === 14) shaker(ctx, out, time, { vol: 0.1, pan: -0.3 });

  const bass = BASS_BY_STEP.get(s);
  if (bass) {
    bassNote(ctx, out, time, { freq: root * bass.mul, dur: bass.beats * beat * 0.9, kind: "funk", vol: 0.34 });
  }

  if (bar % 2 === 0) {
    if (s === 6 || s === 11) {
      stabChord(ctx, out, time, { freqs: chord.stab.map((n) => noteFreq(n)), dur: 0.22, vol: 0.15, pan: 0.28 });
    }
  } else if (s === 3 || s === 10 || s === 13) {
    stabChord(ctx, out, time, { freqs: chord.stab.map((n) => noteFreq(n)), dur: 0.22, vol: 0.15, pan: 0.28 });
  }

  pluckNote(ctx, out, time, {
    freq: noteFreq(chord.arp[ARP_PAT[s]]),
    dur: 0.24,
    vol: 0.095,
    pan: s % 2 ? -0.42 : 0.42,
    bright: 0.7,
  });

  if (s === 0 && bar % 2 === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 32 * 1.015,
      vol: 0.09,
      cutoff: 900,
      attack: 0.3,
      release: 0.4,
    });
  }

  const hits = LEAD.get(step);
  if (hits) {
    for (const [, name, beats] of hits) {
      chipLeadNote(ctx, out, time, {
        freq: noteFreq(name),
        dur: Math.max(0.08, beats * beat * 0.9 + 0.05),
        vol: 0.24,
        pan: 0.06,
        bright: 5800,
        vibrato: 0.005,
      });
    }
  }
}

const manager = new SynthAudioManager({
  masterGain: 0.9,
  musicLevel: 0.66,
  bgmGain: { menu: 0.26, playing: 0.22, paused: 0.08, over: 0.15 },
  scene: "menu",
  music: { bpm: 118, bars: 16, schedule: scheduleMusic },
});

/* ------------------------------ 音效（实时合成） ------------------------------ */
const SFX: Record<SfxName, () => void> = {
  eat() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 520, to: 920, dur: 0.11, type: "square", vol: 0.3, attack: 0.004, decay: true, cutoff: 2600 });
    synthNoise(ctx, n.sfx, t, { dur: 0.065, vol: 0.15, type: "bandpass", f0: 2800, q: 0.8, attack: 0.002 });
    synthTone(ctx, n.sfx, t + 0.02, { freq: 180, to: 90, dur: 0.11, type: "sine", vol: 0.15, attack: 0.004, decay: true });
  },
  die() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 440, to: 65, dur: 0.6, type: "sawtooth", vol: 0.4, attack: 0.005, decay: true, vibrato: 0.02, cutoff: 2400 });
    synthTone(ctx, n.sfx, t, { freq: 220, to: 50, dur: 0.6, type: "square", vol: 0.15, attack: 0.005, decay: true, cutoff: 1400 });
    synthNoise(ctx, n.sfx, t, { dur: 0.26, vol: 0.2, type: "bandpass", f0: 1200, f1: 300, attack: 0.01 });
    kick(ctx, n.sfx, t + 0.42, { vol: 0.4, f0: 95, f1: 36, dur: 0.28 });
  },
  turn() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 760, to: 830, dur: 0.06, type: "triangle", vol: 0.11, attack: 0.003, decay: true });
  },
  start() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    const notes = ["E5", "G5", "B5"];
    notes.forEach((name, i) => {
      const last = i === notes.length - 1;
      const at = t + i * 0.08;
      bellNote(ctx, n.sfx, at, { freq: noteFreq(name), dur: last ? 0.5 : 0.25, vol: last ? 0.42 : 0.28 });
      synthTone(ctx, n.sfx, at, { freq: noteFreq(name), dur: 0.28, type: "triangle", vol: 0.15, attack: 0.005, release: 0.11 });
    });
  },
  pause() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 660, dur: 0.08, type: "triangle", vol: 0.24, attack: 0.004, decay: true });
    synthTone(ctx, n.sfx, t + 0.085, { freq: 520, dur: 0.12, type: "triangle", vol: 0.24, attack: 0.004, decay: true });
  },
  ui() {
    const n = manager.ensure();
    if (!n) return;
    const { ctx } = n;
    const t = ctx.currentTime + 0.01;
    synthTone(ctx, n.sfx, t, { freq: 700, to: 840, dur: 0.06, type: "sine", vol: 0.26, attack: 0.004, decay: true });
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
  duck(seconds = 0.6, level = 0.1): void {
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
