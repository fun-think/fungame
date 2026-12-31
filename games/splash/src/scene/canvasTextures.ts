/** 运行时 Canvas 贴图：滑道水花条纹、车道虚线、粒子光晕、起点横幅。 */
import * as THREE from "three";
import { i18n } from "../game/i18n";

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function tex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** 滑道表面的流动白沫 / 水纹（纵向可平铺） */
export function makeFoamTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const [c, ctx] = canvas(W, H);
  const r = mulberry(20261229);
  ctx.clearRect(0, 0, W, H);
  // 两条纵向水纹带 + 散落的水珠与拉长泡沫
  const drawStreak = (x: number, y: number, len: number, width: number, alpha: number) => {
    for (const dy of [-H, 0, H]) {
      const yy = y + dy;
      const grad = ctx.createLinearGradient(0, yy, 0, yy + len);
      grad.addColorStop(0, `rgba(255,255,255,0)`);
      grad.addColorStop(0.35, `rgba(255,255,255,${alpha})`);
      grad.addColorStop(0.7, `rgba(235,253,255,${alpha * 0.7})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(x, yy + len / 2, width / 2, len / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  for (let i = 0; i < 46; i += 1) {
    drawStreak(r() * W, r() * H, 60 + r() * 150, 3 + r() * 9, 0.1 + r() * 0.22);
  }
  for (let i = 0; i < 90; i += 1) {
    const x = r() * W;
    const y = r() * H;
    const rad = 1 + r() * 3.4;
    const alpha = 0.16 + r() * 0.32;
    for (const dy of [-H, 0, H]) {
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(x, y + dy, rad * 0.7, rad * 1.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 中央主水流细带
  const band = ctx.createLinearGradient(0, 0, W, 0);
  band.addColorStop(0, "rgba(255,255,255,0)");
  band.addColorStop(0.5, "rgba(255,255,255,0.10)");
  band.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = band;
  ctx.fillRect(0, 0, W, H);
  const t = tex(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
}

/** 车道虚线（竖向可平铺） */
export function makeLaneDashTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(32, 256);
  ctx.clearRect(0, 0, 32, 256);
  const g = ctx.createLinearGradient(0, 72, 0, 184);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.16, "rgba(255,255,255,0.95)");
  g.addColorStop(0.84, "rgba(255,255,255,0.95)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(10, 72, 12, 112, 6);
  ctx.fill();
  const t = tex(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  return t;
}

/** 柔和圆形光晕（粒子 / 拾取物辉光） */
export function makeGlowTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,0.92)");
  g.addColorStop(0.5, "rgba(255,255,255,0.32)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = tex(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** 起点拱门横幅：浪花滑道 / SPLASH RUSH（随语言切换） */
export function makeStartBannerTexture(locale: "zh" | "en" = "zh"): THREE.CanvasTexture {
  const W = 1024;
  const H = 192;
  const [c, ctx] = canvas(W, H);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#0a7fb5");
  bg.addColorStop(0.5, "#12b8d0");
  bg.addColorStop(1, "#ff7a4f");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // 波浪装饰
  for (let k = 0; k < 3; k += 1) {
    ctx.beginPath();
    const base = H - 8 - k * 18;
    ctx.moveTo(0, base);
    for (let x = 0; x <= W; x += 8) {
      ctx.lineTo(x, base + Math.sin(x * 0.02 + k * 1.4) * 7);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = k === 0 ? "rgba(255,255,255,0.26)" : k === 1 ? "rgba(255,224,120,0.28)" : "rgba(255,255,255,0.22)";
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(4,50,80,0.55)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 4;
  if (locale === "en") {
    ctx.font = '900 84px "Segoe UI", "Arial Black", sans-serif';
    ctx.fillText("SPLASH RUSH", W / 2, 118);
  } else {
    ctx.font = '900 84px "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
    ctx.fillText(i18n.t("brand.title"), W / 2 - 170, 118);
    ctx.font = '900 44px "Segoe UI", "Arial Black", sans-serif';
    ctx.fillText("SPLASH RUSH", W / 2 + 255, 112);
  }
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.fillStyle = "#ffe27a";
  ctx.font = '800 26px "Segoe UI", sans-serif';
  ctx.fillText(
    locale === "en" ? "★  3D WATER-PARK SLIDE RUNNER  ★" : "★  TROPICAL WATER PARK SLIDE RUNNER  ★",
    W / 2,
    160,
  );
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
