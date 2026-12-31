/** 3D 牌桌上的文字贴图：玩家名称牌、不出气泡、牌型标签、底牌标题。 */
import * as THREE from "three";
import { i18n } from "../game/i18n.ts";
import { roundRectPath } from "./cardTextures.ts";

const FONT_CN = '"STKaiti", "KaiTi", "Kaiti SC", "Noto Serif SC", "Songti SC", "SimSun", serif';
const FONT_SANS = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Segoe UI", sans-serif';

const cache = new Map<string, THREE.CanvasTexture>();

/** 按最大宽度自动缩小字号（英文牌型名更长，避免超出贴图） */
function setFittedFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  weight: number,
  baseSize: number,
  family: string,
  minSize = 16,
): void {
  let size = baseSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size = Math.max(minSize, size - 2);
    ctx.font = `${weight} ${size}px ${family}`;
  }
}

function makeLabel(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const fullKey = `${i18n.getLocale()}|${key}`;
  const hit = cache.get(fullKey);
  if (hit) return hit;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, w, h);
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  cache.set(fullKey, tex);
  return tex;
}

export interface NameplateInfo {
  name: string;
  role: "landlord" | "farmer" | "pending";
  count: number;
  status: string;
  active: boolean;
}

const ROLE_STYLE: Record<NameplateInfo["role"], { bg: string; fg: string }> = {
  landlord: { bg: "#e3a62f", fg: "#3b1b06" },
  farmer: { bg: "#2d8c5c", fg: "#f0fff6" },
  pending: { bg: "rgba(255, 244, 220, 0.16)", fg: "#e8d3ac" },
};

const ROLE_KEY: Record<NameplateInfo["role"], string> = {
  landlord: "role.landlord",
  farmer: "role.peasant",
  pending: "role.pending",
};

export function getNameplateTexture(info: NameplateInfo): THREE.CanvasTexture {
  const key = `plate|${info.name}|${info.role}|${info.count}|${info.status}|${info.active ? 1 : 0}`;
  return makeLabel(key, 640, 220, (ctx) => {
    const W = 640;
    const H = 220;
    // 底板
    roundRectPath(ctx, 8, 8, W - 16, H - 16, 34);
    const bg = ctx.createLinearGradient(0, 8, 0, H - 8);
    bg.addColorStop(0, info.active ? "rgba(52, 20, 12, 0.94)" : "rgba(28, 12, 9, 0.88)");
    bg.addColorStop(1, "rgba(16, 7, 6, 0.9)");
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = info.active ? 5 : 3;
    ctx.strokeStyle = info.active ? "#ffd36b" : "rgba(218, 172, 92, 0.62)";
    roundRectPath(ctx, 8, 8, W - 16, H - 16, 34);
    ctx.stroke();
    if (info.active) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = "rgba(255, 214, 120, 0.35)";
      roundRectPath(ctx, 18, 18, W - 36, H - 36, 26);
      ctx.stroke();
    }

    // 名字
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffe9c2";
    setFittedFont(ctx, info.name, 230, 700, 56, FONT_CN, 36);
    ctx.fillText(info.name, 36, 82);
    const nameW = ctx.measureText(info.name).width;

    // 身份徽章
    const role = ROLE_STYLE[info.role];
    const roleText = i18n.t(ROLE_KEY[info.role]);
    ctx.font = `700 28px ${FONT_SANS}`;
    const roleW = ctx.measureText(roleText).width + 30;
    const px = 36 + nameW + 18;
    roundRectPath(ctx, px, 38, roleW, 46, 23);
    ctx.fillStyle = role.bg;
    ctx.fill();
    ctx.fillStyle = role.fg;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(roleText, px + roleW / 2, 62);

    // 剩余张数
    const countText = i18n.t("nameplate.left", { count: info.count });
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f8e4b8";
    setFittedFont(ctx, countText, 150, 700, 34, FONT_SANS, 22);
    ctx.fillText(countText, W - 36, 80);

    // 分隔线
    ctx.strokeStyle = "rgba(218, 172, 92, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(36, 108);
    ctx.lineTo(W - 36, 108);
    ctx.stroke();

    // 状态行
    ctx.fillStyle = "#e3a62f";
    ctx.save();
    ctx.translate(44, 156);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = info.active ? "#ffe19a" : "#ecd7b4";
    setFittedFont(ctx, info.status, W - 36 - 68, 600, 36, FONT_SANS, 22);
    ctx.fillText(info.status, 68, 158);
  });
}

export function getBubbleTexture(text: string, tone: "dark" | "gold" | "red" = "dark"): THREE.CanvasTexture {
  return makeLabel(`bubble|${text}|${tone}`, 280, 116, (ctx) => {
    const W = 280;
    const H = 116;
    roundRectPath(ctx, 8, 8, W - 16, H - 16, 50);
    if (tone === "gold") {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#ffd978");
      g.addColorStop(1, "#e2a030");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#fff1c4";
    } else if (tone === "red") {
      ctx.fillStyle = "rgba(150, 28, 22, 0.94)";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#f0c26c";
    } else {
      ctx.fillStyle = "rgba(22, 10, 8, 0.88)";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(226, 178, 96, 0.75)";
    }
    roundRectPath(ctx, 8, 8, W - 16, H - 16, 50);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = tone === "gold" ? "#3a1a06" : "#ffe7b0";
    setFittedFont(ctx, text, W - 58, 700, 52, FONT_CN, 26);
    ctx.fillText(text, W / 2, H / 2 + 3);
  });
}

export function getComboTagTexture(text: string): THREE.CanvasTexture {
  return makeLabel(`combo|${text}`, 440, 132, (ctx) => {
    const W = 440;
    const H = 132;
    roundRectPath(ctx, 8, 8, W - 16, H - 16, 42);
    ctx.fillStyle = "rgba(22, 10, 8, 0.82)";
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(230, 184, 104, 0.72)";
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffe2a6";
    setFittedFont(ctx, text, W - 56, 700, 62, FONT_CN, 26);
    ctx.fillText(text, W / 2, H / 2 + 3);
  });
}

export function getCaptionTexture(text: string): THREE.CanvasTexture {
  return makeLabel(`caption|${text}`, 480, 150, (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    setFittedFont(ctx, text, 480 - 48, 700, 78, FONT_CN, 34);
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = "rgba(246, 214, 146, 0.92)";
    ctx.fillText(text, 240, 78);
  });
}

/** 清空缓存（热更新 / 释放显存用，正常游戏不需要调用） */
export function clearLabelTextures(): void {
  for (const tex of cache.values()) tex.dispose();
  cache.clear();
}
