import { asset } from "../asset";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Environment } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { live } from "../game/live";
import { createTerrainGeometry, terrainHeight } from "../game/terrain";
import { makeTrees } from "../game/track";

/** 正午太阳方向，取自 HDRI 中最亮像素的实际方位，保证阴影与天空中的太阳一致 */
const SUN_DIRECTION = new THREE.Vector3(0.554, 0.74, 0.381).normalize();

function SunLight() {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (lightRef.current) {
      lightRef.current.target = target;
    }
  }, [target]);

  useFrame(() => {
    target.position.copy(live.playerPos);
    const light = lightRef.current;
    if (light) {
      light.position.copy(live.playerPos).addScaledVector(SUN_DIRECTION, 170);
    }
  });

  return (
    <>
      <directionalLight
        ref={lightRef}
        castShadow
        intensity={2.6}
        color="#fff6e6"
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-56}
        shadow-camera-right={56}
        shadow-camera-top={56}
        shadow-camera-bottom={-56}
        shadow-camera-near={1}
        shadow-camera-far={360}
        shadow-bias={-0.0008}
      />
      <primitive object={target} />
    </>
  );
}

function Trees() {
  const trees = useMemo(() => {
    const placed: Array<{ x: number; z: number; y: number; scale: number; hue: number; broad: boolean; rot: number }> = [];

    for (const tree of makeTrees(300)) {
      const y = terrainHeight(tree.x, tree.z);
      if (y > 58 || y < -1.5) continue;

      const dx = terrainHeight(tree.x + 6, tree.z) - terrainHeight(tree.x - 6, tree.z);
      const dz = terrainHeight(tree.x, tree.z + 6) - terrainHeight(tree.x, tree.z - 6);
      if (Math.hypot(dx, dz) > 8) continue;

      placed.push({ ...tree, y: y - 0.3 });
    }

    return placed;
  }, []);

  const pines = useMemo(() => trees.filter((tree) => !tree.broad), [trees]);
  const broadleafs = useMemo(() => trees.filter((tree) => tree.broad), [trees]);

  const trunkRef = useRef<THREE.InstancedMesh>(null);
  const pineRef = useRef<THREE.InstancedMesh>(null);
  const broadRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const trunk = trunkRef.current;
    const pine = pineRef.current;
    const broad = broadRef.current;
    if (!trunk || !pine || !broad) return;

    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const offset = new THREE.Vector3();
    const scale = new THREE.Vector3();
    const color = new THREE.Color();

    trees.forEach((tree, index) => {
      const trunkStretch = tree.broad ? 0.72 : 1;
      quat.setFromAxisAngle(up, tree.rot);
      pos.set(tree.x, tree.y + 1.6 * tree.scale * trunkStretch, tree.z);
      scale.set(tree.scale, tree.scale * trunkStretch, tree.scale);
      matrix.compose(pos, quat, scale);
      trunk.setMatrixAt(index, matrix);
      color.setHSL(0.07, 0.32, 0.15 + (tree.hue % 0.05));
      trunk.setColorAt(index, color);
    });

    const pineRadius = [1, 0.82, 0.58];
    const pineHeight = [1, 0.95, 0.86];
    const pineCenter = [3.2, 5.2, 6.9];

    pines.forEach((tree, index) => {
      quat.setFromAxisAngle(up, tree.rot);
      for (let layer = 0; layer < 3; layer++) {
        const radius = pineRadius[layer] * tree.scale;
        pos.set(tree.x, tree.y + pineCenter[layer] * tree.scale, tree.z);
        scale.set(radius, pineHeight[layer] * tree.scale, radius);
        matrix.compose(pos, quat, scale);
        pine.setMatrixAt(index * 3 + layer, matrix);
        color.setHSL(tree.hue, 0.42, 0.18 + layer * 0.03 + (tree.rot % 0.06));
        pine.setColorAt(index * 3 + layer, color);
      }
    });

    broadleafs.forEach((tree, index) => {
      quat.setFromAxisAngle(up, tree.rot);

      pos.set(tree.x, tree.y + 3.9 * tree.scale, tree.z);
      scale.set(1.25 * tree.scale, 0.98 * tree.scale, 1.15 * tree.scale);
      matrix.compose(pos, quat, scale);
      broad.setMatrixAt(index * 2, matrix);
      color.setHSL(tree.hue + 0.03, 0.46, 0.3 + (tree.rot % 0.07));
      broad.setColorAt(index * 2, color);

      offset.set(1.8, 2.7, -1).applyQuaternion(quat).multiplyScalar(tree.scale).add(pos);
      scale.setScalar(0.78 * tree.scale);
      matrix.compose(offset, quat, scale);
      broad.setMatrixAt(index * 2 + 1, matrix);
      color.setHSL(tree.hue + 0.02, 0.44, 0.25 + (tree.rot % 0.05));
      broad.setColorAt(index * 2 + 1, color);
    });

    trunk.instanceMatrix.needsUpdate = true;
    pine.instanceMatrix.needsUpdate = true;
    broad.instanceMatrix.needsUpdate = true;
    if (trunk.instanceColor) trunk.instanceColor.needsUpdate = true;
    if (pine.instanceColor) pine.instanceColor.needsUpdate = true;
    if (broad.instanceColor) broad.instanceColor.needsUpdate = true;
  }, [trees, pines, broadleafs]);

  return (
    <>
      <instancedMesh
        ref={trunkRef}
        args={[undefined, undefined, trees.length]}
        castShadow
        frustumCulled={false}
      >
        <cylinderGeometry args={[0.24, 0.44, 3.2, 6]} />
        <meshStandardMaterial color="#ffffff" roughness={0.95} flatShading />
      </instancedMesh>

      <instancedMesh
        ref={pineRef}
        args={[undefined, undefined, pines.length * 3]}
        castShadow
        frustumCulled={false}
      >
        <coneGeometry args={[2.4, 4.4, 8]} />
        <meshStandardMaterial color="#ffffff" roughness={0.92} flatShading />
      </instancedMesh>

      <instancedMesh
        ref={broadRef}
        args={[undefined, undefined, broadleafs.length * 2]}
        castShadow
        frustumCulled={false}
      >
        <icosahedronGeometry args={[3, 0]} />
        <meshStandardMaterial color="#ffffff" roughness={0.92} flatShading />
      </instancedMesh>
    </>
  );
}

export default function Scenery() {
  const terrainGeometry = useMemo(() => createTerrainGeometry(), []);

  return (
    <>
      <Environment
        files={asset("/hdri/noon.hdr")}
        background
        backgroundIntensity={0.85}
        environmentIntensity={0.6}
      />
      <fog attach="fog" args={["#b0b9ce", 420, 2200]} />
      <ambientLight intensity={0.12} />
      <hemisphereLight args={["#cfe0f2", "#4a6b3e", 0.25]} />
      <SunLight />

      <mesh geometry={terrainGeometry} receiveShadow>
        <meshStandardMaterial vertexColors flatShading roughness={1} metalness={0} />
      </mesh>

      <Trees />
    </>
  );
}
