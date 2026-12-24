import { useGame } from "../game/store";
import { ArrowIcon } from "./icons";

export function StartScreen() {
  const phase = useGame((state) => state.phase);
  const best = useGame((state) => state.best);
  const bestCombo = useGame((state) => state.bestCombo);
  const startGame = useGame((state) => state.startGame);

  if (phase !== "ready") return null;

  return (
    <section className="overlay start-screen" data-ui>
      <div className="start-card">
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          3D · 微信跳一跳
        </div>
        <h1 className="game-title" aria-label="跳一跳">
          <span>跳</span>
          <span>一</span>
          <span>跳</span>
        </h1>
        <p className="game-subtitle">
          按住蓄力，松手起跳
          <br />
          踩准中心，连击加倍
        </p>

        <button
          type="button"
          className="primary-button"
          onClick={startGame}
        >
          <span>开始游戏</span>
          <ArrowIcon className="button-arrow" />
        </button>

        <div className="start-meta">
          <div>
            <span>最高分</span>
            <b>{best > 0 ? best : "—"}</b>
          </div>
          <i className="meta-separator" />
          <div>
            <span>最高连击</span>
            <b>{bestCombo > 0 ? bestCombo : "—"}</b>
          </div>
        </div>

        <div className="how-to" aria-label="玩法">
          <span>
            <i>1</i>按住
          </span>
          <span>
            <i>2</i>松手
          </span>
          <span>
            <i>3</i>落中心
          </span>
        </div>
      </div>
      <p className="start-footnote">点击 / 触屏 / 空格均可操作</p>
    </section>
  );
}

export function GameOverScreen() {
  const phase = useGame((state) => state.phase);
  const score = useGame((state) => state.score);
  const best = useGame((state) => state.best);
  const bestCombo = useGame((state) => state.bestCombo);
  const perfects = useGame((state) => state.perfects);
  const startBest = useGame((state) => state.startBest);
  const startGame = useGame((state) => state.startGame);
  const goHome = useGame((state) => state.goHome);

  if (phase !== "gameover") return null;
  const isNewRecord = score > startBest && score > 0;

  return (
    <section className="overlay gameover-screen" data-ui>
      <div className="over-card">
        <div className={`over-topline ${isNewRecord ? "is-record" : ""}`}>
          {isNewRecord ? "NEW RECORD" : "GAME OVER"}
        </div>
        <h2 className="over-title">
          {isNewRecord ? "新纪录！" : "哎呀，掉下去了"}
        </h2>

        <div className="final-score">
          <span>{score}</span>
          <small>分</small>
        </div>
        <p className="over-note">
          {isNewRecord
            ? "这一局手感在线，再来一次？"
            : `历史最高 ${best} 分，下一跳会更远`}
        </p>

        <div className="result-grid">
          <div>
            <b>{perfects}</b>
            <span>完美落点</span>
          </div>
          <div>
            <b>{bestCombo}</b>
            <span>最高连击</span>
          </div>
          <div>
            <b>{best}</b>
            <span>历史最高</span>
          </div>
        </div>

        <button type="button" className="primary-button" onClick={startGame}>
          <span>再来一局</span>
          <ArrowIcon className="button-arrow" />
        </button>
        <button type="button" className="ghost-button" onClick={goHome}>
          回到首页
        </button>
      </div>
    </section>
  );
}

export function PerfectToast() {
  const event = useGame((state) => state.lastEvent);
  const combo = useGame((state) => state.combo);

  if (!event || event.type !== "perfect") return null;

  return (
    <div className="perfect-toast" key={event.id} aria-live="polite">
      <span className="toast-kicker">PERFECT</span>
      <span className="toast-main">完美 +{event.points}</span>
      {combo > 1 && <span className="toast-combo">连击 ×{combo}</span>}
    </div>
  );
}
