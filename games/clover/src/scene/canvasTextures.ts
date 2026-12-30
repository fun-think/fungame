/** 运行时 Canvas 贴图：问号砖 / 空砖 / 木板 / 终点方格旗。文字与符号保持代码绘制，清晰不糊。 */
import * as THREE from "three";

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!];
}

function toTex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function makeQuestionTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  // 金色方块底
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#ffd95a");
  g.addColorStop(0.55, "#f7b731");
  g.addColorStop(1, "#d98a14");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // 内框高光 / 阴影边
  ctx.lineWidth = 12;
  ctx.strokeStyle = "rgba(255,248,200,0.75)";
  ctx.strokeRect(10, 10, 236, 236);
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(140,74,6,0.55)";
  ctx.strokeRect(4, 4, 248, 248);
  // 四角铆钉
  for (const [x, y] of [[36, 36], [220, 36], [36, 220], [220, 220]]) {
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#b9740c";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 2, y - 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#ffe9a0";
    ctx.fill();
  }
  // 白色问号 + 深色描边
  ctx.font = "900 168px 'Arial Black', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 22;
  ctx.strokeStyle = "#7a4408";
  ctx.strokeText("?", 128, 138);
  ctx.fillStyle = "#fffbe8";
  ctx.fillText("?", 128, 138);
  return toTex(c);
}

export function makeUsedTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#9a7448");
  g.addColorStop(1, "#5c3f22");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.lineWidth = 12;
  ctx.strokeStyle = "rgba(255,225,170,0.28)";
  ctx.strokeRect(10, 10, 236, 236);
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(30,18,8,0.55)";
  ctx.strokeRect(4, 4, 248, 248);
  for (const [x, y] of [[36, 36], [220, 36], [36, 220], [220, 220]]) {
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#3f2a14";
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(40,24,10,0.45)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(84, 128);
  ctx.lineTo(128, 158);
  ctx.lineTo(172, 128);
  ctx.stroke();
  return toTex(c);
}

export function makePlankTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(256, 128);
  ctx.fillStyle = "#c98a3f";
  ctx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 4; i++) {
    const y = i * 32;
    const shade = i % 2 === 0 ? "#d3984a" : "#c28339";
    ctx.fillStyle = shade;
    ctx.fillRect(0, y + 2, 256, 28);
    ctx.fillStyle = "rgba(92,52,14,0.65)";
    ctx.fillRect(0, y, 256, 3);
    // 木纹
    ctx.strokeStyle = "rgba(120,72,22,0.35)";
    ctx.lineWidth = 2;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(10 + k * 80, y + 10 + k * 4);
      ctx.bezierCurveTo(40 + k * 80, y + 6, 60 + k * 80, y + 22, 90 + k * 80, y + 16);
      ctx.stroke();
    }
    // 钉子
    ctx.fillStyle = "#6d4418";
    ctx.beginPath();
    ctx.arc(14, y + 16, 3.5, 0, Math.PI * 2);
    ctx.arc(242, y + 16, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(70,38,8,0.8)";
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, 256, 128);
  return toTex(c);
}

export function makeFlagTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(192, 144);
  const cols = 6;
  const rows = 4;
  const cw = 192 / cols;
  const ch = 144 / rows;
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      ctx.fillStyle = (r + q) % 2 === 0 ? "#e8483f" : "#fff4dc";
      ctx.fillRect(q * cw, r * ch, cw + 1, ch + 1);
    }
  }
  ctx.strokeStyle = "rgba(90,26,20,0.8)";
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, 192, 144);
  return toTex(c);
}

export function makeStarTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64);
  ctx.translate(32, 32);
  ctx.fillStyle = "#fff7c8";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 30 : 12;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  return toTex(c);
}

export function makePipeTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 256);
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, "#1f8f4a");
  g.addColorStop(0.28, "#7be08f");
  g.addColorStop(0.5, "#37c56a");
  g.addColorStop(0.82, "#1d8b47");
  g.addColorStop(1, "#0f5a2c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(30, 0, 10, 256);
  ctx.strokeStyle = "rgba(10,50,24,0.75)";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 248);
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  ctx.fillRect(0, 0, 128, 34);
  ctx.fillStyle = "rgba(10,50,24,0.8)";
  ctx.fillRect(0, 34, 128, 8);
  return toTex(c);
}
