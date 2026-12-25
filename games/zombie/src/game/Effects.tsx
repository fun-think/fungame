import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { laneZ } from "./config";
import { createBulletModel, createMowerModel, createSunModel } from "./procedural";
import { useGameStore } from "./store";
import type { MowerEntity, ProjectileEntity, SunEntity } from "./types";

const SUN_LIFT = 0.34;
const SUN_GLOW = 1.8;

let sunGlowTexture: THREE.Texture | undefined;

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

function SunView({ entity }: { entity: SunEntity }) {
  const collect = useGameStore((state) => state.collectSun);
  const model = useMemo(() => createSunModel(), []);
  const glowTexture = useMemo(
    () => sunGlowTexture ?? (sunGlowTexture = createSunGlowTexture()),
    []
  );
  const ref = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Sprite>(null);

  useFrame((state) => {
    const group = ref.current;
    if (!group) return;
    const t = state.clock.elapsedTime;
    group.position.set(entity.x, entity.y + SUN_LIFT + Math.sin(t * 2 + entity.id) * 0.05, entity.z);
    group.rotation.y = t * 1.1 + entity.id;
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
      <sprite ref={glow} position={[0, 0.45, 0]} scale={[SUN_GLOW, SUN_GLOW, 1]}>
        <spriteMaterial map={glowTexture} transparent depthWrite={false} toneMapped={false} />
      </sprite>
      <primitive object={model} />
    </group>
  );
}

function ProjectileView({ entity }: { entity: ProjectileEntity }) {
  const model = useMemo(() => createBulletModel(entity.bulletKind), [entity.bulletKind]);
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
  const model = useMemo(() => createMowerModel(), []);
  const ref = useRef<THREE.Group>(null);

  useFrame((state) => {
    const group = ref.current;
    if (!group) return;
    group.position.set(entity.x, 0, laneZ(entity.row));
    group.rotation.z =
      entity.state === "running" ? Math.sin(state.clock.elapsedTime * 45) * 0.04 : 0;
  });

  return (
    <group ref={ref} position={[entity.x, 0, laneZ(entity.row)]}>
      <primitive object={model} />
    </group>
  );
}

export function Effects() {
  const suns = useGameStore((state) => state.suns);
  const projectiles = useGameStore((state) => state.projectiles);
  const mowers = useGameStore((state) => state.mowers);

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
    </>
  );
}
