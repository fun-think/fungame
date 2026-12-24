import { asset } from "../asset";
// 台呢程序化贴图：台面与库边的绒面纹理。
// 纯 Canvas 生成，无外部图片；噪声全部做周期化处理，贴图在 UV 上无缝平铺。
// 配套 applyWorldUV 按真实米制生成 UV，纹理密度与模型大小无关。

import * as THREE from "three";
import { CLOTH_COLOR } from "../game/config.ts";

/** 单张贴图的分辨率 */
const SIZE = 512;
/** 一个贴图循环对应的真实尺寸（米） */
const TILE = 0.5;

const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);

/** 按 sRGB 字节解析配色，贴图本身就是 sRGB，不走 ColorManagement */
const hexRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

/** 确定性整数哈希，返回 [0,1) */
function hash(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * 周期性 value noise：格点索引按 period 取模，因此 u 从 0 到 1 首尾连续。
 * px / py 必须是整数，作为该层在整张贴图上的重复次数。
 */
function vnoise(x: number, y: number, px: number, py: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const wrap = (v: number, p: number) => ((v % p) + p) % p;
  const x0 = wrap(ix, px);
  const x1 = wrap(ix + 1, px);
  const y0 = wrap(iy, py);
  const y1 = wrap(iy + 1, py);
  const a = hash(x0, y0, seed) * (1 - sx) + hash(x1, y0, seed) * sx;
  const b = hash(x0, y1, seed) * (1 - sx) + hash(x1, y1, seed) * sx;
  return a * (1 - sy) + b * sy;
}

/** 分形叠加；px / py 是基础重复次数，逐层翻倍所以始终为整数 */
function fbm(u: number, v: number, px: number, py: number, seed: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let fx = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * vnoise(u * px * fx, v * py * fx, px * fx, py * fx, seed + i * 7);
    norm += amp;
    amp *= 0.5;
    fx *= 2;
  }
  return sum / norm;
}

function newCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { canvas, ctx };
}

/** 高度场 -> 切线空间法线贴图（格点按周期取模，保证平铺无缝） */
function heightToNormal(h: Float32Array, strength: number): HTMLCanvasElement {
  const { canvas, ctx } = newCanvas();
  const img = ctx.createImageData(SIZE, SIZE);
  const at = (x: number, y: number) => h[(((y % SIZE) + SIZE) % SIZE) * SIZE + (((x % SIZE) + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const o = (y * SIZE + x) * 4;
      img.data[o] = clamp255((-dx * inv * 0.5 + 0.5) * 255);
      img.data[o + 1] = clamp255((dy * inv * 0.5 + 0.5) * 255);
      img.data[o + 2] = clamp255((inv * 0.5 + 0.5) * 255);
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** 台呢：接近平坦的底色，只留极轻微的色差与绒毛微起伏 */
function buildCloth(base: [number, number, number]): { map: HTMLCanvasElement; height: Float32Array } {
  const { canvas, ctx } = newCanvas();
  const img = ctx.createImageData(SIZE, SIZE);
  const height = new Float32Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) {
    const v = j / SIZE;
    for (let i = 0; i < SIZE; i++) {
      const u = i / SIZE;
      const big = fbm(u, v, 1, 1, 7, 3);
      const fuzz = fbm(u, v, 96, 96, 19, 2);
      const pile = fbm(u, v, 192, 192, 41, 2);
      const shade = 0.94 + 0.07 * big + 0.05 * fuzz;
      const o = (j * SIZE + i) * 4;
      img.data[o] = clamp255(base[0] * shade);
      img.data[o + 1] = clamp255(base[1] * shade);
      img.data[o + 2] = clamp255(base[2] * shade);
      img.data[o + 3] = 255;
      height[j * SIZE + i] = fuzz * 0.7 + pile * 0.3;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { map: canvas, height };
}

function canvasTexture(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

export interface TableMaps {
  cloth: THREE.CanvasTexture;
  clothNormal: THREE.CanvasTexture;
}

let maps: TableMaps | null = null;

/** 生成一次并全局复用（贴图与具体模型无关） */
export function tableMaps(): TableMaps {
  if (maps) return maps;
  const cloth = buildCloth(hexRgb(CLOTH_COLOR));
  maps = {
    cloth: canvasTexture(cloth.map, true),
    clothNormal: canvasTexture(heightToNormal(cloth.height, 0.6), false),
  };
  return maps;
}

/** Poly Haven（CC0）胡桃木纹贴图，用于台桌木质表面 */
const WOOD_FILES = {
  map: asset("/textures/american_walnut_veneer_diff_1k.jpg"),
  rough: asset("/textures/american_walnut_veneer_rough_1k.jpg"),
  normal: asset("/textures/american_walnut_veneer_nor_gl_1k.jpg"),
};

export interface WoodMaps {
  map: THREE.Texture;
  rough: THREE.Texture;
  normal: THREE.Texture;
}

let wood: WoodMaps | null = null;/** 黑色木纹贴图只加载一次；TextureLoader 异步返回，加载完成后自动生效 */
export function woodMaps(): WoodMaps {
  if (wood) return wood;
  const loader = new THREE.TextureLoader();
  const load = (url: string, srgb: boolean): THREE.Texture => {
    const tex = loader.load(url);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return tex;
  };
  wood = {
    map: load(WOOD_FILES.map, true),
    rough: load(WOOD_FILES.rough, false),
    normal: load(WOOD_FILES.normal, false),
  };
  return wood;
}

/**
 * 按世界尺度重建 UV：取面法线主轴，用另外两轴坐标平铺，密度只由 tile（米）决定。
 * 各面独立投影会有 UV 重叠，周期化纹理下看不出来，换来的是所有部件纹理密度一致。
 */
export function applyWorldUV(source: THREE.BufferGeometry, tile: number = TILE): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  if (!geo.getAttribute("normal")) geo.computeVertexNormals();
  const pos = geo.getAttribute("position");
  const nrm = geo.getAttribute("normal");
  const count = pos.count;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i + 2 < count; i += 3) {
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = 0; k < 3; k++) {
      nx += nrm.getX(i + k);
      ny += nrm.getY(i + k);
      nz += nrm.getZ(i + k);
    }
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    for (let k = 0; k < 3; k++) {
      const x = pos.getX(i + k);
      const y = pos.getY(i + k);
      const z = pos.getZ(i + k);
      const u = ax >= ay && ax >= az ? z : x;
      const v = ax >= ay && ax >= az ? y : ay >= az ? z : y;
      uv[(i + k) * 2] = u / tile;
      uv[(i + k) * 2 + 1] = v / tile;
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

let netTexture: THREE.CanvasTexture | null = null;

/**
 * 袋口球网贴图：透明底 + 绿色菱形网线，材质用 alphaTest 把网眼抠空，
 * 落袋的球从网眼里仍能看见。纹理按 UV 平铺，整张网密而均匀。
 */
export function pocketNetTexture(): THREE.CanvasTexture {
  if (netTexture) return netTexture;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = "#7ad3a0";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  // 网眼放大：每格 32 px，贴到网袋上约 2–3 cm 一个孔
  const step = 32;
  for (let i = -128; i < 256; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - 128, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  netTexture = tex;
  return tex;
}
