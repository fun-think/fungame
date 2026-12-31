/** 程序化 Canvas / Data 贴图：地形色图、水深图、木纹、茅草、金属、旗帜与粒子精灵。 */
import * as THREE from "three";
import { hash2, clamp, lerp, smoothstep, fbm2 } from "../game/math";
import { padClearDistance, pathDistance } from "../game/terrain";

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function gridSample(grid: Float32Array, n: number, half: number, x: number, z: number): number {
  const step = (half * 2) / n;
  const fx = clamp((x + half) / step, 0, n - 0.001);
  const fz = clamp((z + half) / step, 0, n - 0.001);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const ux = fx - ix;
  const uz = fz - iz;
  const a = grid[iz * (n + 1) + ix];
  const b = grid[iz * (n + 1) + ix + 1];
  const c = grid[(iz + 1) * (n + 1) + ix];
  const d = grid[(iz + 1) * (n + 1) + ix + 1];
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uz);
}

function mixRgb(a: number[], b: number[], t: number): number[] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** 512² 地形色图：沙滩 / 草地 / 岩壁 / 小径 / 据点泥地 / 海床 */
export function makeTerrainTexture(grid: Float32Array, n: number, half: number, size = 512): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  const data = img.data;
  const step = (half * 2) / n;
  const SAND = [230, 208, 152];
  const WET = [192, 168, 114];
  const SEABED = [142, 158, 126];
  const GRASS_A = [60, 104, 48];
  const GRASS_B = [104, 148, 62];
  const GRASS_DARK = [44, 82, 40];
  const GRASS_DRY = [146, 148, 70];
  const ROCK = [132, 124, 108];
  const ROCK_DARK = [98, 91, 80];
  const DIRT = [158, 124, 80];
  const PAD_DIRT = [150, 120, 78];
  for (let py = 0; py < size; py++) {
    const z = -half + ((py + 0.5) / size) * half * 2;
    for (let px = 0; px < size; px++) {
      const x = -half + ((px + 0.5) / size) * half * 2;
      const h = gridSample(grid, n, half, x, z);
      const e = step * 0.6;
      const hx = gridSample(grid, n, half, x + e, z) - gridSample(grid, n, half, x - e, z);
      const hz = gridSample(grid, n, half, x, z + e) - gridSample(grid, n, half, x, z - e);
      const slope = Math.hypot(hx, hz) / (2 * e);
      const n1 = fbm2(x * 0.045 + 7.1, z * 0.045 - 3.3, 3, 21);
      const n2 = fbm2(x * 0.16 - 2.0, z * 0.16 + 5.0, 2, 33);
      const fine = hash2(px, py, 7) - 0.5;

      // 草地底色（含深色林下斑块）
      let col = mixRgb(GRASS_A, GRASS_B, clamp(n1 * 1.3 - 0.15 + fine * 0.2, 0, 1));
      const patch = clamp((0.44 - n1) * 4.0, 0, 1);
      if (patch > 0) col = mixRgb(col, GRASS_DARK, patch * 0.75);
      if (n2 > 0.56) col = mixRgb(col, GRASS_DRY, clamp((n2 - 0.56) * 2.6, 0, 0.6));
      // 沙滩
      if (h < 2.5) {
        const sandW = 1 - smoothstep(1.7 + (n1 - 0.5) * 0.9, 2.5 + (n1 - 0.5) * 0.9, h);
        col = mixRgb(col, SAND, sandW);
        if (h < 0.45) col = mixRgb(col, h < 0.1 ? WET : mixRgb(WET, SAND, 0.5), clamp((0.45 - h) / 0.4, 0, 1));
      }
      // 水下海床
      if (h < 0) col = mixRgb(WET, SEABED, clamp(-h / 5, 0, 1));
      // 岩石（陡坡 / 高处）
      const rockW = clamp(smoothstep(0.52, 0.92, slope + (n2 - 0.5) * 0.18) + smoothstep(25, 31, h), 0, 1);
      if (rockW > 0 && h > 0.2) col = mixRgb(col, mixRgb(ROCK, ROCK_DARK, n1), rockW);
      // 小径
      const pd = pathDistance(x, z);
      if (pd < 3.6) {
        const pw = (1 - smoothstep(1.5 + n2 * 0.7, 3.0 + n2 * 0.8, pd)) * (h > 0.6 ? 1 : 0);
        if (pw > 0) col = mixRgb(col, mixRgb(DIRT, PAD_DIRT, fine + 0.5), pw * 0.92);
      }
      // 据点泥地
      const cd = padClearDistance(x, z);
      if (cd < 1.2) {
        const cw = 1 - smoothstep(-0.4, 1.2 + (n2 - 0.5) * 1.2, cd);
        if (cw > 0) col = mixRgb(col, mixRgb(PAD_DIRT, DIRT, n1), cw * 0.9);
      }
      // 细微明暗
      const shade = 0.86 + fine * 0.28 + (n2 - 0.5) * 0.12;
      const i = (py * size + px) * 4;
      data[i] = clamp(col[0] * shade, 0, 255);
      data[i + 1] = clamp(col[1] * shade, 0, 255);
      data[i + 2] = clamp(col[2] * shade, 0, 255);
      data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 128² 水深 DataTexture：R 通道 = (h + 12) / 20，供海洋着色器判定浅滩与泡沫 */
export function makeDepthTexture(grid: Float32Array, n: number, half: number, size = 128): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let iz = 0; iz < size; iz++) {
    const z = -half + ((iz + 0.5) / size) * half * 2;
    for (let ix = 0; ix < size; ix++) {
      const x = -half + ((ix + 0.5) / size) * half * 2;
      const h = gridSample(grid, n, half, x, z);
      const v = clamp((h + 12) / 20, 0, 1);
      const i = (iz * size + ix) * 4;
      data[i] = Math.round(v * 255);
      data[i + 1] = 0;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** 64² 高频噪声（地形近景细节乘色） */
export function makeDetailTexture(size = 64): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm2(x * 0.22, y * 0.22, 2, 91);
      const v = clamp(150 + n * 150 + (hash2(x, y, 3) - 0.5) * 60, 0, 255);
      const i = (y * size + x) * 4;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** 木板贴图（横向木板 + 木纹 + 钉眼） */
export function makeWoodTexture(base: string, dark: string, planks = 4): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 128);
  const s = 128;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, s, s);
  const ph = s / planks;
  for (let p = 0; p < planks; p++) {
    const y0 = p * ph;
    const shade = 0.86 + hash2(p, 5, 1) * 0.28;
    ctx.fillStyle = `rgba(0,0,0,${(1 - shade).toFixed(3)})`;
    ctx.fillRect(0, y0, s, ph);
    // 木纹
    for (let i = 0; i < 16; i++) {
      const yy = y0 + hash2(p, i, 2) * ph;
      ctx.strokeStyle = i % 3 === 0 ? dark : "rgba(255,255,255,0.06)";
      ctx.globalAlpha = 0.16 + hash2(i, p, 3) * 0.22;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const x0 = hash2(p, i, 4) * s;
      ctx.moveTo(x0, yy);
      ctx.bezierCurveTo(x0 + 20, yy + 2, x0 + 44, yy - 2, x0 + 64 + hash2(p, i, 6) * 40, yy);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 板缝
    ctx.fillStyle = dark;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, y0, s, 2);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, y0 + ph - 2, s, 2);
    ctx.globalAlpha = 1;
    // 钉眼
    for (const nx of [10, 118]) {
      ctx.fillStyle = "rgba(30,20,12,0.8)";
      ctx.beginPath();
      ctx.arc(nx, y0 + 12, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 茅草屋顶贴图 */
export function makeThatchTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = "#b58a45";
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 420; i++) {
    const x = hash2(i, 1, 11) * 128;
    const y = hash2(i, 2, 12) * 128;
    const len = 12 + hash2(i, 3, 13) * 20;
    const hue = hash2(i, 4, 14);
    ctx.strokeStyle = hue > 0.5 ? "rgba(90,60,24,0.45)" : "rgba(235,205,130,0.4)";
    ctx.lineWidth = 1 + hash2(i, 5, 15) * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (hash2(i, 6, 16) - 0.5) * 7, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 金属贴图（锈斑 / 划痕） */
export function makeMetalTexture(base = "#8b8f93"): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 60; i++) {
    const x = hash2(i, 1, 31) * 64;
    const y = hash2(i, 2, 32) * 64;
    const r = 1 + hash2(i, 3, 33) * 5;
    ctx.fillStyle = i % 3 === 0 ? "rgba(110,62,28,0.28)" : "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 旗帜贴图：黑鳍海盗旗 / 义军金星旗 */
export function makeFlagTexture(rebel: boolean): THREE.CanvasTexture {
  const [c, ctx] = canvas(192, 128);
  if (!rebel) {
    ctx.fillStyle = "#15262c";
    ctx.fillRect(0, 0, 192, 128);
    ctx.fillStyle = "#e9e3d2";
    // 鲨鱼鳍
    ctx.beginPath();
    ctx.moveTo(96, 18);
    ctx.quadraticCurveTo(128, 54, 142, 92);
    ctx.lineTo(50, 92);
    ctx.quadraticCurveTo(70, 52, 96, 18);
    ctx.fill();
    // 交叉弯刀
    ctx.strokeStyle = "#d6453a";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(32, 108);
    ctx.quadraticCurveTo(84, 62, 160, 26);
    ctx.moveTo(160, 108);
    ctx.quadraticCurveTo(108, 62, 32, 26);
    ctx.stroke();
    ctx.fillStyle = "#15262c";
    ctx.beginPath();
    ctx.arc(96, 74, 13, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#0e9f8e");
    g.addColorStop(1, "#08726f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 192, 128);
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.arc(96, 60, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(96 + Math.cos(a) * 38, 60 + Math.sin(a) * 38);
      ctx.lineTo(96 + Math.cos(a) * 52, 60 + Math.sin(a) * 52);
      ctx.stroke();
    }
    ctx.fillStyle = "#fff6de";
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 21 : 9;
      const px = 96 + Math.cos(a) * r;
      const py = 60 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    // 底部海浪
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 5;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let x = 0; x <= 192; x += 8) {
        const y = 106 + k * 12 + Math.sin(x * 0.11 + k * 1.6) * 4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 粒子 / 光晕精灵贴图 */
export function makeSpriteTexture(kind: "glow" | "spark" | "flame" | "smoke" | "ring"): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64);
  if (kind === "glow") {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  } else if (kind === "spark") {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.25, "rgba(255,255,255,0.8)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  } else if (kind === "flame") {
    const g = ctx.createRadialGradient(32, 38, 2, 32, 36, 30);
    g.addColorStop(0, "rgba(255,250,210,1)");
    g.addColorStop(0.25, "rgba(255,205,80,0.95)");
    g.addColorStop(0.55, "rgba(255,120,30,0.7)");
    g.addColorStop(1, "rgba(180,40,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(32, 4);
    ctx.quadraticCurveTo(54, 30, 46, 48);
    ctx.quadraticCurveTo(38, 60, 32, 60);
    ctx.quadraticCurveTo(16, 60, 14, 44);
    ctx.quadraticCurveTo(12, 28, 26, 20);
    ctx.quadraticCurveTo(30, 12, 32, 4);
    ctx.fill();
  } else if (kind === "smoke") {
    for (let i = 0; i < 7; i++) {
      const x = 18 + hash2(i, 1, 5) * 28;
      const y = 18 + hash2(i, 2, 6) * 28;
      const r = 10 + hash2(i, 3, 7) * 12;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.5)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(32, 32, 24, 0, Math.PI * 2);
    ctx.stroke();
    const g = ctx.createRadialGradient(32, 32, 20, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.6, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 圆形软阴影贴图（角色脚下 / 标记） */
export function makeBlobTexture(): THREE.CanvasTexture {
  const [c, ctx] = canvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, "rgba(0,0,0,0.55)");
  g.addColorStop(0.6, "rgba(0,0,0,0.3)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
