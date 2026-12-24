let ctx = null
let noiseBuffer = null

function getCtx() {
  if (typeof window === 'undefined') return null
  try {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext
      if (!AudioCtx) return null
      ctx = new AudioCtx()
    }
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function getNoise(ac) {
  if (noiseBuffer) return noiseBuffer
  const length = Math.floor(ac.sampleRate * 0.4)
  noiseBuffer = ac.createBuffer(1, length, ac.sampleRate)
  const data = noiseBuffer.getChannelData(0)
  for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
  return noiseBuffer
}

export function playSlice() {
  const ac = getCtx()
  if (!ac) return
  const t = ac.currentTime
  const src = ac.createBufferSource()
  src.buffer = getNoise(ac)
  src.playbackRate.value = 1.6
  const bp = ac.createBiquadFilter()
  bp.type = 'bandpass'
  bp.frequency.setValueAtTime(2600, t)
  bp.frequency.exponentialRampToValueAtTime(700, t + 0.16)
  bp.Q.value = 0.9
  const gain = ac.createGain()
  gain.gain.setValueAtTime(0.26, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18)
  src.connect(bp)
  bp.connect(gain)
  gain.connect(ac.destination)
  src.start(t)
  src.stop(t + 0.2)
}

export function playBomb() {
  const ac = getCtx()
  if (!ac) return
  const t = ac.currentTime

  const osc = ac.createOscillator()
  osc.type = 'sawtooth'
  osc.frequency.setValueAtTime(130, t)
  osc.frequency.exponentialRampToValueAtTime(30, t + 0.6)
  const lp = ac.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.setValueAtTime(600, t)
  const gain = ac.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.8)
  osc.connect(lp)
  lp.connect(gain)
  gain.connect(ac.destination)
  osc.start(t)
  osc.stop(t + 0.85)

  const noise = ac.createBufferSource()
  noise.buffer = getNoise(ac)
  noise.playbackRate.value = 0.8
  const nhp = ac.createBiquadFilter()
  nhp.type = 'highpass'
  nhp.frequency.setValueAtTime(900, t)
  const ngain = ac.createGain()
  ngain.gain.setValueAtTime(0.35, t)
  ngain.gain.exponentialRampToValueAtTime(0.001, t + 0.35)
  noise.connect(nhp)
  nhp.connect(ngain)
  ngain.connect(ac.destination)
  noise.start(t)
  noise.stop(t + 0.4)
}

export function playMiss() {
  const ac = getCtx()
  if (!ac) return
  const t = ac.currentTime
  const osc = ac.createOscillator()
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(420, t)
  osc.frequency.exponentialRampToValueAtTime(150, t + 0.25)
  const gain = ac.createGain()
  gain.gain.setValueAtTime(0.12, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3)
  osc.connect(gain)
  gain.connect(ac.destination)
  osc.start(t)
  osc.stop(t + 0.32)
}
