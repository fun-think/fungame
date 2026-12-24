let ctx: AudioContext | null = null;
let muted = false;

function context(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(
  from: number,
  to: number,
  duration: number,
  type: OscillatorType,
  volume: number
) {
  if (muted) return;
  const ac = context();
  if (!ac) return;
  const now = ac.currentTime;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(now);
  osc.stop(now + duration + 0.03);
}

function sequence(notes: number[], step: number, volume: number) {
  notes.forEach((freq, index) => {
    window.setTimeout(() => {
      tone(freq, freq, 0.16, "triangle", volume);
    }, index * step);
  });
}

export const sfx = {
  setMuted(value: boolean) {
    muted = value;
  },
  launch() {
    tone(320, 760, 0.18, "sawtooth", 0.05);
  },
  hit() {
    tone(170, 60, 0.12, "square", 0.05);
  },
  pop() {
    tone(720, 1180, 0.12, "sine", 0.08);
    tone(380, 180, 0.2, "triangle", 0.05);
  },
  clear() {
    sequence([523, 659, 784, 1047], 110, 0.07);
  },
  fail() {
    sequence([392, 330, 262], 140, 0.06);
  },
};
