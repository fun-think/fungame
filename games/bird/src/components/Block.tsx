import { asset } from "../asset";
import { useCallback, useEffect, useRef, useState } from "react";
import { CuboidCollider, RigidBody, type ContactForcePayload } from "@react-three/rapier";
import type { Mesh, MeshStandardMaterial } from "three";
import type { BlockDef, BlockKind } from "../game/levels";
import { STAGE_Z } from "../game/constants";
import { impactDamage } from "../game/impact";
import { useGame } from "../game/store";
import { useModel } from "./GltfModel";

const MATERIALS: Record<BlockKind, { hp: number; density: number; glass?: boolean }> = {
  wood: { hp: 60, density: 0.5 },
  stone: { hp: 80, density: 1.1 },
  glass: { hp: 30, density: 0.35, glass: true },
};

const MODELS: Record<BlockKind, string> = {
  wood: asset("/models/block_wood.glb"),
  stone: asset("/models/block_stone.glb"),
  glass: asset("/models/block_glass.glb"),
};

export function Block({ def }: { def: BlockDef }) {
  const meta = MATERIALS[def.kind];
  const hp = useRef(meta.hp);
  const dead = useRef(false);
  const [hidden, setHidden] = useState(false);
  const breakBlock = useGame((state) => state.breakBlock);
  const model = useModel(MODELS[def.kind], Boolean(meta.glass));

  useEffect(() => {
    if (!meta.glass) return;
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        const standard = material as MeshStandardMaterial;
        standard.transparent = true;
        standard.opacity = 0.72;
        standard.roughness = 0.15;
      }
    });
  }, [meta.glass, model]);

  const handleForce = useCallback(
    (payload: ContactForcePayload) => {
      if (dead.current) return;
      const damage = impactDamage(payload);
      if (damage <= 0) return;
      hp.current -= damage;
      if (hp.current <= 0) {
        dead.current = true;
        setHidden(true);
        breakBlock();
      }
    },
    [breakBlock]
  );

  if (hidden) return null;

  return (
    <RigidBody
      colliders={false}
      position={[def.x, def.y, STAGE_Z]}
      rotation={[0, 0, def.angle ?? 0]}
      enabledRotations={[false, false, true]}
      enabledTranslations={[true, true, false]}
      friction={0.85}
      restitution={0.05}
    >
      <CuboidCollider
        args={[def.w / 2, def.h / 2, 0.5]}
        density={meta.density}
        friction={0.85}
        restitution={0.05}
        onContactForce={handleForce}
      />
      <primitive object={model} scale={[def.w, def.h, 1]} />
    </RigidBody>
  );
}
