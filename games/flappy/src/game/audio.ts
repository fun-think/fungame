/** 音频：WebAudio 实时合成音效与循环背景音乐（零音频资源）。 */
import {
  SynthAudioManager,
  type AudioScene,
  bassNote,
  bellNote,
  epianoNote,
  fluteNote,
  hat,
  kick,
  noteFreq,
  padChord,
  rim,
  shaker,
  synthNoise,
  synthTone,
} from "@fungame/game-sdk";

export type { AudioScene };
export type SfxName = "flap" | "score" | "hit" | "die" | "start" | "best";

/* ------------------------- BGM：Wingdash Breeze（F 大调，116 BPM） ------------------------- */
interface Chord {
  root: string;
  pad: string[];
  arp: string[];
}

const CH: Record<string, Chord> = {
  F: { root: "F2", pad: ["F3", "A3", "C4"], arp: ["F4", "A4", "C5", "A4"] },
  Dm: { root: "D2", pad: ["D3", "F3", "A3"], arp: ["D4", "F4", "A4", "F4"] },
  Bb: { root: "Bb2", pad: ["Bb3", "D4", "F4"], arp: ["Bb3", "D4", "F4", "D4"] },
  C: { root: "C3", pad: ["C4", "E4", "G4"], arp: ["C4", "E4", "G4", "E4"] },
};
const PROG = ["F", "Dm", "Bb", "C", "F", "Dm", "Bb", "C", "F", "Dm", "Bb", "C", "F", "Dm", "Bb", "C"];
const EP_PAT = [0, 1, 2, 3, 2, 1, 2, 3];

type Ev = [number, string, number];
const MELODY_EVENTS: Ev[] = [
  [0, "C5", 0.5], [0.5, "F5", 0.5], [1, "A5", 1], [2, "G5", 0.5], [2.5, "F5", 0.5], [3, "C5", 1],
  [4, "D5", 0.5], [4.5, "F5", 0.5], [5, "A5", 0.5], [5.5, "G5", 0.5], [6, "F5", 1], [7, "D5", 1],
  [8, "D5", 0.5], [8.5, "F5", 0.5], [9, "A5", 0.5], [9.5, "G5", 0.5], [10, "F5", 0.5], [10.5, "D5", 0.5], [11, "Bb4", 1],
  [12, "C5", 0.5], [12.5, "E5", 0.5], [13, "G5", 1], [14, "F5", 0.5], [14.5, "E5", 0.5], [15, "C5", 1],
  [16, "A5", 0.5], [16.5, "C6", 1], [17.5, "A5", 0.5], [18, "G5", 0.5], [18.5, "F5", 0.5], [19, "A5", 1],
  [20, "F5", 0.5], [20.5, "E5", 0.5], [21, "D5", 1], [22, "F5", 0.5], [22.5, "A5", 0.5], [23, "G5", 1],
  [24, "D5", 0.5], [24.5, "F5", 0.5], [25, "G5", 0.5], [25.5, "A5", 0.5], [26, "Bb5", 1], [27, "A5", 0.5], [27.5, "G5", 0.5],
  [28, "E5", 0.5], [28.5, "G5", 0.5], [29, "C6", 1], [30, "A5", 0.5], [30.5, "G5", 0.5], [31, "E5", 1],
  [32, "C5", 0.5], [32.5, "F5", 0.5], [33, "A5", 1], [34, "G5", 0.5], [34.5, "F5", 0.5], [35, "C5", 1],
  [36, "D5", 0.5], [36.5, "F5", 0.5], [37, "A5", 0.5], [37.5, "G5", 0.5], [38, "F5", 1], [39, "D5", 1],
  [40, "D5", 0.5], [40.5, "F5", 0.5], [41, "A5", 0.5], [41.5, "G5", 0.5], [42, "F5", 0.5], [42.5, "D5", 0.5], [43, "Bb4", 1],
  [44, "C5", 0.5], [44.5, "E5", 0.5], [45, "G5", 1], [46, "F5", 0.5], [46.5, "E5", 0.5], [47, "C5", 1],
  [48, "C5", 0.5], [48.5, "F5", 0.5], [49, "A5", 1], [50, "G5", 0.5], [50.5, "F5", 0.5], [51, "C5", 1],
  [52, "D5", 0.5], [52.5, "F5", 0.5], [53, "A5", 0.5], [53.5, "G5", 0.5], [54, "F5", 1], [55, "D5", 1],
  [56, "D5", 0.5], [56.5, "F5", 0.5], [57, "A5", 0.5], [57.5, "G5", 0.5], [58, "F5", 0.5], [58.5, "D5", 0.5], [59, "Bb4", 1],
  [60, "C5", 0.5], [60.5, "E5", 0.5], [61, "G5", 0.5], [61.5, "F5", 0.5], [62, "E5", 0.5], [62.5, "D5", 0.5], [63, "C5", 1],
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

function scheduleMusic(ctx: AudioContext, out: AudioNode, step: number, time: number, sd: number): void {
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const chord = CH[PROG[bar]];
  const beat = sd * 4;
  const root = noteFreq(chord.root);

  if (s === 0 || s === 8) kick(ctx, out, time, { vol: 0.34, f0: 130, f1: 48, dur: 0.3 });
  if (s === 4 || s === 12) rim(ctx, out, time, { vol: 0.22 });
  if (s === 2 || s === 6 || s === 10 || s === 14) {
    shaker(ctx, out, time, { vol: 0.14, pan: -0.3 });
    hat(ctx, out, time, { vol: 0.075, pan: 0.25 });
  }
  if (s === 3 || s === 7 || s === 11 || s === 15) shaker(ctx, out, time, { vol: 0.05, pan: -0.15 });

  if (s === 0) bassNote(ctx, out, time, { freq: root, dur: 1.6 * beat, kind: "sine", vol: 0.36 });
  if (s === 10) bassNote(ctx, out, time, { freq: root * 1.5, dur: 1.0 * beat, kind: "sine", vol: 0.28 });

  if (s % 2 === 0) {
    const i = s / 2;
    const idx = EP_PAT[i] % chord.arp.length;
    epianoNote(ctx, out, time, {
      freq: noteFreq(chord.arp[idx]) * 2,
      dur: 0.5,
      vol: 0.11,
      pan: i % 2 ? 0.3 : -0.3,
    });
  }

  if (s === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 16 * 1.02,
      vol: 0.12,
      cutoff: 1050,
      attack: 0.25,
      release: 0.35,
    });
  }

  const hits = MELODY.get(step);
  if (hits) {
    for (const [, name, beats] of hits) {
      const freq = noteFreq(name);
      fluteNote(ctx, out, time, { freq, dur: Math.max(0.14, beats * beat * 0.9 + 0.06), vol: 0.26, pan: 0.08, vibrato: 0.005 });
      if (beats >= 1) bellNote(ctx, out, time, { freq: freq * 2, dur: 0.8, vol: 0.075, pan: -0.2 });
    }
  }
}

const manager = new SynthAudioManager({
  masterGain: 0.9,
  musicLevel: 0.5,
  bgmGain: { menu: 0.26, playing: 0.23, paused: 0.06, over: 0.15 },
  scene: "menu",
  music: { bpm: 116, bars: 16, schedule: scheduleMusic },
});

/* ------------------------------ 音效（实时合成） ------------------------------ */
const SFX: Record<SfxName, () => void> = {
  /** 拍翅：短促的下扫气流声 + 一点点「噗」的胸腔音 */
  flap() {
    const n = manager.ensure();
    if (!n) return;
    const t = n.ctx.currentTime + 0.01;
    synthNoise(n.ctx, n.sfx, t, { dur: 0.14, vol: 0.16, type: "bandpass", f0: 1300, f1: 320, q: 1.1, attack: 0.015 });
    synthTone(n.ctx, n.sfx, t, { freq: 420, to: 200, dur: 0.1, type: "triangle", vol: 0.07, attack: 0.01, decay: true });
  },
  /** 过关计分：两个上行音 */
  score() {
    const n = manager.ensure();
    if (!n) return;
    const t = n.ctx.currentTime + 0.01;
    synthTone(n.ctx, n.sfx, t, { freq: 990, dur: 0.09, type: "sine", vol: 0.12, attack: 0.01, decay: true });
    synthTone(n.ctx, n.sfx, t + 0.08, { freq: 1320, dur: 0.12, type: "sine", vol: 0.12, attack: 0.01, decay: true });
  },
  /** 撞击：闷响 + 低频撞击 */
  hit() {
    const n = manager.ensure();
    if (!n) return;
    const t = n.ctx.currentTime + 0.01;
    synthNoise(n.ctx, n.sfx, t, { dur: 0.16, vol: 0.3, type: "lowpass", f0: 1600, f1: 180, q: 0.9, attack: 0.012 });
    synthTone(n.ctx, n.sfx, t, { freq: 170, to: 52, dur: 0.22, type: "square", vol: 0.24, attack: 0.008, decay: true, cutoff: 1200 });
  },
  /** 死亡下坠音 */
  die() {
    const n = manager.ensure();
    if (!n) return;
    const t = n.ctx.currentTime + 0.01;
    synthTone(n.ctx, n.sfx, t + 0.14, { freq: 620, to: 80, dur: 0.55, type: "sawtooth", vol: 0.13, attack: 0.012, decay: true });
  },
  /** 开局 */
  start() {
    const n = manager.ensure();
    if (!n) return;
    const t = n.ctx.currentTime + 0.01;
    synthTone(n.ctx, n.sfx, t, { freq: 660, to: 990, dur: 0.1, type: "triangle", vol: 0.1, attack: 0.01, decay: true });
  },
  /** 打破最高分 */
  best() {
    const n = manager.ensure();
    if (!n) return;
    const t = n.ctx.currentTime + 0.01;
    [880, 1174, 1568].forEach((freq, i) => {
      synthTone(n.ctx, n.sfx, t + i * 0.09, { freq, dur: 0.18, type: "sine", vol: 0.11, attack: 0.012, decay: true });
    });
  },
};

export const sfx = {
  setMuted(value: boolean): void {
    manager.setMuted(value);
  },
  isMuted(): boolean {
    return manager.isMuted();
  },
  startBgm(): void {
    manager.startBgm();
  },
  setScene(next: AudioScene): void {
    manager.setScene(next);
  },
  flap(): void {
    SFX.flap();
  },
  score(): void {
    SFX.score();
  },
  hit(): void {
    SFX.hit();
  },
  die(): void {
    SFX.die();
  },
  start(): void {
    SFX.start();
  },
  best(): void {
    SFX.best();
  },
  /** 解锁：预热音频上下文（在第一次用户手势里调用） */
  unlock(): void {
    manager.unlock();
  },
};
