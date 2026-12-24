import * as THREE from "three";

/**
 * 地面材质：草地、远景草地、土路。
 *
 * 全部用 canvas 程序化生成，不引入额外的图片资源：
 * 1. 画一张可平铺的彩色贴图（大块斑驳 + 细碎草叶/砂砾）；
 * 2. 从同一张图按亮度导出一张高度图当 bumpMap —— 凹凸跟画面细节天然对齐，
 *    不用再单独造一套噪声，也不会出现"凸起和颜色对不上"。
 *
 * 平铺的关键是「越界补画」：任何一笔只要跨过贴图边界，就在对侧再画一次，
 * 否则每块草坪格之间会出现一圈明显的接缝。
 */

const SIZE = 256;

function makeCanvas(size = SIZE) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

/** 固定的伪随机，保证每次刷新出来的地面一模一样 */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 需要跨边界补画时返回额外的偏移，否则只返回 [0] */
function wrapOffsets(position: number, reach: number, size: number) {
  if (position < reach) return [0, size];
  if (position > size - reach) return [0, -size];
  return [0];
}

function paintGrass(
  palette: { base: string; patches: string[]; blades: string[] },
  seed: number,
  bladeCount: number,
  patchCount = 80
) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const rand = mulberry32(seed);

  ctx.fillStyle = palette.base;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // 只保留细碎的深浅变化：大块斑驳会让「每格贴图相同」变得非常明显
  for (let i = 0; i < patchCount; i += 1) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const radius = 6 + rand() * 18;
    const tint = palette.patches[Math.floor(rand() * palette.patches.length)];
    ctx.globalAlpha = 0.08 + rand() * 0.1;
    for (const ox of wrapOffsets(x, radius, SIZE)) {
      for (const oy of wrapOffsets(y, radius, SIZE)) {
        const gradient = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, radius);
        gradient.addColorStop(0, tint);
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 草叶
  for (let i = 0; i < bladeCount; i += 1) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const length = 5 + rand() * 15;
    const angle = -Math.PI / 2 + (rand() - 0.5) * 1.15;
    const dx = Math.cos(angle) * length;
    const dy = Math.sin(angle) * length;
    ctx.strokeStyle = palette.blades[Math.floor(rand() * palette.blades.length)];
    ctx.globalAlpha = 0.3 + rand() * 0.5;
    ctx.lineWidth = 0.7 + rand() * 1.1;
    for (const ox of wrapOffsets(x, length, SIZE)) {
      for (const oy of wrapOffsets(y, length, SIZE)) {
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.lineTo(x + ox + dx, y + oy + dy);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
  return canvas;
}

function paintDirt(seed: number) {
  const canvas = makeCanvas();
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const rand = mulberry32(seed);

  ctx.fillStyle = "#9b7b52";
  ctx.fillRect(0, 0, SIZE, SIZE);

  // 大块深浅土斑
  for (let i = 0; i < 70; i += 1) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const radius = 18 + rand() * 60;
    const tint = ["#a98a5f", "#8a6b45", "#b3966c", "#7d5f3d"][Math.floor(rand() * 4)];
    ctx.globalAlpha = 0.16 + rand() * 0.18;
    for (const ox of wrapOffsets(x, radius, SIZE)) {
      for (const oy of wrapOffsets(y, radius, SIZE)) {
        const gradient = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, radius);
        gradient.addColorStop(0, tint);
        gradient.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 砂砾
  for (let i = 0; i < 2600; i += 1) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const radius = 0.5 + rand() * 1.6;
    ctx.fillStyle = ["#6f5535", "#c3a87d", "#8f7049", "#5f4a2e", "#b18f63"][
      Math.floor(rand() * 5)
    ];
    ctx.globalAlpha = 0.35 + rand() * 0.5;
    for (const ox of wrapOffsets(x, radius, SIZE)) {
      for (const oy of wrapOffsets(y, radius, SIZE)) {
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 几颗小石子
  for (let i = 0; i < 26; i += 1) {
    const x = rand() * SIZE;
    const y = rand() * SIZE;
    const radius = 2 + rand() * 3.4;
    ctx.globalAlpha = 0.55 + rand() * 0.3;
    for (const ox of wrapOffsets(x, radius, SIZE)) {
      for (const oy of wrapOffsets(y, radius, SIZE)) {
        ctx.fillStyle = rand() > 0.5 ? "#b7a184" : "#7a6a53";
        ctx.beginPath();
        ctx.ellipse(x + ox, y + oy, radius, radius * (0.7 + rand() * 0.3), rand() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
  return canvas;
}

function toTexture(canvas: HTMLCanvasElement, repeat: [number, number], srgb: boolean) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = 4;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 从彩色贴图按亮度导出一张灰度高度图 */
function toHeightTexture(canvas: HTMLCanvasElement, repeat: [number, number]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const height = new ImageData(canvas.width, canvas.height);
  const source = image.data;
  const target = height.data;
  for (let i = 0; i < source.length; i += 4) {
    const value = source[i] * 0.299 + source[i + 1] * 0.587 + source[i + 2] * 0.114;
    target[i] = value;
    target[i + 1] = value;
    target[i + 2] = value;
    target[i + 3] = 255;
  }
  const heightCanvas = makeCanvas(canvas.width);
  heightCanvas.getContext("2d")?.putImageData(height, 0, 0);
  return toTexture(heightCanvas, repeat, false);
}

export interface GroundMaterials {
  /** 深浅两套，每套两个色变体 —— 相邻格子换着色号，打散「45 格贴图一模一样」的重复感 */
  lawnLight: THREE.MeshStandardMaterial[];
  lawnDark: THREE.MeshStandardMaterial[];
  meadow: THREE.MeshStandardMaterial;
  dirt: THREE.MeshStandardMaterial;
}

export function createGroundMaterials(): GroundMaterials {
  // 草坪格：一格一张贴图（repeat 1），草叶尺寸按格子大小调过
  const grass = paintGrass(
    {
      base: "#79b841",
      patches: ["#8ac94d", "#68a836", "#93d558", "#5e9b2f"],
      blades: ["#93d75b", "#6cab39", "#a6e26d", "#5c9a30", "#86ca4b"],
    },
    20260101,
    1800
  );
  const grassMap = toTexture(grass, [1, 1], true);
  const grassBump = toHeightTexture(grass, [1, 1]);

  // 外围草地：更深、更杂，靠更大的 repeat 铺满 90×60 的地面
  const meadow = paintGrass(
    {
      base: "#5f8f36",
      patches: ["#6d9d3f", "#527d2c", "#7aab49", "#4a7628"],
      blades: ["#6fa53c", "#5a8a2f", "#84bc4d", "#4d7a29"],
    },
    90210,
    2400,
    110
  );
  const meadowMap = toTexture(meadow, [40, 27], true);
  const meadowBump = toHeightTexture(meadow, [40, 27]);

  const dirt = paintDirt(4242);
  const dirtMap = toTexture(dirt, [2.4, 7.6], true);
  const dirtBump = toHeightTexture(dirt, [2.4, 7.6]);

  const makeLawn = (tint: number) =>
    new THREE.MeshStandardMaterial({
      map: grassMap,
      bumpMap: grassBump,
      bumpScale: 0.045,
      roughness: 1,
      metalness: 0,
      color: tint,
    });

  return {
    // 深浅两套各两个色号，配合格子的奇偶交替，把贴图的重复感压下去
    lawnLight: [makeLawn(0xffffff), makeLawn(0xf1f7e7)],
    lawnDark: [makeLawn(0xd5e0c7), makeLawn(0xc7d4ba)],
    // 远景草地靠顶点色做低频明暗，贴图本身只负责细部
    meadow: new THREE.MeshStandardMaterial({
      map: meadowMap,
      bumpMap: meadowBump,
      bumpScale: 0.06,
      roughness: 1,
      metalness: 0,
      vertexColors: true,
    }),
    dirt: new THREE.MeshStandardMaterial({
      map: dirtMap,
      bumpMap: dirtBump,
      bumpScale: 0.05,
      roughness: 1,
      metalness: 0,
    }),
  };
}
