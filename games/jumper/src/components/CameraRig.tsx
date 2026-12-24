import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type { DirectionalLight, Object3D, PerspectiveCamera } from "three";
import { Vector3 } from "three";
import { useGame } from "../game/store";

const OFFSET = new Vector3(8.55, 9.35, 8.55);
const SHAKE_TYPES = new Set([
  "land",
  "perfect",
  "bump",
  "miss",
  "gameover",
]);

export function CameraRig() {
  const { camera, size } = useThree();
  const look = useRef(new Vector3(0, 0.6, 0));
  const desiredPosition = useMemo(() => new Vector3(), []);
  const desiredLook = useMemo(() => new Vector3(), []);
  const initialized = useRef(false);
  const lastRunId = useRef(-1);
  const lastEventId = useRef(-1);
  const shake = useRef({ time: 0, amplitude: 0 });

  useFrame((_, rawDelta) => {
    const state = useGame.getState();
    const current = state.platforms[state.currentIndex];
    if (!current) return;

    const delta = Math.min(0.05, rawDelta);
    const next = state.platforms[state.currentIndex + 1];
    const focusX = next ? current.x * 0.5 + next.x * 0.5 : current.x;
    const focusZ = next ? current.z * 0.5 + next.z * 0.5 : current.z;

    const aspect = size.width / Math.max(1, size.height);
    const portrait = aspect < 0.9;
    const compact = portrait || size.width <= 760;
    const fov = portrait ? 46 : compact ? 40 : 38;
    const perspective = camera as PerspectiveCamera;
    if (Math.abs(perspective.fov - fov) > 0.01) {
      perspective.fov = fov;
      perspective.updateProjectionMatrix();
    }

    const frameScale = portrait
      ? state.phase === "ready"
        ? 1.25
        : 1.17
      : compact
        ? state.phase === "ready"
          ? 1.12
          : 1.08
        : 1;
    const chargeZoom =
      1 + (state.phase === "charging" ? state.power * 0.045 : 0);
    desiredLook.set(focusX, 0.58, focusZ);
    if (state.phase === "ready") {
      if (portrait || compact) {
        desiredLook.y -= 1.8;
      } else {
        // 宽屏首页卡片在左侧，把场景整体平移到画面右半边。
        desiredLook.x -= 1.55;
        desiredLook.z += 1.55;
      }
    }

    if (state.phase === "jumping" && state.jump) {
      const progress = Math.min(
        1,
        Math.max(
          0,
          (performance.now() - state.jump.startedAt) /
            (state.jump.duration * 1000),
        ),
      );
      desiredLook.y += Math.sin(progress * Math.PI) * 0.28;
    }

    desiredPosition
      .copy(desiredLook)
      .addScaledVector(OFFSET, frameScale * chargeZoom);

    if (state.lastEvent && state.lastEvent.id !== lastEventId.current) {
      lastEventId.current = state.lastEvent.id;
      if (SHAKE_TYPES.has(state.lastEvent.type)) {
        const amplitude =
          state.lastEvent.type === "perfect"
            ? 0.06
            : state.lastEvent.type === "bump"
              ? 0.038
              : state.lastEvent.type === "miss"
                ? 0.1
                : state.lastEvent.type === "gameover"
                  ? 0.07
                  : 0.024;
        shake.current = { time: 0, amplitude };
      }
    }

    if (!initialized.current || state.runId !== lastRunId.current) {
      initialized.current = true;
      lastRunId.current = state.runId;
      camera.position.copy(desiredPosition);
      look.current.copy(desiredLook);
    } else {
      const ease = 1 - Math.exp(-4.2 * delta);
      camera.position.lerp(desiredPosition, ease);
      look.current.lerp(desiredLook, ease);
    }

    if (shake.current.amplitude > 0.0005) {
      shake.current.time += delta;
      const decay = Math.exp(-shake.current.time * 9);
      camera.position.x +=
        Math.sin(shake.current.time * 62) *
        shake.current.amplitude *
        decay;
      camera.position.y +=
        Math.cos(shake.current.time * 54) *
        shake.current.amplitude *
        decay *
        0.65;
      if (decay < 0.002) shake.current.amplitude = 0;
    }

    camera.lookAt(look.current);
  });

  return null;
}

export function Lights() {
  const light = useRef<DirectionalLight>(null);
  const target = useRef<Object3D>(null);
  const { scene } = useThree();

  useEffect(() => {
    const lightObject = light.current;
    const targetObject = target.current;
    if (!lightObject || !targetObject) return;
    lightObject.target = targetObject;
    scene.add(targetObject);
    return () => {
      scene.remove(targetObject);
    };
  }, [scene]);

  useFrame(() => {
    const state = useGame.getState();
    const current = state.platforms[state.currentIndex];
    if (!current || !target.current || !light.current) return;
    const next = state.platforms[state.currentIndex + 1];
    const focusX = next ? (current.x + next.x) * 0.5 : current.x;
    const focusZ = next ? (current.z + next.z) * 0.5 : current.z;
    target.current.position.set(focusX, 0, focusZ);
    light.current.position.set(focusX + 5, 10.5, focusZ + 5);
  });

  return (
    <>
      <ambientLight intensity={0.4} color="#FFF6E8" />
      <hemisphereLight args={["#FFF6E6", "#CFDDD7", 0.55]} />
      <directionalLight
        ref={light}
        castShadow
        intensity={1.55}
        color="#FFF1D6"
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-left={-9}
        shadow-camera-right={9}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={0.5}
        shadow-camera-far={32}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />
      <object3D ref={target} />
      <directionalLight
        position={[-6, 5, -5]}
        intensity={0.42}
        color="#CFE8E2"
      />
      <directionalLight
        position={[4, 3, 9]}
        intensity={0.24}
        color="#FFE7CE"
      />
    </>
  );
}
