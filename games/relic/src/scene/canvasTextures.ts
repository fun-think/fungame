/** 运行时程序化 Canvas 贴图：光环、星芒粒子、连线流光、牌匾、云雾、飘分文字。 */
import * as THREE from "three";

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function toTexture(canvas: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

let ringTex: THREE.CanvasTexture | null = null;
/** 选中 / 悬停 / 提示用的发光圆环（白色，可乘材质颜色）。 */
export function ringTexture(): THREE.CanvasTexture {
  if (ringTex) return ringTex;
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);
  const g = ctx.createRadialGradient(128, 128, 60, 128, 128, 126);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.62, "rgba(255,255,255,0.05)");
  g.addColorStop(0.78, "rgba(255,255,255,0.95)");
  g.addColorStop(0.86, "rgba(255,255,255,0.7)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(128, 128, 108, 0, Math.PI * 2);
  ctx.stroke();
  // 四个方位的菱形小饰
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.save();
    ctx.translate(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108);
    ctx.rotate(a + Math.PI / 4);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }
  ringTex = toTexture(c);
  return ringTex;
}

let glowTex: THREE.CanvasTexture | null = null;
/** 柔和径向光晕。 */
export function glowTexture(): THREE.CanvasTexture {
  if (glowTex) return glowTex;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.65)");
  g.addColorStop(0.55, "rgba(255,255,255,0.2)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTex = toTexture(c);
  return glowTex;
}

let sparkTex: THREE.CanvasTexture | null = null;
/** 四芒星火花（粒子 / 飘分底光）。 */
export function sparkTexture(): THREE.CanvasTexture {
  if (sparkTex) return sparkTex;
  const [c, ctx] = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 50);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.3, "rgba(255,255,255,0.45)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.beginPath();
  ctx.moveTo(64, 2);
  ctx.quadraticCurveTo(70, 58, 126, 64);
  ctx.quadraticCurveTo(70, 70, 64, 126);
  ctx.quadraticCurveTo(58, 70, 2, 64);
  ctx.quadraticCurveTo(58, 58, 64, 2);
  ctx.fill();
  sparkTex = toTexture(c);
  return sparkTex;
}

let strikeTex: THREE.CanvasTexture | null = null;
/** 连线流光贴图（沿 U 方向流动的亮带）。 */
export function flowTexture(): THREE.CanvasTexture {
  if (strikeTex) return strikeTex;
  const [c, ctx] = makeCanvas(128, 16);
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, "#7d7d7d");
  g.addColorStop(0.3, "#e2e2e2");
  g.addColorStop(0.45, "#ffffff");
  g.addColorStop(0.6, "#dcdcdc");
  g.addColorStop(1, "#6f6f6f");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 16);
  const t = toTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  strikeTex = t;
  return t;
}

let cloudTex: THREE.CanvasTexture | null = null;
/** 柔边云雾贴图。 */
export function cloudTexture(): THREE.CanvasTexture {
  if (cloudTex) return cloudTex;
  const [c, ctx] = makeCanvas(256, 128);
  const blobs: [number, number, number][] = [
    [90, 74, 54],
    [140, 62, 60],
    [184, 78, 44],
    [60, 86, 36],
    [214, 90, 30],
  ];
  for (const [x, y, r] of blobs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.55)");
    g.addColorStop(0.6, "rgba(255,255,255,0.22)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
  }
  cloudTex = toTexture(c);
  return cloudTex;
}

let plaqueTex: THREE.CanvasTexture | null = null;
/** 棋盘正面金匾「琳琅宝阁」。 */
export function plaqueTexture(): THREE.CanvasTexture {
  if (plaqueTex) return plaqueTex;
  const [c, ctx] = makeCanvas(512, 128);
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, "#3a130d");
  g.addColorStop(0.5, "#1f0a07");
  g.addColorStop(1, "#2f0f0a");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = "#d9a745";
  ctx.lineWidth = 7;
  ctx.strokeRect(9, 9, 494, 110);
  ctx.strokeStyle = "rgba(255,224,150,0.5)";
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 472, 88);
  ctx.fillStyle = "#f6d887";
  ctx.font = '900 62px "STKaiti", "KaiTi", "PingFang SC", "Microsoft YaHei", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(255,190,80,0.6)";
  ctx.shadowBlur = 12;
  ctx.fillText("琳 琅 宝 阁", 256, 68);
  plaqueTex = toTexture(c);
  return plaqueTex;
}

const textCache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

/** 飘分文字精灵贴图（金色数字 + 连击信息）。 */
export function scoreTextTexture(main: string, sub = "", tone: "gold" | "green" | "red" = "gold"): { tex: THREE.CanvasTexture; aspect: number } {
  const key = `${main}|${sub}|${tone}`;
  const hit = textCache.get(key);
  if (hit) return hit;
  const [c, ctx] = makeCanvas(384, 192);
  ctx.clearRect(0, 0, 384, 192);
  const colors = tone === "green" ? ["#d8fff0", "#4fe0a8"] : tone === "red" ? ["#ffe0d8", "#ff7a66"] : ["#fff6cf", "#ffc23e"];
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = '900 96px "Arial Rounded MT Bold", "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = "rgba(28,12,6,0.9)";
  ctx.strokeText(main, 192, sub ? 78 : 100);
  const grad = ctx.createLinearGradient(0, 30, 0, 140);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(1, colors[1]);
  ctx.fillStyle = grad;
  ctx.fillText(main, 192, sub ? 78 : 100);
  if (sub) {
    ctx.font = '800 40px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = "rgba(28,12,6,0.9)";
    ctx.strokeText(sub, 192, 152);
    ctx.fillStyle = "#ffe7a6";
    ctx.fillText(sub, 192, 152);
  }
  const tex = toTexture(c);
  const entry = { tex, aspect: 2 };
  textCache.set(key, entry);
  if (textCache.size > 80) {
    const first = textCache.keys().next().value;
    if (first) {
      textCache.get(first)?.tex.dispose();
      textCache.delete(first);
    }
  }
  return entry;
}
