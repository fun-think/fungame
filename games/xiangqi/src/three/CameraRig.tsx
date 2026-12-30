/** 相机机位与受限轨道控制：默认 41° 俯视（横屏）/ 56° 俯视（竖屏），右键拖动旋转、滚轮缩放，左键留给落子。 */
import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type ComponentRef } from "react";
import * as THREE from "three";
import { create } from "zustand";

type OrbitControlsImpl = ComponentRef<typeof OrbitControls>;

export const useView = create<{ resetToken: number; resetCamera: () => void }>((set) => ({
  resetToken: 0,
  resetCamera: () => set((s) => ({ resetToken: s.resetToken + 1 })),
}));

export interface CameraPose {
  fov: number;
  position: THREE.Vector3;
  target: THREE.Vector3;
  /** 轨道极角（弧度） */
  polar: number;
}

/** 根据视口计算默认机位：让整张棋盘（含外框）完整落在 HUD 留白之内 */
export function computeDefaultPose(width: number, height: number): CameraPose {
  const aspect = Math.max(0.35, width / Math.max(1, height));
  if (aspect >= 1.05) {
    const fov = 36;
    const tan = Math.tan((fov * Math.PI) / 360);
    const elevation = (40.5 * Math.PI) / 180;
    const dist = Math.max(6.9 / (tan * aspect), 5.62 / tan);
    const target = new THREE.Vector3(0, 0.55, 0.42);
    const dir = new THREE.Vector3(0, Math.sin(elevation), Math.cos(elevation));
    return {
      fov,
      position: target.clone().addScaledVector(dir, dist),
      target,
      polar: Math.PI / 2 - elevation,
    };
  }
  // 竖屏：接近俯视、按棋盘外框宽度铺满屏幕（棋盘为近方形，竖屏下用满可用宽度）
  const fov = 38;
  const tan = Math.tan((fov * Math.PI) / 360);
  const elevation = (60 * Math.PI) / 180;
  const dist = 6.06 / (tan * aspect);
  const target = new THREE.Vector3(0, 0.22, -0.85);
  const dir = new THREE.Vector3(0, Math.sin(elevation), Math.cos(elevation));
  return {
    fov,
    position: target.clone().addScaledVector(dir, dist),
    target,
    polar: Math.PI / 2 - elevation,
  };
}

interface ResetAnim {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  fromFov: number;
  toFov: number;
  t: number;
}

export default function CameraRig() {
  const { camera, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const resetToken = useView((s) => s.resetToken);
  const animRef = useRef<ResetAnim | null>(null);
  const lastToken = useRef(0);

  const applyPose = (pose: CameraPose) => {
    const controls = controlsRef.current;
    if (!controls) return;
    animRef.current = null;
    camera.position.copy(pose.position);
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = pose.fov;
    cam.updateProjectionMatrix();
    controls.target.copy(pose.target);
    controls.update();
  };

  // 视口变化：按当前宽高比重新取景（直接归位，避免布局切换时相机卡在旧距离）
  useEffect(() => {
    const pose = computeDefaultPose(size.width, size.height);
    applyPose(pose);
    lastToken.current = resetToken;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, camera]);

  useEffect(() => {
    if (resetToken === lastToken.current) return;
    lastToken.current = resetToken;
    const pose = computeDefaultPose(size.width, size.height);
    const controls = controlsRef.current;
    if (!controls) return;
    animRef.current = {
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toPos: pose.position.clone(),
      toTarget: pose.target.clone(),
      fromFov: (camera as THREE.PerspectiveCamera).fov,
      toFov: pose.fov,
      t: 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  // 用户开始拖动时取消复位动画，避免抢相机
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const onStart = () => {
      animRef.current = null;
    };
    controls.addEventListener("start", onStart);
    return () => controls.removeEventListener("start", onStart);
  }, []);

  useFrame((_, dt) => {
    const anim = animRef.current;
    const controls = controlsRef.current;
    if (!anim || !controls) return;
    anim.t = Math.min(1, anim.t + dt / 0.55);
    const e = anim.t < 0.5 ? 4 * anim.t ** 3 : 1 - (-2 * anim.t + 2) ** 3 / 2;
    camera.position.lerpVectors(anim.fromPos, anim.toPos, e);
    controls.target.lerpVectors(anim.fromTarget, anim.toTarget, e);
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = anim.fromFov + (anim.toFov - anim.fromFov) * e;
    cam.updateProjectionMatrix();
    controls.update();
    if (anim.t >= 1) animRef.current = null;
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.085}
      enablePan={false}
      minDistance={8}
      maxDistance={60}
      minPolarAngle={0.32}
      maxPolarAngle={1.16}
      minAzimuthAngle={-0.62}
      maxAzimuthAngle={0.62}
      rotateSpeed={0.55}
      zoomSpeed={0.7}
      screenSpacePanning={false}
      mouseButtons={{ LEFT: -1 as unknown as THREE.MOUSE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }}
      touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_ROTATE }}
    />
  );
}
