/** 程序化 Canvas 贴图 */
import * as THREE from "three";
import { CELL, FACE_HD, FACE_HW } from "./layout.ts";
import { pieceChar } from "../game/types.ts";

export const FONT_STACK =
  '"KaiTi", "STKaiti", "Kaiti SC", "KaiTi_GB2312", "Noto Serif CJK SC", "Songti SC", "SimSun", serif';

const BOARD_W = 1024;
const BOARD_H = Math.round((BOARD_W * (FACE_HD * 2)) / (FACE_HW * 2)); // 1122
const PX_PER_UNIT = BOARD_W / (FACE_HW * 2);

function gridPoint(gx: number, gy: number): [number, number] {
  const wx = (gx - 4) * CELL;
  const wz = (gy - 4.5) * CELL;
  return [(wx + FACE_HW) * PX_PER_UNIT, (wz + FACE_HD) * PX_PER_UNIT];
}

function worldPoint(wx: number, wz: number): [number, number] {
  return [(wx + FACE_HW) * PX_PER_UNIT, (wz + FACE_HD) * PX_PER_UNIT];
}

function line(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  width: number,
  color: string,
): void {
  const [x1, y1] = gridPoint(ax, ay);
  const [x2, y2] = gridPoint(bx, by);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** 星位小角标（炮位、兵位） */
function drawStar(ctx: CanvasRenderingContext2D, gx: number, gy: number, color: string): void {
  const gap = 0.095 * PX_PER_UNIT;
  const len = 0.175 * PX_PER_UNIT;
  const thick = 0.032 * PX_PER_UNIT;
  const [cx, cy] = gridPoint(gx, gy);
  ctx.strokeStyle = color;
  ctx.lineWidth = thick;
  ctx.lineCap = "butt";
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      if (gx === 0 && dx < 0) continue;
      if (gx === 8 && dx > 0) continue;
      if (gy === 0 && dy < 0) continue;
      if (gy === 9 && dy > 0) continue;
      ctx.beginPath();
      ctx.moveTo(cx + dx * gap, cy + dy * (gap + len));
      ctx.lineTo(cx + dx * gap, cy + dy * gap);
      ctx.lineTo(cx + dx * (gap + len), cy + dy * gap);
      ctx.stroke();
    }
  }
}

/** 四角如意云纹 */
function drawCornerCloud(ctx: CanvasRenderingContext2D, sx: number, sy: number): void {
  const [cx, cy] = worldPoint(sx * 4.6, sy * 5.12);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sx, sy);
  ctx.strokeStyle = "rgba(46, 20, 6, 0.52)";
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  // 主卷云
  ctx.beginPath();
  ctx.arc(0, 0, 15, Math.PI * 0.1, Math.PI * 1.75);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-1, 1, 6.5, Math.PI * 0.2, Math.PI * 1.6);
  ctx.stroke();
  // 尾云
  ctx.beginPath();
  ctx.moveTo(-16, 12);
  ctx.bezierCurveTo(-34, 16, -46, 4, -36, -4);
  ctx.bezierCurveTo(-30, -9, -22, -4, -25, 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(12, -16);
  ctx.bezierCurveTo(16, -34, 4, -46, -4, -36);
  ctx.stroke();
  ctx.restore();
}

function buildBoardFaceCanvas(wood: CanvasImageSource): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = BOARD_W;
  canvas.height = BOARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  // 1) 黄花梨木纹底
  ctx.drawImage(wood, 0, 0, BOARD_W, BOARD_H);

  // 2) 中心提亮 + 四周压暗，让棋盘中心更聚焦
  const warm = ctx.createRadialGradient(
    BOARD_W * 0.5,
    BOARD_H * 0.48,
    BOARD_W * 0.08,
    BOARD_W * 0.5,
    BOARD_H * 0.5,
    BOARD_W * 0.72,
  );
  warm.addColorStop(0, "rgba(255, 224, 170, 0.10)");
  warm.addColorStop(0.55, "rgba(80, 38, 12, 0.02)");
  warm.addColorStop(1, "rgba(26, 10, 3, 0.34)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  const ink = "rgba(40, 19, 7, 0.86)";
  const inkSoft = "rgba(46, 22, 8, 0.62)";
  const inkFaint = "rgba(52, 27, 10, 0.42)";

  // 3) 外装饰边框（距棋盘线 0.24 格）
  const m = 0.24;
  ctx.strokeStyle = inkSoft;
  ctx.lineWidth = Math.max(1.5, 0.03 * PX_PER_UNIT);
  ctx.strokeRect(...rectFromGrid(-m, -m, 8 + m * 2, 9 + m * 2));
  let [x0, y0] = gridPoint(0, 0);
  let [x1, y1] = gridPoint(8, 9);
  ctx.strokeStyle = inkFaint;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x0 - m * 0.55 * PX_PER_UNIT, y0 - m * 0.55 * PX_PER_UNIT, x1 - x0 + m * 1.1 * PX_PER_UNIT, y1 - y0 + m * 1.1 * PX_PER_UNIT);

  // 四角云纹
  drawCornerCloud(ctx, -1, -1);
  drawCornerCloud(ctx, 1, -1);
  drawCornerCloud(ctx, -1, 1);
  drawCornerCloud(ctx, 1, 1);

  // 4) 横线 10 条（含河界两岸）
  for (let gy = 0; gy <= 9; gy++) {
    const edge = gy === 0 || gy === 9;
    line(ctx, 0, gy, 8, gy, edge ? 3.2 : 2.2, ink);
  }
  // 5) 竖线：边线贯通，中间 7 条在楚河汉界处断开
  for (let gx = 0; gx <= 8; gx++) {
    const edge = gx === 0 || gx === 8;
    if (edge) {
      line(ctx, gx, 0, gx, 9, 3.2, ink);
    } else {
      line(ctx, gx, 0, gx, 4, 2.2, ink);
      line(ctx, gx, 5, gx, 9, 2.2, ink);
    }
  }
  // 6) 九宫斜线
  for (const side of [0, 1]) {
    const yBase = side === 0 ? 0 : 7;
    const diag = "rgba(40, 19, 7, 0.74)";
    line(ctx, 3, yBase, 5, yBase + 2, 2.0, diag);
    line(ctx, 5, yBase, 3, yBase + 2, 2.0, diag);
  }
  // 7) 星位
  for (const [gx, gy] of [
    [1, 2],
    [7, 2],
    [1, 7],
    [7, 7],
    [0, 3],
    [2, 3],
    [4, 3],
    [6, 3],
    [8, 3],
    [0, 6],
    [2, 6],
    [4, 6],
    [6, 6],
    [8, 6],
  ] as const) {
    drawStar(ctx, gx, gy, "rgba(40, 19, 7, 0.8)");
  }

  // 8) 楚河 · 漢界（书法楷体）+ 中央朱印
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontPx = 76;
  ctx.font = `700 ${fontPx}px ${FONT_STACK}`;
  ctx.fillStyle = "rgba(38, 18, 6, 0.86)";
  const leftChars: [string, number][] = [
    ["楚", -2.86],
    ["河", -2.0],
  ];
  const rightChars: [string, number][] = [
    ["漢", 2.0],
    ["界", 2.86],
  ];
  for (const [ch, wx] of [...leftChars, ...rightChars]) {
    const [px, py] = worldPoint(wx, 0);
    // 轻微阴刻感
    ctx.fillStyle = "rgba(255, 231, 190, 0.18)";
    ctx.fillText(ch, px + 1.5, py + 3.5);
    ctx.fillStyle = "rgba(36, 17, 6, 0.88)";
    ctx.fillText(ch, px, py + 1);
  }
  // 朱印「弈」
  const [sx, sy] = worldPoint(0, 0);
  const size = 0.46 * PX_PER_UNIT;
  ctx.save();
  ctx.translate(sx, sy + 1);
  ctx.rotate(-0.045);
  const r = 7;
  ctx.beginPath();
  ctx.roundRect(-size / 2, -size / 2, size, size, r);
  ctx.fillStyle = "rgba(154, 24, 20, 0.9)";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255, 225, 190, 0.35)";
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 240, 214, 0.96)";
  ctx.font = `700 ${Math.round(size * 0.72)}px ${FONT_STACK}`;
  ctx.fillText("弈", 0, 2);
  ctx.restore();
  ctx.restore();

  // 9) 边缘轻微内阴影，衔接立体木框
  const edge = ctx.createLinearGradient(0, 0, 0, BOARD_H);
  edge.addColorStop(0, "rgba(10, 4, 1, 0.35)");
  edge.addColorStop(0.035, "rgba(10, 4, 1, 0)");
  edge.addColorStop(0.965, "rgba(10, 4, 1, 0)");
  edge.addColorStop(1, "rgba(10, 4, 1, 0.35)");
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  const edge2 = ctx.createLinearGradient(0, 0, BOARD_W, 0);
  edge2.addColorStop(0, "rgba(10, 4, 1, 0.32)");
  edge2.addColorStop(0.035, "rgba(10, 4, 1, 0)");
  edge2.addColorStop(0.965, "rgba(10, 4, 1, 0)");
  edge2.addColorStop(1, "rgba(10, 4, 1, 0.32)");
  ctx.fillStyle = edge2;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);

  return canvas;
}

function rectFromGrid(gx0: number, gy0: number, gw: number, gh: number): [number, number, number, number] {
  const [x, y] = gridPoint(gx0, gy0);
  return [x, y, gw * PX_PER_UNIT, gh * PX_PER_UNIT];
}


/** 克隆可重复贴图（独立 repeat / 包裹方式） */
export function tiledTexture(source: THREE.Texture, repeatX: number, repeatY: number): THREE.Texture {
  const t = source.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

let boardTemplateCanvas: HTMLCanvasElement | null = null;
let boardFaceTexture: THREE.CanvasTexture | null = null;

/** 生成（并缓存）棋盘面贴图：只需要传入一次已加载的木纹图 */
export function getBoardFaceTexture(wood: CanvasImageSource): THREE.CanvasTexture {
  if (!boardFaceTexture) {
    boardTemplateCanvas = buildBoardFaceCanvas(wood);
    const tex = new THREE.CanvasTexture(boardTemplateCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
    boardFaceTexture = tex;
  }
  return boardFaceTexture;
}

/* ------------------------------------------------------------------ */
/* 棋子刻字贴图                                                        */
/* ------------------------------------------------------------------ */

const decalCache = new Map<string, THREE.CanvasTexture>();

export function getDecalTexture(piece: number): THREE.CanvasTexture {
  const ch = pieceChar(piece);
  const red = piece > 0;
  const key = `${ch}:${red ? "r" : "b"}`;
  const cached = decalCache.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const c = size / 2;
    const ink = red ? "#c2201e" : "#f4d492";
    const inkDeep = red ? "#6d0d10" : "#d7a85a";

    // 外环 + 内细环
    ctx.lineWidth = 11;
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.95;
    ctx.beginPath();
    ctx.arc(c, c, 234, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(c, c, 213, 0, Math.PI * 2);
    ctx.stroke();

    // 四向小菱形装饰
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = ink;
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const rx = c + Math.cos(a) * 234;
      const ry = c + Math.sin(a) * 234;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(a + Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // 阴刻阴影 + 高光 + 主字
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const font = `700 286px ${FONT_STACK}`;
    ctx.font = font;
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.fillText(ch, c + 5, c + 9);
    ctx.fillStyle = red ? "rgba(255, 236, 200, 0.30)" : "rgba(255, 250, 235, 0.28)";
    ctx.fillText(ch, c - 3, c - 4);
    ctx.fillStyle = ink;
    ctx.fillText(ch, c, c + 2);
    // 主字上叠一层微微由亮到深的渐变，模拟刻漆反光
    const g = ctx.createLinearGradient(0, c - 140, 0, c + 140);
    g.addColorStop(0, red ? "rgba(255, 140, 110, 0.30)" : "rgba(255, 255, 230, 0.35)");
    g.addColorStop(0.5, "rgba(255, 255, 255, 0)");
    g.addColorStop(1, inkDeep);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(0, 0, size, size);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  decalCache.set(key, tex);
  return tex;
}

/** 粒子用的柔光圆点 */
let dotTexture: THREE.CanvasTexture | null = null;
export function getSoftDotTexture(): THREE.CanvasTexture {
  if (dotTexture) return dotTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  dotTexture = new THREE.CanvasTexture(canvas);
  dotTexture.colorSpace = THREE.SRGBColorSpace;
  dotTexture.needsUpdate = true;
  return dotTexture;
}
