let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** 浏览器要求首次交互后才能播放声音 */
export function unlockAudio(): void {
  getContext();
}

/** 消行音效：随消行数升高的琶音 + 下扫噪声爆裂 */
export function playLineClear(count: number): void {
  const ac = getContext();
  if (!ac || ac.state !== "running") return;

  const now = ac.currentTime;
  const master = ac.createGain();
  master.gain.value = 0.22;
  master.connect(ac.destination);

  const base = 392 * Math.pow(2, Math.min(count - 1, 3) / 12);
  const steps = [0, 4, 7, 12].slice(0, Math.max(1, Math.min(count, 4)));
  steps.forEach((step, i) => {
    const start = now + i * 0.055;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = count >= 4 ? "sawtooth" : "triangle";
    osc.frequency.setValueAtTime(base * Math.pow(2, step / 12), start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.45, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + 0.45);
  });

  const length = Math.floor(ac.sampleRate * 0.3);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const noise = ac.createBufferSource();
  noise.buffer = buffer;

  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(2600, now);
  filter.frequency.exponentialRampToValueAtTime(320, now + 0.3);

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.5, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

  noise.connect(filter).connect(gain).connect(master);
  noise.start(now);
  noise.stop(now + 0.32);
}
