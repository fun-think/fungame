import { asset } from "../asset";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BallCollider, RigidBody, type ContactForcePayload } from "@react-three/rapier";
import { Color, type Mesh, type MeshStandardMaterial } from "three";
import { PIG_HP, STAGE_Z } from "../game/constants";
import type { PigDef } from "../game/levels";
import { impactDamage } from "../game/impact";
import { useGame } from "../game/store";
import { useModel } from "./GltfModel";

const BASE_COLOR = new Color("#8ed14b");
const HURT_COLOR = new Color("#c0392b");

export function Pig({ def }: { def: PigDef }) {
  const hp = useRef(PIG_HP);
  const dead = useRef(false);
  const [gone, setGone] = useState(false);
  const [damage, setDamage] = useState(0);
  const killPig = useGame((state) => state.killPig);

  const handleForce = useCallback(
    (payload: ContactForcePayload) => {
      if (dead.current) return;
      const amount = impactDamage(payload);
      if (amount <= 0) return;
      hp.current -= amount;
      setDamage(1 - Math.max(0, hp.current) / PIG_HP);
      if (hp.current <= 0) {
        dead.current = true;
        setGone(true);
        killPig();
      }
    },
    [killPig]
  );

  const color = useMemo(
    () => BASE_COLOR.clone().lerp(HURT_COLOR, Math.min(1, damage) * 0.8),
    [damage]
  );
  const model = useModel(asset("/models/pig.glb"), true);

  useEffect(() => {
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of materials) {
        if (material.name.includes("Pig_Skin") || material.name.includes("Pig_Ear")) {
          (material as MeshStandardMaterial).color.copy(color);
        }
      }
    });
  }, [color, model]);

  if (gone) return null;

  return (
    <RigidBody
      colliders={false}
      position={[def.x, def.y, STAGE_Z]}
      enabledRotations={[false, false, true]}
      enabledTranslations={[true, true, false]}
      friction={0.9}
      restitution={0.12}
    >
      <BallCollider
        args={[def.r]}
        density={0.6}
        friction={0.9}
        restitution={0.12}
        onContactForce={handleForce}
      />
      <group scale={def.r}>
        <primitive object={model} />
      </group>
    </RigidBody>
  );
}
