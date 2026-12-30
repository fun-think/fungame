import type { PosterData } from "@fungame/shared-types";

/** 成绩海报渲染：1080 × 1440 竖版，纯 Canvas 离屏绘制，不依赖 DOM 截图 */

const W = 1080;
const H = 1440;
const PAD = 72;
const FONT = '"Inter", "Segoe UI", "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean;
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return `rgba(139,92,246,${alpha})`;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`封面加载失败 / Failed to load cover: ${src}`));
    img.src = src;
  });
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  baseSize: number,
  maxWidth: number,
  minSize: number,
): number {
  let size = baseSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

function formatScore(data: PosterData, value: number, locale: "zh" | "en"): string {
  const isSeconds = data.scoreUnit === "秒" || data.scoreUnit === "s";
  if (isSeconds) {
    const seconds = value >= 1000 ? value / 1000 : value;
    return locale === "en" ? `${seconds.toFixed(2)} s` : `${seconds.toFixed(2)} 秒`;
  }
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return data.scoreUnit ? `${rounded} ${data.scoreUnit}` : rounded;
}

function drawPseudoQr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  seed: string,
): void {
  const cells = 21;
  const cell = size / cells;
  ctx.save();
  roundRectPath(ctx, x - 8, y - 8, size + 16, size + 16, 16);
  ctx.fillStyle = "#ffffff";
  ctx.fill();

  const rand = mulberry32(hashString(seed));
  const isFinder = (r: number, c: number): boolean => {
    const zones = [
      [0, 0],
      [0, 14],
      [14, 0],
    ];
    return zones.some(([zr, zc]) => r >= zr && r < zr + 7 && c >= zc && c < zc + 7);
  };

  ctx.fillStyle = "#0b1020";
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      if (isFinder(r, c)) continue;
      if (rand() < 0.46) {
        ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  const finders: [number, number][] = [
    [0, 0],
    [0, 14],
    [14, 0],
  ];
  for (const [fr, fc] of finders) {
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(x + fc * cell, y + fr * cell, cell * 7, cell * 7);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + (fc + 1) * cell, y + (fr + 1) * cell, cell * 5, cell * 5);
    ctx.fillStyle = "#0b1020";
    ctx.fillRect(x + (fc + 2) * cell, y + (fr + 2) * cell, cell * 3, cell * 3);
  }
  ctx.restore();
}

export async function renderPoster(data: PosterData): Promise<Blob> {
  const locale: "zh" | "en" = data.locale === "en" ? "en" : "zh";
  const isEn = locale === "en";
  const tr = (zh: string, en: string) => (isEn ? en : zh);
  if (typeof document === "undefined") {
    throw new Error(tr("海报渲染需要在浏览器环境中进行", "Poster rendering must run in a browser"));
  }
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error(tr("当前环境不支持 Canvas 2D", "Canvas 2D is not supported in this environment"));

  const accent = data.accent || "#8b5cf6";
  const accent2 = data.accent2 || "#22d3ee";

  /* ---------------- 背景 ---------------- */
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#070b18");
  bg.addColorStop(0.55, "#101726");
  bg.addColorStop(1, "#090d1a");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(W - 120, 140, 20, W - 120, 140, 620);
  glow1.addColorStop(0, hexToRgba(accent, 0.42));
  glow1.addColorStop(1, hexToRgba(accent, 0));
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(80, 1240, 20, 80, 1240, 560);
  glow2.addColorStop(0, hexToRgba(accent2, 0.28));
  glow2.addColorStop(1, hexToRgba(accent2, 0));
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,0.035)";
  ctx.lineWidth = 2;
  for (let i = -H; i < W; i += 96) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H, H);
    ctx.stroke();
  }
  ctx.restore();

  const dotRand = mulberry32(hashString(data.gameId + data.nickname));
  ctx.fillStyle = "rgba(255,255,255,0.055)";
  for (let i = 0; i < 130; i++) {
    ctx.beginPath();
    ctx.arc(dotRand() * W, dotRand() * H, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }

  /* ---------------- 顶部品牌栏 ---------------- */
  const logoGrad = ctx.createLinearGradient(PAD, 52, PAD + 46, 98);
  logoGrad.addColorStop(0, accent);
  logoGrad.addColorStop(1, accent2);
  roundRectPath(ctx, PAD, 52, 46, 46, 14);
  ctx.fillStyle = logoGrad;
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 28px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("G", PAD + 23, 76);

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 30px ${FONT}`;
  ctx.fillText("FUN GAME", PAD + 62, 78);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `500 20px ${FONT}`;
  ctx.fillText(tr("趣游盒子 · 成绩海报", "FunGame · Score Poster"), PAD + 62, 104);

  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText(data.date, W - PAD, 76);
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.font = `500 19px ${FONT}`;
  ctx.fillText(data.nickname, W - PAD, 104);
  ctx.textAlign = "left";

  /* ---------------- 封面 ---------------- */
  const coverX = PAD;
  const coverY = 156;
  const coverW = W - PAD * 2;
  const coverH = 486;
  ctx.save();
  roundRectPath(ctx, coverX, coverY, coverW, coverH, 34);
  ctx.clip();
  let coverDrawn = false;
  try {
    const img = await loadImage(data.coverUrl);
    const scale = Math.max(coverW / img.width, coverH / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, coverX + (coverW - dw) / 2, coverY + (coverH - dh) / 2, dw, dh);
    coverDrawn = true;
  } catch {
    coverDrawn = false;
  }
  if (!coverDrawn) {
    const fallback = ctx.createLinearGradient(coverX, coverY, coverX + coverW, coverY + coverH);
    fallback.addColorStop(0, accent);
    fallback.addColorStop(1, accent2);
    ctx.fillStyle = fallback;
    ctx.fillRect(coverX, coverY, coverW, coverH);
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = `800 150px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(data.gameTitle.slice(0, 1), coverX + coverW / 2, coverY + coverH / 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }
  const coverShade = ctx.createLinearGradient(0, coverY + coverH * 0.55, 0, coverY + coverH);
  coverShade.addColorStop(0, "rgba(4,8,18,0)");
  coverShade.addColorStop(1, "rgba(4,8,18,0.72)");
  ctx.fillStyle = coverShade;
  ctx.fillRect(coverX, coverY, coverW, coverH);

  // 封面左下角小标签
  ctx.fillStyle = "rgba(8,12,24,0.62)";
  roundRectPath(ctx, coverX + 24, coverY + coverH - 66, 190, 44, 22);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = `600 22px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(tr("趣游盒子 · 3D 游戏", "FunGame · 3D Games"), coverX + 24 + 95, coverY + coverH - 44);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.restore();

  roundRectPath(ctx, coverX, coverY, coverW, coverH, 34);
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (data.isRecord) {
    const badgeW = isEn ? 200 : 176;
    const badgeX = coverX + coverW - badgeW - 24;
    const badgeY = coverY + 26;
    const badgeGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + 56);
    badgeGrad.addColorStop(0, accent);
    badgeGrad.addColorStop(1, accent2);
    roundRectPath(ctx, badgeX, badgeY, badgeW, 56, 28);
    ctx.fillStyle = badgeGrad;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${isEn ? 22 : 26}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(tr("新纪录", "NEW RECORD"), badgeX + badgeW / 2, badgeY + 29);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
  }

  /* ---------------- 标题 ---------------- */
  ctx.fillStyle = "#ffffff";
  const titleSize = fitFontSize(ctx, data.gameTitle, 800, 64, coverW, 40);
  ctx.font = `800 ${titleSize}px ${FONT}`;
  ctx.fillText(data.gameTitle, PAD, 742);
  ctx.fillStyle = "rgba(255,255,255,0.58)";
  ctx.font = `500 30px ${FONT}`;
  ctx.fillText(data.gameSubtitle, PAD, 792);

  /* ---------------- 分数 ---------------- */
  ctx.fillStyle = accent;
  roundRectPath(ctx, PAD, 846, 8, 26, 4);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText(tr("本局得分", "YOUR SCORE"), PAD + 22, 868);

  const scoreText =
    data.scoreUnit === "秒" || data.scoreUnit === "s"
      ? formatScore(data, data.score, locale).replace(/\s*(秒|s)$/, "")
      : String(Math.round(data.score));
  const scoreSize = fitFontSize(ctx, scoreText, 900, 150, 720, 72);
  ctx.font = `900 ${scoreSize}px ${FONT}`;
  const scoreWidth = ctx.measureText(scoreText).width;
  const scoreGrad = ctx.createLinearGradient(PAD, 880, PAD + Math.max(scoreWidth, 320), 1010);
  scoreGrad.addColorStop(0, accent);
  scoreGrad.addColorStop(0.55, "#ffffff");
  scoreGrad.addColorStop(1, accent2);
  ctx.fillStyle = scoreGrad;
  ctx.fillText(scoreText, PAD, 1008);
  if (data.scoreUnit) {
    ctx.fillStyle = "rgba(255,255,255,0.68)";
    ctx.font = `700 40px ${FONT}`;
    const unitText = data.scoreUnit === "秒" ? (isEn ? "s" : "秒") : data.scoreUnit;
    ctx.fillText(unitText, PAD + scoreWidth + 18, 1000);
  }

  /* ---------------- 统计胶囊 ---------------- */
  const pillY = 1050;
  const pillH = 88;
  const gap = 32;
  const pillW = (coverW - gap) / 2;
  const pills: { label: string; value: string }[] = [
    { label: tr("历史最高", "PERSONAL BEST"), value: formatScore(data, data.best, locale) },
    {
      label: tr("全服排名", "GLOBAL RANK"),
      value: data.rank > 0 ? `#${data.rank}` : tr("未上榜", "UNRANKED"),
    },
  ];
  pills.forEach((pill, idx) => {
    const px = PAD + idx * (pillW + gap);
    roundRectPath(ctx, px, pillY, pillW, pillH, 24);
    ctx.fillStyle = "rgba(255,255,255,0.055)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.45)";
    ctx.font = `500 21px ${FONT}`;
    ctx.fillText(pill.label, px + 28, pillY + 34);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText(pill.value, px + 28, pillY + 72);
  });

  /* ---------------- 邀请卡片 ---------------- */
  const inviteY = 1176;
  const inviteH = 190;
  roundRectPath(ctx, PAD, inviteY, coverW, inviteH, 28);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const qrSize = 146;
  drawPseudoQr(ctx, PAD + coverW - 24 - qrSize, inviteY + (inviteH - qrSize) / 2, qrSize, data.inviteCode + data.gameId);

  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.font = `500 23px ${FONT}`;
  ctx.fillText(tr("扫码或输入邀请码 · 一起开黑", "Scan or enter invite code · Play together"), PAD + 34, inviteY + 52);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText(data.inviteCode, PAD + 34, inviteY + 118);
  ctx.fillStyle = "rgba(255,255,255,0.42)";
  ctx.font = `500 19px ${FONT}`;
  ctx.fillText(tr("分享有礼 · 好友填写邀请码双方得金币", "Invite friends · you both earn coins"), PAD + 34, inviteY + 156);

  /* ---------------- 页脚 ---------------- */
  ctx.fillStyle = "rgba(255,255,255,0.32)";
  ctx.font = `500 20px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText(tr("FUN GAME · 18 款 3D 游戏合集", "FUN GAME · 18 3D GAMES COLLECTION"), W / 2, H - 24);
  ctx.textAlign = "left";

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(tr("海报生成失败", "Failed to generate poster")));
      },
      "image/jpeg",
      0.92,
    );
  });
}

export function posterFileName(data: PosterData): string {
  const safeTitle = data.gameId.replace(/[^a-z0-9-]/gi, "");
  return `fungame-${safeTitle}-${Math.round(data.score)}.jpg`;
}
