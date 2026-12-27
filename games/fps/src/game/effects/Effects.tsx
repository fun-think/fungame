import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  Texture,
  Vector3,
} from "three";
import { audio } from "../audio";
import { useVfxTextures } from "../assets/vfxTextures";
import type { WeaponId } from "../types";
import { fxQueue } from "./FxManager";

interface TimedSprite {
  sprite: Sprite;
  life: number;
  maxLife: number;
  growth: number;
  startScale: number;
  baseOpacity: number;
  spin: number;
  /** 宽高比（width / height），1 表示等比缩放；枪口焰射流等非等比贴图用 */
  aspect: number;
}

/** 弹着点烟尘：普通混合的尘团，缓慢扩散淡出 */
interface SmokeSlot {
  sprite: Sprite;
  material: SpriteMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  growth: number;
  baseOpacity: number;
  drift: Vector3;
  spin: number;
}

/** 曳光弹：沿弹道高速飞行的拉长亮斑（加色混合），替代原先可见的实体弹丸 */
interface TracerSlot {
  sprite: Sprite;
  material: SpriteMaterial;
  active: boolean;
  from: Vector3;
  dir: Vector3;
  dist: number;
  traveled: number;
  speed: number;
  length: number;
  width: number;
}

interface DecalEntry {
  mesh: Mesh;
  material: MeshBasicMaterial;
  life: number;
  maxLife: number;
}

/** 抛壳：黄铜弹壳小球体，按简易弹道弹出、落地轻弹并淡出 */
interface ShellSlot {
  mesh: Mesh;
  active: boolean;
  pos: Vector3;
  vel: Vector3;
  angVel: Vector3;
  rot: Vector3;
  life: number;
  bounced: boolean;
  weaponId: WeaponId;
}

/** 枪口闪光点光源：开火瞬间照亮周围墙面与敌人 */
interface FlashLight {
  light: PointLight;
  life: number;
  maxLife: number;
  intensity: number;
}

/** 弹着火花粒子池（Points + 加色混合，颜色随寿命衰减到黑即消失） */
interface SparkPool {
  points: Points<BufferGeometry, PointsMaterial>;
  positions: Float32Array;
  colors: Float32Array;
  velocities: Float32Array;
  baseColors: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  cursor: number;
  active: number;
}

interface FxTextures {
  muzzleStar: Texture;
  muzzleBlast: Texture;
  muzzleSide: Texture;
  muzzleCone: Texture;
  impactFlash: Texture;
  impactFlashSmall: Texture;
  sparks: Texture[];
  hitSparks: Texture[];
  sparksCone: Texture;
  sparksSpray: Texture;
  debrisChips: Texture;
  metalFragments: Texture;
  tracer: Texture;
  smokePuff: Texture;
  muzzleSmoke: Texture;
  smokeDust: Texture[];
  smokeWisp: Texture;
  decalConcrete: Texture[];
  decalMetal: Texture[];
}

const SPARK_COUNT = 360;
const SPARK_GRAVITY = 8.5;
const TRACER_SLOTS = 24;
const SHELL_SLOTS = 18;
const MAX_DECALS = 72;

const WEAPON_FX: Record<
  WeaponId,
  { flash: number; core: number; light: number; shake: number; jet: number; smoke: number; blast: number }
> = {
  // blast：主枪口焰贴图选用 muzzle_flash_blast 的概率；jet：定向火焰射流长度（米）；smoke：每发冒烟概率
  pistol: { flash: 0.15, core: 0.062, light: 13, shake: 0.014, jet: 0.2, smoke: 0.45, blast: 0.25 },
  rifle: { flash: 0.19, core: 0.078, light: 19, shake: 0.011, jet: 0.36, smoke: 0.32, blast: 0.5 },
  shotgun: { flash: 0.34, core: 0.13, light: 36, shake: 0.05, jet: 0.56, smoke: 0.95, blast: 1 },
};

function makeGlowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.35, "rgba(255,190,95,0.9)");
    gradient.addColorStop(1, "rgba(255,100,20,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/** 枪口/弹着点的白热闪光（中心纯白，边缘偏淡黄，不带橙红光晕） */
function makeHotFlashTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.28, "rgba(255,247,220,0.95)");
    gradient.addColorStop(0.6, "rgba(255,206,140,0.42)");
    gradient.addColorStop(1, "rgba(255,170,90,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

/** 枪口焰回退贴图：白热核心 + 不规则放射芒刺 */
function makeMuzzleStarTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.globalCompositeOperation = "lighter";
    const spikes = 7;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
      const len = (i % 2 === 0 ? 54 : 34) + Math.random() * 12;
      const half = 0.045 + Math.random() * 0.04;
      const g = ctx.createLinearGradient(64, 64, 64 + Math.cos(a) * len, 64 + Math.sin(a) * len);
      g.addColorStop(0, "rgba(255,244,220,0.9)");
      g.addColorStop(0.5, "rgba(255,206,140,0.4)");
      g.addColorStop(1, "rgba(255,170,90,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.lineTo(64 + Math.cos(a - half) * len * 0.5, 64 + Math.sin(a - half) * len * 0.5);
      ctx.lineTo(64 + Math.cos(a) * len, 64 + Math.sin(a) * len);
      ctx.lineTo(64 + Math.cos(a + half) * len * 0.5, 64 + Math.sin(a + half) * len * 0.5);
      ctx.closePath();
      ctx.fill();
    }
    const core = ctx.createRadialGradient(64, 64, 1, 64, 64, 40);
    core.addColorStop(0, "rgba(255,255,255,1)");
    core.addColorStop(0.25, "rgba(255,248,226,0.92)");
    core.addColorStop(0.55, "rgba(255,206,140,0.35)");
    core.addColorStop(1, "rgba(255,170,90,0)");
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}

/** 单颗火星的柔光点 */
function makeSparkTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.45, "rgba(255,244,214,0.85)");
    gradient.addColorStop(1, "rgba(255,200,120,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  }
  return new CanvasTexture(canvas);
}

/** 弹着点扬尘回退：多团柔和灰色烟雾叠出的不规则尘团 */
function makeSmokeTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = Math.random() * 10;
      const x = 32 + Math.cos(a) * d;
      const y = 32 + Math.sin(a) * d;
      const r = 12 + Math.random() * 10;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      gradient.addColorStop(0, "rgba(208,200,188,0.32)");
      gradient.addColorStop(0.6, "rgba(170,163,152,0.14)");
      gradient.addColorStop(1, "rgba(150,145,135,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return new CanvasTexture(canvas);
}

/** 写实弹孔贴花回退 */
function makeDecalTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const cx = 32;
    const cy = 32;
    const halo = ctx.createRadialGradient(cx, cy, 3, cx, cy, 30);
    halo.addColorStop(0, "rgba(26,23,20,0.5)");
    halo.addColorStop(0.55, "rgba(42,38,33,0.2)");
    halo.addColorStop(1, "rgba(42,38,33,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(186,176,160,0.45)";
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 7 + Math.random() * 6;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1 + Math.random() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(8,7,6,0.96)";
    ctx.beginPath();
    const spikes = 12;
    for (let i = 0; i <= spikes; i++) {
      const a = (i / spikes) * Math.PI * 2;
      const r = 6 + (i % 2 === 0 ? 1.6 : 0) + Math.random() * 1.8;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  return new CanvasTexture(canvas);
}

/** 曳光弹回退贴图：横向白热亮线 */
function makeTracerTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 32;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.globalCompositeOperation = "lighter";
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, "rgba(255,170,70,0)");
    grad.addColorStop(0.25, "rgba(255,190,90,0.55)");
    grad.addColorStop(0.8, "rgba(255,230,170,0.95)");
    grad.addColorStop(1, "rgba(255,250,230,0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 11, 256, 10);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(0, 14, 256, 4);
  }
  return new CanvasTexture(canvas);
}

export function Effects() {
  const vfx = useVfxTextures();
  const camera = useThree((state) => state.camera);
  const group = useMemo(() => new Group(), []);
  const txRef = useRef<FxTextures | null>(null);
  const muzzlePool = useRef<TimedSprite[]>([]);
  const muzzleJetPool = useRef<TimedSprite[]>([]);
  const muzzleCorePool = useRef<TimedSprite[]>([]);
  const muzzleSmokePool = useRef<SmokeSlot[]>([]);
  const impactFlashPool = useRef<TimedSprite[]>([]);
  const impactSmallPool = useRef<TimedSprite[]>([]);
  const sparkBurstPool = useRef<TimedSprite[]>([]);
  const hitSparksPool = useRef<TimedSprite[]>([]);
  const debrisPool = useRef<TimedSprite[]>([]);
  const smokePool = useRef<SmokeSlot[]>([]);
  const dustPool = useRef<SmokeSlot[]>([]);
  const sparkPool = useRef<SparkPool | null>(null);
  const tracerPool = useRef<TracerSlot[]>([]);
  const ringPool = useRef<{ mesh: Mesh; material: MeshBasicMaterial; life: number; maxLife: number; growth: number }[]>([]);
  const decals = useRef<DecalEntry[]>([]);
  const nextDecal = useRef(0);
  const shellPool = useRef<ShellSlot[]>([]);
  const flashLights = useRef<FlashLight[]>([]);
  const quaternion = useMemo(() => new Quaternion(), []);
  const zAxis = useMemo(() => new Vector3(0, 0, 1), []);
  const xAxis = useMemo(() => new Vector3(1, 0, 0), []);
  const yAxis = useMemo(() => new Vector3(0, 1, 0), []);
  const tmpNormal = useMemo(() => new Vector3(), []);
  const tmpDir = useMemo(() => new Vector3(), []);
  const tmpQuat = useMemo(() => new Quaternion(), []);
  const tmpA = useMemo(() => new Vector3(), []);
  const tmpB = useMemo(() => new Vector3(), []);
  const tmpForward = useMemo(() => new Vector3(), []);
  const tmpRight = useMemo(() => new Vector3(), []);
  const tmpUp = useMemo(() => new Vector3(), []);

  /** 喷射火星粒子：以命中法线为主方向呈锥形散射，带初速、重力与寿命衰减 */
  const spawnSparks = (
    position: readonly [number, number, number],
    normal: readonly [number, number, number],
    count: number,
    colorHex: number,
    speedMin: number,
    speedMax: number,
    lifeMin: number,
    lifeMax: number,
    spread = 0.85,
  ): void => {
    const pool = sparkPool.current;
    if (!pool) return;
    tmpNormal.set(normal[0], normal[1], normal[2]);
    if (tmpNormal.lengthSq() < 0.01) tmpNormal.set(0, 1, 0);
    tmpNormal.normalize();
    const cr = ((colorHex >> 16) & 0xff) / 255;
    const cg = ((colorHex >> 8) & 0xff) / 255;
    const cb = (colorHex & 0xff) / 255;
    for (let n = 0; n < count; n++) {
      const i = pool.cursor;
      pool.cursor = (pool.cursor + 1) % SPARK_COUNT;
      const u = Math.random() * 2 - 1;
      const theta = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const rx = s * Math.cos(theta);
      const ry = u;
      const rz = s * Math.sin(theta);
      tmpDir.set(
        tmpNormal.x * 0.9 + rx * spread,
        tmpNormal.y * 0.9 + ry * spread,
        tmpNormal.z * 0.9 + rz * spread,
      );
      tmpDir.normalize();
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      pool.positions[i * 3] = position[0] + tmpNormal.x * 0.03;
      pool.positions[i * 3 + 1] = position[1] + tmpNormal.y * 0.03;
      pool.positions[i * 3 + 2] = position[2] + tmpNormal.z * 0.03;
      pool.velocities[i * 3] = tmpDir.x * speed;
      pool.velocities[i * 3 + 1] = tmpDir.y * speed + 0.6;
      pool.velocities[i * 3 + 2] = tmpDir.z * speed;
      const warm = 0.82 + Math.random() * 0.18;
      pool.baseColors[i * 3] = cr * warm;
      pool.baseColors[i * 3 + 1] = cg * warm;
      pool.baseColors[i * 3 + 2] = cb * warm;
      pool.colors[i * 3] = cr * warm;
      pool.colors[i * 3 + 1] = cg * warm;
      pool.colors[i * 3 + 2] = cb * warm;
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      pool.life[i] = life;
      pool.maxLife[i] = life;
    }
    pool.active = SPARK_COUNT;
    const posAttr = pool.points.geometry.getAttribute("position") as Float32BufferAttribute;
    const colAttr = pool.points.geometry.getAttribute("color") as Float32BufferAttribute;
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  };

  /** 生成一团缓慢扩散的烟尘 */
  const spawnSmoke = (
    poolRef: { current: SmokeSlot[] },
    texture: Texture,
    position: readonly [number, number, number],
    normal: readonly [number, number, number],
    options: {
      color: number;
      startScale: number;
      growth: number;
      maxLife: number;
      opacity: number;
      driftScale?: number;
      lift?: number;
    },
  ): void => {
    const item = poolRef.current.find((slot) => slot.life <= 0);
    if (!item) return;
    item.material.map = texture;
    item.material.color.setHex(options.color);
    item.material.needsUpdate = true;
    item.sprite.position.set(
      position[0] + normal[0] * 0.05,
      position[1] + normal[1] * 0.05,
      position[2] + normal[2] * 0.05,
    );
    const ds = options.driftScale ?? 0.35;
    item.drift.set(
      normal[0] * ds + (Math.random() - 0.5) * 0.14,
      normal[1] * ds + (options.lift ?? 0.16),
      normal[2] * ds + (Math.random() - 0.5) * 0.14,
    );
    item.startScale = options.startScale * (0.88 + Math.random() * 0.24);
    item.growth = options.growth;
    item.baseOpacity = options.opacity;
    item.maxLife = options.maxLife * (0.85 + Math.random() * 0.3);
    item.sprite.scale.setScalar(item.startScale);
    item.material.opacity = item.baseOpacity;
    item.material.rotation = Math.random() * Math.PI * 2;
    item.spin = (Math.random() - 0.5) * 0.5;
    item.life = item.maxLife;
    item.sprite.visible = true;
  };

  /** 生成一处墙面 / 地面命中特效：小闪光 + 火花爆发贴图 + 碎屑/金属碎片 + 粒子火星 + 烟尘 + 贴花 */
  const spawnImpact = (
    command: Extract<typeof fxQueue[number], { type: "impact" }>,
  ): void => {
    const tx = txRef.current;
    if (!tx) return;
    const { position, normal, surface, direction } = command;
    const isMetal = surface === "metal";
    // 碎屑与烟尘朝法线外侧 + 弹道反方向（朝射手一侧）飞溅
    const drift: [number, number, number] = direction
      ? [
          normal[0] - direction[0] * 0.35,
          normal[1] - direction[1] * 0.35,
          normal[2] - direction[2] * 0.35,
        ]
      : [normal[0], normal[1], normal[2]];
    const n = (offset: number): [number, number, number] => [
      position[0] + normal[0] * offset,
      position[1] + normal[1] * offset,
      position[2] + normal[2] * offset,
    ];
    // 冲击闪光核心（小只白热闪光，避免大团过曝）
    const flash = impactSmallPool.current.find((item) => item.life <= 0) ?? impactSmallPool.current[0];
    if (flash) {
      flash.sprite.position.set(...n(0.03));
      flash.sprite.scale.setScalar(0.18 * (isMetal ? 1.0 : 0.72) * (0.85 + Math.random() * 0.3));
      flash.sprite.material.color.setHex(isMetal ? 0xfff1d6 : 0xffe4c2);
      flash.sprite.material.opacity = 0.95;
      flash.sprite.material.rotation = Math.random() * Math.PI * 2;
      flash.sprite.visible = true;
      flash.life = flash.maxLife;
    }
    // 放射火星贴图（金属：定向喷溅 / 放射火花；混凝土：散乱火星）
    const burst = sparkBurstPool.current.find((item) => item.life <= 0) ?? sparkBurstPool.current[0];
    if (burst) {
      burst.sprite.position.set(...n(0.06));
      const scale = (isMetal ? 0.46 : 0.34) * (0.8 + Math.random() * 0.4);
      burst.startScale = scale;
      burst.growth = scale * 0.45;
      burst.sprite.scale.setScalar(scale);
      const mat = burst.sprite.material;
      const choices = isMetal ? [tx.sparksCone, tx.sparksSpray, tx.sparks[1]] : [tx.sparks[0], tx.sparks[1]];
      mat.map = choices[Math.floor(Math.random() * choices.length)];
      mat.color.setHex(isMetal ? 0xfff0d2 : 0xffe0b8);
      mat.opacity = 0.95;
      mat.rotation = Math.random() * Math.PI * 2;
      mat.needsUpdate = true;
      burst.sprite.visible = true;
      burst.maxLife = 0.12 + Math.random() * 0.06;
      burst.life = burst.maxLife;
    }
    // 碎屑贴图：金属崩落金属碎片 / 混凝土崩出水泥碎块（普通混合，不发光）
    const debris = debrisPool.current.find((item) => item.life <= 0) ?? debrisPool.current[0];
    if (debris) {
      debris.sprite.position.set(...n(0.07));
      const scale = (isMetal ? 0.32 : 0.3) * (0.8 + Math.random() * 0.4);
      debris.startScale = scale;
      debris.sprite.scale.setScalar(scale);
      const mat = debris.sprite.material;
      mat.map = isMetal ? tx.metalFragments : tx.debrisChips;
      mat.color.setHex(isMetal ? 0xd9d4cc : 0xd6cfc4);
      mat.opacity = 0.92;
      mat.rotation = Math.random() * Math.PI * 2;
      mat.needsUpdate = true;
      debris.sprite.visible = true;
      debris.maxLife = isMetal ? 0.22 + Math.random() * 0.08 : 0.26 + Math.random() * 0.1;
      debris.life = debris.maxLife;
    }
    // 飞溅的动态火星粒子
    if (isMetal) {
      spawnSparks(position, normal, 20, 0xffd08a, 3.5, 11.5, 0.18, 0.52);
    } else {
      spawnSparks(position, normal, 7, 0xffc27a, 2.0, 7, 0.12, 0.34);
    }
    // 烟尘 / 碎屑
    if (isMetal) {
      spawnSmoke(smokePool, tx.smokeWisp, position, drift, {
        color: 0x8f8a82,
        startScale: 0.16,
        growth: 0.5,
        maxLife: 0.7,
        opacity: 0.3,
        driftScale: 0.35,
      });
    } else {
      spawnSmoke(dustPool, Math.random() < 0.5 ? tx.smokeDust[0] : tx.smokeDust[1], position, drift, {
        color: 0xffffff,
        startScale: 0.26,
        growth: 0.72,
        maxLife: 0.45,
        opacity: 0.66,
        driftScale: 0.5,
        lift: 0.1,
      });
      spawnSmoke(smokePool, tx.smokeWisp, position, drift, {
        color: 0xa8a195,
        startScale: 0.18,
        growth: 0.6,
        maxLife: 0.8,
        opacity: 0.3,
        driftScale: 0.4,
        lift: 0.18,
      });
    }
    // 弹孔贴花（金属 / 混凝土两套 ComfyUI 贴图）
    const decal = decals.current[nextDecal.current % decals.current.length];
    nextDecal.current += 1;
    if (decal) {
      const choices = isMetal ? tx.decalMetal : tx.decalConcrete;
      const tex = choices[Math.floor(Math.random() * choices.length)];
      if (decal.material.map !== tex) {
        decal.material.map = tex;
        decal.material.needsUpdate = true;
      }
      decal.mesh.position.set(...n(0.012));
      tmpNormal.set(normal[0], normal[1], normal[2]).normalize();
      quaternion.setFromUnitVectors(zAxis, tmpNormal);
      tmpQuat.setFromAxisAngle(zAxis, Math.random() * Math.PI * 2);
      decal.mesh.quaternion.copy(quaternion).multiply(tmpQuat);
      const decalScale = (isMetal ? 0.15 : 0.2) * (0.85 + Math.random() * 0.32);
      decal.mesh.scale.setScalar(decalScale);
      decal.material.opacity = 0.95;
      decal.life = decal.maxLife;
      decal.mesh.visible = true;
    }
  };

  useEffect(() => {
    const glowTexture = makeGlowTexture();
    const hotTexture = makeHotFlashTexture();
    const fallbackMuzzle = makeMuzzleStarTexture();
    const sparkTexture = makeSparkTexture();
    const fallbackSmoke = makeSmokeTexture();
    const fallbackDecal = makeDecalTexture();
    const fallbackTracer = makeTracerTexture();
    const tx: FxTextures = {
      muzzleStar: vfx.textures.muzzleFlash ?? fallbackMuzzle,
      muzzleBlast: vfx.textures.muzzleBlast ?? fallbackMuzzle,
      muzzleSide: vfx.textures.muzzleSide ?? fallbackMuzzle,
      muzzleCone: vfx.textures.muzzleCone ?? fallbackMuzzle,
      impactFlash: vfx.textures.impactFlash ?? glowTexture,
      impactFlashSmall: vfx.textures.impactFlashSmall ?? hotTexture,
      sparks: [
        vfx.textures.sparksA ?? hotTexture,
        vfx.textures.sparksB ?? fallbackMuzzle,
        vfx.textures.sparksCone ?? glowTexture,
        vfx.textures.sparksSpray ?? hotTexture,
      ],
      hitSparks: [
        vfx.textures.hitSparks ?? hotTexture,
        vfx.textures.hitSparksB ?? hotTexture,
      ],
      sparksCone: vfx.textures.sparksCone ?? glowTexture,
      sparksSpray: vfx.textures.sparksSpray ?? hotTexture,
      debrisChips: vfx.textures.debrisChips ?? fallbackSmoke,
      metalFragments: vfx.textures.metalFragments ?? hotTexture,
      tracer: vfx.textures.tracer ?? fallbackTracer,
      smokePuff: vfx.textures.smokePuff ?? fallbackSmoke,
      muzzleSmoke: vfx.textures.muzzleSmoke ?? fallbackSmoke,
      smokeDust: [
        vfx.textures.smokeDust ?? fallbackSmoke,
        vfx.textures.smokeDustB ?? fallbackSmoke,
      ],
      smokeWisp: vfx.textures.smokeWisp ?? fallbackSmoke,
      decalConcrete: [vfx.textures.decalConcreteA ?? fallbackDecal, vfx.textures.decalConcreteB ?? fallbackDecal],
      decalMetal: [vfx.textures.decalMetalA ?? fallbackDecal, vfx.textures.decalMetalB ?? fallbackDecal],
    };
    txRef.current = tx;

    const makeTimed = (
      texture: Texture,
      color: number,
      additive: boolean,
      opts: Partial<TimedSprite> & { count: number },
    ) => {
      const pool: TimedSprite[] = [];
      for (let i = 0; i < opts.count; i++) {
        const material = new SpriteMaterial({
          map: texture,
          color,
          transparent: true,
          opacity: 0,
          blending: additive ? AdditiveBlending : NormalBlending,
          depthWrite: false,
        });
        const sprite = new Sprite(material);
        sprite.visible = false;
        group.add(sprite);
        pool.push({
          sprite,
          life: 0,
          maxLife: opts.maxLife ?? 0.1,
          growth: opts.growth ?? 0.2,
          startScale: opts.startScale ?? 0.2,
          baseOpacity: opts.baseOpacity ?? 1,
          spin: opts.spin ?? 0,
          aspect: opts.aspect ?? 1,
        });
      }
      return pool;
    };

    const makeSmokePool = (texture: Texture, count: number, color: number): SmokeSlot[] => {
      const pool: SmokeSlot[] = [];
      for (let i = 0; i < count; i++) {
        const material = new SpriteMaterial({
          map: texture,
          color,
          transparent: true,
          opacity: 0,
          blending: NormalBlending,
          depthWrite: false,
        });
        const sprite = new Sprite(material);
        sprite.visible = false;
        group.add(sprite);
        pool.push({
          sprite,
          material,
          life: 0,
          maxLife: 0.6,
          startScale: 0.15,
          growth: 0.5,
          baseOpacity: 0.4,
          drift: new Vector3(),
          spin: 0,
        });
      }
      return pool;
    };

    // 枪口：主焰（星芒 / 爆裂）+ 定向火焰射流 + 白热核心 + 硝烟
    muzzlePool.current = makeTimed(tx.muzzleStar, 0xffffff, true, { count: 12, maxLife: 0.05, growth: 0.05, startScale: 1, baseOpacity: 0.92, spin: 1.2 });
    muzzleJetPool.current = makeTimed(tx.muzzleSide, 0xffffff, true, { count: 12, maxLife: 0.05, growth: 0.04, startScale: 0.3, baseOpacity: 0.9, spin: 0 });
    muzzleCorePool.current = makeTimed(hotTexture, 0xffffff, true, { count: 12, maxLife: 0.036, growth: 0.035, startScale: 1, baseOpacity: 1 });
    muzzleSmokePool.current = makeSmokePool(tx.muzzleSmoke, 12, 0xc7c2b8);
    // 弹着点：白热闪光 + 放射火星贴图 + 碎屑
    impactFlashPool.current = makeTimed(tx.impactFlash, 0xffffff, true, { count: 20, maxLife: 0.06, growth: 0.14, startScale: 0.3, baseOpacity: 0.95, spin: 0.6 });
    impactSmallPool.current = makeTimed(tx.impactFlashSmall, 0xffffff, true, { count: 28, maxLife: 0.055, growth: 0.08, startScale: 0.18, baseOpacity: 0.92, spin: 0.5 });
    sparkBurstPool.current = makeTimed(tx.sparks[0], 0xffffff, true, { count: 28, maxLife: 0.15, growth: 0.16, startScale: 0.4, baseOpacity: 0.95, spin: 1.2 });
    hitSparksPool.current = makeTimed(tx.hitSparks[0], 0xffffff, true, { count: 24, maxLife: 0.13, growth: 0.18, startScale: 0.4, baseOpacity: 0.95, spin: 1.4 });
    debrisPool.current = makeTimed(tx.debrisChips, 0xffffff, false, { count: 20, maxLife: 0.26, growth: 0.1, startScale: 0.3, baseOpacity: 0.9, spin: 0.9 });
    // 烟尘 / 尘爆（含敌人倒地与击毁时的灰黑烟；Boss 击毁一次会叠 5 处烟团，池子留足）
    smokePool.current = makeSmokePool(tx.smokePuff, 64, 0xa8a196);
    dustPool.current = makeSmokePool(tx.smokeDust[0], 48, 0xffffff);
    // 火星粒子系统
    const positions = new Float32Array(SPARK_COUNT * 3);
    const colors = new Float32Array(SPARK_COUNT * 3);
    for (let i = 0; i < SPARK_COUNT; i++) positions[i * 3 + 1] = -9999;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const pointsMaterial = new PointsMaterial({
      map: sparkTexture,
      size: 0.06,
      sizeAttenuation: true,
      transparent: true,
      vertexColors: true,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const points = new Points(geometry, pointsMaterial);
    points.frustumCulled = false;
    points.visible = false;
    group.add(points);
    sparkPool.current = {
      points,
      positions,
      colors,
      velocities: new Float32Array(SPARK_COUNT * 3),
      baseColors: new Float32Array(SPARK_COUNT * 3),
      life: new Float32Array(SPARK_COUNT),
      maxLife: new Float32Array(SPARK_COUNT),
      cursor: 0,
      active: 0,
    };
    // 曳光弹
    tracerPool.current = [];
    for (let i = 0; i < TRACER_SLOTS; i++) {
      const material = new SpriteMaterial({
        map: tx.tracer,
        color: 0xffd18a,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new Sprite(material);
      sprite.visible = false;
      sprite.frustumCulled = false;
      group.add(sprite);
      tracerPool.current.push({
        sprite,
        material,
        active: false,
        from: new Vector3(),
        dir: new Vector3(),
        dist: 0,
        traveled: 0,
        speed: 120,
        length: 2.4,
        width: 0.08,
      });
    }
    // 抛壳
    shellPool.current = [];
    const shellGeometry = new CylinderGeometry(0.0048, 0.0048, 0.024, 6);
    shellGeometry.rotateZ(Math.PI / 2);
    for (let i = 0; i < SHELL_SLOTS; i++) {
      const material = new MeshStandardMaterial({
        color: 0xb8893a,
        metalness: 0.7,
        roughness: 0.42,
        emissive: 0x120b02,
        emissiveIntensity: 0.5,
      });
      const mesh = new Mesh(shellGeometry, material);
      mesh.visible = false;
      mesh.frustumCulled = false;
      group.add(mesh);
      shellPool.current.push({
        mesh,
        active: false,
        pos: new Vector3(),
        vel: new Vector3(),
        angVel: new Vector3(),
        rot: new Vector3(),
        life: 0,
        bounced: false,
        weaponId: "rifle",
      });
    }
    // 枪口闪光点光源
    flashLights.current = [];
    for (let i = 0; i < 3; i++) {
      const light = new PointLight(0xffc27a, 0, 13, 2);
      light.position.set(0, -999, 0);
      group.add(light);
      flashLights.current.push({ light, life: 0, maxLife: 0.055, intensity: 0 });
    }
    ringPool.current = [];
    for (let i = 0; i < 8; i++) {
      const material = new MeshBasicMaterial({
        color: 0xff5a20,
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new Mesh(new RingGeometry(0.92, 1, 48), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      group.add(mesh);
      ringPool.current.push({ mesh, material, life: 0, maxLife: 0.7, growth: 10 });
    }
    decals.current = [];
    for (let i = 0; i < MAX_DECALS; i++) {
      const material = new MeshBasicMaterial({
        map: tx.decalConcrete[i % 2],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new Mesh(new PlaneGeometry(1, 1), material);
      mesh.visible = false;
      group.add(mesh);
      decals.current.push({ mesh, material, life: 0, maxLife: 24 });
    }

    return () => {
      group.clear();
      for (const texture of [
        glowTexture,
        hotTexture,
        fallbackMuzzle,
        sparkTexture,
        fallbackSmoke,
        fallbackDecal,
        fallbackTracer,
      ]) {
        texture.dispose();
      }
      for (const pool of [
        muzzlePool.current,
        muzzleJetPool.current,
        muzzleCorePool.current,
        impactFlashPool.current,
        impactSmallPool.current,
        sparkBurstPool.current,
        hitSparksPool.current,
        debrisPool.current,
      ]) {
        for (const item of pool) item.sprite.material.dispose();
      }
      for (const item of [...muzzleSmokePool.current, ...smokePool.current, ...dustPool.current]) {
        item.material.dispose();
      }
      if (sparkPool.current) {
        sparkPool.current.points.geometry.dispose();
        sparkPool.current.points.material.dispose();
      }
      sparkPool.current = null;
      for (const item of tracerPool.current) item.material.dispose();
      for (const item of ringPool.current) {
        item.mesh.geometry.dispose();
        item.material.dispose();
      }
      for (const item of decals.current) {
        item.mesh.geometry.dispose();
        item.material.dispose();
      }
      for (const item of shellPool.current) {
        (item.mesh.material as MeshStandardMaterial).dispose();
      }
      shellPool.current = [];
      // 共享几何只销毁一次
      shellGeometry.dispose();
      for (const item of flashLights.current) item.light.dispose();
    };
  }, [vfx.ready, group]);

  useFrame((_, dt) => {
    const clampedDelta = Math.min(dt, 0.05);
    const tx = txRef.current;

    if (tx) {
      for (const command of fxQueue) {
        if (command.type === "muzzle") {
          const fxConf = WEAPON_FX[command.weaponId];
          // 主枪口焰：星芒（正面）或爆裂火团（霰弹 / 步枪概率选用）
          const glow = muzzlePool.current.find((item) => item.life <= 0) ?? muzzlePool.current[0];
          if (glow) {
            const blast = Math.random() < fxConf.blast;
            const tex = blast ? tx.muzzleBlast : tx.muzzleStar;
            glow.sprite.position.set(...command.position);
            const s = fxConf.flash * (blast ? 1.12 : 1.0) * (0.85 + Math.random() * 0.3);
            glow.startScale = s;
            glow.growth = s * 0.22;
            glow.sprite.scale.setScalar(s);
            const gm = glow.sprite.material;
            if (gm.map !== tex) {
              gm.map = tex;
              gm.needsUpdate = true;
            }
            gm.opacity = glow.baseOpacity;
            gm.rotation = Math.random() * Math.PI * 2;
            gm.color.setHex(0xffffff);
            glow.sprite.visible = true;
            glow.life = glow.maxLife;
          }
          // 定向火焰射流：贴图从枪口朝画面中心（准星方向）喷出，模拟枪管轴向上的火焰拉长
          const jet = muzzleJetPool.current.find((item) => item.life <= 0) ?? muzzleJetPool.current[0];
          if (jet) {
            const tex = command.weaponId === "shotgun" ? tx.muzzleCone : tx.muzzleSide;
            const len = fxConf.jet * (0.82 + Math.random() * 0.36);
            const aspect = command.weaponId === "shotgun" ? 0.52 : command.weaponId === "rifle" ? 0.4 : 0.44;
            jet.sprite.position.set(
              command.position[0] + command.direction[0] * len * 0.42,
              command.position[1] + command.direction[1] * len * 0.42,
              command.position[2] + command.direction[2] * len * 0.42,
            );
            tmpA.set(...command.position).applyMatrix4(camera.matrixWorldInverse);
            // 精灵从枪口指向视图中心，让火焰看起来沿枪管射向远方（sprite shader：rotation 逆时针为正）
            const rot = Math.atan2(-tmpA.y, -tmpA.x) + (Math.random() - 0.5) * 0.3;
            jet.startScale = len;
            jet.growth = len * 0.28;
            jet.aspect = aspect;
            jet.sprite.scale.set(len, len * aspect, 1);
            const jm = jet.sprite.material;
            if (jm.map !== tex) {
              jm.map = tex;
              jm.needsUpdate = true;
            }
            jm.opacity = jet.baseOpacity;
            jm.rotation = rot;
            jm.color.setHex(0xffffff);
            jet.sprite.visible = true;
            jet.life = jet.maxLife;
          }
          // 白热核心
          const core = muzzleCorePool.current.find((item) => item.life <= 0) ?? muzzleCorePool.current[0];
          if (core) {
            core.sprite.position.set(...command.position);
            const s = fxConf.core * (0.9 + Math.random() * 0.25);
            core.startScale = s;
            core.growth = s * 0.5;
            core.sprite.scale.setScalar(s);
            core.sprite.material.opacity = 1;
            core.sprite.material.rotation = Math.random() * Math.PI * 2;
            core.sprite.visible = true;
            core.life = core.maxLife;
          }
          // 硝烟：按武器概率冒出，连发时不会每发都叠一团
          if (Math.random() < fxConf.smoke) {
            spawnSmoke(muzzleSmokePool, tx.muzzleSmoke, command.position, command.direction, {
              color: 0xc9c3b8,
              startScale: command.weaponId === "shotgun" ? 0.22 : 0.13,
              growth: 0.7,
              maxLife: command.weaponId === "shotgun" ? 0.95 : 0.6,
              opacity: command.weaponId === "shotgun" ? 0.42 : 0.26,
              driftScale: 0.8,
              lift: 0.14,
            });
          }
          // 枪口闪光点光源
          const flashLight = flashLights.current.find((item) => item.life <= 0) ?? flashLights.current[0];
          if (flashLight) {
            flashLight.light.position.set(...command.position);
            flashLight.light.color.setHex(0xffb870);
            flashLight.light.intensity = fxConf.light * (0.85 + Math.random() * 0.3);
            flashLight.intensity = flashLight.light.intensity;
            flashLight.maxLife = 0.05;
            flashLight.life = flashLight.maxLife;
          }
          // 抛壳
          if (command.shell) {
            const shell = shellPool.current.find((item) => !item.active);
            if (shell) {
              tmpForward.set(command.direction[0], command.direction[1], command.direction[2]).normalize();
              tmpRight.copy(xAxis).applyQuaternion(camera.quaternion);
              tmpUp.copy(yAxis).applyQuaternion(camera.quaternion);
              shell.pos
                .copy(camera.position)
                .addScaledVector(tmpForward, 0.5)
                .addScaledVector(tmpRight, command.weaponId === "shotgun" ? 0.2 : 0.22)
                .addScaledVector(tmpUp, -0.13);
              shell.vel
                .copy(tmpRight)
                .multiplyScalar((command.weaponId === "pistol" ? 1.9 : 2.3) + Math.random() * 0.8)
                .addScaledVector(tmpUp, 1.25 + Math.random() * 0.7)
                .addScaledVector(tmpForward, 0.15 + Math.random() * 0.35);
              shell.angVel.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 26);
              shell.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
              shell.life = 1.15;
              shell.bounced = false;
              shell.weaponId = command.weaponId;
              shell.active = true;
              shell.mesh.position.copy(shell.pos);
              shell.mesh.visible = true;
            }
          }
        } else if (command.type === "tracer") {
          const slot = tracerPool.current.find((item) => !item.active) ?? tracerPool.current[0];
          if (slot) {
            slot.from.set(...command.from);
            slot.dir.set(command.to[0] - command.from[0], command.to[1] - command.from[1], command.to[2] - command.from[2]);
            slot.dist = slot.dir.length();
            if (slot.dist < 0.4) continue;
            slot.dir.divideScalar(slot.dist);
            // 高速曳光：约 30~40ms 飞完全程（约 200~350 m/s），避免慢速光弹感
            slot.speed = Math.min(380, Math.max(150, slot.dist / 0.032));
            slot.length = Math.min(5.4, 1.8 + slot.speed * 0.01);
            slot.width = 0.05;
            slot.traveled = 0;
            slot.active = true;
            slot.material.color.setHex(command.color);
            slot.material.opacity = 0.95;
            slot.sprite.scale.set(slot.length, slot.width, 1);
            slot.sprite.position.copy(slot.from);
            slot.sprite.visible = true;
          }
        } else if (command.type === "impact") {
          spawnImpact(command);
        } else if (command.type === "spark") {
          // 打中机械敌人：白热闪光 + ComfyUI 放射火星（两种变体）+ 金属碎片 + 密集金属火花；
          // 致命一击只冒一小团灰烟（不冒火星、碎片与任何光点），把“爆炸”留给机体消失的那一刻
          const lethal = command.lethal === true;
          const heavy = command.heavy ? 1.35 : 1;
          const hx = command.position[0] + command.normal[0] * 0.03;
          const hy = command.position[1] + command.normal[1] * 0.03;
          const hz = command.position[2] + command.normal[2] * 0.03;
          const ox = command.position[0] + command.normal[0] * 0.07;
          const oy = command.position[1] + command.normal[1] * 0.07;
          const oz = command.position[2] + command.normal[2] * 0.07;
          const flash = impactFlashPool.current.find((item) => item.life <= 0) ?? impactFlashPool.current[0];
          if (flash && !lethal) {
            flash.sprite.position.set(hx, hy, hz);
            const scale = 0.32 * (command.headshot ? 0.92 : 0.7) * heavy * (0.85 + Math.random() * 0.3);
            flash.startScale = scale;
            flash.growth = scale * 0.5;
            flash.sprite.scale.setScalar(scale);
            flash.sprite.material.color.setHex(command.headshot ? 0xfff4d6 : command.color);
            flash.sprite.material.opacity = 1;
            flash.sprite.material.rotation = Math.random() * Math.PI * 2;
            flash.sprite.visible = true;
            flash.life = flash.maxLife;
          }
          const burst = hitSparksPool.current.find((item) => item.life <= 0) ?? hitSparksPool.current[0];
          if (burst && !lethal) {
            burst.sprite.position.set(ox, oy, oz);
            const scale = (command.headshot ? 0.5 : 0.36) * heavy * (0.8 + Math.random() * 0.4);
            burst.startScale = scale;
            burst.growth = scale * 0.45;
            burst.sprite.scale.setScalar(scale);
            const mat = burst.sprite.material;
            mat.map = tx.hitSparks[Math.floor(Math.random() * tx.hitSparks.length)];
            mat.color.setHex(command.headshot ? 0xfff2c8 : 0xffe6c0);
            mat.opacity = 0.95;
            mat.rotation = Math.random() * Math.PI * 2;
            mat.needsUpdate = true;
            burst.sprite.visible = true;
            burst.maxLife = command.headshot ? 0.16 : 0.125;
            burst.life = burst.maxLife;
          }
          // 崩落的金属碎片（普通混合；致命一击不崩碎片）
          const shard = debrisPool.current.find((item) => item.life <= 0) ?? debrisPool.current[0];
          if (shard && !lethal) {
            shard.sprite.position.set(ox, oy, oz);
            const scale = (command.headshot ? 0.3 : 0.22) * heavy * (0.8 + Math.random() * 0.4);
            shard.startScale = scale;
            shard.sprite.scale.setScalar(scale);
            const mat = shard.sprite.material;
            mat.map = tx.metalFragments;
            mat.color.setHex(0xe2ddd4);
            mat.opacity = 0.9;
            mat.rotation = Math.random() * Math.PI * 2;
            mat.needsUpdate = true;
            shard.sprite.visible = true;
            shard.maxLife = 0.18 + Math.random() * 0.08;
            shard.life = shard.maxLife;
          }
          // 致命一击不冒火星，只留一小团灰烟（随后由倒地灰黑烟接管）
          if (!lethal) {
            spawnSparks(command.position, command.normal, Math.round((command.headshot ? 28 : 17) * heavy), command.color, 3.4, 11, 0.16, 0.46);
          }
          // 命中瞬间的小点光源，照亮周围环境与敌人（致命一击不亮暖光）
          const hitLight = flashLights.current.find((item) => item.life <= 0) ?? flashLights.current[0];
          if (hitLight && !lethal) {
            hitLight.light.position.set(hx, hy, hz);
            hitLight.light.color.setHex(0xffc98a);
            hitLight.light.intensity = (command.headshot ? 9 : 5.5) * heavy;
            hitLight.intensity = hitLight.light.intensity;
            hitLight.maxLife = 0.045;
            hitLight.life = hitLight.maxLife;
          }
          if (Math.random() < (lethal ? 0.6 : 0.22)) {
            spawnSmoke(smokePool, tx.smokeWisp, command.position, command.normal, {
              color: lethal ? 0x4a4a4a : 0x8f8a82,
              startScale: lethal ? 0.16 : 0.12,
              growth: lethal ? 0.5 : 0.4,
              maxLife: 0.5,
              opacity: lethal ? 0.3 : 0.24,
              driftScale: 0.3,
            });
          }
        } else if (command.type === "smolder") {
          // 敌人倒地过程冒出的灰黑烟：团块从机体上升起、缓慢扩散（在暗色场景中用中灰 ~ 深灰才看得清）
          const scale = command.size;
          const darkPalette = [0x4a4a4a, 0x565656, 0x636363, 0x505050];
          const base = command.position;
          spawnSmoke(dustPool, tx.smokeDust[Math.random() < 0.5 ? 0 : 1], base, [0, 1, 0], {
            color: darkPalette[Math.floor(Math.random() * darkPalette.length)],
            startScale: 0.32 * scale,
            growth: 1.1 * scale,
            maxLife: 1.25 + Math.random() * 0.35,
            opacity: 0.88,
            driftScale: 0.2,
            lift: 0.55 + Math.random() * 0.25,
          });
          if (Math.random() < 0.65) {
            spawnSmoke(smokePool, tx.smokeWisp, base, [0, 1, 0], {
              color: 0x444444,
              startScale: 0.26 * scale,
              growth: 0.85 * scale,
              maxLife: 1.45,
              opacity: 0.72,
              driftScale: 0.16,
              lift: 0.6,
            });
          }
        } else if (command.type === "death") {
          // 机体被击毁：只炸开一团灰黑浓烟——不冒火星、不放闪光 / 碎片 / 点光源（不要红黄橙光点和亮点）
          const [bx, by, bz] = command.position;
          const smokeColors = [0x3c3c3c, 0x4e4e4e, 0x5e5e5e, 0x454545, 0x565656, 0x6a6a6a];
          for (let i = 0; i < 9; i++) {
            const angle = Math.random() * Math.PI * 2;
            const radius = Math.random() * 0.45;
            const puffPos: [number, number, number] = [
              bx + Math.cos(angle) * radius,
              by + (Math.random() - 0.5) * 0.6,
              bz + Math.sin(angle) * radius,
            ];
            const useDust = i % 3 === 0;
            if (useDust) {
              spawnSmoke(dustPool, tx.smokeDust[Math.random() < 0.5 ? 0 : 1], puffPos, [0, 1, 0], {
                color: smokeColors[i % smokeColors.length],
                startScale: 0.46 + Math.random() * 0.22,
                growth: 1.35 + Math.random() * 0.55,
                maxLife: 1.15 + Math.random() * 0.5,
                opacity: 0.88 + Math.random() * 0.08,
                driftScale: 0.24,
                lift: 0.32 + Math.random() * 0.3,
              });
            } else {
              spawnSmoke(smokePool, tx.smokePuff, puffPos, [0, 1, 0], {
                color: smokeColors[i % smokeColors.length],
                startScale: 0.38 + Math.random() * 0.2,
                growth: 1.15 + Math.random() * 0.5,
                maxLife: 1.2 + Math.random() * 0.5,
                opacity: 0.85 + Math.random() * 0.1,
                driftScale: 0.2,
                lift: 0.36 + Math.random() * 0.3,
              });
            }
          }
        } else if (command.type === "shockwave") {
          const item = ringPool.current.find((slot) => slot.life <= 0) ?? ringPool.current[0];
          if (item) {
            item.mesh.position.set(...command.position);
            item.mesh.position.y = 0.04;
            item.mesh.scale.setScalar(0.4);
            item.material.color.setHex(command.color);
            item.material.opacity = 0.85;
            item.mesh.visible = true;
            item.life = item.maxLife;
            item.growth = command.radius / item.maxLife;
          }
        }
      }
    }
    fxQueue.length = 0;

    const updateTimed = (pool: TimedSprite[]) => {
      for (const item of pool) {
        if (item.life <= 0) continue;
        item.life -= clampedDelta;
        const alpha = Math.max(0, item.life / item.maxLife);
        const material = item.sprite.material;
        material.opacity = alpha * item.baseOpacity;
        const s = item.startScale + (1 - alpha) * item.growth;
        if (item.aspect === 1) item.sprite.scale.setScalar(s);
        else item.sprite.scale.set(s, s * item.aspect, 1);
        if (item.spin !== 0) material.rotation += item.spin * clampedDelta;
        if (item.life <= 0) item.sprite.visible = false;
      }
    };
    updateTimed(muzzlePool.current);
    updateTimed(muzzleJetPool.current);
    updateTimed(muzzleCorePool.current);
    updateTimed(impactFlashPool.current);
    updateTimed(impactSmallPool.current);
    updateTimed(sparkBurstPool.current);
    updateTimed(hitSparksPool.current);
    updateTimed(debrisPool.current);

    // 烟尘：缓慢膨胀 + 漂移 + 淡出
    const updateSmoke = (pool: SmokeSlot[]) => {
      for (const item of pool) {
        if (item.life <= 0) continue;
        item.life -= clampedDelta;
        const t = Math.max(0, item.life / item.maxLife);
        item.sprite.position.addScaledVector(item.drift, clampedDelta);
        item.material.opacity = item.baseOpacity * t * t;
        item.material.rotation += item.spin * clampedDelta;
        item.sprite.scale.setScalar(item.startScale + (1 - t) * item.growth);
        if (item.life <= 0) item.sprite.visible = false;
      }
    };
    updateSmoke(muzzleSmokePool.current);
    updateSmoke(smokePool.current);
    updateSmoke(dustPool.current);

    // 火星粒子：重力下坠 + 颜色随寿命衰减
    const sparks = sparkPool.current;
    if (sparks && sparks.active > 0) {
      let alive = 0;
      for (let i = 0; i < SPARK_COUNT; i++) {
        if (sparks.life[i] <= 0) continue;
        sparks.life[i] -= clampedDelta;
        if (sparks.life[i] <= 0) {
          sparks.positions[i * 3 + 1] = -9999;
          sparks.colors[i * 3] = 0;
          sparks.colors[i * 3 + 1] = 0;
          sparks.colors[i * 3 + 2] = 0;
          continue;
        }
        alive += 1;
        const i3 = i * 3;
        sparks.velocities[i3 + 1] -= SPARK_GRAVITY * clampedDelta;
        sparks.positions[i3] += sparks.velocities[i3] * clampedDelta;
        sparks.positions[i3 + 1] += sparks.velocities[i3 + 1] * clampedDelta;
        sparks.positions[i3 + 2] += sparks.velocities[i3 + 2] * clampedDelta;
        const t = sparks.life[i] / sparks.maxLife[i];
        const fade = t * t;
        sparks.colors[i3] = sparks.baseColors[i3] * fade;
        sparks.colors[i3 + 1] = sparks.baseColors[i3 + 1] * fade;
        sparks.colors[i3 + 2] = sparks.baseColors[i3 + 2] * fade;
      }
      sparks.active = alive;
      sparks.points.visible = alive > 0;
      const posAttr = sparks.points.geometry.getAttribute("position") as Float32BufferAttribute;
      const colAttr = sparks.points.geometry.getAttribute("color") as Float32BufferAttribute;
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // 曳光弹：沿弹道前进，按屏幕投影角度旋转贴图
    for (const item of tracerPool.current) {
      if (!item.active) continue;
      item.traveled += item.speed * clampedDelta;
      const t = item.traveled / item.dist;
      item.sprite.position.copy(item.from).addScaledVector(item.dir, item.traveled);
      tmpA.copy(item.from).applyMatrix4(camera.matrixWorldInverse);
      tmpB.copy(item.from).addScaledVector(item.dir, item.dist).applyMatrix4(camera.matrixWorldInverse);
      const dx = tmpB.x - tmpA.x;
      const dy = tmpB.y - tmpA.y;
      // 精灵旋转在视图空间的米制坐标里进行（投影前），不需要乘纵横比
      item.material.rotation = Math.atan2(dy, dx);
      item.material.opacity = 0.95 * Math.min(1, (1 - t) * 5 + 0.2);
      if (t >= 1) {
        item.active = false;
        item.sprite.visible = false;
      }
    }

    // 抛壳：简易弹道 + 地面反弹
    for (const shell of shellPool.current) {
      if (!shell.active) continue;
      shell.life -= clampedDelta;
      if (shell.life <= 0) {
        shell.active = false;
        shell.mesh.visible = false;
        continue;
      }
      shell.vel.y -= 13 * clampedDelta;
      shell.pos.addScaledVector(shell.vel, clampedDelta);
      if (shell.pos.y < 0.015 && shell.vel.y < 0) {
        shell.pos.y = 0.015;
        if (!shell.bounced) {
          shell.vel.y = -shell.vel.y * 0.32;
          shell.vel.x *= 0.55;
          shell.vel.z *= 0.55;
          shell.angVel.multiplyScalar(0.5);
          shell.bounced = true;
          // 弹壳落地清脆声：步枪连发时按概率抽样，避免过密
          if (shell.weaponId !== "rifle" || Math.random() < 0.35) {
            audio.playShellDrop(shell.pos);
          }
        } else {
          shell.vel.set(0, 0, 0);
          shell.angVel.multiplyScalar(0.85);
        }
      }
      shell.rot.x += shell.angVel.x * clampedDelta;
      shell.rot.y += shell.angVel.y * clampedDelta;
      shell.rot.z += shell.angVel.z * clampedDelta;
      shell.mesh.position.copy(shell.pos);
      shell.mesh.rotation.set(shell.rot.x, shell.rot.y, shell.rot.z);
      shell.mesh.scale.setScalar(Math.min(1, shell.life / 0.18));
    }

    // 枪口闪光点光源衰减
    for (const item of flashLights.current) {
      if (item.life <= 0) {
        if (item.light.intensity !== 0) item.light.intensity = 0;
        continue;
      }
      item.life -= clampedDelta;
      const k = Math.max(0, item.life / item.maxLife);
      item.light.intensity = item.intensity * k * k;
    }

    for (const item of ringPool.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      const t = 1 - Math.max(0, item.life / item.maxLife);
      item.material.opacity = Math.max(0, 0.85 * (1 - t));
      item.mesh.scale.setScalar(0.4 + t * item.growth);
      if (item.life <= 0) item.mesh.visible = false;
    }
    for (const item of decals.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      if (item.life < 3) item.material.opacity = Math.max(0, (item.life / 3) * 0.95);
      if (item.life <= 0) item.mesh.visible = false;
    }
  });

  return <primitive object={group} />;
}
