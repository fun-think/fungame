/** 程序化 Canvas 贴图：光晕、火花、烟尘、圆环、速度线（无需外部文件） */
import * as THREE from "three";

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function canvasTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

let _glow: THREE.CanvasTexture | null = null;
export function texGlow(): THREE.CanvasTexture {
  if (_glow) return _glow;
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.82)");
  g.addColorStop(0.55, "rgba(255,255,255,0.28)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _glow = canvasTex(c);
  return _glow;
}

let _spark: THREE.CanvasTexture | null = null;
export function texSpark(): THREE.CanvasTexture {
  if (_spark) return _spark;
  const [c, ctx] = makeCanvas(128);
  ctx.translate(64, 64);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.2, "rgba(255,244,210,0.9)");
  g.addColorStop(0.5, "rgba(255,180,80,0.25)");
  g.addColorStop(1, "rgba(255,120,40,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 64, 0, Math.PI * 2); ctx.fill();
  // 4-point star rays
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 4 + (i % 2) * 0.1);
    const len = i % 2 === 0 ? 62 : 36;
    const w = i % 2 === 0 ? 7 : 4;
    const lg = ctx.createLinearGradient(-len, 0, len, 0);
    lg.addColorStop(0, "rgba(255,255,255,0)");
    lg.addColorStop(0.5, "rgba(255,255,255,0.95)");
    lg.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(-len, 0); ctx.lineTo(0, -w); ctx.lineTo(len, 0); ctx.lineTo(0, w); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  _spark = canvasTex(c);
  return _spark;
}

let _ring: THREE.CanvasTexture | null = null;
export function texRing(): THREE.CanvasTexture {
  if (_ring) return _ring;
  const [c, ctx] = makeCanvas(256);
  const g = ctx.createRadialGradient(128, 128, 72, 128, 128, 128);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.55, "rgba(255,255,255,0.08)");
  g.addColorStop(0.8, "rgba(255,255,255,0.95)");
  g.addColorStop(0.92, "rgba(255,255,255,0.35)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  _ring = canvasTex(c);
  return _ring;
}

let _dust: THREE.CanvasTexture | null = null;
export function texDust(): THREE.CanvasTexture {
  if (_dust) return _dust;
  const [c, ctx] = makeCanvas(128);
  for (let i = 0; i < 7; i++) {
    const x = 30 + Math.random() * 68, y = 34 + Math.random() * 60, r = 22 + Math.random() * 24;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.55)");
    g.addColorStop(0.6, "rgba(255,255,255,0.2)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  _dust = canvasTex(c);
  return _dust;
}

let _streak: THREE.CanvasTexture | null = null;
export function texStreak(): THREE.CanvasTexture {
  if (_streak) return _streak;
  const [c, ctx] = makeCanvas(128);
  const lg = ctx.createLinearGradient(0, 0, 128, 0);
  lg.addColorStop(0, "rgba(255,255,255,0)");
  lg.addColorStop(0.6, "rgba(255,255,255,0.85)");
  lg.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = lg;
  ctx.fillRect(0, 56, 128, 16);
  _streak = canvasTex(c);
  return _streak;
}

let _slash: THREE.CanvasTexture | null = null;
export function texSlash(): THREE.CanvasTexture {
  if (_slash) return _slash;
  const [c, ctx] = makeCanvas(256);
  ctx.translate(128, 128);
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    const r = 112 - k * 9;
    ctx.arc(0, 0, r, -1.25, 1.05);
    ctx.arc(0, 0, r - 18, 1.05, -1.25, true);
    ctx.closePath();
    ctx.fillStyle = `rgba(255,255,255,${0.28 + k * 0.2})`;
    ctx.filter = "blur(1.5px)";
    ctx.fill();
  }
  _slash = canvasTex(c);
  return _slash;
}

let _shadow: THREE.CanvasTexture | null = null;
export function texShadow(): THREE.CanvasTexture {
  if (_shadow) return _shadow;
  const [c, ctx] = makeCanvas(128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.62)");
  g.addColorStop(0.55, "rgba(0,0,0,0.36)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _shadow = canvasTex(c);
  return _shadow;
}
