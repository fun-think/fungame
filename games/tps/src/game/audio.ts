import { useGameStore } from "../store/gameStore";

let ctx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

export function initAudio() {
  if (!ctx) {
    ctx = new AudioContext();
  }
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
}

function muted() {
  return useGameStore.getState().muted;
}

function tone(freq: number, duration: number, type: OscillatorType, gain: number, slideTo?: number) {
  if (!ctx || muted()) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
  }
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(amp).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function noise(duration: number, gain: number, cutoff: number) {
  if (!ctx || muted()) return;
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
  }
  const now = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, now);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(now);
  source.stop(now + duration);
}

function delayed(delayMs: number, action: () => void) {
  window.setTimeout(action, delayMs);
}

export const sfx = {
  shoot() {
    noise(0.08, 0.14, 3400);
    tone(190, 0.09, "square", 0.05, 60);
  },
  melee() {
    noise(0.14, 0.1, 2200);
    tone(180, 0.12, "sawtooth", 0.03, 70);
  },
  enemyShoot() {
    tone(560, 0.16, "sawtooth", 0.03, 140);
  },
  hit() {
    tone(1250, 0.05, "square", 0.03, 820);
  },
  headshot() {
    tone(1800, 0.07, "triangle", 0.06, 1200);
    tone(2500, 0.1, "sine", 0.03);
  },
  enemyDeath() {
    tone(300, 0.34, "sawtooth", 0.05, 48);
    noise(0.26, 0.08, 1300);
  },
  hurt() {
    noise(0.22, 0.12, 520);
    tone(90, 0.24, "sine", 0.06, 42);
  },
  reload() {
    tone(480, 0.05, "square", 0.022);
    delayed(520, () => tone(700, 0.06, "square", 0.022));
  },
  empty() {
    tone(320, 0.04, "square", 0.02, 220);
  },
  wave() {
    tone(440, 0.12, "triangle", 0.04);
    delayed(150, () => tone(660, 0.2, "triangle", 0.04));
  },
};
