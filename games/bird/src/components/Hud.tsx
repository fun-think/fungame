import { useState } from "react";
import { LEVELS } from "../game/levels";
import { useGame } from "../game/store";
import { sfx } from "../game/sfx";

export function Hud() {
  const levelIndex = useGame((state) => state.levelIndex);
  const phase = useGame((state) => state.phase);
  const score = useGame((state) => state.score);
  const birdsLeft = useGame((state) => state.birdsLeft);
  const pigsLeft = useGame((state) => state.pigsLeft);
  const nextLevel = useGame((state) => state.nextLevel);
  const retryLevel = useGame((state) => state.retryLevel);
  const restartGame = useGame((state) => state.restartGame);
  const [muted, setMuted] = useState(false);
  const level = LEVELS[levelIndex];
  const isLastLevel = levelIndex + 1 >= LEVELS.length;

  return (
    <>
      <div className="hud">
        <div className="hud-group">
          <div className="level-chip">
            第 {levelIndex + 1} 关 · {level.name}
          </div>
          <div className="score-chip">
            分数 <b>{score.toLocaleString("zh-CN")}</b>
          </div>
        </div>

        <div className="hud-group right">
          <div className="stat">
            <span className="stat-label">小鸟</span>
            <span className="bird-dots">
              {birdsLeft > 0 ? (
                Array.from({ length: birdsLeft }).map((_, index) => <i key={index} />)
              ) : (
                <em>已用尽</em>
              )}
            </span>
          </div>
          <div className="stat">
            <span className="stat-label">野猪</span>
            <span className="pig-count">{pigsLeft}</span>
          </div>
          <button
            className="ghost-btn"
            onClick={() => {
              const value = !muted;
              setMuted(value);
              sfx.setMuted(value);
            }}
          >
            {muted ? "静音" : "音效"}
          </button>
          <button className="ghost-btn" onClick={retryLevel}>
            重开
          </button>
        </div>
      </div>

      {phase === "aim" && <div className="hint">按住小鸟向后拖拽，松手发射</div>}

      {phase === "cleared" && (
        <div className="overlay">
          <div className="card">
            <span className="badge">关卡完成</span>
            <h2>{level.name}</h2>
            <p className="card-text">
              剩余小鸟奖励已计入，当前分数
              <b>{score.toLocaleString("zh-CN")}</b>
            </p>
            <div className="actions">
              <button className="primary-btn" onClick={nextLevel}>
                {isLastLevel ? "查看结果" : "下一关"}
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "failed" && (
        <div className="overlay">
          <div className="card">
            <span className="badge fail">挑战失败</span>
            <h2>小鸟用完了</h2>
            <p className="card-text">还有 {pigsLeft} 只野猪留在场上</p>
            <div className="actions">
              <button className="primary-btn" onClick={retryLevel}>
                重试本关
              </button>
              <button className="ghost-btn wide" onClick={restartGame}>
                从第一关开始
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === "finished" && (
        <div className="overlay">
          <div className="card">
            <span className="badge">全部通关</span>
            <h2>干得漂亮</h2>
            <p className="card-text">
              最终得分
              <b>{score.toLocaleString("zh-CN")}</b>
            </p>
            <div className="actions">
              <button className="primary-btn" onClick={restartGame}>
                再玩一次
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
