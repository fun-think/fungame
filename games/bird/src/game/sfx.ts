/** 音频：WebAudio 实时合成音效与循环背景音乐（零音频资源）。 */
import {
  SynthAudioManager,
  type AudioScene,
  bassNote,
  chirp,
  clap,
  fluteNote,
  hat,
  kick,
  marimbaNote,
  noteFreq,
  padChord,
  pluckNote,
  shaker,
  synthTone,
  woodblock,
} from "@fungame/game-sdk";

export type { AudioScene };

/* ------------------------- BGM：Slingshot Hop（C 大调，120 BPM） ------------------------- */
interface Chord {
  root: string;
  pad: string[];
  arp: string[];
}

const CH: Record<string, Chord> = {
  C: { root: "C3", pad: ["C4", "E4", "G4"], arp: ["C4", "E4", "G4", "C5"] },
  Am: { root: "A2", pad: ["A3", "C4", "E4"], arp: ["A3", "C4", "E4", "A4"] },
  F: { root: "F2", pad: ["F3", "A3", "C4"], arp: ["F3", "A3", "C4", "F4"] },
  G: { root: "G2", pad: ["G3", "B3", "D4"], arp: ["G3", "B3", "D4", "G4"] },
};
const PROG = ["C", "Am", "F", "G", "C", "Am", "F", "G", "C", "Am", "F", "G", "C", "Am", "F", "G"];
const UKE_PAT = [0, 1, 2, 3, 2, 1, 2, 3];
const WOOD_STEPS = new Map<number, number>([
  [3, 1250],
  [6, 1050],
  [11, 1250],
  [14, 1050],
]);
const BASS_PATTERN: Array<[number, number, number]> = [
  [0, 1, 0.42],
  [4, 1, 0.3],
  [6, 1.5, 0.3],
  [8, 1, 0.42],
  [12, 1.5, 0.3],
  [14, 1, 0.3],
];
const BASS_BY_STEP = new Map(BASS_PATTERN.map(([s, mul, beats]) => [s, { mul, beats }]));

type Ev = [number, string, number];
const MELODY_EVENTS: Ev[] = [
  [0, "E5", 0.5], [0.5, "G5", 0.5], [1, "E5", 0.5], [1.5, "D5", 0.5], [2, "C5", 0.5], [2.5, "D5", 0.5], [3, "E5", 1],
  [4, "A4", 0.5], [4.5, "C5", 0.5], [5, "E5", 0.5], [5.5, "D5", 0.5], [6, "C5", 1], [7, "A4", 0.5], [7.5, "C5", 0.5],
  [8, "F5", 0.5], [8.5, "A5", 0.5], [9, "G5", 0.5], [9.5, "F5", 0.5], [10, "E5", 0.5], [10.5, "D5", 0.5], [11, "C5", 1],
  [12, "D5", 0.5], [12.5, "G5", 0.5], [13, "E5", 0.5], [13.5, "D5", 0.5], [14, "D5", 1.5],
  [16, "E5", 0.5], [16.5, "G5", 0.5], [17, "C6", 1], [18, "B5", 0.5], [18.5, "A5", 0.5], [19, "G5", 1],
  [20, "E5", 0.5], [20.5, "A5", 0.5], [21, "C6", 1], [22, "B5", 0.5], [22.5, "A5", 0.5], [23, "E5", 1],
  [24, "F5", 0.5], [24.5, "A5", 0.5], [25, "C6", 0.5], [25.5, "A5", 0.5], [26, "G5", 0.5], [26.5, "F5", 0.5], [27, "A5", 1],
  [28, "G5", 0.5], [28.5, "D5", 0.5], [29, "E5", 0.5], [29.5, "F5", 0.5], [30, "D5", 1], [31, "G5", 0.5], [31.5, "A5", 0.5],
  [32, "E5", 0.5], [32.5, "G5", 0.5], [33, "E5", 0.5], [33.5, "D5", 0.5], [34, "C5", 0.5], [34.5, "D5", 0.5], [35, "E5", 1],
  [36, "A4", 0.5], [36.5, "C5", 0.5], [37, "E5", 0.5], [37.5, "D5", 0.5], [38, "C5", 1], [39, "A4", 0.5], [39.5, "C5", 0.5],
  [40, "F5", 0.5], [40.5, "A5", 0.5], [41, "G5", 0.5], [41.5, "F5", 0.5], [42, "E5", 0.5], [42.5, "D5", 0.5], [43, "C5", 1],
  [44, "D5", 0.5], [44.5, "G5", 0.5], [45, "E5", 0.5], [45.5, "D5", 0.5], [46, "D5", 1.5],
  [48, "E5", 0.5], [48.5, "G5", 0.5], [49, "E5", 0.5], [49.5, "D5", 0.5], [50, "C5", 0.5], [50.5, "D5", 0.5], [51, "E5", 1],
  [52, "A4", 0.5], [52.5, "C5", 0.5], [53, "E5", 0.5], [53.5, "D5", 0.5], [54, "C5", 1], [55, "A4", 0.5], [55.5, "C5", 0.5],
  [56, "F5", 0.5], [56.5, "A5", 0.5], [57, "G5", 0.5], [57.5, "F5", 0.5], [58, "E5", 0.5], [58.5, "D5", 0.5], [59, "C5", 1],
  [60, "D5", 0.5], [60.5, "E5", 0.5], [61, "D5", 0.5], [61.5, "B4", 0.5], [62, "C5", 1.5],
];
const BIRD_CHIRPS: Array<[number, number, number]> = [
  [2.75, 2500, 3300],
  [10.25, 3200, 2600],
  [17.75, 2700, 3500],
  [26.75, 3100, 2500],
  [33.75, 2400, 3300],
  [45.75, 3300, 2700],
  [58.75, 2600, 3400],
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
const MELODY = byStep(MELODY_EVENTS);
const CHIRP_STEPS = new Map(BIRD_CHIRPS.map((c) => [Math.round(c[0] * 4), c]));

function scheduleMusic(ctx: AudioContext, out: AudioNode, step: number, time: number, sd: number): void {
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const chord = CH[PROG[bar]];
  const beat = sd * 4;
  const root = noteFreq(chord.root);

  if (s === 0 || s === 8) kick(ctx, out, time, { vol: 0.4, f0: 140, f1: 50, dur: 0.28 });
  if (bar % 2 === 1 && s === 14) kick(ctx, out, time, { vol: 0.2, f0: 130, f1: 55, dur: 0.2 });
  if (s === 4 || s === 12) clap(ctx, out, time, { vol: 0.22 });
  shaker(ctx, out, time, { vol: s % 4 === 0 ? 0.12 : 0.065, pan: -0.32 });
  const wood = WOOD_STEPS.get(s);
  if (wood) woodblock(ctx, out, time, { freq: wood, vol: 0.15, pan: 0.3, dur: 0.07 });
  if (s === 2 || s === 6 || s === 10 || s === 14) hat(ctx, out, time, { vol: 0.08, pan: 0.2 });

  const bass = BASS_BY_STEP.get(s);
  if (bass) {
    bassNote(ctx, out, time, { freq: root * bass.mul, dur: bass.beats * beat * 0.93, kind: "tri", vol: 0.3 });
  }

  if (s % 2 === 0) {
    const i = s / 2;
    const notes = chord.arp;
    pluckNote(ctx, out, time, {
      freq: noteFreq(notes[UKE_PAT[i] % notes.length]),
      dur: 0.28,
      vol: 0.15,
      pan: -0.32,
      bright: 0.72,
    });
  }
  if (s === 6 || s === 13) {
    for (const idx of [1, 2]) {
      pluckNote(ctx, out, time, {
        freq: noteFreq(chord.arp[idx]) * 2,
        dur: 0.16,
        vol: 0.055,
        pan: 0.2,
        bright: 0.7,
      });
    }
  }

  if (s === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 16,
      vol: 0.085,
      cutoff: 950,
      attack: 0.2,
      release: 0.3,
    });
  }

  const hits = MELODY.get(step);
  if (hits) {
    for (const [, name, beats] of hits) {
      const freq = noteFreq(name);
      marimbaNote(ctx, out, time, {
        freq,
        dur: Math.max(0.12, beats * beat * 0.9 + 0.15),
        vol: 0.32,
        pan: 0.12,
        bright: 1.15,
      });
      if (beats >= 1) {
        fluteNote(ctx, out, time, { freq, dur: beats * beat * 0.9, vol: 0.13, pan: -0.15, vibrato: 0.008 });
      }
    }
  }

  const bird = CHIRP_STEPS.get(step);
  if (bird) {
    const [, f0, f1] = bird;
    const panA = Math.floor(bird[0]) % 2 ? -0.5 : 0.5;
    chirp(ctx, out, time, { f0, f1, dur: 0.09, vol: 0.085, pan: panA });
    chirp(ctx, out, time + 0.14 * beat, { f0: f1, f1: f0 * 1.1, dur: 0.07, vol: 0.055, pan: -panA * 0.6 });
  }
}

const manager = new SynthAudioManager({
  masterGain: 0.9,
  musicLevel: 1.25,
  bgmGain: { menu: 0.26, playing: 0.22, paused: 0.08, over: 0.15 },
  scene: "playing",
  music: { bpm: 120, bars: 16, schedule: scheduleMusic },
});

/* ------------------------------ 音效（实时合成） ------------------------------ */
function tone(from: number, to: number, duration: number, type: OscillatorType, volume: number): void {
  const n = manager.ensure();
  if (!n) return;
  synthTone(n.ctx, n.sfx, n.ctx.currentTime + 0.01, {
    freq: from,
    to,
    dur: duration,
    type,
    vol: volume,
    attack: 0.012,
    decay: true,
  });
}

export const sfx = {
  /** 首次交互时预热音频上下文 */
  unlock(): void {
    manager.unlock();
  },
  /** 请求播放背景音乐（音频解锁后由音序器实时合成） */
  startBgm(): void {
    manager.startBgm();
  },
  setScene(next: AudioScene): void {
    manager.setScene(next);
  },
  setMuted(value: boolean): void {
    manager.setMuted(value);
  },
  isMuted(): boolean {
    return manager.isMuted();
  },
  launch(): void {
    tone(320, 760, 0.18, "sawtooth", 0.05);
  },
  hit(): void {
    tone(170, 60, 0.12, "square", 0.05);
  },
  pop(): void {
    tone(720, 1180, 0.12, "sine", 0.08);
    tone(380, 180, 0.2, "triangle", 0.05);
  },
  clear(): void {
    [523, 659, 784, 1047].forEach((freq, i) => window.setTimeout(() => tone(freq, freq, 0.16, "triangle", 0.07), i * 110));
  },
  fail(): void {
    [392, 330, 262].forEach((freq, i) => window.setTimeout(() => tone(freq, freq, 0.16, "triangle", 0.06), i * 140));
  },
  ui(): void {
    tone(660, 880, 0.08, "triangle", 0.05);
  },
};
