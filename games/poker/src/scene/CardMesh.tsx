import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Card as CardModel } from "../game/cards";
import type { Placement } from "./layout";

/** 悬停时手牌抬起的距离 */
const HOVER_LIFT = 0.022;

export interface CardGeometry {
  body: THREE.BufferGeometry;
  face: THREE.BufferGeometry;
  back: THREE.BufferGeometry;
  thickness: number;
}

const BODY_MATERIAL = new THREE.MeshStandardMaterial({
  color: 0xf1efe8,
  roughness: 0.55,
  metalness: 0,
});

interface CardMeshProps {
  card: CardModel;
  placement: Placement;
  geometry: CardGeometry;
  faceTexture: THREE.Texture;
  backTexture: THREE.Texture;
  onSelect?: (card: CardModel) => void;
}

/** 一张牌：Blender 牌体 + 圆角牌面贴图 + 牌背贴图，位置用 useFrame 平滑跟随状态。 */
export function CardMesh({ card, placement, geometry, faceTexture, backTexture, onSelect }: CardMeshProps) {
  const group = useRef<THREE.Group>(null);
  const ready = useRef(false);
  const hovered = useRef(false);
  const down = useRef({ x: 0, y: 0 });

  // 牌变成不可交互（被打出/回合结束）时清掉悬停状态
  useEffect(() => {
    if (!placement.interactive && hovered.current) {
      hovered.current = false;
      document.body.style.cursor = "";
    }
  }, [placement.interactive]);

  useEffect(() => () => {
    if (hovered.current) document.body.style.cursor = "";
  }, []);

  const faceMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: faceTexture,
        roughness: 0.62,
        metalness: 0,
        emissive: 0xffffff,
        emissiveMap: faceTexture,
        emissiveIntensity: 0.22,
      }),
    [faceTexture],
  );
  const backMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: backTexture,
        roughness: 0.5,
        metalness: 0.05,
        emissive: 0x223355,
        emissiveIntensity: 0.12,
      }),
    [backTexture],
  );

  useFrame((_, delta) => {
    const node = group.current;
    if (!node) return;
    if (node.rotation.order !== "YXZ") node.rotation.order = "YXZ";
    const k = 1 - Math.exp(-9 * Math.min(delta, 0.05));
    const lift = hovered.current && placement.interactive ? HOVER_LIFT : 0;
    if (!ready.current) {
      node.position.set(placement.x, placement.y + lift, placement.z);
      node.rotation.set(placement.tiltX, placement.rotY, 0);
      node.scale.setScalar(placement.scale);
      ready.current = true;
      return;
    }
    node.position.x += (placement.x - node.position.x) * k;
    node.position.y += (placement.y + lift - node.position.y) * k;
    node.position.z += (placement.z - node.position.z) * k;
    node.rotation.x += (placement.tiltX - node.rotation.x) * k;
    node.rotation.y += (placement.rotY - node.rotation.y) * k;
    const scale = node.scale.x + (placement.scale - node.scale.x) * k;
    node.scale.setScalar(scale);
  });

  return (
    <group
      ref={group}
      visible={placement.visible}
      onPointerOver={(event) => {
        if (!placement.interactive) return;
        event.stopPropagation();
        hovered.current = true;
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        if (!hovered.current) return;
        hovered.current = false;
        document.body.style.cursor = "";
      }}
      onPointerDown={(event) => {
        down.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerUp={(event) => {
        if (!placement.interactive || !onSelect) return;
        const moved = Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y);
        if (moved > 6) return;
        event.stopPropagation();
        onSelect(card);
      }}
    >
      <mesh geometry={geometry.body} material={BODY_MATERIAL} castShadow receiveShadow />
      <mesh
        geometry={geometry.face}
        material={faceMaterial}
        position={[0, geometry.thickness / 2 + 0.00055, 0]}
        visible={placement.faceUp}
      />
      <mesh
        geometry={geometry.back}
        material={backMaterial}
        position={[0, geometry.thickness / 2 + 0.00025, 0]}
        visible={!placement.faceUp}
      />
    </group>
  );
}
