import { useGame } from "../game/store";

export function Hud() {
  const status = useGame((s) => s.status);
  const score = useGame((s) => s.score);
  const best = useGame((s) => s.best);
  const start = useGame((s) => s.start);
  const togglePause = useGame((s) => s.togglePause);

  const title = status === "over" ? "游戏结束" : status === "paused" ? "已暂停" : "3D 贪吃蛇";
  const desc =
    status === "over"
      ? `本局得分 ${score}${score > 0 && score === best ? " · 新纪录" : ""}`
      : "方向键 / WASD 控制蛇的移动,吃到果实变长,撞墙或撞到自己就结束。";
  const action = status === "over" ? "再来一局" : status === "paused" ? "继续" : "开始游戏";

  return (
    <div className="hud">
      <div className="score">
        <span>得分</span>
        <strong>{score}</strong>
        <em>最高 {best}</em>
      </div>

      {status !== "running" && (
        <div className="panel">
          <h1>{title}</h1>
          <p>{desc}</p>
          <button onClick={status === "paused" ? togglePause : start}>{action}</button>
        </div>
      )}

      <div className="hint">方向键 / WASD 移动 · 空格 开始或暂停 · P 暂停 · 鼠标拖拽旋转视角</div>
    </div>
  );
}
