/** 弹层：关卡开场卡、暂停、过关结算、全部通关、游戏结束。 */
import { nextLevel, retryRun, startRun, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";

function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const levelId = useGameStore((s) => s.levelId);
  const levelName = useGameStore((s) => s.levelName);
  const levelNameEn = useGameStore((s) => s.levelNameEn);
  const lives = useGameStore((s) => s.lives);
  const score = useGameStore((s) => s.score);
  const best = useGameStore((s) => s.best);
  const time = useGameStore((s) => s.time);
  const clearInfo = useGameStore((s) => s.clearInfo);

  if (phase === "intro") {
    return (
      <div className="stage-card" key={levelId}>
        <span className="stage-card-kicker">STAGE {levelId}</span>
        <h2>{levelName}</h2>
        <p>{levelNameEn}</p>
        <span className="stage-card-lives">豆丁 × {lives}</span>
      </div>
    );
  }

  if (phase === "paused") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">已暂停</p>
          <h2>歇口气</h2>
          <p className="lead">
            {levelId} {levelName} · 剩余时间 {formatTime(time)}
          </p>
          <div className="button-row">
            <button className="primary" onClick={togglePause}>
              继续冒险
            </button>
            <button className="ghost" onClick={() => startRun(useGameStore.getState().levelIndex)}>
              重开本关
            </button>
            <button className="ghost" onClick={toMenu}>
              返回菜单
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "clear" && clearInfo) {
    return (
      <div className="overlay soft">
        <div className="panel small-panel win-panel">
          <div className="result-crest" aria-hidden="true">★</div>
          <p className="eyebrow">STAGE {levelId} CLEAR</p>
          <h2 className="win">关卡完成！</h2>
          <div className="stats">
            <div>
              <span className="stat-label">旗杆奖励</span>
              <strong>+{clearInfo.flagBonus}</strong>
            </div>
            <div>
              <span className="stat-label">时间奖励</span>
              <strong>+{clearInfo.timeBonus}</strong>
            </div>
            <div>
              <span className="stat-label">总分</span>
              <strong>{clearInfo.score}</strong>
            </div>
          </div>
          <p className="lead">四叶金币累计 {clearInfo.coins} 枚 · 剩余生命 {lives}</p>
          <div className="button-row">
            <button className="primary" onClick={nextLevel}>
              下一关
            </button>
            <button className="ghost" onClick={toMenu}>
              返回菜单
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "victory" && clearInfo) {
    return (
      <div className="overlay soft">
        <div className="panel small-panel win-panel victory-panel">
          <div className="result-crest big" aria-hidden="true">♛</div>
          <p className="eyebrow">ALL CLEAR · 三座舞台全部通关</p>
          <h2 className="win">四叶草奇旅 · 通关！</h2>
          <div className="stats">
            <div>
              <span className="stat-label">最终得分</span>
              <strong>{clearInfo.score}</strong>
            </div>
            <div>
              <span className="stat-label">历史最高</span>
              <strong>{Math.max(best, clearInfo.score)}</strong>
            </div>
            <div>
              <span className="stat-label">四叶金币</span>
              <strong>{clearInfo.coins}</strong>
            </div>
          </div>
          <p className="lead">青草坡、落日溪谷与星灯山丘都留下了豆丁的脚印。</p>
          <div className="button-row">
            <button className="primary" onClick={() => startRun(0)}>
              再玩一次
            </button>
            <button className="ghost" onClick={toMenu}>
              返回菜单
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "gameover") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel lose-panel">
          <div className="result-crest" aria-hidden="true">♠</div>
          <p className="eyebrow">GAME OVER</p>
          <h2 className="lose">旅程暂告一段落</h2>
          <div className="stats">
            <div>
              <span className="stat-label">本次得分</span>
              <strong>{score}</strong>
            </div>
            <div>
              <span className="stat-label">历史最高</span>
              <strong>{best}</strong>
            </div>
            <div>
              <span className="stat-label">抵达舞台</span>
              <strong>{levelId}</strong>
            </div>
          </div>
          <div className="button-row">
            <button className="primary" onClick={retryRun}>
              再来一次
            </button>
            <button className="ghost" onClick={toMenu}>
              返回菜单
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
