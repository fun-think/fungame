import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SCENERY } from "./config";
import { Model } from "./Model";
import { createBucketProp, createConeProp } from "./procedural";

const fencePosts = Array.from({ length: 12 }, (_, index) => -14.5 + index * 2.5);

const grassClumps = Array.from({ length: 18 }, (_, index) => {
  const side = index % 2 === 0 ? 1 : -1;
  const x = -12 + ((index * 2.7) % 25);
  const z = side > 0 ? 7.35 + (index % 3) * 0.45 : -7.55 - (index % 3) * 0.4;
  const height = 0.55 + ((index * 7) % 10) / 22;
  const model = [SCENERY.grass, SCENERY.grass2, SCENERY.grass3, SCENERY.grass4][index % 4];
  return { x, z, height, model, rotation: (index * 1.37) % Math.PI };
});

function Balloon() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.position.y = 6.2 + Math.sin(state.clock.elapsedTime * 0.7) * 0.45;
      ref.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.5) * 0.08;
    }
  });
  return (
    <group ref={ref} position={[6.5, 6.2, -3]}>
      <Model url={SCENERY.balloon} height={1.6} />
    </group>
  );
}

export function Scenery() {
  const cone = useMemo(() => createConeProp(), []);
  const bucket = useMemo(() => createBucketProp(), []);
  return (
    <group>
      <Model url={SCENERY.house} height={5.6} position={[-15.7, 0, 0]} rotation={[0, Math.PI / 2, 0]} />
      <Model url={SCENERY.doormat} fit={2.1} position={[-13.65, 0.03, 0.9]} rotation={[0, Math.PI / 2, 0]} />
      <Model url={SCENERY.mailbox} height={1.5} position={[-12.85, 0, 5.9]} rotation={[0, Math.PI / 2, 0]} />
      <Model url={SCENERY.package} height={0.7} position={[-13.2, 0, -2]} rotation={[0, 0.5, 0]} />
      <Model url={SCENERY.boots} height={0.45} position={[-13.4, 0, 2.3]} rotation={[0, -0.4, 0]} />

      {fencePosts.map((x) => (
        <Model key={x} url={SCENERY.fence} height={1.35} position={[x, 0, -7.95]} />
      ))}

      <Model url={SCENERY.tree1} height={5.4} position={[-14.2, 0, -11]} rotation={[0, 0.6, 0]} />
      <Model url={SCENERY.tree2} height={6.4} position={[9, 0, -12.4]} rotation={[0, 2.1, 0]} />

      <Model url={SCENERY.rock1} height={0.9} position={[12.6, 0, 6.4]} rotation={[0, 0.9, 0]} />
      <Model url={SCENERY.rock2} height={0.8} position={[-13.9, 0, 7.8]} rotation={[0, 2.4, 0]} />
      <Model url={SCENERY.rock3} height={1.1} position={[11.6, 0, -8.9]} rotation={[0, 1.4, 0]} />

      <group position={[-12.4, 0, -5.9]} rotation={[0, 0.3, 0]}>
        <primitive object={cone} />
      </group>
      <group position={[13, 0, 5.2]} rotation={[0, -0.5, 0]}>
        <primitive object={bucket} />
      </group>

      {/* 院子里的几盆/几株植物，顺便把素材库剩下的模型用掉 */}
      <Model url={SCENERY.zzplantSmall} height={0.95} position={[-13.05, 0, 4.6]} rotation={[0, 0.7, 0]} />
      <Model url={SCENERY.cactusA} height={0.95} position={[-12.8, 0, -7.3]} rotation={[0, 1.1, 0]} />
      <Model url={SCENERY.cactusC} height={1.05} position={[13.4, 0, 7.9]} rotation={[0, -0.5, 0]} />

      {grassClumps.map((grass, index) => (
        <Model
          key={index}
          url={grass.model}
          height={grass.height}
          position={[grass.x, 0, grass.z]}
          rotation={[0, grass.rotation, 0]}
        />
      ))}

      <Balloon />
    </group>
  );
}
