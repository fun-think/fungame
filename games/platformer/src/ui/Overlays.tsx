import { useProgress } from "@react-three/drei";
import { GEMS_NEEDED, MAX_HEARTS, useGameStore } from "../game/store";
import { initAudio, sfx } from "../game/audio";

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const CONTROLS: [string, string][] = [
  ["W A S D", "移动"],
  ["空格", "跳跃 / 二段跳"],
  ["Shift", "冲刺"],
  ["拖拽鼠标", "旋转视角"],
  ["滚轮", "拉近拉远"],
  ["Esc", "暂停"],
  ["E", "与拉杆互动"],
  ["手柄", "左摇杆移动 / A 跳跃 / B 互动 / 右摇杆视角 / Start 暂停"],
];

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const start = useGameStore((s) => s.start);
  const restart = useGameStore((s) => s.restart);
  const togglePause = useGameStore((s) => s.togglePause);
  const coins = useGameStore((s) => s.coins);
  const gems = useGameStore((s) => s.gems);
  const elapsed = useGameStore((s) => s.elapsed);
  const { progress, active } = useProgress();
  const loading = active && progress < 100;

  const begin = () => {
    initAudio();
    sfx("ui");
    start();
  };

  if (phase === "menu") {
    return (
      <div className="overlay">
        <div className="panel menu-panel">
          <p className="eyebrow">3D 平台动作冒险</p>
          <h1 className="title">云端遗迹</h1>
          <p className="lead">
            浮空群岛之间藏着三颗宝石。收集它们，穿过锯片、炮台与巡逻的守卫，唤醒终点旗门。
          </p>

          <div className="controls-grid">
            {CONTROLS.map(([key, desc]) => (
              <div className="control" key={key}>
                <kbd>{key}</kbd>
                <span>{desc}</span>
              </div>
            ))}
          </div>

          <button className="primary" onClick={begin} disabled={loading}>
            {loading ? `资源加载中 ${Math.round(progress)}%` : "开始冒险"}
          </button>
          <p className="footnote">生命 {MAX_HEARTS} 点 · 坠落与受击都会损失生命 · 宝石 {GEMS_NEEDED} 颗开启终点</p>
        </div>
      </div>
    );
  }

  if (phase === "paused") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">已暂停</p>
          <h2>稍作休息</h2>
          <div className="button-row">
            <button
              className="primary"
              onClick={() => {
                sfx("ui");
                togglePause();
              }}
            >
              继续冒险
            </button>
            <button className="ghost" onClick={begin}>
              重新开始
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "won") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">旗门开启</p>
          <h2 className="win">冒险完成</h2>
          <div className="stats">
            <div>
              <span className="stat-label">用时</span>
              <strong>{formatTime(elapsed)}</strong>
            </div>
            <div>
              <span className="stat-label">金币</span>
              <strong>{coins}</strong>
            </div>
            <div>
              <span className="stat-label">宝石</span>
              <strong>
                {gems}/{GEMS_NEEDED}
              </strong>
            </div>
          </div>
          <button className="primary" onClick={begin}>
            再玩一次
          </button>
        </div>
      </div>
    );
  }

  if (phase === "dead") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">生命耗尽</p>
          <h2 className="lose">坠落于云端</h2>
          <p className="lead">调整节奏，再试一次。</p>
          <button className="primary" onClick={restart}>
            重新开始
          </button>
        </div>
      </div>
    );
  }

  return null;
}
