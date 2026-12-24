import * as THREE from "three";
import { RIVER_DEPTH, RIVER_HALF, RIVER_SHOULDER, RIVER_X, SAMPLES } from "./track";

const TERRAIN_SIZE = 2600;
const TERRAIN_SEGMENTS = 170;
/** 赛道走廊内完全压平，之外逐渐过渡到丘陵（走廊需大于三角面最大边长，避免起伏插值穿到路面） */
const FLAT_RADIUS = 40;
const BLEND_RADIUS = 150;
const FLAT_HEIGHT = -0.03;

function hash2(ix: number, iz: number): number {
  let value = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  value ^= value >>> 16;
  return (value >>> 0) / 4294967296;
}

function smoothstep01(t: number): number {
  return t * t * (3 - 2 * t);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function valueNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smoothstep01(x - ix);
  const fz = smoothstep01(z - iz);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fz;
}

function fbm(x: number, z: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.5;
  let frequency = 1;
  let norm = 0;

  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * frequency, z * frequency) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }

  return sum / norm;
}

export function distanceToTrack(x: number, z: number): number {
  let nearest = Infinity;

  for (const sample of SAMPLES) {
    const dx = sample.p.x - x;
    const dz = sample.p.z - z;
    const dist = dx * dx + dz * dz;
    if (dist < nearest) nearest = dist;
  }

  return Math.sqrt(nearest);
}

function heightAt(x: number, z: number, distance: number): number {
  const broad = fbm(x * 0.0028 + 13.1, z * 0.0028 - 8.7, 4);
  const detail = fbm(x * 0.014 - 5.3, z * 0.014 + 3.9, 3);
  const ridgeNoise = fbm(x * 0.0042 + 2.1, z * 0.0042 - 6.4, 4);
  const ridge = 1 - Math.abs(ridgeNoise * 2 - 1);

  const hills = (broad - 0.5) * 34 + detail * 11;
  const mountains = Math.pow(ridge, 2.6) * 104 + broad * 34;
  /** 远山推远压低，避免山墙挡住天空 */
  const rise = smoothstep01(clamp01((distance - 380) / 900));

  const raw = hills + mountains * rise - 6;

  const mask = smoothstep01(clamp01((distance - FLAT_RADIUS) / (BLEND_RADIUS - FLAT_RADIUS)));

  /** 河道下切（在走廊压平之后叠加，保证河槽在赛道附近也成立） */
  const bank = smoothstep01(clamp01((Math.abs(x - RIVER_X) - RIVER_HALF) / RIVER_SHOULDER));

  return FLAT_HEIGHT + (raw - FLAT_HEIGHT) * mask - RIVER_DEPTH * (1 - bank);
}

export function terrainHeight(x: number, z: number): number {
  return heightAt(x, z, distanceToTrack(x, z));
}

/** 生成带顶点色的低多边形丘陵地形，赛道附近自动压平 */
export function createTerrainGeometry(): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(
    TERRAIN_SIZE,
    TERRAIN_SIZE,
    TERRAIN_SEGMENTS,
    TERRAIN_SEGMENTS
  );
  geometry.rotateX(-Math.PI / 2);

  const position = geometry.attributes.position as THREE.BufferAttribute;

  /** 抖动网格点，让低模面更不规则粗犷 */
  const jitter = (TERRAIN_SIZE / TERRAIN_SEGMENTS) * 0.35;
  for (let i = 0; i < position.count; i++) {
    position.setX(i, position.getX(i) + (hash2(i, 917) - 0.5) * jitter);
    position.setZ(i, position.getZ(i) + (hash2(i, 431) - 0.5) * jitter);
  }

  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    position.setY(i, heightAt(x, z, distanceToTrack(x, z)));
  }
  position.needsUpdate = true;

  geometry.computeVertexNormals();
  const normal = geometry.attributes.normal as THREE.BufferAttribute;

  const low = new THREE.Color("#2b4a33");
  const grass = new THREE.Color("#4c7c4d");
  const high = new THREE.Color("#7d8f5b");
  const rock = new THREE.Color("#6b6f68");
  const snow = new THREE.Color("#eaf0f4");
  const color = new THREE.Color();
  const colors = new Float32Array(position.count * 3);

  for (let i = 0; i < position.count; i++) {
    const height = position.getY(i);
    const flatness = clamp01(normal.getY(i));
    const steepness = 1 - flatness;

    color.copy(low).lerp(grass, smoothstep01(clamp01((height + 6) / 16)));
    color.lerp(high, smoothstep01(clamp01((height - 18) / 36)));
    color.lerp(
      rock,
      Math.max(
        smoothstep01(clamp01((steepness - 0.2) / 0.26)) * 0.55,
        smoothstep01(clamp01((height - 70) / 70)) * 0.45
      )
    );
    color.lerp(snow, smoothstep01(clamp01((height - 120) / 45)) * (0.35 + 0.65 * flatness));

    const variation = hash2(Math.round(position.getX(i)), Math.round(position.getZ(i))) * 0.05 - 0.025;
    color.offsetHSL(0, 0, variation);

    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }

  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}
