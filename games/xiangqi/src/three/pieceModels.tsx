/** ComfyUI Trellis2 棋子模型装载与材质 */
import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { asset } from "../asset.ts";
import type { Side } from "../game/types.ts";
import manifest from "./pieceManifest.json";
import { getDecalTexture } from "./textures.ts";
import { useCheapMaterial } from "./QualityContext.tsx";

export type PieceKind =
  | "general"
  | "advisor"
  | "elephant"
  | "horse"
  | "chariot"
  | "cannon"
  | "soldier";

export const PIECE_KINDS: PieceKind[] = [
  "general",
  "advisor",
  "elephant",
  "horse",
  "chariot",
  "cannon",
  "soldier",
];

export const KIND_BY_TYPE: Record<number, PieceKind> = {
  1: "general",
  2: "advisor",
  3: "elephant",
  4: "horse",
  5: "chariot",
  6: "cannon",
  7: "soldier",
};

export interface PieceMeta {
  file: string;
  diameter: number;
  height: number;
  radius: number;
  decalRadius: number;
  topY: number;
  tris: number;
  source: string;
}

export const PIECE_META = manifest as Record<PieceKind, PieceMeta>;

export function pieceUrl(kind: PieceKind): string {
  return asset(`models/pieces/${kind}.glb`);
}

/** 预加载全部 7 个棋子 GLB（App 模块加载时调用，供加载帷幕进度条统计） */
export function preloadPieceModels(): void {
  for (const kind of PIECE_KINDS) useGLTF.preload(pieceUrl(kind));
}

/* ---------------- 材质与模板缓存 ---------------- */

const matCache = new Map<string, PieceMaterial>();
const templateCache = new Map<string, THREE.Object3D>();

/** 红方：暖黄杨色；黑方：深紫檀色（与源烘焙木纹贴图相乘） */
const TINT_RED = new THREE.Color(1.52, 1.35, 1.12);
const TINT_BLACK = new THREE.Color(0.38, 0.31, 0.27);

type PieceMaterial = THREE.MeshPhysicalMaterial | THREE.MeshLambertMaterial;

const CHEAP_TINT_RED = new THREE.Color(1.22, 1.08, 0.9);
const CHEAP_TINT_BLACK = new THREE.Color(0.56, 0.45, 0.38);

function getPieceMaterial(
  kind: PieceKind,
  side: Side,
  source: THREE.Material,
  cheap: boolean,
): PieceMaterial {
  const key = `${kind}:${side > 0 ? "r" : "b"}:${cheap ? "c" : "h"}`;
  const cached = matCache.get(key) as PieceMaterial | undefined;
  if (cached) return cached;
  const src = source as THREE.MeshStandardMaterial;
  const map = src.map ?? null;
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
  }
  const mat: PieceMaterial = cheap
    ? new THREE.MeshLambertMaterial({
        map,
        color: side > 0 ? CHEAP_TINT_RED.clone() : CHEAP_TINT_BLACK.clone(),
      })
    : new THREE.MeshPhysicalMaterial({
        map,
        color: side > 0 ? TINT_RED.clone() : TINT_BLACK.clone(),
        roughness: 0.42,
        metalness: 0.0,
        clearcoat: 0.36,
        clearcoatRoughness: 0.34,
        envMapIntensity: side > 0 ? 0.55 : 0.8,
        side: THREE.FrontSide,
      });
  mat.name = `xiangqi_${key}`;
  matCache.set(key, mat);
  return mat;
}

function getTemplate(scene: THREE.Object3D, kind: PieceKind, side: Side, cheap: boolean): THREE.Object3D {
  const key = `${kind}:${side > 0 ? "r" : "b"}:${cheap ? "c" : "h"}`;
  const cached = templateCache.get(key);
  if (cached) return cached;
  const tpl = scene.clone(true);
  let sourceMat: THREE.Material | null = null;
  tpl.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !sourceMat) sourceMat = mesh.material as THREE.Material;
  });
  const mat = getPieceMaterial(kind, side, sourceMat ?? new THREE.MeshStandardMaterial(), cheap);
  tpl.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.material = mat;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    }
  });
  templateCache.set(key, tpl);
  return tpl;
}

/** 单枚棋子模型（GLB + 刻字圆章），供棋盘上的棋子和吃子残影复用 */
export function PieceModel({ piece }: { piece: number }) {
  const cheap = useCheapMaterial();
  const kind = KIND_BY_TYPE[Math.abs(piece)];
  const side: Side = piece > 0 ? 1 : -1;
  const { scene } = useGLTF(pieceUrl(kind));
  const meta = PIECE_META[kind];

  const instance = useMemo(() => {
    const obj = getTemplate(scene, kind, side, cheap).clone(true);
    obj.name = `piece-${kind}-${side > 0 ? "r" : "b"}`;
    return obj;
  }, [scene, kind, side, cheap]);

  const decal = useMemo(() => getDecalTexture(piece), [piece]);

  return (
    <group>
      <primitive object={instance} />
      <mesh rotation-x={-Math.PI / 2} position={[0, meta.topY + 0.012, 0]} renderOrder={2}>
        <circleGeometry args={[meta.decalRadius, 48]} />
        <meshBasicMaterial
          map={decal}
          transparent
          depthWrite={false}
          toneMapped={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
        />
      </mesh>
    </group>
  );
}
