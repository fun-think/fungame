import { Suspense, useEffect } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";
import { Plane, Raycaster, Vector2, Vector3, type PerspectiveCamera } from "three";
import { ANCHOR, GRAVITY, MAX_PULL, STAGE_Z } from "../game/constants";
import { LEVELS } from "../game/levels";
import { useGame } from "../game/store";
import { Block } from "./Block";
import { Pig } from "./Pig";
import { Scenery } from "./Scenery";
import { ShotBird } from "./ShotBird";
import { Slingshot } from "./Slingshot";

function CameraRig() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  useEffect(() => {
    const perspective = camera as PerspectiveCamera;
    const aspect = size.width / size.height;
    const halfWidth = 20.5;
    const distance = 34;
    const tanHalf = halfWidth / aspect / distance;
    perspective.fov = Math.min(74, (2 * Math.atan(tanHalf) * 180) / Math.PI);
    perspective.position.set(3, 8.8, distance);
    perspective.lookAt(3, 6.0, 0);
    perspective.updateProjectionMatrix();
  }, [camera, size]);

  return null;
}

function Aimer() {
  const gl = useThree((state) => state.gl);
  const camera = useThree((state) => state.camera);

  useEffect(() => {
    const element = gl.domElement;
    const raycaster = new Raycaster();
    const ndc = new Vector2();
    const plane = new Plane(new Vector3(0, 0, 1), -STAGE_Z);
    const hit = new Vector3();

    const toWorld = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      ndc.set(
        ((event.clientX - rect.left) / rect.width) * 2 - 1,
        -((event.clientY - rect.top) / rect.height) * 2 + 1
      );
      raycaster.setFromCamera(ndc, camera);
      if (!raycaster.ray.intersectPlane(plane, hit)) return null;
      return { x: hit.x, y: hit.y };
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const state = useGame.getState();
      if (state.phase !== "aim") return;
      const point = toWorld(event);
      if (!point) return;
      if (Math.hypot(point.x - ANCHOR.x, point.y - ANCHOR.y) > MAX_PULL * 1.7) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      state.setAim(point.x, point.y);
    };

    const onMove = (event: PointerEvent) => {
      const state = useGame.getState();
      if (!state.dragging) return;
      const point = toWorld(event);
      if (!point) return;
      state.setAim(point.x, point.y);
    };

    const onUp = (event: PointerEvent) => {
      const state = useGame.getState();
      if (!state.dragging) return;
      if (element.hasPointerCapture(event.pointerId)) {
        element.releasePointerCapture(event.pointerId);
      }
      state.launch();
    };

    element.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      element.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [gl, camera]);

  return null;
}

function LevelObjects() {
  const level = LEVELS[useGame((state) => state.levelIndex)];
  return (
    <>
      {level.blocks.map((block, index) => (
        <Block key={`block-${index}`} def={block} />
      ))}
      {level.pigs.map((pig, index) => (
        <Pig key={`pig-${index}`} def={pig} />
      ))}
    </>
  );
}

export function GameScene() {
  const runId = useGame((state) => state.runId);
  const shots = useGame((state) => state.shots);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: "transparent" }}
      camera={{ position: [3, 8.8, 34], fov: 37, near: 0.1, far: 200 }}
    >
      <CameraRig />
      <hemisphereLight args={["#dff2ff", "#7bbf4f", 0.75]} />
      <ambientLight intensity={0.35} />
      <directionalLight
        position={[14, 24, 18]}
        intensity={1.9}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={26}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0006}
      />
      <Suspense fallback={null}>
        <Physics key={runId} gravity={[0, -GRAVITY, 0]} timeStep={1 / 60}>
          <Scenery />
          <Slingshot />
          <LevelObjects />
          {shots.map((shot, index) => (
            <ShotBird key={index} shot={shot} />
          ))}
        </Physics>
      </Suspense>
      <Aimer />
    </Canvas>
  );
}
