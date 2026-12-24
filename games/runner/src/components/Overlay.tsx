import { useGameStore } from "../game/store.ts";

export default function Overlay() {
  const status = useGameStore((state) => state.status);
  const start = useGameStore((state) => state.start);
  const score = useGameStore((state) => state.score);
  const coins = useGameStore((state) => state.coins);
  const distance = useGameStore((state) => state.distance);
  const best = useGameStore((state) => state.best);

  if (status === "playing") return null;

  if (status === "menu") {
    return (
      <div className="overlay">
        <div className="panel">
          <p className="panel__tag">3D 无尽跑酷</p>
          <h1 className="panel__title">霓虹跑酷</h1>
          <p className="panel__desc">
            在霓虹轨道上一路狂奔，收集金币，跳过路障、翻滚穿过横杆、变道躲开列车，看看你能跑多远。
          </p>
          <button className="panel__button" onClick={start}>
            开始奔跑
          </button>
          <div className="panel__keys">
            <span className="key">← → 变道</span>
            <span className="key">空格 / ↑ 跳跃</span>
            <span className="key">↓ 翻滚</span>
            <span className="key">手机滑动屏幕</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="overlay">
      <div className="panel">
        <p className="panel__tag">本次成绩</p>
        <h1 className="panel__title">{score.toLocaleString()}</h1>
        <div className="panel__stats">
          <div>
            <span>{distance}</span>
            <small>米</small>
          </div>
          <div>
            <span>{coins}</span>
            <small>金币</small>
          </div>
          <div>
            <span>{best.toLocaleString()}</span>
            <small>最佳</small>
          </div>
        </div>
        <button className="panel__button" onClick={start}>
          再来一次
        </button>
        <p className="panel__tip">按 空格 或 回车 重新开始</p>
      </div>
    </div>
  );
}
