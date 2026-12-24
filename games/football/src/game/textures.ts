import * as THREE from "three";
import { PITCH, TEAMS } from "./config";
import type { TeamId } from "./types";

function canvas2d(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { canvas, ctx };
}

function makeTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Full pitch texture: mow stripes, wear, markings, subtle branding. */
export function createPitchTexture() {
  const W = 2048;
  const H = 1365;
  const { canvas, ctx } = canvas2d(W, H);
  const pxPerM = W / (PITCH.halfLength * 2);
  const mx = (x: number) => (x + PITCH.halfLength) * pxPerM;
  const mz = (z: number) => (z + PITCH.halfWidth) * pxPerM;
  const ml = (m: number) => m * pxPerM;

  // base + mowing stripes along the length
  ctx.fillStyle = "#0a3322";
  ctx.fillRect(0, 0, W, H);
  const stripes = 16;
  for (let i = 0; i < stripes; i++) {
    const x0 = (i / stripes) * W;
    const w = W / stripes;
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    if (i % 2 === 0) {
      g.addColorStop(0, "#0c3c28");
      g.addColorStop(0.5, "#10482f");
      g.addColorStop(1, "#0c3c28");
    } else {
      g.addColorStop(0, "#082c1e");
      g.addColorStop(0.5, "#0b3725");
      g.addColorStop(1, "#082c1e");
    }
    ctx.fillStyle = g;
    ctx.fillRect(x0, 0, w + 1, H);
  }

  // fine grass grain
  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H;
    const a = Math.random() * 0.06;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(150,255,200,${a})` : `rgba(0,20,10,${a})`;
    ctx.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }

  // broad light pools from the floodlights
  for (const [cx, cy] of [
    [0.22, 0.25],
    [0.78, 0.25],
    [0.22, 0.75],
    [0.78, 0.75],
  ]) {
    const g = ctx.createRadialGradient(cx * W, cy * H, 10, cx * W, cy * H, W * 0.35);
    g.addColorStop(0, "rgba(180,255,230,0.10)");
    g.addColorStop(0.6, "rgba(120,255,210,0.03)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const line = (x1: number, z1: number, x2: number, z2: number, width = 0.11) => {
    ctx.strokeStyle = "rgba(232,255,244,0.92)";
    ctx.lineWidth = ml(width);
    ctx.lineCap = "square";
    ctx.beginPath();
    ctx.moveTo(mx(x1), mz(z1));
    ctx.lineTo(mx(x2), mz(z2));
    ctx.stroke();
  };
  const rect = (x1: number, z1: number, x2: number, z2: number) => {
    ctx.strokeStyle = "rgba(232,255,244,0.9)";
    ctx.lineWidth = ml(0.11);
    ctx.strokeRect(mx(x1), mz(z1), ml(x2 - x1), ml(z2 - z1));
  };

  const L = PITCH.halfLength;
  const Wd = PITCH.halfWidth;
  rect(-L + 0.16, -Wd + 0.16, L - 0.16, Wd - 0.16);
  line(0, -Wd + 0.16, 0, Wd - 0.16);

  ctx.strokeStyle = "rgba(232,255,244,0.9)";
  ctx.lineWidth = ml(0.11);
  ctx.beginPath();
  ctx.arc(mx(0), mz(0), ml(PITCH.centerCircle), 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(232,255,244,0.9)";
  ctx.beginPath();
  ctx.arc(mx(0), mz(0), ml(0.16), 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    const goalLine = side * (L - 0.16);
    const boxInner = side * (L - PITCH.boxDepth);
    rect(Math.min(goalLine, boxInner), -PITCH.boxWidth / 2, Math.max(goalLine, boxInner), PITCH.boxWidth / 2);
    const gaInner = side * (L - 1.7);
    rect(Math.min(goalLine, gaInner), -2.6, Math.max(goalLine, gaInner), 2.6);
    ctx.fillStyle = "rgba(232,255,244,0.9)";
    ctx.beginPath();
    ctx.arc(mx(side * (L - 3.1)), mz(0), ml(0.12), 0, Math.PI * 2);
    ctx.fill();
    // penalty arc
    ctx.strokeStyle = "rgba(232,255,244,0.82)";
    ctx.beginPath();
    const start = side > 0 ? Math.PI * 0.6 : Math.PI * 1.6;
    ctx.arc(mx(side * (L - 3.1)), mz(0), ml(4.35), start, start + Math.PI * 0.8);
    ctx.stroke();
  }

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      ctx.strokeStyle = "rgba(232,255,244,0.7)";
      ctx.lineWidth = ml(0.08);
      ctx.beginPath();
      const cx = mx(sx * (L - 0.16));
      const cy = mz(sz * (Wd - 0.16));
      const start = sx > 0 ? Math.PI : 0;
      const end = sz > 0 ? Math.PI / 2 : Math.PI * 1.5;
      ctx.arc(cx, cy, ml(0.65), sz > 0 ? start : end, sz > 0 ? start + Math.PI / 2 : end + Math.PI / 2);
      ctx.stroke();
    }
  }

  // central brand mark
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = "#d9fff2";
  ctx.font = `800 ${Math.round(pxPerM * 2.1)}px "Bahnschrift", "Arial Narrow", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("NEON LEAGUE", 0, 0);
  ctx.restore();

  // subtle black vignette to focus play
  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.72);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.3)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  return makeTexture(canvas);
}

export function createAdTexture() {
  const { canvas, ctx } = canvas2d(2048, 160);
  ctx.fillStyle = "#04070d";
  ctx.fillRect(0, 0, 2048, 160);
  const gradient = ctx.createLinearGradient(0, 0, 2048, 0);
  gradient.addColorStop(0, "#0c2c3a");
  gradient.addColorStop(0.5, "#04070d");
  gradient.addColorStop(1, "#2c0b18");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2048, 160);

  const items = [
    { text: "NEON LEAGUE", color: "#4bf3ff" },
    { text: "AZURE FC", color: "#22d3ee" },
    { text: "R3F", color: "#d9fff2" },
    { text: "MATCHDAY 01", color: "#fb3b64" },
    { text: "CRIMSON FC", color: "#fb3b64" },
    { text: "PLAY FAST", color: "#ffd166" },
  ];
  ctx.textBaseline = "middle";
  ctx.font = '700 62px "Bahnschrift", "Arial Narrow", sans-serif';
  let x = 60;
  for (let i = 0; i < 4; i++) {
    for (const item of items) {
      ctx.fillStyle = item.color;
      ctx.globalAlpha = 0.95;
      ctx.fillText(item.text, x, 82);
      x += ctx.measureText(item.text).width + 54;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = "#7d8b9a";
      ctx.fillText("//", x, 82);
      x += 38;
      if (x > 2000) {
        x = 60;
        ctx.globalAlpha = 1;
      }
    }
  }
  // neon underline
  const glow = ctx.createLinearGradient(0, 0, 2048, 0);
  glow.addColorStop(0, "rgba(34,211,238,0.9)");
  glow.addColorStop(0.5, "rgba(217,255,242,0.4)");
  glow.addColorStop(1, "rgba(251,59,100,0.9)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 152, 2048, 8);
  return makeTexture(canvas);
}

export function createGlowTexture(inner = "rgba(180,255,255,1)", outer = "rgba(80,220,255,0)") {
  const { canvas, ctx } = canvas2d(256, 256);
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 126);
  g.addColorStop(0, inner);
  g.addColorStop(0.18, "rgba(150,255,255,0.55)");
  g.addColorStop(0.52, "rgba(80,220,255,0.14)");
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return makeTexture(canvas);
}

export function createShadowTexture() {
  const { canvas, ctx } = canvas2d(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.55, "rgba(0,0,0,0.28)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function drawBadge(ctx: CanvasRenderingContext2D, team: TeamId, size: number) {
  const style = TEAMS[team];
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(c, c);

  // shield
  ctx.beginPath();
  ctx.moveTo(-size * 0.34, -size * 0.38);
  ctx.lineTo(size * 0.34, -size * 0.38);
  ctx.lineTo(size * 0.3, size * 0.1);
  ctx.lineTo(0, size * 0.42);
  ctx.lineTo(-size * 0.3, size * 0.1);
  ctx.closePath();
  ctx.fillStyle = style.secondary;
  ctx.fill();
  ctx.lineWidth = size * 0.035;
  ctx.strokeStyle = style.primary;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-size * 0.26, -size * 0.3);
  ctx.lineTo(size * 0.26, -size * 0.3);
  ctx.lineTo(size * 0.22, size * 0.04);
  ctx.lineTo(0, size * 0.32);
  ctx.lineTo(-size * 0.22, size * 0.04);
  ctx.closePath();
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.lineWidth = size * 0.012;
  ctx.stroke();

  ctx.fillStyle = style.primary;
  ctx.font = `900 ${Math.round(size * 0.3)}px "Bahnschrift", "Arial Narrow", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(style.badge, 0, -size * 0.06);

  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `600 ${Math.round(size * 0.075)}px "Bahnschrift", sans-serif`;
  ctx.fillText("NEON LEAGUE", 0, size * 0.18);
  ctx.restore();
}

export function createBadgeTexture(team: TeamId) {
  const { canvas, ctx } = canvas2d(256, 256);
  drawBadge(ctx, team, 256);
  return makeTexture(canvas);
}

export function createCrowdTexture() {
  const { canvas, ctx } = canvas2d(512, 256);
  ctx.fillStyle = "#05070d";
  ctx.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const colors = ["#22d3ee", "#fb3b64", "#ffd166", "#d9fff2", "#31445c"];
    ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
    ctx.globalAlpha = 0.25 + Math.random() * 0.55;
    ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
  }
  ctx.globalAlpha = 1;
  return makeTexture(canvas);
}
