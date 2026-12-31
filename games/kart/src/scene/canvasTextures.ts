/** 运行时 Canvas 2D 程序化贴图：路面、格纹、招牌、加速带、彩虹路、道具箱、粒子点等。 */
import * as THREE from "three";
import type { ThemeDef } from "../game/types";

const cache = new Map<string, THREE.Texture>();

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}

function finish(key: string, canvas: HTMLCanvasElement, opts: { repeatX?: boolean; repeatY?: boolean } = {}): THREE.Texture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = opts.repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = opts.repeatY ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  cache.set(key, tex);
  return tex;
}

function rngFrom(seed: number): () => number {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/** 主题路面：横向 u=0..1 对应路宽，纵向平铺（13m 一个循环）。含骨料颗粒、车辙、补丁、裂缝与主题色车道虚线。 */
export function getRoadTexture(theme: ThemeDef): THREE.Texture {
  const key = `road:${theme.id}:v2`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = 512;
  const H = 1024;
  const made = makeCanvas(W, H);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, theme.roadDark);
  g.addColorStop(0.07, theme.road);
  g.addColorStop(0.5, theme.road);
  g.addColorStop(0.93, theme.road);
  g.addColorStop(1, theme.roadDark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const rng = rngFrom(theme.id.length * 131 + theme.road.charCodeAt(1) * 7 + 11);

  // 大块明暗补丁（沥青翻新 / 水渍）
  for (let i = 0; i < 18; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const w = 40 + rng() * 160;
    const h = 50 + rng() * 220;
    ctx.fillStyle = rng() > 0.5 ? `rgba(255,255,255,${0.025 + rng() * 0.035})` : `rgba(0,0,0,${0.05 + rng() * 0.08})`;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, 14);
    ctx.fill();
  }

  // 骨料颗粒
  for (let i = 0; i < 9000; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const a = rng() * 0.11;
    ctx.fillStyle = rng() > 0.48 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.5})`;
    const s = 0.8 + rng() * 2.8;
    ctx.fillRect(x, y, s, s);
  }

  // 车辙抛光带（两条较亮的轮迹）
  const shine = 0.05 + theme.roadShine * 0.1;
  for (const cx of [0.27, 0.73]) {
    const tread = ctx.createLinearGradient((cx - 0.12) * W, 0, (cx + 0.12) * W, 0);
    tread.addColorStop(0, "rgba(255,255,255,0)");
    tread.addColorStop(0.35, `rgba(255,255,255,${shine})`);
    tread.addColorStop(0.65, `rgba(255,255,255,${shine})`);
    tread.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = tread;
    ctx.fillRect((cx - 0.12) * W, 0, 0.24 * W, H);
  }
  // 轮胎橡胶痕（纵向细条纹）
  for (let i = 0; i < 26; i++) {
    const cx = [0.2, 0.31, 0.69, 0.8][i % 4] * W + (rng() - 0.5) * 26;
    ctx.strokeStyle = `rgba(8,8,12,${0.05 + rng() * 0.07})`;
    ctx.lineWidth = 1.5 + rng() * 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, rng() * H);
    ctx.lineTo(cx + (rng() - 0.5) * 8, rng() * H);
    ctx.stroke();
  }

  // 车道中心虚线 + 两侧细边线（主题强调色）
  ctx.fillStyle = colorWithAlpha(theme.accent2, 0.24);
  for (let y = 26; y < H; y += 256) ctx.fillRect(W / 2 - 4, y, 8, 118);
  ctx.fillStyle = "rgba(255,255,255,0.1)";
  ctx.fillRect(34, 0, 3, H);
  ctx.fillRect(W - 37, 0, 3, H);

  // 裂缝
  ctx.strokeStyle = `rgba(0,0,0,${0.16 + theme.roadShine * 0.1})`;
  ctx.lineCap = "round";
  for (let i = 0; i < 20; i++) {
    let x = 30 + rng() * (W - 60);
    let y = 20 + rng() * (H - 80);
    ctx.lineWidth = 1 + rng() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (rng() - 0.5) * 34;
      y += 10 + rng() * 26;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // 横向修补缝
  for (let i = 0; i < 4; i++) {
    const y = 80 + rng() * (H - 160);
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(W - 20, y + (rng() - 0.5) * 16);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(20, y + 4);
    ctx.lineTo(W - 20, y + 4 + (rng() - 0.5) * 8);
    ctx.stroke();
  }
  // 边缘路肩阴影
  const edge = ctx.createLinearGradient(0, 0, W, 0);
  edge.addColorStop(0, "rgba(0,0,0,0.35)");
  edge.addColorStop(0.05, "rgba(0,0,0,0)");
  edge.addColorStop(0.95, "rgba(0,0,0,0)");
  edge.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, W, H);

  return finish(key, canvas, { repeatY: true });
}

function colorWithAlpha(hex: string, alpha: number): string {
  const c = new THREE.Color(hex);
  const o = { r: 0, g: 0, b: 0 };
  c.getRGB(o, THREE.SRGBColorSpace);
  return `rgba(${Math.round(o.r * 255)},${Math.round(o.g * 255)},${Math.round(o.b * 255)},${alpha})`;
}

/** 黑白格纹（起点线 / 龙门架） */
export function getCheckerTexture(): THREE.Texture {
  const key = "checker";
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(128, 128);
  if (!made) return new THREE.Texture();
  const { ctx } = made;
  const n = 8;
  const cell = 128 / n;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? "#ffffff" : "#14151c";
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  return finish(key, made.canvas, { repeatX: true, repeatY: true });
}

/** 文字招牌 / 龙门架横幅 */
export function getSignTexture(text: string, sub: string, bg: string, fg: string, bg2?: string): THREE.Texture {
  const key = `sign:${text}:${sub}:${bg}:${fg}:${bg2 ?? ""}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(1024, 192);
  if (!made) return new THREE.Texture();
  const { ctx } = made;
  const g = ctx.createLinearGradient(0, 0, 1024, 192);
  g.addColorStop(0, bg);
  g.addColorStop(1, bg2 ?? bg);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 192);
  // 边缘条纹
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillRect(0, 0, 1024, 8);
  ctx.fillRect(0, 184, 1024, 8);
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  for (let x = -200; x < 1100; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 192);
    ctx.lineTo(x + 28, 192);
    ctx.lineTo(x + 58, 0);
    ctx.lineTo(x + 30, 0);
    ctx.closePath();
    ctx.fill();
  }
  const titleFont = (px: number) => `900 ${px}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Arial Black", sans-serif`;
  let titleSize = 92;
  ctx.font = titleFont(titleSize);
  // 英文长标题自动缩小，避免超出招牌宽度
  while (titleSize > 40 && ctx.measureText(text).width > 952) {
    titleSize -= 4;
    ctx.font = titleFont(titleSize);
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.lineWidth = 14;
  const ty = sub ? 82 : 98;
  ctx.strokeText(text, 512, ty);
  ctx.fillStyle = fg;
  ctx.fillText(text, 512, ty);
  if (sub) {
    const subFont = (px: number) => `700 ${px}px "Bahnschrift", "Arial", "Microsoft YaHei", sans-serif`;
    let subSize = 38;
    ctx.font = subFont(subSize);
    while (subSize > 20 && ctx.measureText(sub).width > 952) {
      subSize -= 2;
      ctx.font = subFont(subSize);
    }
    ctx.strokeStyle = "rgba(0,0,0,0.5)";
    ctx.lineWidth = 8;
    ctx.strokeText(sub, 512, 152);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText(sub, 512, 152);
  }
  return finish(key, made.canvas);
}

/** 加速带：箭头朝下（贴图 v 增大方向 = 前进方向） */
export function getBoostTexture(): THREE.Texture {
  const key = "boost";
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(128, 256);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#061a52");
  g.addColorStop(0.5, "#0b3a9e");
  g.addColorStop(1, "#061a52");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  ctx.lineWidth = 16;
  ctx.lineJoin = "miter";
  for (let k = -1; k < 4; k++) {
    const y = k * 72 + 42;
    ctx.strokeStyle = "#35e6ff";
    ctx.shadowColor = "#35e6ff";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(64, y + 46);
    ctx.lineTo(118, y);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.96)";
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.lineWidth = 16;
  }
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(53,230,255,0.9)";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 250);
  return finish(key, canvas, { repeatY: true });
}

/** 反重力路面叠加层（半透明六边形网格 + 流光） */
export function getAntiTexture(): THREE.Texture {
  const key = "anti";
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(256, 256);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  ctx.clearRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(53,230,255,0.62)";
  ctx.lineWidth = 2.5;
  const R = 32;
  const h = Math.sqrt(3) * R;
  for (let row = -1; row < 6; row++) {
    for (let col = -1; col < 6; col++) {
      const cx = col * R * 1.5;
      const cy = row * h + (col % 2 === 0 ? 0 : h / 2);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        const x = cx + Math.cos(a) * R;
        const y = cy + Math.sin(a) * R;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  // 中央亮带
  const g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, "rgba(53,230,255,0.0)");
  g.addColorStop(0.35, "rgba(53,230,255,0.16)");
  g.addColorStop(0.5, "rgba(180,245,255,0.34)");
  g.addColorStop(0.65, "rgba(53,230,255,0.16)");
  g.addColorStop(1, "rgba(53,230,255,0.0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return finish(key, canvas, { repeatX: true, repeatY: true });
}

/** 道具箱问号贴图 */
export function getItemBoxTexture(): THREE.Texture {
  const key = "itembox";
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(256, 256);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, "#ff5fa8");
  g.addColorStop(0.33, "#ffb02e");
  g.addColorStop(0.66, "#35d6ff");
  g.addColorStop(1, "#8b5cf6");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // 光泽菱形
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(150, 0);
  ctx.lineTo(0, 150);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 242);
  ctx.font = '900 172px "Arial Black", "Microsoft YaHei", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(12,10,50,0.8)";
  ctx.lineWidth = 22;
  ctx.strokeText("?", 128, 138);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("?", 128, 138);
  return finish(key, canvas);
}

/** 跳台坡面：箭头朝下（前进方向） */
export function getRampTexture(glider: boolean): THREE.Texture {
  const key = `ramp:${glider}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(256, 256);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  if (glider) {
    g.addColorStop(0, "#1b1f7a");
    g.addColorStop(1, "#4b2fb8");
  } else {
    g.addColorStop(0, "#7a2a12");
    g.addColorStop(1, "#c2551a");
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const main = glider ? "#6ef2ff" : "#ffd84a";
  ctx.lineJoin = "miter";
  for (let k = -1; k < 4; k++) {
    const y = k * 76 + 40;
    ctx.strokeStyle = main;
    ctx.lineWidth = 24;
    ctx.shadowColor = main;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(20, y);
    ctx.lineTo(128, y + 58);
    ctx.lineTo(236, y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8;
    ctx.stroke();
  }
  ctx.fillStyle = main;
  ctx.fillRect(0, 0, 256, 12);
  ctx.fillRect(0, 244, 256, 12);
  return finish(key, canvas);
}

/** 柔和圆点（粒子 / 光晕） */
export function getSoftDotTexture(): THREE.Texture {
  const key = "softdot";
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(64, 64);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,0.75)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return finish(key, canvas);
}

/** 霓虹大楼窗户贴图（自发光） */
export function getWindowTexture(seed: number, tint: string): THREE.Texture {
  const key = `windows:${seed}:${tint}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(128, 256);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  ctx.fillStyle = "#080a1c";
  ctx.fillRect(0, 0, 128, 256);
  const rng = rngFrom(seed * 997 + 13);
  const cols = 6;
  const rows = 14;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rng() < 0.48) {
        const pick = rng();
        ctx.fillStyle = pick < 0.6 ? tint : pick < 0.82 ? "#ffe28a" : "#ff6fb5";
        ctx.globalAlpha = 0.55 + rng() * 0.45;
        ctx.fillRect(c * 21 + 5, r * 18 + 5, 12, 10);
      }
    }
  }
  ctx.globalAlpha = 1;
  return finish(key, canvas);
}

/** 金币面：金色圆环 + 星 */
export function getCoinTexture(): THREE.Texture {
  const key = "coin";
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(128, 128);
  if (!made) return new THREE.Texture();
  const { canvas, ctx } = made;
  const g = ctx.createRadialGradient(48, 42, 4, 64, 64, 64);
  g.addColorStop(0, "#fff7b8");
  g.addColorStop(0.45, "#ffd23f");
  g.addColorStop(1, "#d98a0b");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(64, 64, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff2a8";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 50, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#b86b05";
  ctx.beginPath();
  const spikes = 5;
  const outer = 32;
  const inner = 15;
  for (let i = 0; i < spikes * 2; i++) {
    const a = (Math.PI / spikes) * i - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = 64 + Math.cos(a) * r;
    const y = 64 + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  return finish(key, canvas);
}

/** 地表细节贴图（灰度颗粒 / 短草纹 / 波纹），与地形顶点色相乘，随主题种子变化。 */
export function getGroundDetailTexture(seed: number, watery = false): THREE.Texture {
  const key = `grounddetail:${seed}:${watery ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(256, 256);
  if (!made) return new THREE.Texture();
  const { ctx } = made;
  ctx.fillStyle = "#f0f0f0";
  ctx.fillRect(0, 0, 256, 256);
  const rng = rngFrom(seed * 977 + 31);
  // 大块柔和的明暗斑
  for (let i = 0; i < 26; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const r = 18 + rng() * 44;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rng() > 0.5;
    g.addColorStop(0, light ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.12)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  if (watery) {
    ctx.strokeStyle = "rgba(255,255,255,0.26)";
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 46; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const w = 10 + rng() * 26;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w * 0.5, y - 4 - rng() * 4, x + w, y);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(0,0,0,0.12)";
    for (let i = 0; i < 32; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const w = 8 + rng() * 20;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w * 0.5, y + 3 + rng() * 3, x + w, y);
      ctx.stroke();
    }
  } else {
    // 短草纹 / 碎石
    for (let i = 0; i < 520; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const len = 3 + rng() * 5;
      ctx.strokeStyle = rng() > 0.45 ? `rgba(255,255,255,${0.12 + rng() * 0.2})` : `rgba(0,0,0,${0.08 + rng() * 0.14})`;
      ctx.lineWidth = 1 + rng();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 3, y - len);
      ctx.stroke();
    }
    for (let i = 0; i < 160; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      ctx.fillStyle = rng() > 0.5 ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.14)";
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + rng() * 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = finish(key, made.canvas, { repeatX: true, repeatY: true });
  return tex;
}

export interface SponsorVariant {
  name: string;
  sub: string;
  bg: string;
  bg2: string;
  fg: string;
  accent: string;
  icon: "star" | "bolt" | "wheel" | "leaf" | "flame" | "kart";
}

/** 赛道边赞助商广告牌（1024×256） */
export function getSponsorTexture(v: SponsorVariant): THREE.Texture {
  const key = `sponsor:${v.name}:${v.bg}:${v.fg}:${v.accent}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(1024, 256);
  if (!made) return new THREE.Texture();
  const { ctx } = made;
  const g = ctx.createLinearGradient(0, 0, 1024, 256);
  g.addColorStop(0, v.bg);
  g.addColorStop(1, v.bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 256);
  // 斜向速度条
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = v.accent;
  for (let x = -240; x < 1100; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.lineTo(x + 44, 256);
    ctx.lineTo(x + 110, 0);
    ctx.lineTo(x + 66, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  // 边框
  ctx.strokeStyle = v.accent;
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 1012, 244);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillRect(18, 18, 12, 220);
  ctx.fillRect(994, 18, 12, 220);
  // 图标圆章
  const cx = 150;
  const cy = 128;
  ctx.fillStyle = v.accent;
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(8,12,40,0.88)";
  ctx.beginPath();
  ctx.arc(cx, cy, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = v.fg;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (v.icon === "star") {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const r = i % 2 === 0 ? 44 : 19;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (v.icon === "bolt") {
    ctx.beginPath();
    ctx.moveTo(cx + 8, cy - 46);
    ctx.lineTo(cx - 28, cy + 6);
    ctx.lineTo(cx - 2, cy + 6);
    ctx.lineTo(cx - 10, cy + 46);
    ctx.lineTo(cx + 30, cy - 8);
    ctx.lineTo(cx + 2, cy - 8);
    ctx.closePath();
    ctx.fill();
  } else if (v.icon === "wheel") {
    ctx.lineWidth = 12;
    ctx.strokeStyle = v.fg;
    ctx.beginPath();
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.fill();
  } else if (v.icon === "leaf") {
    ctx.beginPath();
    ctx.moveTo(cx + 34, cy - 38);
    ctx.quadraticCurveTo(cx - 42, cy - 30, cx - 30, cy + 36);
    ctx.quadraticCurveTo(cx + 34, cy + 26, cx + 34, cy - 38);
    ctx.fill();
    ctx.strokeStyle = "rgba(8,12,40,0.8)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 28, cy + 34);
    ctx.lineTo(cx + 26, cy - 28);
    ctx.stroke();
  } else if (v.icon === "flame") {
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy - 46);
    ctx.quadraticCurveTo(cx + 40, cy - 4, cx + 20, cy + 28);
    ctx.quadraticCurveTo(cx + 8, cy + 46, cx - 12, cy + 38);
    ctx.quadraticCurveTo(cx - 42, cy + 20, cx - 22, cy - 10);
    ctx.quadraticCurveTo(cx - 18, cy + 6, cx - 8, cy - 2);
    ctx.quadraticCurveTo(cx - 4, cy - 26, cx + 4, cy - 46);
    ctx.fill();
  } else {
    ctx.fillStyle = v.fg;
    ctx.fillRect(cx - 34, cy - 6, 68, 26);
    ctx.fillRect(cx - 20, cy - 28, 36, 24);
    ctx.beginPath();
    ctx.arc(cx - 26, cy + 28, 13, 0, Math.PI * 2);
    ctx.arc(cx + 26, cy + 28, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  // 主标题
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(6,10,36,0.65)";
  ctx.lineWidth = 16;
  const hasCjk = /[\u4e00-\u9fff]/.test(v.name);
  const nameFont = (px: number) =>
    hasCjk
      ? `900 ${px}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`
      : `900 ${px}px "Arial Black", "Bahnschrift", "Impact", sans-serif`;
  let nameSize = hasCjk ? 98 : 100;
  ctx.font = nameFont(nameSize);
  // 英文长品牌名自动缩小，避免压到右侧速度线
  while (nameSize > 44 && ctx.measureText(v.name).width > 590) {
    nameSize -= 4;
    ctx.font = nameFont(nameSize);
  }
  ctx.strokeText(v.name, 262, 112);
  ctx.fillStyle = v.fg;
  ctx.fillText(v.name, 262, 112);
  ctx.font = '800 36px "Bahnschrift", "Arial", "Microsoft YaHei", sans-serif';
  ctx.fillStyle = v.accent;
  ctx.fillText(v.sub, 266, 196);
  // 右侧速度线
  ctx.strokeStyle = v.accent;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(880 + i * 14, 74 + i * 38);
    ctx.lineTo(980, 74 + i * 38);
    ctx.stroke();
  }
  return finish(key, made.canvas);
}

/** 弯道箭头指示牌（黄黑 / 青紫） */
export function getChevronBoardTexture(flip: boolean, neon = false): THREE.Texture {
  const key = `chevboard:${flip ? 1 : 0}:${neon ? 1 : 0}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(512, 160);
  if (!made) return new THREE.Texture();
  const { ctx } = made;
  ctx.fillStyle = neon ? "#0b1440" : "#131826";
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = neon ? "#35e6ff" : "#ffffff";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 504, 152);
  ctx.lineJoin = "miter";
  for (let i = 0; i < 4; i++) {
    const x = 72 + i * 104;
    ctx.strokeStyle = neon ? (i % 2 ? "#ff5ad1" : "#35e6ff") : i % 2 ? "#ffd23f" : "#ffb02f";
    ctx.lineWidth = 26;
    ctx.beginPath();
    if (flip) {
      ctx.moveTo(x + 44, 26);
      ctx.lineTo(x, 80);
      ctx.lineTo(x + 44, 134);
    } else {
      ctx.moveTo(x, 26);
      ctx.lineTo(x + 44, 80);
      ctx.lineTo(x, 134);
    }
    ctx.stroke();
  }
  return finish(key, made.canvas);
}

/** 起跑格编号牌（1-8） */
export function getGridNumberTexture(n: number, color: string): THREE.Texture {
  const key = `gridnum:${n}:${color}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const made = makeCanvas(128, 128);
  if (!made) return new THREE.Texture();
  const { ctx } = made;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = "rgba(255,255,255,0.92)";
  ctx.lineWidth = 7;
  ctx.strokeRect(8, 8, 112, 112);
  ctx.fillStyle = "rgba(8,14,44,0.55)";
  ctx.fillRect(12, 12, 104, 104);
  ctx.font = '900 74px "Arial Black", "Bahnschrift", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(String(n), 64, 70);
  return finish(key, made.canvas);
}
