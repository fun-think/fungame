/** 覆盖层：暂停、升级三选一、阵亡复活、结算与指针锁定提示。 */
import { PERK_ICON } from "../game/config";
import { useT } from "../game/i18n";
import { choosePerk, declineRevive, requestPointerLock, requestRevive, resumeRun, retryRun, setMuted, toMenu } from "../game/session";
import { useGameStore } from "../game/store";
import type { PerkId, ResultSummary } from "../game/types";
import { IS_TOUCH } from "../scene/layout";
import { IconCrosshair, IconSkull, IconSoundOff, IconSoundOn } from "./icons";


function fmtTime(s: number): string {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function PauseOverlay() {
  const { t } = useT();
  const muted = useGameStore((s) => s.muted);
  return (
    <div className="overlay pause-overlay">
      <div className="overlay-card pause-card">
        <div className="overlay-chip">{t("brand.title")} · {t("brand.en")}</div>
        <h2>{t("pause.title")}</h2>
        <div className="pause-actions">
          <button className="btn-primary" onClick={() => resumeRun()}>
            {t("pause.resume")}
          </button>
          <button className="btn-ghost" onClick={() => retryRun()}>
            {t("pause.restart")}
          </button>
          <button className="btn-ghost" onClick={() => toMenu()}>
            {t("pause.menu")}
          </button>
        </div>
        <div className="pause-meta">
          <button className="btn-mini" onClick={() => setMuted(!muted)}>
            {muted ? <IconSoundOff size={15} /> : <IconSoundOn size={15} />}
            <span>{muted ? t("menu.mute") : t("menu.mute")}</span>
          </button>
          <span className="pause-tip">{t("pause.clickResume")}</span>
        </div>
        <div className="ctrl-grid compact">
          {[
            ["WASD", "ctrl.move"],
            ["RMB", "ctrl.ads"],
            ["R", "ctrl.reload"],
            ["E", "ctrl.interact"],
            ["F", "ctrl.melee"],
            ["G", "ctrl.throw"],
            ["H", "ctrl.heal"],
            ["V", "ctrl.binoc"],
            ["C", "ctrl.crouch"],
            ["SHIFT", "ctrl.sprint"],
            ["1-4 · Q", "ctrl.switch"],
            ["ESC", "ctrl.pause"],
          ].map(([k, key]) => (
            <div key={key} className="ctrl-item">
              <span className="keys">{k}</span>
              <span>{t(key)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function PerkOverlay({ options }: { options: PerkId[] }) {
  const { t } = useT();
  return (
    <div className="overlay perk-overlay">
      <div className="perk-head">
        <div className="overlay-chip">{t("brand.title")}</div>
        <h2>{t("perk.title")}</h2>
        <p>{t("perk.sub")}</p>
      </div>
      <div className="perk-row">
        {options.map((p, i) => (
          <button key={p} className="perk-card" onClick={() => choosePerk(p)}>
            <span className="perk-key">{i + 1}</span>
            <span className="perk-icon">{PERK_ICON[p]}</span>
            <span className="perk-name">{t(`perk.${p}.name`)}</span>
            <span className="perk-desc">{t(`perk.${p}.desc`)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ReviveOverlay() {
  const { t } = useT();
  const busy = useGameStore((s) => s.reviveBusy);
  const canRevive = useGameStore((s) => s.canRevive);
  return (
    <div className="overlay revive-overlay">
      <div className="overlay-card revive-card">
        <div className="revive-icon">
          <IconSkull size={44} />
        </div>
        <h2>{t("revive.title")}</h2>
        <p>{t("revive.sub")}</p>
        {canRevive ? (
          <button className="btn-primary" disabled={busy} onClick={() => void requestRevive()}>
            {busy ? t("revive.loading") : t("revive.ad")}
          </button>
        ) : null}
        <button className="btn-ghost" onClick={() => declineRevive()}>
          {t("revive.giveUp")}
        </button>
      </div>
    </div>
  );
}

function ResultOverlay({ result }: { result: ResultSummary }) {
  const { t } = useT();
  const acc = result.shots > 0 ? Math.round((result.hits / result.shots) * 100) : 0;
  const rows: [string, string | number][] = [
    [t("result.time"), fmtTime(result.time)],
    [t("result.kills"), result.kills],
    [t("result.headshots"), result.headshots],
    [t("result.stealth"), result.stealthKills],
    [t("result.outposts"), `${result.outposts} / 4`],
    [t("result.silent"), result.silentOutposts],
    [t("result.chests"), result.chests],
    [t("result.level"), result.level],
    [t("result.accuracy"), `${acc}%`],
  ];
  return (
    <div className={`overlay result-overlay ${result.victory ? "is-victory" : "is-defeat"}`}>
      <div className="overlay-card result-card">
        <div className="result-top">
          <div className="result-headline">
            <div className="overlay-chip">
              {t("brand.title")} · {t(`diff.${result.difficulty}.name`)}
            </div>
            <h2>{result.victory ? t("result.victory") : t("result.defeat")}</h2>
            <p>{result.victory ? t("result.victorySub") : t("result.defeatSub")}</p>
          </div>
          <div className={`rank-badge rank-${result.rank}`}>
            <small>{t("result.rank")}</small>
            <b>{result.rank}</b>
          </div>
        </div>
        <div className="result-score">
          <div>
            <small>{t("result.score")}</small>
            <b>{result.score.toLocaleString()}</b>
          </div>
          <div className="result-best">
            {result.newBest ? <span className="new-best">{t("result.newBest")}</span> : null}
            <small>
              {t("result.best")} {result.best.toLocaleString()}
            </small>
          </div>
        </div>
        <div className="result-grid">
          {rows.map(([k, v]) => (
            <div key={k} className="result-cell">
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <div className="result-actions">
          <button className="btn-primary" onClick={() => retryRun()}>
            {t("result.retry")}
          </button>
          <button className="btn-ghost" onClick={() => toMenu()}>
            {t("result.menu")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Overlays() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const perkOptions = useGameStore((s) => s.perkOptions);
  const revivePrompt = useGameStore((s) => s.revivePrompt);
  const result = useGameStore((s) => s.result);
  const pointerLocked = useGameStore((s) => s.pointerLocked);

  if (phase === "paused") return <PauseOverlay />;
  if (phase === "over" && result) return <ResultOverlay result={result} />;
  if (phase === "playing") {
    if (perkOptions) return <PerkOverlay options={perkOptions} />;
    if (revivePrompt) return <ReviveOverlay />;
    if (!pointerLocked && !IS_TOUCH) {
      return (
        <div className="lock-hint" onClick={() => requestPointerLock()}>
          <div className="lock-card">
            <IconCrosshair size={30} />
            <span>{t("pause.clickResume")}</span>
          </div>
        </div>
      );
    }
  }
  return null;
}

