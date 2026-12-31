/** 音频：WebAudio 实时合成音效与循环背景音乐（零音频资源）。 */
import {
  SynthAudioManager,
  type AudioScene,
  bassNote,
  bellNote,
  epianoNote,
  kick,
  musicboxNote,
  noteFreq,
  padChord,
  rim,
  shaker,
  snare,
  synthTone,
} from "@fungame/game-sdk";

export type { AudioScene };

/* ------------------------- BGM：Cozy Tidy Home（C 大调，100 BPM，每和弦 2 小节） ------------------------- */
interface Chord {
  root: string;
  pad: string[];
  ep: string[];
}

const CH: Record<string, Chord> = {
  Cmaj7: { root: "C3", pad: ["C4", "E4", "G4", "B4"], ep: ["C4", "E4", "G4", "B4"] },
  Am7: { root: "A2", pad: ["A3", "C4", "E4", "G4"], ep: ["A3", "C4", "E4", "G4"] },
  Fmaj7: { root: "F2", pad: ["F3", "A3", "C4", "E4"], ep: ["F3", "A3", "C4", "E4"] },
  G7: { root: "G2", pad: ["G3", "B3", "D4", "F4"], ep: ["G3", "B3", "D4", "F4"] },
};
const PROG = ["Cmaj7", "Am7", "Fmaj7", "G7", "Cmaj7", "Am7", "Fmaj7", "G7"];
const EP_PAT = [0, 1, 2, 3, 2, 1, 2, 3];

type Ev = [number, string, number];
const MELODY_EVENTS: Ev[] = [
  [0, "E5", 0.5], [0.5, "G5", 0.5], [1, "B5", 1], [2.5, "A5", 0.5], [3, "G5", 1],
  [4, "E5", 0.5], [4.5, "G5", 0.5], [5, "C6", 1], [6.5, "B5", 0.5], [7, "G5", 1],
  [8, "E5", 0.5], [8.5, "A5", 0.5], [9, "C6", 1], [10.5, "B5", 0.5], [11, "A5", 1],
  [12, "G5", 0.5], [12.5, "E5", 0.5], [13, "D5", 0.5], [13.5, "E5", 0.5], [14, "A5", 1.5],
  [16, "A5", 0.5], [16.5, "C6", 0.5], [17, "A5", 0.5], [17.5, "G5", 0.5], [18, "F5", 1], [19, "A5", 0.5], [19.5, "G5", 0.5],
  [20, "F5", 0.5], [20.5, "E5", 0.5], [21, "F5", 0.5], [21.5, "A5", 0.5], [22, "G5", 1.5],
  [24, "D5", 0.5], [24.5, "G5", 0.5], [25, "B5", 1], [26, "A5", 0.5], [26.5, "G5", 0.5], [27, "D5", 1],
  [28, "E5", 0.5], [28.5, "G5", 0.5], [29, "F5", 0.5], [29.5, "E5", 0.5], [30, "D5", 1], [31, "B4", 1],
  [32, "E5", 0.5], [32.5, "G5", 0.5], [33, "B5", 1], [34, "C6", 0.5], [34.5, "B5", 0.5], [35, "G5", 1],
  [36, "E5", 0.5], [36.5, "G5", 0.5], [37, "C6", 1], [38, "B5", 0.5], [38.5, "G5", 0.5], [39, "E5", 1],
  [40, "E5", 0.5], [40.5, "A5", 0.5], [41, "C6", 1], [42, "B5", 0.5], [42.5, "A5", 0.5], [43, "E5", 1],
  [44, "G5", 0.5], [44.5, "E5", 0.5], [45, "D5", 0.5], [45.5, "E5", 0.5], [46, "A5", 1], [47, "C6", 1],
  [48, "A5", 0.5], [48.5, "C6", 0.5], [49, "A5", 0.5], [49.5, "G5", 0.5], [50, "F5", 1], [51, "C5", 0.5], [51.5, "F5", 0.5],
  [52, "A5", 0.5], [52.5, "G5", 0.5], [53, "F5", 0.5], [53.5, "E5", 0.5], [54, "F5", 1.5],
  [56, "D5", 0.5], [56.5, "G5", 0.5], [57, "B5", 1], [58, "A5", 0.5], [58.5, "G5", 0.5], [59, "D5", 1],
  [60, "E5", 0.5], [60.5, "D5", 0.5], [61, "B4", 1], [62, "C5", 1.5],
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
const BELLS = new Map<number, string>([
  [0, "C6"],
  [64, "C6"],
  [128, "C6"],
  [192, "C6"],
  [32, "A5"],
  [160, "A5"],
]);

function scheduleMusic(ctx: AudioContext, out: AudioNode, step: number, time: number, sd: number): void {
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const chordIdx = Math.floor(step / 32);
  const chord = CH[PROG[chordIdx % PROG.length]];
  const beat = sd * 4;
  const root = noteFreq(chord.root);

  if (s === 0) kick(ctx, out, time, { vol: 0.22, f0: 115, f1: 44, dur: 0.32 });
  if (s === 10) kick(ctx, out, time, { vol: 0.13, f0: 110, f1: 46, dur: 0.24 });
  if (s === 4 || s === 12) {
    rim(ctx, out, time, { vol: 0.13, pan: 0.22 });
    snare(ctx, out, time, { vol: 0.06, dur: 0.15, tone: 210 });
  }
  if (s === 2 || s === 6 || s === 10 || s === 14) shaker(ctx, out, time, { vol: 0.1, pan: -0.28 });
  if (s === 3 || s === 7 || s === 11 || s === 15) shaker(ctx, out, time, { vol: 0.045, pan: -0.15 });

  if (s === 0) bassNote(ctx, out, time, { freq: root, dur: 1.9 * beat, kind: "sine", vol: 0.3 });
  if (s === 10) bassNote(ctx, out, time, { freq: root * 1.5, dur: 1.2 * beat, kind: "sine", vol: 0.24 });

  const ep = chord.ep.map((n) => noteFreq(n));
  if (s === 0) {
    ep.forEach((f, i) => epianoNote(ctx, out, time, { freq: f, dur: 1.8, vol: 0.06, pan: -0.18 + i * 0.12 }));
  }
  if (s % 2 === 0) {
    const i = s / 2;
    const idx = EP_PAT[i] % ep.length;
    epianoNote(ctx, out, time, { freq: ep[idx] * 2, dur: 0.42, vol: 0.07, pan: i % 2 ? 0.3 : -0.3 });
  }

  if (s === 0 && bar % 2 === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 32 * 1.01,
      vol: 0.1,
      cutoff: 1000,
      attack: 0.4,
      release: 0.5,
    });
  }

  const hits = MELODY.get(step);
  if (hits) {
    for (const [, name, beats] of hits) {
      musicboxNote(ctx, out, time, {
        freq: noteFreq(name),
        dur: Math.max(0.16, beats * beat * 0.9 + 0.2),
        vol: 0.26,
        pan: 0.1,
      });
    }
  }

  const bell = BELLS.get(step);
  if (bell) bellNote(ctx, out, time, { freq: noteFreq(bell), dur: 1.2, vol: 0.085, pan: -0.25 });
}

const manager = new SynthAudioManager({
  masterGain: 0.6,
  musicLevel: 0.72,
  bgmGain: { menu: 0.44, playing: 0.38, paused: 0.14, over: 0.28 },
  scene: "menu",
  music: { bpm: 100, bars: 16, schedule: scheduleMusic },
});

/* ------------------------------ 音效（实时合成） ------------------------------ */
function play(fn: (ctx: AudioContext, out: AudioNode, t: number) => void): void {
  const n = manager.ensure();
  if (!n) return;
  fn(n.ctx, n.sfx, n.ctx.currentTime + 0.01);
}

/** 拾取进收纳盒：短促的泡泡音，槽位越靠后音调略高 */
export function playPick(trayLength: number): void {
  play((ctx, out, t) => {
    const base = 480 + Math.min(trayLength, 6) * 32;
    synthTone(ctx, out, t, { freq: base, to: base * 1.5, dur: 0.09, type: "sine", vol: 0.14, attack: 0.01, decay: true });
    synthTone(ctx, out, t + 0.01, { freq: base * 2, to: base * 2.4, dur: 0.05, type: "triangle", vol: 0.05, attack: 0.01, decay: true });
  });
}

/** 三消归位：上行琶音，连击越高整体升调 */
export function playClear(combo: number): void {
  play((ctx, out, t) => {
    const shift = Math.pow(2, (Math.min(combo - 1, 4) * 2) / 12);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      synthTone(ctx, out, t + i * 0.055, { freq: freq * shift, dur: 0.22, type: "triangle", vol: 0.17, attack: 0.012, decay: true });
      synthTone(ctx, out, t + i * 0.055, { freq: freq * shift * 2, dur: 0.12, type: "sine", vol: 0.05, attack: 0.012, decay: true });
    });
  });
}

/** 点到被压住的物品：低沉的「不行」提示 */
export function playDenied(): void {
  play((ctx, out, t) => {
    synthTone(ctx, out, t, { freq: 190, to: 130, dur: 0.12, type: "triangle", vol: 0.16, attack: 0.012, decay: true });
    synthTone(ctx, out, t + 0.1, { freq: 150, to: 105, dur: 0.14, type: "triangle", vol: 0.12, attack: 0.012, decay: true });
  });
}

/** 按钮 / 界面点击 */
export function playClick(): void {
  play((ctx, out, t) => {
    synthTone(ctx, out, t, { freq: 720, to: 880, dur: 0.05, type: "sine", vol: 0.07, attack: 0.01, decay: true });
  });
}

/** 通过一间房 */
export function playRoomClear(): void {
  play((ctx, out, t) => {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      synthTone(ctx, out, t + i * 0.09, { freq, dur: 0.3, type: "triangle", vol: 0.16, attack: 0.012, decay: true });
      synthTone(ctx, out, t + i * 0.09, { freq: freq / 2, dur: 0.32, type: "sine", vol: 0.08, attack: 0.012, decay: true });
    });
  });
}

/** 全部整理完成 */
export function playWin(): void {
  play((ctx, out, t) => {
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
      synthTone(ctx, out, t + delay, { freq, dur: 0.42, type: "triangle", vol: 0.17, attack: 0.012, decay: true });
      synthTone(ctx, out, t + delay, { freq: freq / 2, dur: 0.42, type: "sine", vol: 0.09, attack: 0.012, decay: true });
    }
  });
}

/** 收纳盒放满，挑战失败 */
export function playLose(): void {
  play((ctx, out, t) => {
    const notes = [392, 329.63, 261.63, 196];
    notes.forEach((freq, i) => {
      synthTone(ctx, out, t + i * 0.13, { freq, to: freq * 0.94, dur: 0.28, type: "triangle", vol: 0.15, attack: 0.012, decay: true });
    });
  });
}

export function startBgm(): void {
  manager.startBgm();
}

export function setScene(next: AudioScene): void {
  manager.setScene(next);
}

export function unlockAudio(): void {
  manager.unlock();
}

export function setAudioMuted(value: boolean): void {
  manager.setMuted(value);
}

export function isAudioMuted(): boolean {
  return manager.isMuted();
}
