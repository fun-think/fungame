import { Canvas } from "@react-three/fiber";
import { Scene } from "./game/Scene";
import { useGameStore } from "./game/store";

export default function App() {
  const score = useGameStore((state) => state.score);
  const cleared = useGameStore((state) => state.cleared);

  return (
    <div className="app">
      <Canvas shadows camera={{ position: [0, 8, 15], fov: 50 }}>
        <Scene />
      </Canvas>

      <div className="hud">
        <div className="hud-panel">
          <div className="hud-item">
            <span className="hud-label">分数</span>
            <span className="hud-value">{score}</span>
          </div>
          <div className="hud-item">
            <span className="hud-label">已消除</span>
            <span className="hud-value">{cleared}</span>
          </div>
        </div>
        <div className="hud-tip">WASD 移动 · Shift 加速 · 空格跳跃 · 把三个以上同色方块挤到一起即消除</div>
      </div>
    </div>
  );
}
