import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [canvas, ctx];
}

export function createConcreteTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(512);
  ctx.fillStyle = "#4c5053";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const shade = 55 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 3},${0.08 + Math.random() * 0.15})`;
    const size = 1 + Math.random() * 3;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, size, size);
  }
  for (let i = 0; i < 18; i++) {
    ctx.strokeStyle = `rgba(24,26,27,${0.08 + Math.random() * 0.12})`;
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 160, y + (Math.random() - 0.5) * 160);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(20,22,24,0.55)";
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 512, 512);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(7, 5);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createMetalTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, "#5b626a");
  gradient.addColorStop(0.45, "#444b52");
  gradient.addColorStop(1, "#363c42");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 12) {
    ctx.fillStyle = x % 24 === 0 ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(x, 0, 4, 256);
  }
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(112,58,24,${0.04 + Math.random() * 0.1})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 8, 1 + Math.random() * 4);
  }
  ctx.fillStyle = "rgba(10,12,14,0.5)";
  ctx.fillRect(0, 0, 256, 8);
  ctx.fillRect(0, 248, 256, 8);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(2, 1);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createHazardTexture(): CanvasTexture {
  const [canvas, ctx] = makeCanvas(256);
  ctx.fillStyle = "#b88b1f";
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "#17191a";
  for (let i = -256; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 32, 0);
    ctx.lineTo(i + 288, 256);
    ctx.lineTo(i + 256, 256);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = `rgba(32,30,22,${0.05 + Math.random() * 0.2})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 4, 1 + Math.random() * 3);
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(8, 1);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
