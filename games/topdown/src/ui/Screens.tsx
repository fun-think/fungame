import { useGame } from "../game/store";
import { initAudio } from "../game/audio";
import { formatTime } from "./Hud";

function start(): void {
  initAudio();
  useGame.getState().startRun();
}

export function TitleScreen() {
  const best = useGame((s) => s.best);
  const bestCombo = useGame((s) => s.bestCombo);
  return (
    <div className="screen title-screen">
      <div className="title-badge">TOP-DOWN HORDE SURVIVAL</div>
      <h1 className="title-logo">
        NEON<span>HORDE</span>
      </h1>
      <div className="title-cn">霓 虹 割 草</div>
      <p className="title-sub">
        在霓虹废土撑过 5 分钟。拾取数据碎片升级武器，连续击杀进入狂暴，满级武器搭配被动可超载进化。
      </p>
      <div className="title-feats">
        <span>连杀加成 · 狂暴模式</span>
        <span>精英必掉升级宝箱</span>
        <span>满级武器 + 3 级被动 = 超载进化</span>
      </div>
      <button className="cta" onClick={start}>
        开始生存 <span className="cta-key">ENTER</span>
      </button>
      <div className="title-controls">
        <div>
          <span className="key">W</span>
          <span className="key">A</span>
          <span className="key">S</span>
          <span className="key">D</span>
          <em>移动 · 自动攻击</em>
        </div>
        <div>
          <span className="key">SPACE</span>
          <em>冲刺闪避</em>
        </div>
        <div>
          <span className="key">1</span>
          <span className="key">2</span>
          <span className="key">3</span>
          <em>选择升级</em>
        </div>
      </div>
      <div className="title-meta">
        最高分 {best.toLocaleString()} · 最高连杀 {bestCombo} · 建议佩戴耳机
      </div>
    </div>
  );
}

export function GameOverScreen() {
  const { phase, time, kills, level, maxCombo, lastScore, best, bestCombo, isNewBest, isNewCombo, toTitle } =
    useGame();
  const win = phase === "victory";
  return (
    <div className="screen end-screen">
      <div className={`end-title ${win ? "win" : "lose"}`}>{win ? "生存成功" : "信号中断"}</div>
      <div className="end-sub">{win ? "5 分钟兽潮已被清空" : "你被兽潮淹没了"}</div>
      <div className="end-stats">
        <div>
          <span>存活</span>
          <strong>{formatTime(time)}</strong>
        </div>
        <div>
          <span>击杀</span>
          <strong>{kills}</strong>
        </div>
        <div>
          <span>最高连杀</span>
          <strong>{maxCombo}</strong>
        </div>
        <div>
          <span>等级</span>
          <strong>{level}</strong>
        </div>
        <div>
          <span>得分</span>
          <strong>{lastScore.toLocaleString()}</strong>
        </div>
      </div>
      <div className="end-badges">
        {isNewBest && <div className="new-best">新纪录</div>}
        {isNewCombo && <div className="new-best combo-badge">连杀新纪录</div>}
      </div>
      <div className="end-best">
        最高分 {best.toLocaleString()} · 最高连杀 {bestCombo}
      </div>
      <div className="end-actions">
        <button className="cta" onClick={start}>
          再来一局
        </button>
        <button className="ghost-cta" onClick={toTitle}>
          返回标题
        </button>
      </div>
    </div>
  );
}

export function PauseScreen() {
  const resume = useGame((s) => s.resume);
  const toTitle = useGame((s) => s.toTitle);
  const startRun = useGame((s) => s.startRun);
  return (
    <div className="overlay paused">
      <div className="overlay-inner narrow">
        <div className="kicker">PAUSED</div>
        <h2 className="overlay-title">已暂停</h2>
        <div className="end-actions">
          <button className="cta" onClick={resume}>
            继续 <span className="cta-key">ESC</span>
          </button>
          <button
            className="ghost-cta"
            onClick={() => {
              initAudio();
              startRun();
            }}
          >
            重新开始
          </button>
          <button className="ghost-cta" onClick={toTitle}>
            放弃本局
          </button>
        </div>
      </div>
    </div>
  );
}
