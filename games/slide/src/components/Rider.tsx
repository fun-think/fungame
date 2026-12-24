import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Group, Matrix4, Mesh, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { frameAt, type SampleOut } from "../game/track";
import { controls } from "../game/input";
import { useUI } from "../game/store";
import type { GameRuntime } from "../game/runtime";
import { clamp, damp } from "../game/util";
import { BubbleShell, GlassBall } from "./Ball";

const WORLD_UP = new Vector3(0, 1, 0);
const scratch: SampleOut = {
  p: new Vector3(),
  t: new Vector3(),
  r: new Vector3(),
  u: new Vector3(),
};

const tmpQuat = new Quaternion();
const tmpMat = new Matrix4();
const tmpForward = new Vector3();
const tmpUp = new Vector3();
const tmpRight = new Vector3();
const tmpEye = new Vector3();
const tmpLook = new Vector3();
const tmpVec = new Vector3();
const Z_AXIS = new Vector3(0, 0, 1);

interface CameraState {
  ready: boolean;
  phase: string;
}

export function Rider({ runtime }: { runtime: GameRuntime }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __cam?: unknown }).__cam = camera;
  }, [camera]);
  const cameraMode = useUI((s) => s.camera);
  const bodyRef = useRef<Group>(null);
  const shellRef = useRef<Mesh>(null);
  const state = useRef<CameraState>({
    ready: false,
    phase: "menu",
  });

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 1 / 30);
    const p = runtime.player;
    const ui = useUI.getState();
    const time = performance.now() * 0.001;

    // ---- ball pose --------------------------------------------------------
    let forward: Vector3;
    let up: Vector3;
    if (p.mode === "rack") {
      const rack = runtime.course.racks[Math.min(p.rack, runtime.course.racks.length - 1)];
      frameAt(rack, p.s, scratch);
      forward = tmpForward.copy(scratch.t);
      up = tmpUp.copy(scratch.u);
    } else {
      forward = tmpForward.copy(p.vel);
      if (forward.lengthSq() < 1e-4) forward.set(0, -1, 0);
      forward.normalize();
      if (p.mode === "air") {
        const target = runtime.course.racks[p.rack + 1];
        if (target) {
          tmpLook.copy(target.entry).sub(p.pos);
          if (tmpLook.lengthSq() > 1) {
            tmpLook.normalize();
            forward.multiplyScalar(0.55).addScaledVector(tmpLook, 0.45).normalize();
          }
        }
      }
      tmpRight.crossVectors(WORLD_UP, forward);
      if (tmpRight.lengthSq() < 1e-4) tmpRight.set(1, 0, 0);
      tmpRight.normalize();
      up = tmpUp.crossVectors(forward, tmpRight).normalize();
    }

    const menu = ui.phase === "menu";
    const phaseChanged = state.current.phase !== ui.phase;
    state.current.phase = ui.phase;

    if (menu) {
      const gate = runtime.course.racks[0].entry;
      const dirH = tmpVec.copy(runtime.course.racks[0].entryDir).setY(0).normalize();
      const rightH = tmpRight.crossVectors(WORLD_UP, dirH).normalize();
      const angle = Math.sin(time * 0.13) * 0.04;
      const aspectScale = Math.min(1.9, Math.max(1, 1.35 / Math.max(0.42, camera.aspect)));
      tmpLook
        .copy(gate)
        .addScaledVector(dirH, 52 * aspectScale)
        .add(new Vector3(0, -27 * aspectScale, 0));
      tmpEye
        .copy(gate)
        .addScaledVector(dirH, -30 * aspectScale)
        .addScaledVector(rightH, 9 * aspectScale)
        .sub(gate)
        .applyAxisAngle(WORLD_UP, angle)
        .add(gate);
      tmpEye.y += 14 * aspectScale;
      tmpMat.lookAt(tmpEye, tmpLook, WORLD_UP);
      tmpQuat.setFromRotationMatrix(tmpMat);
      if (!state.current.ready || phaseChanged) {
        camera.position.copy(tmpEye);
        camera.quaternion.copy(tmpQuat);
        camera.fov = 54;
        camera.updateProjectionMatrix();
        state.current.ready = true;
      } else {
        camera.position.lerp(tmpEye, 1 - Math.exp(-3 * delta));
        camera.quaternion.slerp(tmpQuat, 1 - Math.exp(-3 * delta));
        camera.fov = damp(camera.fov, 54, 3, delta);
        camera.updateProjectionMatrix();
      }
      if (bodyRef.current) bodyRef.current.visible = false;
      if (shellRef.current) shellRef.current.visible = false;
      return;
    }

    if (bodyRef.current) {
      if (cameraMode === "third" || ui.phase === "dead" || ui.phase === "finished") {
        bodyRef.current.visible = true;
        bodyRef.current.position.copy(p.pos);
        tmpRight.crossVectors(up, forward).normalize();
        tmpMat.makeBasis(tmpRight, up, forward);
        tmpQuat.setFromRotationMatrix(tmpMat);
        bodyRef.current.quaternion.copy(tmpQuat);
      } else {
        bodyRef.current.visible = false;
      }
    }

    // ---- camera -----------------------------------------------------------
    const speed = p.speed;
    if (cameraMode === "first") {
      const bank = clamp(p.bank * 0.75 + controls.steer * 0.1, -0.42, 0.42);
      tmpEye.copy(p.pos).addScaledVector(up, 0.3).addScaledVector(forward, 0.12);
      tmpLook.copy(tmpEye).addScaledVector(forward, 20);
      // look-around inside the ball
      if (controls.lookX !== 0 || controls.lookY !== 0) {
        tmpQuat.setFromAxisAngle(up, -controls.lookX);
        tmpForward.applyQuaternion(tmpQuat);
        tmpQuat.setFromAxisAngle(tmpRight.crossVectors(tmpForward, up).normalize(), -controls.lookY);
        tmpForward.applyQuaternion(tmpQuat);
        tmpLook.copy(tmpEye).addScaledVector(tmpForward, 20);
      }
      tmpMat.lookAt(tmpEye, tmpLook, up);
      tmpQuat.setFromRotationMatrix(tmpMat);
      tmpQuat.multiply(new Quaternion().setFromAxisAngle(Z_AXIS, bank));
      const shake = clamp(speed * 0.0012, 0, 0.07);
      tmpEye.x += Math.sin(time * 37) * shake;
      tmpEye.y += Math.cos(time * 41) * shake;
      tmpEye.z += Math.sin(time * 29) * shake;
      const fov = 78 + clamp((speed - 12) * 0.55, 0, 24);
      const posLambda = state.current.ready && !phaseChanged ? 16 : 1000;
      camera.position.lerp(tmpEye, 1 - Math.exp(-posLambda * delta));
      camera.quaternion.slerp(tmpQuat, 1 - Math.exp(-16 * delta));
      camera.fov = damp(camera.fov, fov, 4, delta);
      camera.updateProjectionMatrix();
    } else {
      tmpRight.crossVectors(up, forward).normalize();
      tmpEye.copy(p.pos).addScaledVector(forward, -6.8).addScaledVector(up, 3.3);
      tmpLook.copy(p.pos).addScaledVector(forward, 7.5).addScaledVector(up, 1.6);
      tmpMat.lookAt(tmpEye, tmpLook, up);
      tmpQuat.setFromRotationMatrix(tmpMat);
      tmpQuat.multiply(
        new Quaternion().setFromAxisAngle(Z_AXIS, clamp(p.bank * 0.45, -0.3, 0.3)),
      );
      const lambda = state.current.ready && !phaseChanged ? 9 : 1000;
      camera.position.lerp(tmpEye, 1 - Math.exp(-lambda * delta));
      camera.quaternion.slerp(tmpQuat, 1 - Math.exp(-lambda * delta));
      camera.fov = damp(camera.fov, 62, 3, delta);
      camera.updateProjectionMatrix();
    }

    if (p.mode === "falling" || p.mode === "done") {
      camera.rotateZ(delta * 2.4);
      camera.rotateX(delta * 0.8);
    }

    const landAge = runtime.fx.landing.age;
    if (landAge < 0.32) {
      const k = 1 - landAge / 0.32;
      const amp = Math.min(0.42, runtime.fx.landing.impact * 0.009) * k;
      camera.position.y -= amp;
      camera.rotateZ(Math.sin(landAge * 70) * amp * 0.18);
    }

    if (shellRef.current) {
      shellRef.current.visible = cameraMode === "first" && ui.phase !== "dead";
      shellRef.current.position.copy(camera.position);
      shellRef.current.quaternion.copy(camera.quaternion);
    }

    if (!state.current.ready) state.current.ready = true;
  }, 0);

  return (
    <>
      <group ref={bodyRef} visible={false} name="ball">
        <GlassBall />
      </group>
      {cameraMode === "first" ? <BubbleShell shellRef={shellRef} /> : null}
    </>
  );
}
