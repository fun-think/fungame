import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { EnemyKind } from "../game/config";
import { world } from "../game/instance";
import type { ActorAsset } from "./actors";
import { ActorPool } from "./actors";
import { shadowTexture } from "./textures";
import { snap8 } from "./animated";

const CAPACITY = 320;

export function EnemyField({
  kind,
  actor,
  tint,
  height,
}: {
  kind: EnemyKind;
  actor: ActorAsset;
  tint?: string;
  height: number;
}) {
  const pool = useMemo(() => new ActorPool(actor, tint), [actor, tint]);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const shadows = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTexture(),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      color: "#000000",
    });
    const mesh = new THREE.InstancedMesh(geo, mat, CAPACITY);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  }, []);

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    const px = world.player.x;
    const pz = world.player.z;
    const enemies = world.enemies;
    pool.beginFrame();
    let n = 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || e.kind !== kind) continue;
      pool.markSeen(e.id);

      let unit = pool.get(e.id);
      if (!unit) unit = pool.acquire(e.id);

      const spawnDur = e.boss ? 0.9 : 0.32;
      const pop = e.spawnT > 0 ? Math.max(0.05, 1 - e.spawnT / spawnDur) : 1;
      const scaleBase = (height / actor.def.targetHeight) * (e.elite ? 1.15 : 1);

      const bob =
        actor.hover > 0
          ? actor.hover + Math.sin(t * 3.4 + e.wobble) * 0.16
          : Math.abs(Math.sin(t * 6 + e.wobble)) * 0.03;

      unit.root.position.set(e.x, bob, e.z);
      const face = Math.atan2(px - e.x, pz - e.z);
      unit.root.rotation.y = snap8(face) - actor.def.forward;
      unit.root.scale.setScalar(actor.scale * pop * scaleBase);

      const moving = e.spawnT <= 0;
      unit.play(moving ? actor.run : actor.idle, 0.2);

      // only animate what can actually be seen: off-screen mixers are frozen
      const dx = e.x - px;
      const dz = e.z - pz;
      if (dx * dx + dz * dz < 30 * 30) unit.update(Math.min(dt, 0.05));

      if (n < CAPACITY) {
        dummy.position.set(e.x, 0.035, e.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        const ss = e.radius * 3.1;
        dummy.scale.set(ss, ss, ss);
        dummy.updateMatrix();
        shadows.setMatrixAt(n, dummy.matrix);
        n++;
      }
    }

    pool.prune();
    shadows.count = n;
    shadows.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <primitive object={pool.container} />
      <primitive object={shadows} />
    </group>
  );
}
