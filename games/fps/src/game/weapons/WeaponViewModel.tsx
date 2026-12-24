import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import { Group, Vector3 } from "three";
import type { WeaponId } from "../types";

export interface WeaponViewState {
  weaponId: WeaponId;
  ads: boolean;
  kick: number;
  reloading: boolean;
  reloadProgress: number;
  switching: boolean;
  switchProgress: number;
}

function Block({
  position = [0, 0, 0],
  size,
  color,
  rotation = [0, 0, 0],
}: {
  position?: [number, number, number];
  size: [number, number, number];
  color: string;
  rotation?: [number, number, number];
}) {
  return (
    <mesh position={position} rotation={rotation} renderOrder={999} frustumCulled={false}>
      <boxGeometry args={size} />
      <meshBasicMaterial color={color} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Cylinder({
  position = [0, 0, 0],
  size,
  color,
  rotation = [0, 0, 0],
}: {
  position?: [number, number, number];
  size: [number, number, number];
  color: string;
  rotation?: [number, number, number];
}) {
  return (
    <mesh position={position} rotation={rotation} renderOrder={999} frustumCulled={false}>
      <cylinderGeometry args={[size[0], size[1], size[2], 10]} />
      <meshBasicMaterial color={color} depthTest={false} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function PistolModel() {
  return (
    <group>
      <Block position={[0, 0, -0.12]} size={[0.13, 0.16, 0.48]} color="#242a2f" />
      <Block position={[0, 0.1, -0.14]} size={[0.12, 0.06, 0.42]} color="#3f4951" />
      <Block position={[0, -0.16, 0.08]} size={[0.11, 0.24, 0.16]} color="#1b1e21" rotation={[0.28, 0, 0]} />
      <Cylinder position={[0, 0.015, -0.39]} size={[0.03, 0.03, 0.14]} color="#9aa6ae" rotation={[Math.PI / 2, 0, 0]} />
      <Block position={[0, 0.15, -0.24]} size={[0.025, 0.035, 0.025]} color="#e7b45a" />
      <Block position={[0, -0.01, 0.02]} size={[0.145, 0.03, 0.08]} color="#c99240" />
    </group>
  );
}

function RifleModel() {
  return (
    <group>
      <Block position={[0, 0, -0.22]} size={[0.15, 0.16, 0.85]} color="#252c31" />
      <Block position={[0, 0.105, -0.24]} size={[0.11, 0.04, 0.65]} color="#424b52" />
      <Cylinder position={[0, 0.02, -0.74]} size={[0.035, 0.035, 0.42]} color="#7e8a91" rotation={[Math.PI / 2, 0, 0]} />
      <Block position={[0, -0.17, -0.04]} size={[0.1, 0.26, 0.19]} color="#1b1e21" rotation={[-0.18, 0, 0]} />
      <Block position={[0, -0.06, 0.35]} size={[0.13, 0.16, 0.3]} color="#30363b" />
      <Block position={[0, 0.15, -0.03]} size={[0.045, 0.055, 0.11]} color="#71838c" />
      <Block position={[0, 0.18, -0.3]} size={[0.035, 0.06, 0.035]} color="#e2ad55" />
      <Block position={[0, 0.01, 0.22]} size={[0.16, 0.04, 0.12]} color="#5d4a2f" />
    </group>
  );
}

function ShotgunModel() {
  return (
    <group>
      <Block position={[0, 0, -0.26]} size={[0.19, 0.18, 0.66]} color="#302922" />
      <Cylinder position={[-0.055, 0.06, -0.7]} size={[0.045, 0.045, 0.7]} color="#8b7b65" rotation={[Math.PI / 2, 0, 0]} />
      <Cylinder position={[0.055, 0.06, -0.7]} size={[0.045, 0.045, 0.7]} color="#8b7b65" rotation={[Math.PI / 2, 0, 0]} />
      <Block position={[0, -0.03, -0.44]} size={[0.16, 0.13, 0.28]} color="#5f4a30" />
      <Block position={[0, -0.17, 0.06]} size={[0.12, 0.25, 0.2]} color="#1b1c1c" rotation={[-0.24, 0, 0]} />
      <Block position={[0, -0.07, 0.34]} size={[0.14, 0.18, 0.34]} color="#4b3926" />
      <Block position={[0, 0.14, -0.06]} size={[0.03, 0.035, 0.03]} color="#d89c4e" />
      <Block position={[0, 0.15, -0.5]} size={[0.035, 0.04, 0.035]} color="#d89c4e" />
    </group>
  );
}

export function WeaponViewModel({ stateRef }: { stateRef: { current: WeaponViewState } }) {
  const { camera } = useThree();
  const rootRef = useRef<Group>(null);
  const rigRef = useRef<Group>(null);
  const pistolRef = useRef<Group>(null);
  const rifleRef = useRef<Group>(null);
  const shotgunRef = useRef<Group>(null);
  const hip = useRef(new Vector3(0.22, -0.23, -0.72));
  const ads = useRef(new Vector3(0.0, -0.14, -0.66));
  const target = useRef(new Vector3());

  useFrame((_, dt) => {
    const root = rootRef.current;
    const rig = rigRef.current;
    if (!root || !rig) return;
    const state = stateRef.current;
    root.position.copy(camera.position);
    root.quaternion.copy(camera.quaternion);
    target.current.copy(state.ads ? ads.current : hip.current);
    const lerp = 1 - Math.exp(-15 * dt);
    rig.position.lerp(target.current, lerp);
    const reloadWave = state.reloading ? Math.sin(Math.min(1, state.reloadProgress) * Math.PI) : 0;
    const switchWave = state.switching ? Math.sin(Math.min(1, state.switchProgress) * Math.PI) : 0;
    const kick = state.kick;
    rig.rotation.x = kick * 0.11 - reloadWave * 0.55 - switchWave * 0.8;
    rig.rotation.y = -0.035 + reloadWave * 0.22 + switchWave * 0.1;
    rig.rotation.z = reloadWave * 0.32;
    rig.position.z += kick * 0.035;
    rig.position.y -= reloadWave * 0.16 + switchWave * 0.32;
    if (pistolRef.current) pistolRef.current.visible = state.weaponId === "pistol";
    if (rifleRef.current) rifleRef.current.visible = state.weaponId === "rifle";
    if (shotgunRef.current) shotgunRef.current.visible = state.weaponId === "shotgun";
  });

  return (
    <group ref={rootRef}>
      <group ref={rigRef} position={[0.22, -0.23, -0.72]} scale={0.36}>
        <group ref={pistolRef} position={[0, 0, 0]}>
          <PistolModel />
        </group>
        <group ref={rifleRef} position={[0, -0.01, 0]}>
          <RifleModel />
        </group>
        <group ref={shotgunRef} position={[0, -0.015, 0.03]}>
          <ShotgunModel />
        </group>
      </group>
    </group>
  );
}
