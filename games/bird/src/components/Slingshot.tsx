import { asset } from "../asset";
import { Line } from "@react-three/drei";
import { ANCHOR, POWER, STAGE_SCALE, STAGE_Z } from "../game/constants";
import { useGame } from "../game/store";
import { BirdMesh } from "./BirdMesh";
import { useModel } from "./GltfModel";

// 弹弓模型本地叉尖约在 (±1.38, 4.80)，模型缩放 1.5 且绕 Y 转 90°（本地 X -> 世界 -Z）
const TIP_LEFT: [number, number, number] = [-10.97, 7.2, STAGE_Z + 2.07];
const TIP_RIGHT: [number, number, number] = [-10.97, 7.2, STAGE_Z - 2.07];

export function Slingshot() {
  const phase = useGame((state) => state.phase);
  const aim = useGame((state) => state.aim);
  const pos = aim ?? ANCHOR;
  const dragging = aim !== null;
  const model = useModel(asset("/models/slingshot.glb"));

  const trajectory: [number, number, number][] = [];
  if (dragging) {
    const vx = (ANCHOR.x - pos.x) * POWER;
    const vy = (ANCHOR.y - pos.y) * POWER;
    for (let i = 0; i <= 20; i += 1) {
      const t = i * 0.05;
      const y = pos.y + vy * t - 13 * t * t;
      if (y < 0 && i > 1) break;
      trajectory.push([pos.x + vx * t, y, STAGE_Z + 0.15]);
    }
  }

  return (
    <>
      <primitive
        object={model}
        position={[-11, 0, STAGE_Z]}
        rotation={[0, Math.PI / 2, 0]}
        scale={STAGE_SCALE}
      />

      {phase === "aim" && (
        <>
          <Line points={[TIP_LEFT, [pos.x, pos.y, STAGE_Z + 0.02]]} color="#3b2416" lineWidth={7} />
          <Line points={[TIP_RIGHT, [pos.x, pos.y, STAGE_Z + 0.02]]} color="#3b2416" lineWidth={7} />
          <group position={[pos.x, pos.y, STAGE_Z]} scale={STAGE_SCALE}>
            <BirdMesh speed={0.6} />
          </group>
          {dragging && trajectory.length > 1 && (
            <Line
              points={trajectory}
              color="#ffffff"
              lineWidth={2.5}
              dashed
              dashSize={0.3}
              gapSize={0.22}
              transparent
              opacity={0.75}
            />
          )}
        </>
      )}
    </>
  );
}
