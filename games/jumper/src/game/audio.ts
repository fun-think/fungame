/** 音频：WebAudio 实时合成音效与循环背景音乐（零音频资源）。 */
import {
  SynthAudioManager,
  type AudioScene,
  bassNote,
  chipLeadNote,
  clap,
  hat,
  kick,
  noteFreq,
  padChord,
  pluckNote,
  shaker,
  synthTone,
  woodblock,
} from "@fungame/game-sdk";

export type { AudioScene };

/* ------------------------- BGM：Block Hop（D 大调，122 BPM） ------------------------- */
interface Chord {
  root: string;
  pad: string[];
  arp: string[];
}

const CH: Record<string, Chord> = {
  D: { root: "D3", pad: ["D4", "F#4", "A4"], arp: ["D5", "F#5", "A5", "F#5"] },
  Bm: { root: "B2", pad: ["B3", "D4", "F#4"], arp: ["B4", "D5", "F#5", "D5"] },
  G: { root: "G2", pad: ["G3", "B3", "D4"], arp: ["G4", "B4", "D5", "B4"] },
  A: { root: "A2", pad: ["A3", "C#4", "E4"], arp: ["A4", "C#5", "E5", "C#5"] },
};
const PROG = ["D", "Bm", "G", "A", "D", "Bm", "G", "A", "D", "Bm", "G", "A", "D", "Bm", "G", "A"];
const ARP_PAT = [0, 1, 2, 3, 2, 1, 0, 2, 1, 3, 2, 1, 2, 0, 1, 3];
const WOOD_STEPS = new Map<number, number>([
  [3, 1150],
  [6, 1350],
  [11, 1150],
  [14, 1350],
]);
const BASS_BY_STEP = new Map<number, { mul: number; beats: number }>([
  [0, { mul: 1, beats: 0.4 }],
  [2, { mul: 1, beats: 0.34 }],
  [6, { mul: 1.5, beats: 0.34 }],
  [8, { mul: 1, beats: 0.4 }],
  [10, { mul: 2, beats: 0.34 }],
  [14, { mul: 1.5, beats: 0.34 }],
]);

type Ev = [number, string, number];
const MELODY_EVENTS: Ev[] = [
  [0, "F#5", 0.5], [0.5, "A5", 0.5], [1, "A5", 0.5], [1.5, "F#5", 0.5], [2, "E5", 0.5], [2.5, "F#5", 0.5], [3, "A5", 1],
  [4, "B4", 0.5], [4.5, "D5", 0.5], [5, "F#5", 1], [6, "E5", 0.5], [6.5, "D5", 0.5], [7, "B4", 1],
  [8, "G5", 0.5], [8.5, "B5", 0.5], [9, "A5", 0.5], [9.5, "G5", 0.5], [10, "F#5", 0.5], [10.5, "E5", 0.5], [11, "D5", 1],
  [12, "E5", 0.5], [12.5, "A5", 0.5], [13, "G5", 0.5], [13.5, "E5", 0.5], [14, "D5", 0.5], [14.5, "E5", 0.5], [15, "A5", 1],
  [16, "D5", 0.5], [16.5, "F#5", 0.5], [17, "A5", 1], [18, "F#5", 0.5], [18.5, "E5", 0.5], [19, "D5", 1],
  [20, "B4", 0.5], [20.5, "D5", 0.5], [21, "F#5", 0.5], [21.5, "A5", 0.5], [22, "F#5", 1], [23, "E5", 0.5], [23.5, "D5", 0.5],
  [24, "G5", 0.5], [24.5, "A5", 0.5], [25, "B5", 1], [26, "A5", 0.5], [26.5, "G5", 0.5], [27, "E5", 1],
  [28, "E5", 0.5], [28.5, "F#5", 0.5], [29, "E5", 0.5], [29.5, "D5", 0.5], [30, "E5", 1], [31, "A4", 1],
  [32, "F#5", 0.5], [32.5, "A5", 0.5], [33, "A5", 0.5], [33.5, "F#5", 0.5], [34, "E5", 0.5], [34.5, "F#5", 0.5], [35, "A5", 1],
  [36, "B4", 0.5], [36.5, "D5", 0.5], [37, "F#5", 1], [38, "E5", 0.5], [38.5, "D5", 0.5], [39, "B4", 1],
  [40, "G5", 0.5], [40.5, "B5", 0.5], [41, "A5", 0.5], [41.5, "G5", 0.5], [42, "F#5", 0.5], [42.5, "E5", 0.5], [43, "D5", 1],
  [44, "E5", 0.5], [44.5, "A5", 0.5], [45, "G5", 0.5], [45.5, "E5", 0.5], [46, "D5", 0.5], [46.5, "E5", 0.5], [47, "A5", 1],
  [48, "F#5", 0.5], [48.5, "A5", 0.5], [49, "A5", 0.5], [49.5, "F#5", 0.5], [50, "E5", 0.5], [50.5, "F#5", 0.5], [51, "A5", 1],
  [52, "B4", 0.5], [52.5, "D5", 0.5], [53, "F#5", 1], [54, "E5", 0.5], [54.5, "D5", 0.5], [55, "B4", 1],
  [56, "G5", 0.5], [56.5, "B5", 0.5], [57, "A5", 0.5], [57.5, "G5", 0.5], [58, "F#5", 0.5], [58.5, "E5", 0.5], [59, "D5", 1],
  [60, "E5", 0.5], [60.5, "F#5", 0.5], [61, "A5", 0.5], [61.5, "G5", 0.5], [62, "F#5", 0.5], [62.5, "E5", 0.5], [63, "D5", 1],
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

  if (s === 0 || s === 8) kick(ctx, out, time, { vol: 0.46, f0: 150, f1: 48, dur: 0.3 });
  if (s === 14) kick(ctx, out, time, { vol: 0.22, f0: 135, f1: 55, dur: 0.18 });
  if (s === 4 || s === 12) clap(ctx, out, time, { vol: 0.24 });
  const wood = WOOD_STEPS.get(s);
  if (wood) woodblock(ctx, out, time, { freq: wood, vol: 0.16, pan: 0.3, dur: 0.065 });
  shaker(ctx, out, time, { vol: s % 4 === 0 ? 0.11 : 0.065, pan: -0.32 });
  if (s === 2 || s === 6 || s === 10 || s === 14) hat(ctx, out, time, { vol: 0.09, pan: 0.2 });

  const bass = BASS_BY_STEP.get(s);
  if (bass) {
    bassNote(ctx, out, time, { freq: root * bass.mul, dur: bass.beats * beat * 0.92, kind: "tri", vol: 0.38 });
  }

  pluckNote(ctx, out, time, {
    freq: noteFreq(chord.arp[ARP_PAT[s]]),
    dur: 0.28,
    vol: 0.16,
    pan: s % 2 ? 0.4 : -0.4,
    bright: 0.72,
  });

  if (s === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 16 * 1.02,
      vol: 0.1,
      cutoff: 1000,
      attack: 0.2,
      release: 0.3,
    });
  }

  const hits = MELODY.get(step);
  if (hits) {
    for (const [beatPos, name, beats] of hits) {
      const freq = noteFreq(name);
      const dur = Math.max(0.08, beats * beat * 0.9 + 0.05);
      chipLeadNote(ctx, out, time, { freq, dur, vol: 0.23, pan: 0.08, bright: 5200, vibrato: 0.004 });
      if (beats >= 0.5 && beatPos % 2 === 0) {
        pluckNote(ctx, out, time, { freq: freq * 2, dur, vol: 0.07, pan: -0.25, bright: 0.6 });
      }
    }
  }
}

const manager = new SynthAudioManager({
  masterGain: 0.55,
  musicLevel: 0.82,
  bgmGain: { menu: 0.44, playing: 0.38, paused: 0.12, over: 0.28 },
  scene: "menu",
  music: { bpm: 122, bars: 16, schedule: scheduleMusic },
});

/* ------------------------------ 音效（实时合成） ------------------------------ */
function tone(o: {
  from: number;
  to?: number;
  duration: number;
  volume?: number;
  type?: OscillatorType;
  delay?: number;
}): void {
  const n = manager.ensure();
  if (!n) return;
  const { from, to = from, duration, volume = 0.08, type = "sine", delay = 0 } = o;
  synthTone(n.ctx, n.sfx, n.ctx.currentTime + 0.01 + delay, {
    freq: from,
    to,
    dur: duration,
    type,
    vol: volume,
    attack: 0.012,
    decay: true,
  });
}

let chargeVoice: { osc: OscillatorNode; gain: GainNode } | null = null;

export function unlockAudio(): void {
  manager.unlock();
  manager.startBgm();
}

export function setMuted(value: boolean): void {
  manager.setMuted(value);
  if (value) stopCharge();
}

export function startBgm(): void {
  manager.startBgm();
}

export function setBgmScene(next: AudioScene): void {
  manager.setScene(next);
}

export function playStart(): void {
  tone({ from: 523.25, duration: 0.16, volume: 0.06, type: "triangle" });
  tone({ from: 659.25, duration: 0.2, volume: 0.06, delay: 0.08, type: "triangle" });
  tone({ from: 783.99, duration: 0.32, volume: 0.055, delay: 0.16, type: "sine" });
}

export function playJump(power: number): void {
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

export function playLand(perfect: boolean): void {
  tone({ from: 160, to: 62, duration: 0.2, volume: 0.12, type: "sine" });
  tone({ from: 92, to: 54, duration: 0.12, volume: 0.05, type: "triangle" });
  if (perfect) {
    tone({ from: 880, duration: 0.24, volume: 0.055, type: "sine", delay: 0.02 });
    tone({ from: 1318.5, duration: 0.42, volume: 0.05, type: "sine", delay: 0.1 });
  }
}

/** 掉落撞到平台侧面/顶面的闷响，比正常落地点更短、更硬。 */
export function playBump(): void {
  tone({ from: 128, to: 52, duration: 0.16, volume: 0.09, type: "sine" });
  tone({ from: 74, to: 42, duration: 0.12, volume: 0.045, type: "triangle" });
}

export function playFail(): void {
  tone({ from: 220, to: 70, duration: 0.5, volume: 0.075, type: "sawtooth" });
  tone({ from: 110, to: 42, duration: 0.6, volume: 0.06, type: "triangle", delay: 0.05 });
}

export function startCharge(): void {
  if (manager.isMuted()) return;
  const n = manager.ensure();
  if (!n) return;
  stopCharge();
  try {
    const osc = n.ctx.createOscillator();
    const gain = n.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = 150;
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(n.sfx);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.026, n.ctx.currentTime + 0.08);
    chargeVoice = { osc, gain };
  } catch {
    chargeVoice = null;
  }
}

export function setChargeLevel(power: number): void {
  const n = manager.nodes();
  if (!chargeVoice || !n) return;
  const p = Math.min(1, Math.max(0, power));
  chargeVoice.osc.frequency.setTargetAtTime(150 + p * 330, n.ctx.currentTime, 0.03);
  chargeVoice.gain.gain.setTargetAtTime(0.02 + p * 0.012, n.ctx.currentTime, 0.05);
}

export function stopCharge(): void {
  const voice = chargeVoice;
  chargeVoice = null;
  const n = manager.nodes();
  if (!voice || !n) return;
  try {
    const now = n.ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setTargetAtTime(0.0001, now, 0.03);
    voice.osc.stop(now + 0.12);
  } catch {
    // 已经停止过了
  }
}
