import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { BULLET_MODELS, laneZ, MODEL_FRONT_YAW, PROP_MODELS } from "./config";
import { cloneModel } from "./Model";
import { useGameStore } from "./store";
import type { ExplosionEntity, MowerEntity, ProjectileEntity, SunEntity } from "./types";

const SUN_LIFT = 0.78;
const SUN_CORE = 0.82;
const SUN_GLOW = 2.0;

/** 爆炸特效总时长（秒），Game 的 updateExplosions 用同一个值清理过期实体 */
export const EXPLOSION_LIFE = 1.3;

let sunGlowTexture: THREE.Texture | undefined;
let sunCoreTexture: THREE.Texture | undefined;
let smokeTexture: THREE.Texture | undefined;

/**
 * 贴在太阳球外面的暖黄柔光。
 *
 * 用普通混合而不是叠加混合：叠加的暖黄压在绿草坪上会一路冲到黄绿；
 * 这里从中心到边缘单调衰减，中间不出现先变暗再透明的色带，所以不会看出一个环。
 */
function createSunGlowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const c = size / 2;
  const gradient = ctx.createRadialGradient(c, c, 0, c, c, c);
  gradient.addColorStop(0, "rgba(255, 226, 132, 0.78)");
  gradient.addColorStop(0.32, "rgba(255, 204, 84, 0.6)");
  gradient.addColorStop(0.6, "rgba(255, 182, 52, 0.3)");
  gradient.addColorStop(0.82, "rgba(255, 170, 40, 0.11)");
  gradient.addColorStop(1, "rgba(255, 165, 34, 0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(c, c, c, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * 太阳本体贴图：和 HUD 里 .sun-orb / .sun-fly 的径向渐变一致（左上高光、暖黄到金橙），
 * 这样草地上空下落的、被点击后飞向顶栏的阳光看起来是同一种发光球。
 */
function createSunCoreTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const c = size / 2;
  const r = c * 0.94;
  const gradient = ctx.createRadialGradient(
    size * 0.36,
    size * 0.31,
    size * 0.03,
    size * 0.36,
    size * 0.31,
    size * 0.95
  );
  gradient.addColorStop(0, "#fffbe0");
  gradient.addColorStop(0.55, "#ffd84a");
  gradient.addColorStop(1, "#f0a319");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 爆炸烟雾贴图：几个柔边圆团叠成一朵不规则云团，靠 SpriteMaterial 的 color 染成黑灰色 */
function getSmokeTexture() {
  if (smokeTexture) return smokeTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  const blobs: [number, number, number][] = [
    [0.5, 0.5, 0.34],
    [0.34, 0.4, 0.24],
    [0.66, 0.42, 0.26],
    [0.44, 0.66, 0.24],
    [0.64, 0.64, 0.22],
    [0.5, 0.3, 0.2],
    [0.28, 0.6, 0.18],
    [0.74, 0.58, 0.16],
  ];
  for (const [bx, by, br] of blobs) {
    const gradient = ctx.createRadialGradient(bx * size, by * size, 0, bx * size, by * size, br * size);
    gradient.addColorStop(0, "rgba(255, 255, 255, 0.85)");
    gradient.addColorStop(0.55, "rgba(255, 255, 255, 0.42)");
    gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  smokeTexture = texture;
  return texture;
}

function SunView({ entity }: { entity: SunEntity }) {
  const collect = useGameStore((state) => state.collectSun);
  const glowTexture = useMemo(
    () => sunGlowTexture ?? (sunGlowTexture = createSunGlowTexture()),
    []
  );
  const coreTexture = useMemo(
    () => sunCoreTexture ?? (sunCoreTexture = createSunCoreTexture()),
    []
  );
  const ref = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Sprite>(null);

  useFrame((state) => {
    const group = ref.current;
    if (!group) return;
    const t = state.clock.elapsedTime;
    group.position.set(entity.x, entity.y + SUN_LIFT + Math.sin(t * 2 + entity.id) * 0.05, entity.z);
    if (glow.current) {
      const pulse = SUN_GLOW * (1 + Math.sin(t * 3.4 + entity.id) * 0.07);
      glow.current.scale.set(pulse, pulse, 1);
    }
  });

  return (
    <group
      ref={ref}
      position={[entity.x, entity.y + SUN_LIFT, entity.z]}
      onClick={(event) => {
        event.stopPropagation();
        document.body.style.cursor = "";
        collect(entity.id, {
          x: event.nativeEvent.clientX,
          y: event.nativeEvent.clientY,
        });
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        document.body.style.cursor = "";
      }}
    >
      <sprite ref={glow} scale={[SUN_GLOW, SUN_GLOW, 1]}>
        <spriteMaterial map={glowTexture} transparent depthWrite={false} toneMapped={false} />
      </sprite>
      <sprite scale={[SUN_CORE, SUN_CORE, 1]} renderOrder={1}>
        <spriteMaterial map={coreTexture} transparent depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

function ProjectileView({ entity }: { entity: ProjectileEntity }) {
  const { scene } = useGLTF(BULLET_MODELS[entity.bulletKind]);
  const model = useMemo(() => cloneModel(scene), [scene, entity.bulletKind]);
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.position.set(entity.x, entity.y, entity.z);
  });
  return (
    <group ref={ref} position={[entity.x, entity.y, entity.z]}>
      {/* 模型沿 +X 建模，最长边为 1，按弹种缩放 */}
      <group scale={entity.scale}>
        <primitive object={model} />
      </group>
    </group>
  );
}

function MowerView({ entity }: { entity: MowerEntity }) {
  const { scene } = useGLTF(PROP_MODELS.mower);
  const model = useMemo(() => cloneModel(scene), [scene]);
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    const group = ref.current;
    if (!group) return;
    group.position.set(entity.x, 0, laneZ(entity.row));
    group.rotation.z =
      entity.state === "running" ? Math.sin(state.clock.elapsedTime * 45) * 0.04 : 0;
  });

  return (
    <group ref={ref} position={[entity.x, 0, laneZ(entity.row)]} rotation={[0, MODEL_FRONT_YAW, 0]}>
      {/* 模型正面约朝本地 +X/+Z 斜向 50°，绕 Y 转 MODEL_FRONT_YAW 后车头正对 +X（僵尸来向） */}
      <primitive object={model} />
    </group>
  );
}

interface FxPart {
  sprite: THREE.Sprite;
  material: THREE.SpriteMaterial;
  vel: THREE.Vector3;
  gravity: number;
  drag: number;
  delay: number;
  life: number;
  fromScale: number;
  toScale: number;
  fromOpacity: number;
  toOpacity: number;
}

interface ExplosionVisual {
  group: THREE.Group;
  size: number;
  parts: FxPart[];
  disposables: (THREE.Material | THREE.BufferGeometry)[];
}

/** 用实体 id 做种子的伪随机数，保证同一团爆炸每帧画面稳定，不会抖动 */
function seededRandom(seed: number) {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * 一团卡通烟雾爆炸：只有黑灰色烟雾团（中心浓烟 + 四散烟块 + 灰云 + 贴地尘烟），
 * 不含任何红黄火焰或闪光；全部用 Sprite，避免为一次性特效再加载外部模型。
 */
function createExplosionVisual(seed: number, size: number): ExplosionVisual {
  const texture = getSmokeTexture();
  const rand = seededRandom(seed);
  const group = new THREE.Group();
  const disposables: (THREE.Material | THREE.BufferGeometry)[] = [];
  const parts: FxPart[] = [];

  const addPuff = (
    color: number,
    vel: THREE.Vector3,
    gravity: number,
    drag: number,
    delay: number,
    life: number,
    fromScale: number,
    toScale: number,
    fromOpacity: number
  ) => {
    const material = new THREE.SpriteMaterial({
      map: texture,
      color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    const sprite = new THREE.Sprite(material);
    group.add(sprite);
    disposables.push(material);
    parts.push({
      sprite,
      material,
      vel,
      gravity,
      drag,
      delay,
      life,
      fromScale,
      toScale,
      fromOpacity,
      toOpacity: 0,
    });
  };

  // 中心爆开的浓烟：立刻出现，快速膨胀变淡
  const coreColors = [0x232326, 0x2e2e31, 0x3a3a3d];
  for (let i = 0; i < 3; i += 1) {
    addPuff(
      coreColors[i],
      new THREE.Vector3((rand() - 0.5) * 0.6, 0.5 + rand() * 0.5, (rand() - 0.5) * 0.6),
      -0.6,
      2.2,
      0,
      0.42 + rand() * 0.12,
      0.75 + rand() * 0.2,
      1.35 + rand() * 0.25,
      0.92
    );
  }

  // 四散的黑灰烟块：向四周和上方炸开，边飞边变淡
  const burstColors = [0x1e1e21, 0x28282b, 0x333336, 0x424245];
  for (let i = 0; i < 10; i += 1) {
    const angle = rand() * Math.PI * 2;
    const speed = 1.1 + rand() * 2.2;
    addPuff(
      burstColors[Math.floor(rand() * burstColors.length)],
      new THREE.Vector3(Math.cos(angle) * speed, 1.2 + rand() * 2.4, Math.sin(angle) * speed),
      -1.6,
      3.0,
      rand() * 0.03,
      0.5 + rand() * 0.3,
      0.3 + rand() * 0.22,
      0.7 + rand() * 0.35,
      0.95
    );
  }

  // 后段升腾的灰色烟云：慢一些、飘得更高更久
  const cloudColors = [0x3f3f42, 0x4d4d50, 0x5c5c5e, 0x6c6c6e];
  for (let i = 0; i < 8; i += 1) {
    const angle = rand() * Math.PI * 2;
    const speed = 0.4 + rand() * 1.0;
    addPuff(
      cloudColors[Math.floor(rand() * cloudColors.length)],
      new THREE.Vector3(Math.cos(angle) * speed, 0.8 + rand() * 1.2, Math.sin(angle) * speed),
      0.5,
      1.7,
      0.05 + rand() * 0.12,
      0.75 + rand() * 0.35,
      0.45 + rand() * 0.25,
      1.15 + rand() * 0.5,
      0.7
    );
  }

  // 贴地扩散的浅灰尘烟：压着草地水平向外滚
  const dustColors = [0x6a6a6c, 0x7b7b7d];
  for (let i = 0; i < 4; i += 1) {
    const angle = rand() * Math.PI * 2;
    const speed = 1.4 + rand() * 1.4;
    addPuff(
      dustColors[Math.floor(rand() * dustColors.length)],
      new THREE.Vector3(Math.cos(angle) * speed, 0.15 + rand() * 0.25, Math.sin(angle) * speed),
      0.2,
      2.4,
      0.03 + rand() * 0.05,
      0.5 + rand() * 0.2,
      0.35 + rand() * 0.15,
      0.95 + rand() * 0.25,
      0.6
    );
  }

  const visual: ExplosionVisual = {
    group,
    size,
    parts,
    disposables,
  };
  applyExplosionAge(visual, 0);
  return visual;
}

function applyExplosionAge(visual: ExplosionVisual, age: number) {
  const s = visual.size;

  for (const part of visual.parts) {
    const t = age - part.delay;
    if (t <= 0 || t >= part.life) {
      part.sprite.visible = false;
      continue;
    }
    part.sprite.visible = true;
    const u = t / part.life;
    // 速度按指数衰减模拟空气阻力，再叠加重力
    const travel = ((1 - Math.exp(-part.drag * t)) / part.drag) * s;
    part.sprite.position.set(
      part.vel.x * travel,
      part.vel.y * travel + 0.5 * part.gravity * s * t * t,
      part.vel.z * travel
    );
    const scale = s * THREE.MathUtils.lerp(part.fromScale, part.toScale, easeOutCubic(u));
    part.sprite.scale.set(scale, scale, 1);
    part.material.opacity = THREE.MathUtils.lerp(part.fromOpacity, part.toOpacity, u);
  }
}

function ExplosionView({ entity }: { entity: ExplosionEntity }) {
  const visual = useMemo(
    () => createExplosionVisual(entity.id, entity.size),
    [entity.id, entity.size]
  );

  useEffect(() => {
    return () => {
      for (const item of visual.disposables) item.dispose();
    };
  }, [visual]);

  useFrame(() => {
    applyExplosionAge(visual, entity.age);
  });

  return <primitive object={visual.group} position={[entity.x, entity.y, entity.z]} />;
}

export function Effects() {
  const suns = useGameStore((state) => state.suns);
  const projectiles = useGameStore((state) => state.projectiles);
  const mowers = useGameStore((state) => state.mowers);
  const explosions = useGameStore((state) => state.explosions);

  return (
    <>
      {suns.map((sun) => (
        <SunView key={sun.id} entity={sun} />
      ))}
      {projectiles.map((projectile) => (
        <ProjectileView key={projectile.id} entity={projectile} />
      ))}
      {mowers.map((mower) => (
        <MowerView key={mower.id} entity={mower} />
      ))}
      {explosions.map((explosion) => (
        <ExplosionView key={explosion.id} entity={explosion} />
      ))}
    </>
  );
}
