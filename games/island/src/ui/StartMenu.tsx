/** 开始菜单：标题、简介、难度选择、开始按钮、操作速查与据点预览（背景为实时 3D 孤岛航拍）。 */
import { DIFFICULTY_ORDER, OUTPOST_ORDER } from "../game/config";
import { useT } from "../game/i18n";
import { setDifficulty, setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { IconSoundOff, IconSoundOn } from "./icons";

const CONTROLS: [string, string][] = [
  ["WASD", "ctrl.move"],
  ["MOUSE", "ctrl.look"],
  ["LMB", "ctrl.fire"],
  ["RMB", "ctrl.ads"],
  ["R", "ctrl.reload"],
  ["1-4 · Q", "ctrl.switch"],
  ["E", "ctrl.interact"],
  ["F", "ctrl.melee"],
  ["G", "ctrl.throw"],
  ["H", "ctrl.heal"],
  ["V", "ctrl.binoc"],
  ["C", "ctrl.crouch"],
  ["SHIFT", "ctrl.sprint"],
  ["SPACE", "ctrl.jump"],
  ["ESC", "ctrl.pause"],
  ["M", "ctrl.mute"],
];

export function StartMenu() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const difficulty = useGameStore((s) => s.difficulty);
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  if (phase !== "menu") return null;

  return (
    <div className="start-menu">
      <div className="start-left">
        <div className="start-brand">
          <span className="pill">{t("brand.pill")}</span>
          <span className="kicker">{t("brand.kicker")}</span>
        </div>
        <h1 className="start-title">{t("brand.title")}</h1>
        <div className="start-en">{t("brand.en")}</div>
        <p className="start-desc">{t("menu.desc")}</p>
        <div className="start-features">
          {[1, 2, 3, 4].map((i) => (
            <span key={i} className="feat">
              <i>◆</i>
              {t(`menu.feature.${i}`)}
            </span>
          ))}
        </div>

        <div className="diff-block">
          <span className="block-label">{t("menu.difficulty")}</span>
          <div className="diff-row">
            {DIFFICULTY_ORDER.map((d) => (
              <button key={d} className={`diff-btn${difficulty === d ? " active" : ""}`} onClick={() => setDifficulty(d)}>
                <b>{t(`diff.${d}.name`)}</b>
                <small>{t(`diff.${d}.desc`)}</small>
              </button>
            ))}
          </div>
        </div>

        <div className="start-actions">
          <button className="btn-start" onClick={() => startRun()}>
            <span className="btn-start-main">{t("menu.start")}</span>
            <span className="btn-start-sub">{t("menu.startSub")}</span>
          </button>
          <div className="start-side">
            <div className="best-box">
              <small>{t("menu.best")}</small>
              <b>{best}</b>
            </div>
            <button className="icon-btn" onClick={() => setMuted(!muted)} title={muted ? t("menu.unmute") : t("menu.mute")}>
              {muted ? <IconSoundOff size={18} /> : <IconSoundOn size={18} />}
            </button>
          </div>
        </div>

        <div className="start-controls">
          <span className="block-label">{t("menu.controls")}</span>
          <div className="ctrl-grid">
            {CONTROLS.map(([keys, key]) => (
              <div key={key} className="ctrl-item">
                <span className="keys">{keys}</span>
                <span>{t(key)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="start-right">
        <div className="outpost-preview">
          <span className="block-label">{t("menu.outposts")}</span>
          {OUTPOST_ORDER.map((id, i) => (
            <div key={id} className="op-preview">
              <span className="num">0{i + 1}</span>
              <div>
                <b>{t(`op.${id}.name`)}</b>
                <small>{t(`op.${id}.tag`)}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
