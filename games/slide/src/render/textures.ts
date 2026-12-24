import {
  CanvasTexture,
  ClampToEdgeWrapping,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
} from "three";
import { Rng } from "../game/util";

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement("canvas");
  el.width = width;
  el.height = height;
  const ctx = el.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return [el, ctx];
}

function finish(el: HTMLCanvasElement, repeat = true): CanvasTexture {
  const texture = new CanvasTexture(el);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  texture.wrapT = repeat ? RepeatWrapping : ClampToEdgeWrapping;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

const CANDY = [
  "#ffd21f",
  "#1d63ff",
  "#ff2f45",
  "#1fd06a",
  "#ff3ea5",
  "#25c8ff",
  "#ff8a1f",
  "#7a5cff",
];

/** The flume surface: wide candy bands with a glossy highlight and a subtle dark seam. */
export function makeSlideTexture(): CanvasTexture {
  const [el, ctx] = canvas(256, 1024);
  const bandH = 128;
  const shift = 256;
  ctx.fillStyle = CANDY[0];
  ctx.fillRect(0, 0, 256, 1024);

  for (let k = -3; k < 12; k += 1) {
    const y = k * bandH;
    const palette = CANDY[((k % CANDY.length) + CANDY.length) % CANDY.length];
    ctx.fillStyle = palette;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + shift);
    ctx.lineTo(256, y + shift + bandH);
    ctx.lineTo(0, y + bandH);
    ctx.closePath();
    ctx.fill();

    const grad = ctx.createLinearGradient(0, y, 0, y + bandH);
    grad.addColorStop(0, "rgba(255,255,255,0.30)");
    grad.addColorStop(0.28, "rgba(255,255,255,0.05)");
    grad.addColorStop(0.8, "rgba(0,0,40,0.05)");
    grad.addColorStop(1, "rgba(0,0,40,0.22)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + shift);
    ctx.lineTo(256, y + shift + bandH);
    ctx.lineTo(0, y + bandH);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y + 2);
    ctx.lineTo(256, y + shift + 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(10,10,40,0.35)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, y + bandH);
    ctx.lineTo(256, y + shift + bandH);
    ctx.stroke();
  }

  // side pinstripes
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fillRect(4, 0, 5, 1024);
  ctx.fillRect(247, 0, 5, 1024);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.fillRect(18, 0, 2, 1024);
  ctx.fillRect(236, 0, 2, 1024);

  return finish(el);
}

/** Candy-cane stripes for the inflatable rails. */
export function makeRailTexture(): CanvasTexture {
  const [el, ctx] = canvas(256, 32);
  const colors = ["#ff2f45", "#ffd21f", "#1d63ff", "#ffffff", "#1fd06a", "#ff3ea5"];
  const w = 256 / 6;
  colors.forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(i * w, 0, w + 1, 32);
  });
  const grad = ctx.createLinearGradient(0, 0, 0, 32);
  grad.addColorStop(0, "rgba(255,255,255,0.55)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.05)");
  grad.addColorStop(1, "rgba(0,0,20,0.35)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 32);
  const texture = finish(el);
  texture.repeat.set(9, 1);
  return texture;
}

/** Soft puffy blob used for clouds; three variants keep the sky from looking repetitive. */
export function makeCloudTexture(variant = 0): Texture {
  const size = 512;
  const [el, ctx] = canvas(size, size);
  const rng = new Rng(9001 + variant * 77);
  ctx.clearRect(0, 0, size, size);
  const blobs = 40 + variant * 8;
  for (let i = 0; i < blobs; i += 1) {
    const cx = size / 2 + rng.range(-100, 100) * (1 - Math.abs(i / blobs - 0.5) * 0.6);
    const cy = size / 2 + rng.range(-58, 68);
    const r = rng.range(48, 118);
    const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    const alpha = rng.range(0.1, 0.26);
    grad.addColorStop(0, `rgba(255,255,255,${alpha})`);
    grad.addColorStop(0.5, `rgba(255,255,255,${alpha * 0.5})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new CanvasTexture(el);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/** Circular rack number badge. */
export function makeBadgeTexture(label: string, accent = "#ffd21f"): CanvasTexture {
  const [el, ctx] = canvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = "rgba(8,16,32,0.82)";
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = accent;
  ctx.beginPath();
  ctx.arc(128, 128, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 132px Bahnschrift, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 128, 138);
  return finish(el, false);
}

/** Long thin white arrows used on the launch lip. */
export function makeChevronTexture(): CanvasTexture {
  const [el, ctx] = canvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.95)";
  ctx.lineWidth = 16;
  ctx.lineCap = "round";
  for (let i = 0; i < 2; i += 1) {
    const y = 30 + i * 46;
    ctx.beginPath();
    ctx.moveTo(24, y + 26);
    ctx.lineTo(64, y);
    ctx.lineTo(104, y + 26);
    ctx.stroke();
  }
  return finish(el, false);
}

/** Start-gate banner. */
export function makeBannerTexture(): CanvasTexture {
  const [el, ctx] = canvas(1024, 256);
  const grad = ctx.createLinearGradient(0, 0, 1024, 256);
  grad.addColorStop(0, "#ff2f45");
  grad.addColorStop(0.5, "#ffd21f");
  grad.addColorStop(1, "#25c8ff");
  ctx.fillStyle = "rgba(8,18,36,0.92)";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 12);
  ctx.fillRect(0, 244, 1024, 12);
  ctx.fillStyle = "#ffffff";
  ctx.font = "italic 900 118px Bahnschrift, 'Segoe UI', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SKYSLIDE", 512, 112);
  ctx.fillStyle = "#9fe9ff";
  ctx.font = "600 44px 'Segoe UI', 'Microsoft YaHei', sans-serif";
  ctx.fillText("云 端 滑 梯 · 1 2 段 空 中 滑 道", 512, 198);
  return finish(el, false);
}

