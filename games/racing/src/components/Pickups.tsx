import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { COINS, COIN_Y, RAMPS, RAMP_RISE, RAMP_RUN, RAMP_WIDTH } from "../game/pickups";

const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);

const SLOPE = Math.atan2(RAMP_RISE, RAMP_RUN);
/** 发光条贴在斜面上靠近唇口的位置 */
const STRIP_Z = RAMP_RUN / 2 - 0.55;
const STRIP_Y = (RAMP_RISE * (STRIP_Z + RAMP_RUN / 2)) / RAMP_RUN + 0.07;

/** 楔形跳板：底面贴地，斜面朝赛道前进方向（局部 +z），唇口在 +z 一端 */
const WEDGE = (() => {
  const hw = RAMP_WIDTH / 2;
  const hl = RAMP_RUN / 2;
  const top = RAMP_RISE;
  const A = [-hw, 0, -hl];
  const B = [-hw, 0, hl];
  const C = [hw, 0, hl];
  const D = [hw, 0, -hl];
  const TL = [-hw, top, hl];
  const TR = [hw, top, hl];
  const triangles = [
    // 底面（法朝 -y）
    A, D, C, A, C, B,
    // 斜面（法朝 +y / -z）
    A, TL, TR, A, TR, D,
    // 唇口端面（法朝 +z）
    B, C, TR, B, TR, TL,
    // 左右侧面
    A, B, TL, D, TR, C,
  ];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(triangles.flat(), 3));
  geometry.computeVertexNormals();
  return geometry;
})();

function Coins() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const spinRef = useRef(0);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    spinRef.current += delta * 2.6;
    const matrix = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const tilt = new THREE.Quaternion().setFromAxisAngle(AXIS_X, Math.PI / 2);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();

    for (let i = 0; i < COINS.length; i++) {
      const coin = COINS[i];
      if (coin.taken) {
        matrix.makeScale(0, 0, 0);
      } else {
        quat.setFromAxisAngle(AXIS_Y, spinRef.current + i * 0.7).multiply(tilt);
        pos.set(coin.x, COIN_Y, coin.z);
        scale.setScalar(1);
        matrix.compose(pos, quat, scale);
      }
      mesh.setMatrixAt(i, matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, COINS.length]}
      castShadow
      frustumCulled={false}
    >
      <cylinderGeometry args={[0.62, 0.62, 0.14, 14]} />
      <meshStandardMaterial
        color="#ffc93c"
        metalness={0.85}
        roughness={0.3}
        emissive="#6b4300"
        emissiveIntensity={0.55}
      />
    </instancedMesh>
  );
}

/** 楔形跳板：车开上真实斜面被抛起，命中时再额外给一段加速 */
function Ramps() {
  return (
    <group>
      {RAMPS.map((ramp, index) => (
        <group key={index} position={[ramp.x, 0, ramp.z]} rotation={[0, ramp.angle, 0]}>
          <RigidBody type="fixed" colliders="hull" friction={0}>
            <mesh geometry={WEDGE} castShadow receiveShadow>
              <meshStandardMaterial color="#f0b429" roughness={0.55} metalness={0.15} />
            </mesh>
          </RigidBody>
          <mesh position={[0, STRIP_Y, STRIP_Z]} rotation={[-SLOPE, 0, 0]}>
            <boxGeometry args={[RAMP_WIDTH + 0.1, 0.12, 1.1]} />
            <meshStandardMaterial
              color="#8ff0ff"
              emissive="#2ad2ff"
              emissiveIntensity={1.2}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export default function Pickups() {
  return (
    <group>
      <Coins />
      <Ramps />
    </group>
  );
}
