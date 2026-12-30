import * as THREE from "three";

const cache = new Map<string, THREE.CanvasTexture>();

function make(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat?: [number, number],
): THREE.CanvasTexture {
  const existing = cache.get(key);
  if (existing) return existing;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  if (repeat) texture.repeat.set(repeat[0], repeat[1]);
  cache.set(key, texture);
  return texture;
}

/** 木地板纹理（横向木板 + 木纹与拼缝） */
export function woodFloorTexture(tone: "warm" | "deep"): THREE.CanvasTexture {
  const palette =
    tone === "warm"
      ? { base: "#c9996b", dark: "#b07c52", light: "#d8ab7e" }
      : { base: "#b8875c", dark: "#9c6c45", light: "#c7986c" };
  return make(
    `wood-${tone}`,
    256,
    256,
    (ctx) => {
      ctx.fillStyle = palette.base;
      ctx.fillRect(0, 0, 256, 256);
      const rows = 4;
      const rh = 256 / rows;
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = r % 2 === 0 ? palette.light : palette.dark;
        ctx.globalAlpha = 0.32;
        ctx.fillRect(0, r * rh, 256, rh);
        ctx.globalAlpha = 1;
        for (let g = 0; g < 7; g++) {
          ctx.strokeStyle = palette.dark;
          ctx.globalAlpha = 0.14 + (g % 3) * 0.05;
          ctx.lineWidth = 1.2;
          const y = r * rh + 9 + g * 7;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(64, y + (g % 2 ? 3 : -3), 170, y + (g % 2 ? -2 : 2), 256, y);
          ctx.stroke();
        }
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = palette.dark;
        const jointX = (r * 97 + 44) % 256;
        ctx.fillRect(jointX, r * rh, 2, rh);
        ctx.globalAlpha = 0.55;
        ctx.fillRect(0, r * rh, 256, 2);
        ctx.globalAlpha = 1;
      }
    },
    [3, 3],
  );
}

/** 厨房棋盘格地砖 */
export function checkerFloorTexture(): THREE.CanvasTexture {
  return make(
    "checker",
    256,
    256,
    (ctx) => {
      const grout = "#c9b8a2";
      ctx.fillStyle = grout;
      ctx.fillRect(0, 0, 256, 256);
      const half = 128;
      const colors = ["#f4ecdc", "#dba58b", "#dba58b", "#f4ecdc"];
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = colors[r * 2 + c];
          ctx.fillRect(c * half + 3, r * half + 3, half - 6, half - 6);
          ctx.fillStyle = "rgba(255,255,255,0.22)";
          ctx.fillRect(c * half + 3, r * half + 3, half - 6, 5);
        }
      }
    },
    [6, 5.375],
  );
}

/** 厨房墙面地铁砖 */
export function backsplashTexture(): THREE.CanvasTexture {
  return make(
    "backsplash",
    256,
    128,
    (ctx) => {
      ctx.fillStyle = "#cfd9d3";
      ctx.fillRect(0, 0, 256, 128);
      const tw = 64;
      const th = 32;
      for (let r = 0; r < 4; r++) {
        for (let c = -1; c < 5; c++) {
          const x = c * tw + (r % 2 === 0 ? 0 : tw / 2);
          const y = r * th;
          ctx.fillStyle = (r + c) % 3 === 0 ? "#f4efe2" : "#faf6ea";
          ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);
          ctx.fillStyle = "rgba(255,255,255,0.5)";
          ctx.fillRect(x + 3, y + 3, tw - 6, 3);
        }
      }
    },
    [4.5, 1],
  );
}

/** 卧室条纹地毯 */
export function bedroomRugTexture(): THREE.CanvasTexture {
  return make("rug-bedroom", 512, 384, (ctx, w, h) => {
    ctx.fillStyle = "#f3e6d2";
    ctx.fillRect(0, 0, w, h);
    // 外框
    ctx.strokeStyle = "#e08a6a";
    ctx.lineWidth = 26;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.strokeStyle = "#9fb8a4";
    ctx.lineWidth = 8;
    ctx.strokeRect(52, 52, w - 104, h - 104);
    // 横向条纹
    const stripes = ["#e7b8a4", "#f3e6d2", "#a9c2b0", "#f3e6d2"];
    stripes.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(70, 88 + i * 52, w - 140, 26);
    });
    ctx.globalAlpha = 1;
    // 菱形点缀
    ctx.fillStyle = "#e08a6a";
    for (let i = 0; i < 7; i++) {
      const cx = 86 + i * 56;
      const cy = h - 74;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 10);
      ctx.lineTo(cx + 12, cy);
      ctx.lineTo(cx, cy + 10);
      ctx.lineTo(cx - 12, cy);
      ctx.closePath();
      ctx.fill();
    }
    // 流苏边
    ctx.strokeStyle = "#d8c3a8";
    ctx.lineWidth = 4;
    for (let x = 8; x < w; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 4);
      ctx.lineTo(x, 18);
      ctx.moveTo(x, h - 18);
      ctx.lineTo(x, h - 4);
      ctx.stroke();
    }
  });
}

/** 客厅几何纹地毯 */
export function livingRugTexture(): THREE.CanvasTexture {
  return make("rug-living", 512, 384, (ctx, w, h) => {
    ctx.fillStyle = "#e9d4b5";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#cc7a5c";
    ctx.fillRect(0, 0, w, 22);
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = "#5d8f8b";
    ctx.fillRect(22, 22, w - 44, 12);
    ctx.fillRect(22, h - 34, w - 44, 12);
    // 菱形网格
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        const cx = 66 + c * 76 + (r % 2) * 38;
        const cy = 84 + r * 62;
        ctx.fillStyle = (r + c) % 3 === 0 ? "#5d8f8b" : (r + c) % 3 === 1 ? "#cc7a5c" : "#f3e6d2";
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 22);
        ctx.lineTo(cx + 28, cy);
        ctx.lineTo(cx, cy + 22);
        ctx.lineTo(cx - 28, cy);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  });
}

/** 窗外风景（早 / 午 / 黄昏） */
export function windowSkyTexture(variant: "morning" | "noon" | "sunset"): THREE.CanvasTexture {
  return make(`sky-${variant}`, 256, 256, (ctx, w, h) => {
    const palettes = {
      morning: ["#a9d7f5", "#d9effc", "#f7e6d0"],
      noon: ["#8fcdf2", "#c9e9fb", "#eaf6ff"],
      sunset: ["#f2a27c", "#f7c7a0", "#fbe7c6"],
    } as const;
    const [top, mid, bottom] = palettes[variant];
    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.55, mid);
    gradient.addColorStop(1, bottom);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    // 太阳
    const sunX = variant === "sunset" ? 176 : 84;
    const sunY = variant === "noon" ? 56 : 96;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 62);
    glow.addColorStop(0, "rgba(255,240,190,0.95)");
    glow.addColorStop(0.45, "rgba(255,226,150,0.5)");
    glow.addColorStop(1, "rgba(255,226,150,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 18, 0, Math.PI * 2);
    ctx.fill();
    // 云
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    const clouds: Array<[number, number, number]> = [
      [50, 150, 26],
      [82, 142, 34],
      [118, 152, 24],
      [170, 118, 18],
      [196, 110, 24],
      [218, 120, 16],
    ];
    for (const [x, y, r] of clouds) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // 远山
    ctx.fillStyle = variant === "sunset" ? "#c48f7e" : "#a5c9b4";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 212);
    ctx.quadraticCurveTo(60, 176, 126, 208);
    ctx.quadraticCurveTo(190, 236, 256, 196);
    ctx.lineTo(256, h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = variant === "sunset" ? "#a9766d" : "#86b69d";
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, 236);
    ctx.quadraticCurveTo(90, 214, 170, 238);
    ctx.quadraticCurveTo(220, 250, 256, 232);
    ctx.lineTo(256, h);
    ctx.closePath();
    ctx.fill();
  });
}

/** 墙上装饰画 */
export function artTexture(variant: "sun" | "hills" | "botanical"): THREE.CanvasTexture {
  return make(`art-${variant}`, 128, 160, (ctx, w, h) => {
    ctx.fillStyle = "#fff7ea";
    ctx.fillRect(0, 0, w, h);
    if (variant === "sun") {
      ctx.fillStyle = "#f4c27a";
      ctx.fillRect(14, 14, w - 28, h - 28);
      ctx.fillStyle = "#e8734a";
      ctx.beginPath();
      ctx.arc(w / 2, 64, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7a9e8a";
      ctx.beginPath();
      ctx.moveTo(14, h - 14);
      ctx.lineTo(14, 104);
      ctx.quadraticCurveTo(44, 84, 72, 108);
      ctx.quadraticCurveTo(96, 122, 114, 100);
      ctx.lineTo(114, h - 14);
      ctx.closePath();
      ctx.fill();
    } else if (variant === "hills") {
      ctx.fillStyle = "#cfe4f2";
      ctx.fillRect(14, 14, w - 28, h - 28);
      ctx.fillStyle = "#8fb3a0";
      ctx.beginPath();
      ctx.moveTo(14, h - 14);
      ctx.lineTo(14, 96);
      ctx.quadraticCurveTo(48, 62, 80, 96);
      ctx.quadraticCurveTo(100, 112, 114, 92);
      ctx.lineTo(114, h - 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#5d8f8b";
      ctx.beginPath();
      ctx.moveTo(14, h - 14);
      ctx.lineTo(14, 122);
      ctx.quadraticCurveTo(56, 100, 88, 126);
      ctx.quadraticCurveTo(104, 134, 114, 122);
      ctx.lineTo(114, h - 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff2c9";
      ctx.beginPath();
      ctx.arc(88, 46, 14, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#eef3e6";
      ctx.fillRect(14, 14, w - 28, h - 28);
      ctx.strokeStyle = "#5d8f6a";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(w / 2, h - 26);
      ctx.quadraticCurveTo(w / 2 - 6, 86, w / 2 + 4, 42);
      ctx.stroke();
      ctx.fillStyle = "#7fb388";
      for (let i = 0; i < 5; i++) {
        const y = 52 + i * 18;
        const dir = i % 2 === 0 ? -1 : 1;
        ctx.beginPath();
        ctx.ellipse(w / 2 + dir * 17, y, 16, 7, dir * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#e08a6a";
      ctx.beginPath();
      ctx.arc(w / 2 + 6, 40, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "#c8a27a";
    ctx.lineWidth = 5;
    ctx.strokeRect(12, 12, w - 24, h - 24);
  });
}
