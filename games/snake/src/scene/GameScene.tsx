import { useRef } from "react";
import { OrbitControls } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { clock, useGame } from "../game/store";
import { Board } from "./Board";
import { Food } from "./Food";
import { Snake } from "./Snake";

/** 用渲染循环驱动离散步进,并写入帧内插值进度 */
function Ticker() {
  const acc = useRef(0);

  useFrame((_, delta) => {
    const game = useGame.getState();
    if (game.status !== "running") {
      acc.current = 0;
      clock.progress = 1;
      return;
    }

    // 切后台回来时 delta 可能很大,限制在一拍内,避免蛇瞬移
    acc.current = Math.min(acc.current + delta * 1000, game.interval);

    while (acc.current >= useGame.getState().interval) {
      acc.current -= useGame.getState().interval;
      useGame.getState().step();
      clock.progress = 0;
      if (useGame.getState().status !== "running") {
        acc.current = 0;
        clock.progress = 1;
        return;
      }
    }

    clock.progress = acc.current / useGame.getState().interval;
  });

  return null;
}

export function GameScene() {
  return (
    <>
      <color attach="background" args={["#080c16"]} />
      <fog attach="fog" args={["#080c16", 30, 60]} />

      <hemisphereLight args={["#9fc6ff", "#0b1220", 0.7]} />
      <directionalLight
        position={[12, 20, 10]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0006}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-far={60}
      />
      <directionalLight position={[-10, 8, -12]} intensity={0.5} color="#5b8cff" />

      <Board />
      <Food />
      <Snake />
      <Ticker />

      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={12}
        maxDistance={45}
        minPolarAngle={0.25}
        maxPolarAngle={1.35}
        target={[0, 0, 0]}
      />
    </>
  );
}
