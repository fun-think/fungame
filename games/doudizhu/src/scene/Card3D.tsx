/** 单张 3D 扑克牌：Canvas 牌面贴图 + 薄牌体，支持发牌 / 选牌 / 翻牌 / 悬停的平滑缓动。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Card } from "../game/cards.ts";
import { useT } from "../game/i18n.ts";
import { getBackTexture, getFaceTexture } from "./cardTextures.ts";
import { CARD_H, CARD_W, HOVER_LIFT } from "./layout.ts";

export interface Card3DProps {
  card: Card;
  /** 目标位置（世界坐标，牌中心） */
  position: [number, number, number];
  /** 绕世界 Y 轴旋转（0 = 牌面朝上、牌顶指向 -z，即玩家视角正向；右家暗牌 +PI/2，左家 -PI/2） */
  yaw?: number;
  scale?: number;
  faceDown?: boolean;
  interactive?: boolean;
  onClick?: () => void;
  /** 挂载时从该点飞入；为空则直接出现在目标位置 */
  spawnFrom?: [number, number, number] | null;
  /** 飞入延迟（秒） */
  spawnDelay?: number;
}

const tmpTarget = new THREE.Vector3();

export default function Card3D({
  card,
  position,
  yaw = 0,
  scale = 1,
  faceDown = false,
  interactive = false,
  onClick,
  spawnFrom = null,
  spawnDelay = 0,
}: Card3DProps) {
  const outer = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const age = useRef(0);
  const ready = useRef(false);
  const [hovered, setHovered] = useState(false);
  const { locale } = useT();

  const faceTex = useMemo(() => getFaceTexture(card), [card, locale]);
  const backTex = useMemo(() => getBackTexture(), [locale]);

  useEffect(() => {
    if (!hovered) return;
    return () => {
      if (typeof document !== "undefined") document.body.style.cursor = "";
    };
  }, [hovered]);

  useFrame((_, rawDt) => {
    // 延迟按真实时间累计（低帧率下也不会变慢），缓动系数单独做上限保护
    const dt = Math.min(rawDt, 0.25);
    const o = outer.current;
    const inn = inner.current;
    if (!o || !inn) return;

    age.current += rawDt;
    const delay = spawnFrom ? spawnDelay : 0;
    const rotTarget = faceDown ? Math.PI / 2 : -Math.PI / 2;

    const tx = position[0];
    const ty = position[1];
    // 悬停时整张牌向屏幕上方轻微平移（保持原有叠放高度顺序，不遮挡右侧邻牌）
    const tz = position[2] - (hovered && interactive ? HOVER_LIFT : 0);

    if (age.current < delay) {
      // 等待发牌：藏在起点
      if (spawnFrom) o.position.set(spawnFrom[0], spawnFrom[1], spawnFrom[2]);
      inn.rotation.x = rotTarget;
      return;
    }

    if (!ready.current) {
      ready.current = true;
      if (spawnFrom) o.position.set(spawnFrom[0], spawnFrom[1], spawnFrom[2]);
      else o.position.set(tx, ty, tz);
      inn.rotation.x = rotTarget;
    } else {
      const k = spawnFrom && age.current - delay < 0.7 ? 9.5 : 13;
      const a = 1 - Math.exp(-k * dt);
      tmpTarget.set(tx, ty, tz);
      o.position.lerp(tmpTarget, a);
      // 翻牌旋转
      inn.rotation.x += (rotTarget - inn.rotation.x) * (1 - Math.exp(-11 * dt));
    }
    o.rotation.y = yaw;
    o.scale.setScalar(scale);
  });

  return (
    <group ref={outer} position={position} rotation={[0, yaw, 0]} scale={scale}>
      <group
        ref={inner}
        rotation={[-Math.PI / 2, 0, 0]}
        onClick={
          interactive && onClick
            ? (e) => {
                e.stopPropagation();
                onClick();
              }
            : undefined
        }
        onPointerOver={
          interactive
            ? (e) => {
                e.stopPropagation();
                setHovered(true);
                document.body.style.cursor = "pointer";
              }
            : undefined
        }
        onPointerOut={
          interactive
            ? () => {
                setHovered(false);
                document.body.style.cursor = "";
              }
            : undefined
        }
      >
        {/* 牌面 */}
        <mesh position={[0, 0, 0.0085]} castShadow receiveShadow>
          <planeGeometry args={[CARD_W, CARD_H]} />
          <meshStandardMaterial
            map={faceTex}
            alphaTest={0.45}
            roughness={0.52}
            metalness={0.03}
            side={THREE.FrontSide}
          />
        </mesh>
        {/* 牌背（翻到背面时朝上） */}
        <mesh position={[0, 0, -0.0085]} rotation={[0, Math.PI, 0]} castShadow receiveShadow>
          <planeGeometry args={[CARD_W, CARD_H]} />
          <meshStandardMaterial
            map={backTex}
            alphaTest={0.45}
            roughness={0.48}
            metalness={0.08}
            side={THREE.FrontSide}
          />
        </mesh>
        {/* 牌体厚度 */}
        <mesh castShadow>
          <boxGeometry args={[CARD_W * 0.93, CARD_H * 0.975, 0.014]} />
          <meshStandardMaterial color="#eadcc2" roughness={0.85} metalness={0} />
        </mesh>
      </group>
    </group>
  );
}
