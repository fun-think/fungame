/** 扑克牌面 / 牌背贴图：运行时用 Canvas 2D 绘制，字迹与花色保持矢量级清晰。 */
import * as THREE from "three";
import { RANK_LABEL, SUIT_SYMBOL, isRedSuit, type Card } from "../game/cards.ts";
import { i18n } from "../game/i18n.ts";

export const CARD_TEX_W = 300;
export const CARD_TEX_H = 420;

const FONT_SERIF = '"Georgia", "Times New Roman", "Noto Serif SC", "Songti SC", serif';
const FONT_SYMBOL = '"Segoe UI Symbol", "Apple Symbols", "DejaVu Sans", "Georgia", serif';
const FONT_CN = '"STKaiti", "KaiTi", "Kaiti SC", "Noto Serif SC", "Songti SC", "SimSun", serif';

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function toTexture(canvas: HTMLCanvasElement, anisotropy = 8): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

const INK_RED = "#c62828";
const INK_BLACK = "#1c2330";

/** 按最大宽度自动缩小字号，保证英文大小王角标与中央字样不溢出牌面 */
function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
  family: string,
  minSize = 16,
): number {
  let size = baseSize;
  ctx.font = `700 ${size}px ${family}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size = Math.max(minSize, size - 2);
    ctx.font = `700 ${size}px ${family}`;
  }
  return size;
}

function drawCornerIndex(
  ctx: CanvasRenderingContext2D,
  rank: string,
  suit: string,
  color: string,
  x: number,
  y: number,
  flip: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.rotate(Math.PI);
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const size = rank.length > 1 ? 50 : 62;
  ctx.font = `700 ${size}px ${FONT_SERIF}`;
  ctx.fillText(rank, 0, -4);
  ctx.font = `52px ${FONT_SYMBOL}`;
  ctx.fillText(suit, 0, 52);
  ctx.restore();
}

function drawNumberCard(ctx: CanvasRenderingContext2D, card: Card, color: string): void {
  const suit = SUIT_SYMBOL[card.suit];
  const rankText = RANK_LABEL[card.rank];
  const isFace = card.rank === 11 || card.rank === 12 || card.rank === 13;

  // 淡水印大点数
  ctx.save();
  ctx.globalAlpha = 0.055;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 250px ${FONT_SERIF}`;
  ctx.fillText(rankText, CARD_TEX_W / 2, CARD_TEX_H / 2 + 12);
  ctx.restore();

  if (isFace) {
    // J / Q / K：内嵌边框 + 大字母
    const red = card.suit === "heart" || card.suit === "diamond";
    ctx.save();
    roundRectPath(ctx, 58, 86, 184, 248, 20);
    const g = ctx.createLinearGradient(58, 86, 242, 334);
    if (red) {
      g.addColorStop(0, "#fff7ee");
      g.addColorStop(1, "#ffd9bf");
    } else {
      g.addColorStop(0, "#f6f8fc");
      g.addColorStop(1, "#d8e0ee");
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 顶部 / 底部小花色
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `30px ${FONT_SYMBOL}`;
    ctx.fillText(suit, CARD_TEX_W / 2, 114);
    ctx.fillText(suit, CARD_TEX_W / 2, 308);

    // 金色装饰线
    ctx.strokeStyle = "rgba(190, 140, 60, 0.5)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(106, 134);
    ctx.lineTo(194, 134);
    ctx.moveTo(106, 286);
    ctx.lineTo(194, 286);
    ctx.stroke();

    // 大字母
    ctx.font = `700 142px ${FONT_SERIF}`;
    ctx.fillText(rankText, CARD_TEX_W / 2, 212);
    ctx.restore();
    return;
  }

  // 数字牌 / A：中央大花色
  ctx.save();
  const cx = CARD_TEX_W / 2;
  const cy = 212;
  if (card.rank === 14) {
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(214, 170, 84, 0.16)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "rgba(196, 148, 64, 0.55)";
    ctx.stroke();
  }
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `200px ${FONT_SYMBOL}`;
  ctx.fillText(suit, cx, cy + 6);
  ctx.restore();
}

function drawJokerCard(ctx: CanvasRenderingContext2D, card: Card): void {
  const big = card.rank === 17;
  const color = big ? "#c01f1f" : "#1d2433";
  const gold = big ? "#d9a13a" : "#9fb0c9";

  ctx.save();
  // 中心光晕
  ctx.beginPath();
  ctx.arc(CARD_TEX_W / 2, 206, 88, 0, Math.PI * 2);
  const halo = ctx.createRadialGradient(CARD_TEX_W / 2, 206, 12, CARD_TEX_W / 2, 206, 92);
  halo.addColorStop(0, big ? "rgba(255, 196, 86, 0.4)" : "rgba(150, 170, 205, 0.32)");
  halo.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = halo;
  ctx.fill();

  if (big) {
    // 大王：放射金芒
    ctx.strokeStyle = "rgba(214, 150, 50, 0.5)";
    ctx.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r0 = 84;
      const r1 = i % 2 === 0 ? 108 : 98;
      ctx.beginPath();
      ctx.moveTo(CARD_TEX_W / 2 + Math.cos(a) * r0, 206 + Math.sin(a) * r0);
      ctx.lineTo(CARD_TEX_W / 2 + Math.cos(a) * r1, 206 + Math.sin(a) * r1);
      ctx.stroke();
    }
  } else {
    // 小王：月牙弧线
    ctx.strokeStyle = "rgba(110, 130, 165, 0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(CARD_TEX_W / 2, 206, 100, Math.PI * 0.16, Math.PI * 0.84);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(CARD_TEX_W / 2, 206, 108, Math.PI * 0.26, Math.PI * 0.74);
    ctx.stroke();
  }

  const glyph = i18n.t("card.glyph.joker");
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  fitFontSize(ctx, glyph, 210, 142, FONT_CN, 44);
  ctx.fillText(glyph, CARD_TEX_W / 2, 212);

  ctx.fillStyle = gold;
  ctx.font = `700 30px ${FONT_SERIF}`;
  ctx.fillText("★", CARD_TEX_W / 2, 104);

  ctx.fillStyle = color;
  ctx.globalAlpha = 0.72;
  ctx.font = `700 21px ${FONT_SERIF}`;
  ctx.fillText("J O K E R", CARD_TEX_W / 2, 342);
  ctx.restore();

  // 角标：大小 + 王（英文为 BIG / SMALL + JOKER）
  const sizeLabel = i18n.t(big ? "card.glyph.big" : "card.glyph.small");
  const jokerLabel = i18n.t("card.glyph.joker");
  const corner = (x: number, y: number, flip: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    fitFontSize(ctx, sizeLabel, 88, 52, FONT_CN, 18);
    ctx.fillText(sizeLabel, 0, -6);
    fitFontSize(ctx, jokerLabel, 88, 44, FONT_CN, 18);
    ctx.fillText(jokerLabel, 0, 46);
    ctx.restore();
  };
  corner(38, 44, false);
  corner(CARD_TEX_W - 38, CARD_TEX_H - 44, true);
}

function paintFace(canvas: HTMLCanvasElement, card: Card): void {
  const ctx = canvas.getContext("2d")!;
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;
  ctx.clearRect(0, 0, W, H);

  // 象牙白牌底
  roundRectPath(ctx, 2, 2, W - 4, H - 4, 26);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  if (card.suit === "joker") {
    if (card.rank === 17) {
      bg.addColorStop(0, "#fffaf0");
      bg.addColorStop(1, "#ffe9c8");
    } else {
      bg.addColorStop(0, "#f9fbff");
      bg.addColorStop(1, "#e4e9f3");
    }
  } else {
    bg.addColorStop(0, "#fffdf7");
    bg.addColorStop(0.55, "#fcf5e6");
    bg.addColorStop(1, "#f3e6cf");
  }
  ctx.fillStyle = bg;
  ctx.fill();

  // 外沿描边 + 内细线
  ctx.lineWidth = 3;
  ctx.strokeStyle = card.suit === "joker" ? (card.rank === 17 ? "#d4a24a" : "#a9b6cc") : "#d8c197";
  roundRectPath(ctx, 2, 2, W - 4, H - 4, 26);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(150, 112, 54, 0.22)";
  roundRectPath(ctx, 11, 11, W - 22, H - 22, 18);
  ctx.stroke();

  if (card.suit === "joker") {
    drawJokerCard(ctx, card);
    return;
  }

  const color = isRedSuit(card.suit) ? INK_RED : INK_BLACK;
  drawCornerIndex(ctx, RANK_LABEL[card.rank], SUIT_SYMBOL[card.suit], color, 40, 48, false);
  drawCornerIndex(ctx, RANK_LABEL[card.rank], SUIT_SYMBOL[card.suit], color, W - 40, H - 48, true);
  drawNumberCard(ctx, card, color);
}

const backCache = new Map<string, THREE.CanvasTexture>();

function paintBack(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d")!;
  const W = CARD_TEX_W;
  const H = CARD_TEX_H;
  ctx.clearRect(0, 0, W, H);

  roundRectPath(ctx, 2, 2, W - 4, H - 4, 26);
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#a1251f");
  bg.addColorStop(0.5, "#8a1a17");
  bg.addColorStop(1, "#6c1113");
  ctx.fillStyle = bg;
  ctx.fill();

  // 金色菱格纹
  ctx.save();
  roundRectPath(ctx, 12, 12, W - 24, H - 24, 18);
  ctx.clip();
  ctx.strokeStyle = "rgba(255, 214, 130, 0.15)";
  ctx.lineWidth = 1.6;
  for (let i = -H; i < W + H; i += 30) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - H, H);
    ctx.stroke();
  }
  // 中心微光
  const glow = ctx.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 170);
  glow.addColorStop(0, "rgba(255, 180, 90, 0.18)");
  glow.addColorStop(1, "rgba(255, 180, 90, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // 金色边框
  ctx.strokeStyle = "#e9bd66";
  ctx.lineWidth = 4;
  roundRectPath(ctx, 9, 9, W - 18, H - 18, 19);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 222, 150, 0.5)";
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, 18, 18, W - 36, H - 36, 13);
  ctx.stroke();

  // 四角饰点
  for (const [x, y] of [
    [34, 34],
    [W - 34, 34],
    [34, H - 34],
    [W - 34, H - 34],
  ]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "rgba(240, 196, 104, 0.85)";
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }

  // 中央徽章
  const cx = W / 2;
  const cy = H / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 76, 0, Math.PI * 2);
  ctx.fillStyle = "#5b1012";
  ctx.fill();
  ctx.strokeStyle = "#eec36c";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(238, 195, 108, 0.55)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#f8d98e";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 92px ${FONT_CN}`;
  ctx.fillText(i18n.t("card.glyph.back"), cx, cy + 6);
}

const faceCache = new Map<string, THREE.CanvasTexture>();

export function getFaceTexture(card: Card): THREE.CanvasTexture {
  // 普通牌面不含文字差异，按牌缓存；只有大小王随语言切换重绘
  const key = card.suit === "joker" ? `${i18n.getLocale()}|${card.id}` : card.id;
  const hit = faceCache.get(key);
  if (hit) return hit;
  const [canvas] = makeCanvas(CARD_TEX_W, CARD_TEX_H);
  paintFace(canvas, card);
  const tex = toTexture(canvas);
  faceCache.set(key, tex);
  return tex;
}

export function getBackTexture(): THREE.CanvasTexture {
  const locale = i18n.getLocale();
  const hit = backCache.get(locale);
  if (hit) return hit;
  const [canvas] = makeCanvas(CARD_TEX_W, CARD_TEX_H);
  paintBack(canvas);
  const tex = toTexture(canvas);
  backCache.set(locale, tex);
  return tex;
}
