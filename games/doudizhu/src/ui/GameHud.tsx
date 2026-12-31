/** 对局 HUD：顶部牌局信息与按钮、左下玩家信息、手牌正上方的居中选择 / 出牌操作区。 */
import { useEffect, useState, type CSSProperties } from "react";
import { asset } from "../asset.ts";
import { comboName } from "../game/combos.ts";
import { HUMAN } from "../game/engine.ts";
import { useT } from "../game/i18n.ts";
import { difficultyInfo, formatNumber, seatName } from "../game/labels.ts";
import { evaluateSelection, useGame } from "../game/store.ts";
import { handTopScreenPct } from "../scene/layout.ts";
import { Icon } from "./Icons.tsx";

/** 操作区底边距视口底部的百分比：紧贴玩家手牌（含选中上移后的最高边缘）正上方 */
function useControlsBottomPct(): number {
  const calc = () => {
    if (typeof window === "undefined") return 20;
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    return Math.max(3, 100 - handTopScreenPct(aspect));
  };
  const [pct, setPct] = useState(calc);
  useEffect(() => {
    const update = () => setPct(calc());
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);
  return pct;
}

export default function GameHud({ onOpenRules }: { onOpenRules: () => void }) {
  const { t } = useT();
  const controlsBottomPct = useControlsBottomPct();
  const phase = useGame((s) => s.phase);
  const difficulty = useGame((s) => s.difficulty);
  const round = useGame((s) => s.round);
  const selected = useGame((s) => s.selected);
  const dealing = useGame((s) => s.dealing);
  const revealing = useGame((s) => s.revealing);
  const settling = useGame((s) => s.settling);
  const thinkingSeat = useGame((s) => s.thinkingSeat);
  const auto = useGame((s) => s.auto);
  const muted = useGame((s) => s.muted);
  const stats = useGame((s) => s.stats);

  if (phase === "menu") return null;

  const meta = difficultyInfo(difficulty);
  const human = round.hands[HUMAN];
  const count = human.length;
  const isLandlord = round.landlord === HUMAN;
  const roleText = round.landlord === null ? t("role.pending") : isLandlord ? t("role.landlord") : t("role.peasant");
  const roleClass = round.landlord === null ? "pending" : isLandlord ? "landlord" : "farmer";
  const multiplier = 2 ** round.bombs;
  const target = round.lastPlay ? round.lastPlay.combo : null;

  const humanTurn =
    phase === "playing" &&
    !dealing &&
    !revealing &&
    !settling &&
    !auto &&
    round.stage === "playing" &&
    round.turn === HUMAN &&
    thinkingSeat === null;
  const bidTurnHuman =
    phase === "playing" && !dealing && round.stage === "bidding" && round.bidTurn === HUMAN;
  const selection = humanTurn ? evaluateSelection(round, selected) : null;
  const canPlay = humanTurn && selection !== null && selection.combo !== null;
  const canPass = humanTurn && target !== null;
  const canAuto =
    phase === "playing" && !dealing && !revealing && !settling && round.stage === "playing";

  let title = "";
  let sub = "";
  let subTone: "" | "warn" | "good" = "";

  if (phase === "paused") {
    title = t("hud.pausedTitle");
    sub = t("hud.pausedSub");
  } else if (dealing) {
    title = t("hud.dealingTitle");
    sub = t("hud.dealingSub");
  } else if (revealing) {
    title = t("hud.revealingTitle");
    sub = round.landlord !== null ? t("hud.revealingSub", { name: seatName(round.landlord) }) : "";
  } else if (settling || round.stage === "finished") {
    title = t("hud.settlingTitle");
    sub = t("hud.settlingSub");
  } else if (auto) {
    title = t("hud.autoTitle");
    sub = round.stage === "bidding" ? t("hud.autoBiddingSub") : t("hud.autoPlayingSub");
  } else if (round.stage === "bidding") {
    if (bidTurnHuman) {
      title = t("hud.yourBid");
      sub = round.highestBid > 0 ? t("hud.yourBidSubHigh", { bid: round.highestBid }) : t("hud.yourBidSub");
      subTone = "good";
    } else if (round.bidTurn !== null) {
      title = t("hud.seatBidding", { name: seatName(round.bidTurn) });
      sub = round.highestBid > 0 ? t("hud.seatBiddingSubHigh", { bid: round.highestBid }) : t("hud.seatBiddingSub");
    }
  } else if (round.stage === "playing") {
    if (humanTurn) {
      title = target ? t("hud.beatTable", { combo: comboName(target) }) : t("hud.yourLead");
      if (selection && selection.label) {
        sub = selection.label;
        subTone = selection.error ? "warn" : "good";
      } else {
        sub = target ? t("hud.selectOrPass") : t("hud.selectCards");
      }
    } else if (round.turn !== null) {
      const name = seatName(round.turn);
      title = thinkingSeat === round.turn ? t("hud.seatThinking", { name }) : t("hud.seatPlaying", { name });
      sub = target ? t("hud.mustBeat", { combo: comboName(target) }) : t("hud.newTrick");
    }
  }

  const autoDisabled = !canAuto && !auto;
  const autoSub =
    stats.streak > 0
      ? t(auto ? "hud.meStreakAuto" : "hud.meStreak", { n: stats.streak })
      : t(auto ? "hud.meRecordAuto" : "hud.meRecord", { games: stats.games, wins: stats.wins });

  return (
    <div className="hud" style={{ "--controls-bottom": `${controlsBottomPct}%` } as CSSProperties}>
      <header className="hud-top">
        <div className="hud-brand" title={t("brand.subtitle")}>
          <img src={asset("art/emblem.webp")} alt="" draggable={false} />
          <div>
            <b>{t("brand.title")}</b>
            <span>
              {meta.name} · {meta.room}
            </span>
          </div>
        </div>

        <div className="hud-stats" aria-label={t("hud.statsLabel")}>
          <div className={`stat-chip ${round.stage === "bidding" ? "is-live" : ""}`}>
            <small>{t("hud.base")}</small>
            <b>{round.highestBid > 0 ? round.highestBid : "—"}</b>
          </div>
          <div className={`stat-chip ${round.bombs > 0 ? "is-hot" : ""}`}>
            <small>{t("hud.multiplier")}</small>
            <b>×{multiplier}</b>
          </div>
          <div className="stat-chip hide-sm">
            <small>{t("hud.bombs")}</small>
            <b>{round.bombs}</b>
          </div>
          <div className="stat-chip hide-sm">
            <small>{t("hud.bestWin")}</small>
            <b>{formatNumber(stats.bestWin)}</b>
          </div>
        </div>

        <div className="hud-actions">
          <button type="button" className="icon-btn" onClick={onOpenRules} aria-label={t("hud.rules")} title={t("hud.rules")}>
            <Icon name="help" size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => useGame.getState().toggleMute()}
            aria-label={muted ? t("hud.unmute") : t("hud.mute")}
            title={muted ? t("hud.unmuteTitle") : t("hud.muteTitle")}
          >
            <Icon name={muted ? "mute" : "sound"} size={18} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => useGame.getState().pause()}
            aria-label={t("hud.pause")}
            title={t("hud.pauseTitle")}
            disabled={phase !== "playing"}
          >
            <Icon name="pause" size={18} />
          </button>
        </div>
      </header>

      <div className="hud-me">
        <div className="me-avatar-wrap">
          <img className="me-avatar" src={asset("art/avatar_you.jpg")} alt={t("hud.avatarAlt")} draggable={false} />
          {isLandlord ? (
            <span className="me-crown" aria-label={t("role.landlord")}>
              <Icon name="crown" size={14} filled />
            </span>
          ) : null}
        </div>
        <div className="me-body">
          <div className="me-line">
            <b>{seatName(HUMAN)}</b>
            <span className={`role-chip ${roleClass}`}>{roleText}</span>
            <span className="me-count">{t("hud.handCount", { count })}</span>
          </div>
          <div className="me-sub">{autoSub}</div>
        </div>
        <button
          type="button"
          className={`me-auto ${auto ? "is-on" : ""}`}
          onClick={() => useGame.getState().toggleAuto()}
          disabled={autoDisabled}
          title={t("hud.autoTip")}
          aria-pressed={auto}
        >
          <Icon name="bot" size={14} />
          <span>{auto ? t("hud.autoOff") : t("hud.auto")}</span>
        </button>
      </div>

      <div className="hud-controls" data-turn={humanTurn || bidTurnHuman ? "human" : "wait"}>
        <div className="hud-prompt" aria-live="polite">
          <strong>{title}</strong>
          {sub ? <span className={subTone ? `tone-${subTone}` : ""}>{sub}</span> : null}
        </div>

        {round.stage === "bidding" ? (
          <div className="action-row bid-row" role="group" aria-label={t("hud.bidGroup")}>
            {[0, 1, 2, 3].map((v) => {
              const disabled = !bidTurnHuman || auto || dealing || (v > 0 && v <= round.highestBid);
              const cls = v === 0 ? "ghost" : v === 3 ? "primary" : "gold";
              return (
                <button
                  key={v}
                  type="button"
                  className={`act-btn ${cls}`}
                  disabled={disabled}
                  onClick={() => useGame.getState().bid(v)}
                >
                  {v === 0 ? t("bid.buttonNo") : t("bid.button", { value: v })}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="action-row play-row" role="group" aria-label={t("hud.playGroup")}>
            <button
              type="button"
              className="act-btn ghost"
              onClick={() => useGame.getState().pass()}
              disabled={!canPass}
              title={t("hud.passTitle")}
            >
              {t("hud.pass")}
            </button>
            <button
              type="button"
              className="act-btn"
              onClick={() => useGame.getState().hint()}
              disabled={!humanTurn}
              title={t("hud.hintTitle")}
            >
              <Icon name="bulb" size={15} />
              <span>{t("hud.hint")}</span>
            </button>
            <button
              type="button"
              className="act-btn primary"
              onClick={() => useGame.getState().playSelected()}
              disabled={!canPlay}
              title={t("hud.playTitle")}
            >
              {t("hud.play")}
            </button>
          </div>
        )}
      </div>

    </div>
  );
}
