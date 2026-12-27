import { useEffect } from "react";
import { useGameStore } from "../store/gameStore";
import { Arena } from "./Arena";
import { BulletSystem } from "./BulletSystem";
import { Enemies } from "./Enemies";
import { EffectRenderer } from "./EffectRenderer";
import { Player } from "./Player";
import { PickupRenderer } from "./PickupRenderer";
import { resetCombat } from "./combat";
import { clearEffects } from "./effects";
import { clearPickups } from "./pickups";

export function GameWorld() {
  const runId = useGameStore((state) => state.runId);

  return (
    <>
      <Lights />
      {/* 场景、玩家（ecctrl 角色控制器 + 跟随相机）与渲染器在多次开局之间保持挂载：
          只有敌人波次随 runId 重建，避免 ecctrl 的相机/监听器重复挂载 */}
      <Arena />
      <Player />
      <RunSession key={runId} />
      <BulletSystem />
      <PickupRenderer />
      <EffectRenderer />
    </>
  );
}

/** 单局会话：敌人波次（随 runId 重建）；卸载时清空敌人 / 特效 / 掉落物 */
function RunSession() {
  useEffect(() => {
    return () => {
      resetCombat();
      clearEffects();
      clearPickups();
    };
  }, []);

  return <Enemies />;
}

function Lights() {
  return (
    <>
      {/* 写实月夜：低照度冷色环境光 + 月光主投射 + 背侧冷色补光；室内暖光与庭院灯在 Arena 里 */}
      <ambientLight intensity={0.17} color="#8c9ec6" />
      <hemisphereLight args={["#3b4b72", "#0c0b0a", 0.5]} />
      <directionalLight
        position={[-18, 32, 22]}
        intensity={1.45}
        color="#aebfe8"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[16, 16, -24]} intensity={0.32} color="#7e93c6" />
    </>
  );
}
