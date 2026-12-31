/** 音频：WebAudio 实时合成音效与循环背景音乐（零音频资源）。 */
import {
  SynthAudioManager,
  bassNote,
  clap,
  kick,
  marimbaNote,
  noteFreq,
  padChord,
  shaker,
  steelNote,
  synthNoise,
  synthTone,
  tom,
  woodblock,
} from '@fungame/game-sdk'

/* ------------------------- BGM：Juicy Samba（G 大调，128 BPM） ------------------------- */
const CH = {
  G: { root: 'G2', pad: ['G3', 'B3', 'D4'], mar: ['G3', 'B3', 'D4', 'G4'] },
  Em: { root: 'E2', pad: ['E3', 'G3', 'B3'], mar: ['E3', 'G3', 'B3', 'E4'] },
  C: { root: 'C3', pad: ['C4', 'E4', 'G4'], mar: ['C4', 'E4', 'G4', 'C5'] },
  D: { root: 'D3', pad: ['D4', 'F#4', 'A4'], mar: ['D4', 'F#4', 'A4', 'D5'] },
}
const PROG = ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D']
const MAR_PAT = [0, 1, 2, 3, 2, 1, 2, 1]
const WOOD_STEPS = new Map([
  [3, 1150],
  [6, 900],
  [11, 1150],
  [14, 900],
])
const BASS_STEPS = new Map([
  [0, { mul: 1, beats: 0.42 }],
  [3, { mul: 1, beats: 0.34 }],
  [6, { mul: 2, beats: 0.3 }],
  [8, { mul: 1, beats: 0.42 }],
  [11, { mul: 1.5, beats: 0.34 }],
  [14, { mul: 2, beats: 0.3 }],
])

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

const MELODY = byStep([
  [0, 'B4', 0.5], [0.5, 'D5', 0.5], [1, 'G5', 1], [2, 'D5', 0.5], [2.5, 'B4', 0.5], [3, 'D5', 1],
  [4, 'E5', 0.5], [4.5, 'G5', 0.5], [5, 'B5', 1], [6, 'G5', 0.5], [6.5, 'E5', 0.5], [7, 'D5', 1],
  [8, 'C5', 0.5], [8.5, 'E5', 0.5], [9, 'G5', 0.5], [9.5, 'E5', 0.5], [10, 'D5', 0.5], [10.5, 'C5', 0.5], [11, 'E5', 1],
  [12, 'D5', 0.5], [12.5, 'F#5', 0.5], [13, 'A5', 0.5], [13.5, 'F#5', 0.5], [14, 'D5', 1.5],
  [16, 'G5', 0.5], [16.5, 'B5', 0.5], [17, 'B5', 1], [18, 'A5', 0.5], [18.5, 'G5', 0.5], [19, 'D5', 1],
  [20, 'E5', 0.5], [20.5, 'G5', 0.5], [21, 'B5', 1], [22, 'A5', 0.5], [22.5, 'G5', 0.5], [23, 'E5', 1],
  [24, 'G5', 0.5], [24.5, 'E5', 0.5], [25, 'C5', 0.5], [25.5, 'E5', 0.5], [26, 'G5', 0.5], [26.5, 'A5', 0.5], [27, 'G5', 1],
  [28, 'F#5', 0.5], [28.5, 'A5', 0.5], [29, 'A5', 1], [30, 'G5', 0.5], [30.5, 'F#5', 0.5], [31, 'E5', 1],
  [32, 'B4', 0.5], [32.5, 'D5', 0.5], [33, 'G5', 1], [34, 'D5', 0.5], [34.5, 'B4', 0.5], [35, 'D5', 1],
  [36, 'E5', 0.5], [36.5, 'G5', 0.5], [37, 'B5', 1], [38, 'G5', 0.5], [38.5, 'E5', 0.5], [39, 'D5', 1],
  [40, 'C5', 0.5], [40.5, 'E5', 0.5], [41, 'G5', 0.5], [41.5, 'E5', 0.5], [42, 'D5', 0.5], [42.5, 'C5', 0.5], [43, 'E5', 1],
  [44, 'D5', 0.5], [44.5, 'F#5', 0.5], [45, 'A5', 0.5], [45.5, 'F#5', 0.5], [46, 'D5', 1.5],
  [48, 'B4', 0.5], [48.5, 'D5', 0.5], [49, 'G5', 1], [50, 'B5', 0.5], [50.5, 'A5', 0.5], [51, 'G5', 1],
  [52, 'E5', 0.5], [52.5, 'G5', 0.5], [53, 'B5', 0.5], [53.5, 'A5', 0.5], [54, 'G5', 1], [55, 'E5', 1],
  [56, 'C5', 0.5], [56.5, 'E5', 0.5], [57, 'G5', 0.5], [57.5, 'E5', 0.5], [58, 'D5', 0.5], [58.5, 'C5', 0.5], [59, 'E5', 1],
  [60, 'D5', 0.5], [60.5, 'E5', 0.5], [61, 'F#5', 0.5], [61.5, 'A5', 0.5], [62, 'D5', 1.5],
])

function scheduleMusic(ctx, out, step, time, sd) {
  const bar = Math.floor(step / 16)
  const s = step % 16
  const chord = CH[PROG[bar]]
  const beat = sd * 4
  const root = noteFreq(chord.root)

  if (s === 0 || s === 8) kick(ctx, out, time, { vol: 0.42, f0: 145, f1: 48, dur: 0.3 })
  if (s === 4 || s === 12) clap(ctx, out, time, { vol: 0.2 })

  const shVol = s % 4 === 0 ? 0.14 : s % 2 === 1 ? 0.08 : 0.05
  shaker(ctx, out, time, { vol: shVol, pan: -0.33 })
  const wood = WOOD_STEPS.get(s)
  if (wood) woodblock(ctx, out, time, { freq: wood, vol: 0.17, pan: 0.28, dur: 0.06 })
  if (bar % 2 === 1) {
    if (s === 6) tom(ctx, out, time, { freq: 165, vol: 0.2, pan: -0.15, dur: 0.2 })
    if (s === 13) tom(ctx, out, time, { freq: 135, vol: 0.2, pan: -0.15, dur: 0.2 })
  }
  if (s === 15) shaker(ctx, out, time, { vol: 0.08, pan: 0.2 })

  const bass = BASS_STEPS.get(s)
  if (bass) {
    bassNote(ctx, out, time, { freq: root * bass.mul, dur: bass.beats * beat * 0.95, kind: 'tri', vol: 0.34 })
  }

  if (s % 2 === 0) {
    const i = s / 2
    const f = noteFreq(chord.mar[MAR_PAT[i]]) * 2
    marimbaNote(ctx, out, time, { freq: f, dur: 0.32, vol: 0.11, pan: i % 2 === 0 ? -0.34 : -0.22, bright: 1.0 })
  }

  if (s === 0) {
    padChord(ctx, out, time, {
      freqs: chord.pad.map((n) => noteFreq(n)),
      dur: sd * 16 * 1.02,
      vol: 0.075,
      cutoff: 950,
      attack: 0.2,
      release: 0.3,
    })
  }

  const hits = MELODY.get(step)
  if (hits) {
    for (const [, name, beats] of hits) {
      steelNote(ctx, out, time, {
        freq: noteFreq(name),
        dur: Math.max(0.14, beats * beat * 0.9 + 0.2),
        vol: 0.27,
        pan: 0.06,
      })
    }
  }
}

const manager = new SynthAudioManager({
  masterGain: 0.9,
  musicLevel: 1.0,
  bgmGain: { menu: 0.27, playing: 0.23, paused: 0.08, over: 0.15 },
  scene: 'menu',
  music: { bpm: 128, bars: 16, schedule: scheduleMusic },
})

/* ------------------------------ 音效（实时合成） ------------------------------ */
export function unlockAudio() {
  manager.unlock()
}

export function startBgm() {
  manager.startBgm()
}

export function setScene(next) {
  manager.setScene(next)
}

export function setMuted(value) {
  manager.setMuted(value)
}

export function isMuted() {
  return manager.isMuted()
}

export function audioInfo() {
  return manager.audioInfo()
}

export function playSlice() {
  const n = manager.ensure()
  if (!n) return
  const t = n.ctx.currentTime + 0.01
  synthNoise(n.ctx, n.sfx, t, { dur: 0.18, vol: 0.26, type: 'bandpass', f0: 2600, f1: 700, q: 0.9, attack: 0.008, decay: true, rate: 1.6 })
}

export function playBomb() {
  const n = manager.ensure()
  if (!n) return
  const t = n.ctx.currentTime + 0.01
  synthTone(n.ctx, n.sfx, t, { freq: 130, to: 30, dur: 0.8, type: 'sawtooth', vol: 0.45, attack: 0.02, release: 0.25, cutoff: 600 })
  synthNoise(n.ctx, n.sfx, t, { dur: 0.35, vol: 0.3, type: 'highpass', f0: 900, q: 0.7, attack: 0.005, decay: true, rate: 0.8 })
}

export function playMiss() {
  const n = manager.ensure()
  if (!n) return
  const t = n.ctx.currentTime + 0.01
  synthTone(n.ctx, n.sfx, t, { freq: 420, to: 150, dur: 0.3, type: 'triangle', vol: 0.12, attack: 0.005, decay: true })
}

/** 按钮 / 界面点击 */
export function playUi() {
  const n = manager.ensure()
  if (!n) return
  const t = n.ctx.currentTime + 0.01
  synthTone(n.ctx, n.sfx, t, { freq: 760, to: 920, dur: 0.09, type: 'sine', vol: 0.09, attack: 0.008, decay: true })
}
