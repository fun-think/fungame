import { useGame } from "../game/store";
import { useT } from "../game/i18n";

export function Hud() {
  const { t } = useT();
  const status = useGame((s) => s.status);
  const score = useGame((s) => s.score);
  const best = useGame((s) => s.best);
  const start = useGame((s) => s.start);
  const togglePause = useGame((s) => s.togglePause);

  const title = status === "over" ? t("state.over") : status === "paused" ? t("state.paused") : t("brand.title");
  const desc =
    status === "over"
      ? t("state.overDesc", { score, record: score > 0 && score === best ? t("state.newRecord") : "" })
      : t("state.readyDesc");
  const action = status === "over" ? t("action.retry") : status === "paused" ? t("action.resume") : t("action.start");

  return (
    <div className="hud">
      <div className="score">
        <span>{t("hud.score")}</span>
        <strong>{score}</strong>
        <em>{t("hud.best", { best })}</em>
      </div>

      {status !== "running" && (
        <div className="panel">
          <h1>{title}</h1>
          <p>{desc}</p>
          <button onClick={status === "paused" ? togglePause : start}>{action}</button>
        </div>
      )}

      <div className="hint">{t("hint.controls")}</div>
    </div>
  );
}
