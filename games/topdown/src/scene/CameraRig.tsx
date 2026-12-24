import { useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";

const HEIGHT = 18.6;
const DISTANCE = 13.4;
const LOOK_HEIGHT = 1.2;

export function CameraRig() {
  const { camera } = useThree();
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    const p = world.player;
    const shake = Math.min(world.shake, 1.6);
    const sx = (Math.random() - 0.5) * shake;
    const sz = (Math.random() - 0.5) * shake;
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 4.5);

    const targetX = p.x;
    const targetZ = p.z;
    camera.position.x += (targetX + sx - camera.position.x) * k;
    camera.position.z += (targetZ + DISTANCE + sz - camera.position.z) * k;
    camera.position.y += (HEIGHT - camera.position.y) * k;

    look.set(targetX, LOOK_HEIGHT, targetZ);
    camera.lookAt(look);
  });

  return null;
}
