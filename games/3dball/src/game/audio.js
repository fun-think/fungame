/** 音频：WebAudio 实时合成音效与循环背景音乐（零音频资源）。 */
import {
  SynthAudioManager,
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
} from '@fungame/game-sdk'

/* ------------------------- BGM：Cosmic Roll（A 小调，126 BPM） ------------------------- */
const CH = {
  Am: { root: 'A2', pad: ['A3', 'C4', 'E4'], arp: ['A4', 'C5', 'E5', 'A5'] },
  F: { root: 'F2', pad: ['F3', 'A3', 'C4'], arp: ['F4', 'A4', 'C5', 'F5'] },
  C: { root: 'C3', pad: ['C4', 'E4', 'G4'], arp: ['C5', 'E5', 'G5', 'C6'] },
  G: { root: 'G2', pad: ['G3', 'B3', 'D4'], arp: ['G4', 'B4', 'D5', 'G5'] },
}
const PROG = ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G']
const ARP_PAT = [0, 1, 2, 3, 2, 1, 0, 2, 1, 2, 3, 2, 3, 2, 1, 0]
const BASS_MUL = [1, 1, 2, 1, 1, 2, 1.5, 2]

const LEAD_EVENTS = [
  [0, 'E5', 0.5], [0.5, 'A5', 0.5], [1, 'G5', 0.5], [1.5, 'E5', 0.5], [2, 'D5', 0.5], [2.5, 'E5', 0.5], [3, 'C5', 1],
  [4, 'A4', 0.5], [4.5, 'C5', 0.5], [5, 'E5', 1], [6, 'D5', 0.5], [6.5, 'C5', 0.5], [7, 'D5', 1],
  [8, 'E5', 0.5], [8.5, 'G5', 0.5], [9, 'A5', 1], [10, 'G5', 0.5], [10.5, 'E5', 0.5], [11, 'D5', 1],
  [12, 'G5', 0.5], [12.5, 'E5', 0.5], [13, 'D5', 0.5], [13.5, 'E5', 0.5], [14, 'G5', 1.5],
  [16, 'E5', 0.5], [16.5, 'A5', 0.5], [17, 'G5', 0.5], [17.5, 'E5', 0.5], [18, 'D5', 0.5], [18.5, 'E5', 0.5], [19, 'C5', 1],
  [20, 'A4', 0.5], [20.5, 'C5', 0.5], [21, 'E5', 1], [22, 'D5', 0.5], [22.5, 'C5', 0.5], [23, 'E5', 1],
  [24, 'E5', 0.5], [24.5, 'G5', 0.5], [25, 'A5', 1], [26, 'C6', 0.5], [26.5, 'A5', 0.5], [27, 'G5', 1],
  [28, 'G5', 0.5], [28.5, 'E5', 0.5], [29, 'D5', 0.5], [29.5, 'E5', 0.5], [30, 'B4', 1], [31, 'D5', 0.5], [31.5, 'E5', 0.5],
  [32, 'A5', 0.5], [32.5, 'G5', 0.5], [33, 'E5', 0.5], [33.5, 'D5', 0.5], [34, 'E5', 0.5], [34.5, 'G5', 0.5], [35, 'A5', 1],
  [36, 'A5', 0.5], [36.5, 'G5', 0.5], [37, 'E5', 1], [38, 'D5', 0.5], [38.5, 'C5', 0.5], [39, 'A4', 1],
  [40, 'G5', 0.5], [40.5, 'E5', 0.5], [41, 'G5', 0.5], [41.5, 'A5', 0.5], [42, 'C6', 1], [43, 'A5', 1],
  [44, 'G5', 0.5], [44.5, 'D5', 0.5], [45, 'E5', 0.5], [45.5, 'G5', 0.5], [46, 'D5', 1], [47, 'G5', 0.5], [47.5, 'A5', 0.5],
  [48, 'E5', 0.5], [48.5, 'A5', 0.5], [49, 'G5', 0.5], [49.5, 'E5', 0.5], [50, 'D5', 0.5], [50.5, 'E5', 0.5], [51, 'C5', 1],
  [52, 'A4', 0.5], [52.5, 'C5', 0.5], [53, 'E5', 1], [54, 'D5', 0.5], [54.5, 'C5', 0.5], [55, 'D5', 1],
  [56, 'G5', 0.5], [56.5, 'A5', 0.5], [57, 'G5', 0.5], [57.5, 'E5', 0.5], [58, 'D5', 0.5], [58.5, 'E5', 0.5], [59, 'G5', 1],
  [60, 'E5', 0.5], [60.5, 'D5', 0.5], [61, 'C5', 0.5], [61.5, 'D5', 0.5], [62, 'E5', 1], [63, 'A4', 0.5], [63.5, 'C5', 0.5],
]
const LEAD = byStep(LEAD_EVENTS)
const SPARKLES = [[0, 'A5'], [16, 'A5'], [32, 'E5'], [48, 'A5'], [8, 'C6'], [40, 'C6']]
const SPARKLE_STEPS = new Map(SPARKLES.map(([beat, name]) => [Math.round(beat * 4), name]))

function byStep(events) {
  const map = new Map()
  for (const e of events) {
    const s = Math.round(e[0] * 4)
    const list = map.get(s)
    if (list) list.push(e)
    else map.set(s, [e])
  }
  return map
}

function scheduleMusic(ctx, out, step, time, sd) {
  const bar = Math.floor(step / 16)
  const s = step % 16
  const chord = CH[PROG[bar]]
  const beat = sd * 4
  const root = noteFreq(chord.root)

  if (s % 4 === 0) kick(ctx, out, time, { vol: 0.55 })
  if (s === 4 || s === 12) {
    clap(ctx, out, time, { vol: 0.22 })
    snare(ctx, out, time, { vol: 0.12 })
  }
  if (s % 2 === 0) {
    const i = s / 2
    const open = i === 7 && bar % 2 === 1
    hat(ctx, out, time, { vol: open ? 0.2 : i % 2 ? 0.18 : 0.08, open, pan: 0.25 })
  }
  if (s % 2 === 1) shaker(ctx, out, time, { vol: 0.11, pan: -0.3 })

  if (s % 2 === 0) {
    bassNote(ctx, out, time, { freq: root * BASS_MUL[s / 2], dur: sd * 2 * 0.9, kind: 'synth', vol: 0.4 })
  }

  pluckNote(ctx, out, time, {
    freq: noteFreq(chord.arp[ARP_PAT[s]]),
    dur: 0.32,
    vol: 0.16,
    pan: s % 2 ? 0.38 : -0.38,
    bright: 0.66,
  })

  if (s === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 16 * 1.02,
      vol: 0.12,
      cutoff: 850,
      attack: 0.18,
      release: 0.3,
    })
    if (bar === 0) {
      padChord(ctx, out, time, {
        freqs: [noteFreq('A4'), noteFreq('E5')],
        dur: beat * 8,
        vol: 0.05,
        cutoff: 1400,
        attack: 1.2,
        release: 1.5,
      })
    }
  }

  const hits = LEAD.get(step)
  if (hits) {
    for (const [, name, beats] of hits) {
      chipLeadNote(ctx, out, time, {
        freq: noteFreq(name),
        dur: Math.max(0.08, beats * beat * 0.9 + 0.05),
        vol: 0.23,
        pan: 0.08,
        bright: 5200,
        vibrato: 0.004,
      })
    }
  }

  const sparkle = SPARKLE_STEPS.get(step)
  if (sparkle) bellNote(ctx, out, time, { freq: noteFreq(sparkle), dur: 1.1, vol: 0.12, pan: -0.3 })
}

const manager = new SynthAudioManager({
  masterGain: 0.9,
  musicLevel: 0.62,
  bgmGain: { menu: 0.26, playing: 0.22, paused: 0.08, over: 0.15 },
  scene: 'menu',
  music: { bpm: 126, bars: 16, schedule: scheduleMusic },
})

/* ------------------------------ 音效（实时合成） ------------------------------ */
const SFX = {
  jump() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    synthTone(ctx, n.sfx, t, { freq: 300, to: 720, dur: 0.18, type: 'sine', vol: 0.38, attack: 0.005, decay: true })
    synthTone(ctx, n.sfx, t, { freq: 600, to: 1180, dur: 0.13, type: 'triangle', vol: 0.12, attack: 0.004, decay: true })
    kick(ctx, n.sfx, t, { vol: 0.14, f0: 125, f1: 55, dur: 0.11 })
  },
  coin() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    bellNote(ctx, n.sfx, t, { freq: noteFreq('B5'), dur: 0.25, vol: 0.28 })
    bellNote(ctx, n.sfx, t + 0.065, { freq: noteFreq('E6'), dur: 0.45, vol: 0.48 })
    synthTone(ctx, n.sfx, t + 0.065, { freq: 2093, to: 2637, dur: 0.12, type: 'sine', vol: 0.08, decay: true })
  },
  spring() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    synthTone(ctx, n.sfx, t, { freq: 185, to: 530, dur: 0.34, type: 'triangle', vol: 0.4, attack: 0.005, release: 0.16, vibrato: 0.12, vibratoRate: 14 })
    synthTone(ctx, n.sfx, t, { freq: 370, to: 1060, dur: 0.3, type: 'sine', vol: 0.13, attack: 0.005, release: 0.14, vibrato: 0.1, vibratoRate: 14 })
    synthNoise(ctx, n.sfx, t, { dur: 0.12, vol: 0.09, type: 'bandpass', f0: 500, f1: 2500, attack: 0.004 })
  },
  land() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    kick(ctx, n.sfx, t, { vol: 0.45, f0: 110, f1: 48, dur: 0.16 })
    synthNoise(ctx, n.sfx, t, { dur: 0.1, vol: 0.1, type: 'lowpass', f0: 420, q: 0.6, attack: 0.003 })
  },
  boost() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    noiseSweep(ctx, n.sfx, t, { dur: 0.32, f0: 600, f1: 3400, vol: 0.3, q: 1.1 })
    synthTone(ctx, n.sfx, t, { freq: 220, to: 540, dur: 0.28, type: 'triangle', vol: 0.2, attack: 0.01, release: 0.15 })
  },
  gameover() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    const notes = [
      [0, 'A4', 0.24, 0.34],
      [0.16, 'F4', 0.24, 0.29],
      [0.32, 'D4', 0.28, 0.31],
      [0.48, 'A3', 0.62, 0.42],
    ]
    for (const [off, name, d, vol] of notes) {
      const f = noteFreq(name)
      synthTone(ctx, n.sfx, t + off, { freq: f, to: f * 0.98, dur: d, type: 'triangle', vol, attack: 0.006, release: 0.14, vibrato: 0.008 })
      synthTone(ctx, n.sfx, t + off, { freq: f, to: f * 0.98, dur: d * 0.9, type: 'sawtooth', vol: vol * 0.26, attack: 0.006, release: 0.12, cutoff: 1100, vibrato: 0.006 })
    }
    kick(ctx, n.sfx, t + 0.48, { vol: 0.34, f0: 85, f1: 36, dur: 0.32 })
    synthNoise(ctx, n.sfx, t + 0.42, { dur: 0.5, vol: 0.09, type: 'bandpass', f0: 300, f1: 1200, attack: 0.08 })
  },
  start() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    const notes = ['A4', 'C5', 'E5', 'A5']
    notes.forEach((name, i) => {
      const last = i === notes.length - 1
      const at = t + i * 0.07
      bellNote(ctx, n.sfx, at, { freq: noteFreq(name), dur: last ? 0.5 : 0.25, vol: last ? 0.42 : 0.28 })
      synthTone(ctx, n.sfx, at, { freq: noteFreq(name), dur: 0.3, type: 'triangle', vol: 0.16, attack: 0.005, release: 0.12 })
    })
    synthTone(ctx, n.sfx, t + 0.24, { freq: 1760, to: 2637, dur: 0.25, type: 'sine', vol: 0.07, attack: 0.004, decay: true })
  },
  ui() {
    const n = manager.ensure()
    if (!n) return
    const { ctx } = n
    const t = ctx.currentTime + 0.01
    synthTone(ctx, n.sfx, t, { freq: 880, to: 990, dur: 0.07, type: 'sine', vol: 0.26, attack: 0.004, decay: true })
    synthNoise(ctx, n.sfx, t, { dur: 0.03, vol: 0.05, type: 'highpass', f0: 3000, attack: 0.002 })
  },
}

export const audio = {
  unlock() {
    manager.unlock()
  },
  sfx(name) {
    const fn = SFX[name]
    if (fn) fn()
  },
  startBgm() {
    manager.startBgm()
  },
  setScene(scene) {
    manager.setScene(scene)
  },
  duck(seconds = 0.8, level = 0.08) {
    manager.duck(seconds, level)
  },
  setMuted(muted) {
    manager.setMuted(muted)
  },
  isMuted() {
    return manager.isMuted()
  },
  audioInfo() {
    return manager.audioInfo()
  },
}
