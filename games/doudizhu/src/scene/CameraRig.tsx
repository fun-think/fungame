/** 相机：按屏幕比例自适应取景（始终完整容纳牌桌与手牌），带轻微指针视差与炸弹震屏。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { useGame } from "../game/store.ts";
import {
  CAMERA_ELEV as ELEV,
  CAMERA_FOV as FOV,
  CAMERA_HALF_H as HALF_H,
  CAMERA_HALF_W as HALF_W,
  CAMERA_TARGET as TARGET,
} from "./layout.ts";

export default function CameraRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const basePos = useRef(new THREE.Vector3(0, 14.5, 9.6));
  const pointer = useRef({ x: 0, y: 0 });
  const smoothPointer = useRef({ x: 0, y: 0 });
  const shake = useRef(0);
  const fx = useGame((s) => s.fx);

  useLayoutEffect(() => {
    const aspect = Math.max(0.3, size.width / Math.max(1, size.height));
    const tanV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const d = Math.max(HALF_W / (tanV * aspect), HALF_H / tanV);
    basePos.current.set(
      TARGET[0],
      TARGET[1] + Math.sin(ELEV) * d,
      TARGET[2] + Math.cos(ELEV) * d,
    );
    camera.fov = FOV;
    camera.near = 0.1;
    camera.far = 140;
    camera.position.copy(basePos.current);
    camera.lookAt(TARGET[0], TARGET[1], TARGET[2]);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);

  useEffect(() => {
    if (fx.kind === "bomb") shake.current = 0.75;
    else if (fx.kind === "rocket") shake.current = 0.95;
  }, [fx]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    const onLeave = () => {
      pointer.current.x = 0;
      pointer.current.y = 0;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    shake.current = Math.max(0, shake.current - dt * 1.7);
    const s = shake.current * shake.current;
    smoothPointer.current.x += (pointer.current.x - smoothPointer.current.x) * (1 - Math.exp(-4 * dt));
    smoothPointer.current.y += (pointer.current.y - smoothPointer.current.y) * (1 - Math.exp(-4 * dt));
    const px = smoothPointer.current.x;
    const py = smoothPointer.current.y;

    camera.position.set(
      basePos.current.x + px * 0.32 + Math.sin(t * 73) * s * 0.26,
      basePos.current.y - py * 0.16 + Math.cos(t * 91) * s * 0.2 + Math.sin(t * 0.5) * 0.04,
      basePos.current.z,
    );
    camera.lookAt(
      TARGET[0] + px * 0.1 + Math.sin(t * 59) * s * 0.1,
      TARGET[1],
      TARGET[2],
    );
  });

  return null;
}
