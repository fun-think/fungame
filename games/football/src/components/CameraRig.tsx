import { useFrame, useThree } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { CAMERA } from "../game/config";
import { useGame } from "../game/GameContext";
import { clamp, damp } from "../game/math";

export function CameraRig() {
  const { world } = useGame();
  const { camera, size } = useThree();
  const look = useRef(new THREE.Vector3(0, 0, 0));
  const current = useRef(new THREE.Vector3(6, 11.5, 20));
  const desired = useRef(new THREE.Vector3());
  const target = useRef(new THREE.Vector3());

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const phase = world.phase;
    const menuLike = phase === "menu" || phase === "ended";

    if (menuLike) {
      const t = state.clock.elapsedTime * 0.085;
      desired.current.set(Math.sin(t) * 8.5, 12.2, 20.5 + Math.cos(t) * 1.2);
      target.current.set(0, 0.4, 0);
    } else {
      const ball = world.ball.pos;
      const focusX = clamp(ball.x * CAMERA.followX, -1, 1);
      const focusZ = clamp(ball.z * CAMERA.followZ, -1.2, 1.2);
      const aspect = size.width / Math.max(1, size.height);
      const extra = aspect < 0.9 ? 24 : aspect < 1.35 ? 8 : 0;
      const shake = world.shake;
      desired.current.set(
        focusX + (Math.random() - 0.5) * shake * 0.8,
        CAMERA.height + extra,
        CAMERA.back + focusZ + (Math.random() - 0.5) * shake * 0.5,
      );
      target.current.set(focusX * 1.02, 0.1, focusZ * 1.1 - 2.6);
    }

    const lambda = menuLike ? 2.5 : phase === "celebrating" ? 3.2 : 4.2;
    current.current.x = damp(current.current.x, desired.current.x, lambda, dt);
    current.current.y = damp(current.current.y, desired.current.y, lambda, dt);
    current.current.z = damp(current.current.z, desired.current.z, lambda, dt);
    look.current.x = damp(look.current.x, target.current.x, lambda, dt);
    look.current.y = damp(look.current.y, target.current.y, lambda, dt);
    look.current.z = damp(look.current.z, target.current.z, lambda, dt);

    camera.position.copy(current.current);
    camera.lookAt(look.current);
    const fov = menuLike ? 38 : CAMERA.fov;
    if (Math.abs((camera as THREE.PerspectiveCamera).fov - fov) > 0.02) {
      (camera as THREE.PerspectiveCamera).fov = damp(
        (camera as THREE.PerspectiveCamera).fov,
        fov,
        3,
        dt,
      );
      (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    }
  });

  return null;
}
