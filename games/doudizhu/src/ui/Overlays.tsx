/** 弹层：横幅提示、暂停、结算、规则与牌型速查。 */
import { useEffect, useState } from "react";
import { RANK_LABEL, SUIT_SYMBOL, isRedSuit, sortDesc, type Card } from "../game/cards.ts";
import { HUMAN } from "../game/engine.ts";
import { i18n, useT } from "../game/i18n.ts";
import { bidLabel, difficultyInfo, formatCoins, formatNumber, seatName } from "../game/labels.ts";
import { useGame } from "../game/store.ts";
import { Icon } from "./Icons.tsx";

/* ------------------------------------------------------------------ */
/* 横幅提示                                                             */
/* ------------------------------------------------------------------ */

export function BannerLayer() {
  const banner = useGame((s) => s.banner);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!banner) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), 1600);
    return () => window.clearTimeout(t);
  }, [banner]);

  if (!banner || !visible) return null;
  return (
    <div key={banner.id} className={`banner tone-${banner.tone}`} role="status" aria-live="polite">
      <span className="banner-glow" aria-hidden="true" />
      <div className="banner-body">
        <strong>{banner.title}</strong>
        {banner.sub ? <span>{banner.sub}</span> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 暂停                                                                 */
/* ------------------------------------------------------------------ */

function stageLabel(round: ReturnType<typeof useGame.getState>["round"]): string {
  if (round.stage === "bidding") return i18n.t("pause.stageBidding");
  if (round.stage === "playing") return i18n.t("pause.stagePlaying");
  return i18n.t("pause.stageFinished");
}

export function PauseOverlay({ onOpenRules }: { onOpenRules: () => void }) {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const difficulty = useGame((s) => s.difficulty);
  const round = useGame((s) => s.round);
  const muted = useGame((s) => s.muted);
  const stats = useGame((s) => s.stats);

  if (phase !== "paused") return null;
  const meta = difficultyInfo(difficulty);

  return (
    <div className="modal-backdrop" onPointerDown={() => useGame.getState().resume()}>
      <div
        className="modal pause-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("pause.aria")}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <span className="modal-kicker">{t("pause.kicker")}</span>
        <h2>{t("pause.title")}</h2>
        <p className="modal-lead">{t("pause.lead")}</p>

        <div className="pause-facts">
          <span>
            {meta.name} · {meta.room}
          </span>
          <i />
          <span>{stageLabel(round)}</span>
          <i />
          <span>{t("pause.base", { bid: round.highestBid > 0 ? round.highestBid : "—" })}</span>
          <i />
          <span>{t("pause.multiplier", { mult: 2 ** round.bombs })}</span>
        </div>
        <div className="pause-stats">
          <span>
            {t("pause.games", { games: stats.games })}
          </span>
          <span>
            {t("pause.wins", { wins: stats.wins })}
          </span>
          <span>
            {t("pause.bestWin", { best: formatNumber(stats.bestWin) })}
          </span>
          <span>
            {t("pause.streak", { streak: stats.streak })}
          </span>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={() => useGame.getState().resume()} autoFocus>
            <Icon name="play" size={16} />
            {t("pause.resume")}
          </button>
          <button type="button" className="btn" onClick={() => useGame.getState().restart()}>
            <Icon name="restart" size={16} />
            {t("pause.restart")}
          </button>
          <button type="button" className="btn" onClick={() => useGame.getState().toMenu()}>
            <Icon name="home" size={16} />
            {t("pause.backMenu")}
          </button>
        </div>
        <div className="pause-toggles">
          <button type="button" onClick={() => useGame.getState().toggleMute()}>
            <Icon name={muted ? "mute" : "sound"} size={15} />
            {muted ? t("pause.soundOff") : t("pause.soundOn")}
          </button>
          <button type="button" onClick={onOpenRules}>
            <Icon name="help" size={15} />
            {t("pause.rules")}
          </button>
        </div>
        <p className="modal-tip">{t("pause.tip")}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 结算                                                                 */
/* ------------------------------------------------------------------ */

function MiniCard({ card }: { card: Card }) {
  const { t } = useT();
  const red = card.suit === "joker" ? card.rank === 17 : isRedSuit(card.suit);
  const label =
    card.suit === "joker"
      ? t(card.rank === 17 ? "card.bigJoker" : "card.smallJoker")
      : `${SUIT_SYMBOL[card.suit]}${RANK_LABEL[card.rank]}`;
  return (
    <span className={`mini-card ${red ? "red" : "black"} ${card.suit === "joker" ? "joker" : ""}`}>
      {label}
    </span>
  );
}

const CONFETTI_COLORS = ["#ffd56a", "#ff6b5e", "#52d1a0", "#ffe9b8", "#ff9f43", "#e84a5f"];

export function GameOverOverlay({ onOpenRules }: { onOpenRules: () => void }) {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const result = useGame((s) => s.result);
  const stats = useGame((s) => s.stats);

  if (phase !== "over" || !result) return null;

  const humanWon = result.humanWon;
  const isLandlord = result.landlord === HUMAN;
  const spring = result.springKind;

  let titleKey: string;
  let leadKey: string;
  if (spring === "spring") {
    titleKey = isLandlord ? "over.titleSpringLandlord" : "over.titleSpringPeasant";
    leadKey = isLandlord ? "over.leadSpringLandlord" : "over.leadSpringPeasant";
  } else if (spring === "anti-spring") {
    titleKey = isLandlord ? "over.titleAntiSpringLandlord" : "over.titleAntiSpringPeasant";
    leadKey = isLandlord ? "over.leadAntiSpringLandlord" : "over.leadAntiSpringPeasant";
  } else if (humanWon) {
    titleKey = isLandlord ? "over.titleWinLandlord" : "over.titleWinPeasant";
    leadKey = isLandlord ? "over.leadWinLandlord" : "over.leadWinPeasant";
  } else {
    titleKey = isLandlord ? "over.titleLoseLandlord" : "over.titleLosePeasant";
    leadKey = isLandlord ? "over.leadLoseLandlord" : "over.leadLosePeasant";
  }
  const kickerKey = isLandlord
    ? result.winnerSide === "landlord"
      ? "over.kickerLandlordWin"
      : "over.kickerLandlordLose"
    : result.winnerSide === "landlord"
      ? "over.kickerPeasantLose"
      : "over.kickerPeasantWin";

  const records = ([0, 1, 2] as const)
    .map((seat) => {
      const value = result.bidHistory.find((b) => b.seat === seat)?.value;
      return t("over.bidEntry", { name: seatName(seat), bid: bidLabel(value) || t("bid.none") });
    })
    .join(" · ");

  const others = [1, 2] as const;

  return (
    <div className="modal-backdrop over-backdrop">
      {humanWon ? (
        <div className="confetti-layer" aria-hidden="true">
          {Array.from({ length: 26 }, (_, i) => {
            const left = (i * 37 + 11) % 100;
            const delay = ((i * 13) % 17) * 0.09;
            const dur = 2.4 + ((i * 7) % 9) * 0.18;
            const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
            return (
              <i
                key={i}
                style={{
                  left: `${left}%`,
                  background: color,
                  animationDelay: `${delay}s`,
                  animationDuration: `${dur}s`,
                  transform: `rotate(${(i * 47) % 360}deg)`,
                }}
              />
            );
          })}
        </div>
      ) : null}
      <div
        className={`modal over-modal outcome-${humanWon ? "win" : "lose"}`}
        role="dialog"
        aria-modal="true"
        aria-label={t("over.aria")}
      >
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />

        <div className="over-head">
          <div className="over-seal" aria-hidden="true">
            {humanWon ? t("over.sealWin") : t("over.sealLose")}
          </div>
          <div className="over-titles">
            <span className="modal-kicker">{t(kickerKey)}</span>
            <h2>{t(titleKey)}</h2>
            <p>{t(leadKey)}</p>
          </div>
          <div className={`over-coins ${humanWon ? "gain" : "loss"}`}>
            <small>{t("over.beans")}</small>
            <strong>{formatCoins(result.humanCoins)}</strong>
            <span>
              {t("over.coinsSummary", { score: formatNumber(result.score), best: formatNumber(stats.bestWin) })}
            </span>
          </div>
        </div>

        <div className="over-grid">
          <div className="over-breakdown">
            <h3>{t("over.breakdown")}</h3>
            <div className="break-rows">
              <div>
                <span>{t("over.bidBase")}</span>
                <b>{bidLabel(result.bid)}</b>
              </div>
              <div>
                <span>{t("over.bombsRow")}</span>
                <b>{t("over.bombsValue", { bombs: result.bombs, mult: result.bombMultiplier })}</b>
              </div>
              <div>
                <span>{t("over.springRow")}</span>
                <b>
                  {spring === "none"
                    ? t("over.springNone")
                    : spring === "spring"
                      ? t("over.springSpring")
                      : t("over.springAnti")}
                </b>
              </div>
              <div className="is-total">
                <span>{t("over.total")}</span>
                <b>×{result.multiplier}</b>
              </div>
              <div>
                <span>{t("over.stake")}</span>
                <b>{formatNumber(result.stake)}</b>
              </div>
              <div>
                <span>{t("over.landlordDelta")}</span>
                <b className={result.landlordDelta >= 0 ? "pos" : "neg"}>{formatCoins(result.landlordDelta)}</b>
              </div>
            </div>
          </div>

          <div className="over-reveal">
            <h3>{t("over.finalHands")}</h3>
            {others.map((seat) => {
              const cards = sortDesc(result.hands[seat]);
              return (
                <div className="reveal-row" key={seat}>
                  <div className="reveal-head">
                    <b>{seatName(seat)}</b>
                    <span className={`role-chip ${result.landlord === seat ? "landlord" : "farmer"}`}>
                      {t(result.landlord === seat ? "role.landlord" : "role.peasant")}
                    </span>
                    <small>{cards.length === 0 ? t("over.allPlayed") : t("over.left", { count: cards.length })}</small>
                  </div>
                  <div className="reveal-cards">
                    {cards.length === 0 ? (
                      <span className="reveal-empty">{t("over.emptyHand")}</span>
                    ) : (
                      cards.map((c) => <MiniCard key={c.id} card={c} />)
                    )}
                  </div>
                </div>
              );
            })}
            <div className="over-note">{t("over.bidHistory", { records })}</div>
          </div>
        </div>

        <div className="modal-actions over-actions">
          <button type="button" className="btn primary" onClick={() => useGame.getState().restart()} autoFocus>
            <Icon name="restart" size={16} />
            {t("over.again")}
          </button>
          <button type="button" className="btn" onClick={onOpenRules}>
            <Icon name="help" size={16} />
            {t("over.rules")}
          </button>
          <button type="button" className="btn" onClick={() => useGame.getState().toMenu()}>
            <Icon name="home" size={16} />
            {t("over.backMenu")}
          </button>
        </div>
        <p className="modal-tip">{t("over.tip")}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 规则与牌型速查                                                        */
/* ------------------------------------------------------------------ */

interface ComboRow {
  nameKey: string;
  cards: string[];
  noteKey: string;
}

const COMBO_ROWS: ComboRow[] = [
  { nameKey: "combo.single", cards: ["♠3"], noteKey: "rules.note.single" },
  { nameKey: "combo.pair", cards: ["♥9", "♣9"], noteKey: "rules.note.pair" },
  { nameKey: "combo.triple", cards: ["♦7", "♣7", "♠7"], noteKey: "rules.note.triple" },
  { nameKey: "combo.triple_single", cards: ["♠7", "♥7", "♣7", "♦9"], noteKey: "rules.note.triple_single" },
  { nameKey: "combo.triple_pair", cards: ["♠7", "♥7", "♣7", "♦9", "♣9"], noteKey: "rules.note.triple_pair" },
  { nameKey: "combo.straight", cards: ["♠3", "♥4", "♣5", "♦6", "♠7"], noteKey: "rules.note.straight" },
  { nameKey: "combo.pair_straight", cards: ["♠3", "♥3", "♣4", "♦4", "♠5", "♥5"], noteKey: "rules.note.pair_straight" },
  { nameKey: "combo.airplane", cards: ["♠7", "♥7", "♣7", "♦8", "♣8", "♠8"], noteKey: "rules.note.airplane" },
  {
    nameKey: "rules.airplaneWings",
    cards: ["♠7", "♥7", "♣7", "♦8", "♣8", "♠8", "♥3", "♦4"],
    noteKey: "rules.note.airplane_wings",
  },
  { nameKey: "combo.four_two_single", cards: ["♠8", "♥8", "♣8", "♦8", "♠3", "♦5"], noteKey: "rules.note.four_two" },
  { nameKey: "combo.bomb", cards: ["♠8", "♥8", "♣8", "♦8"], noteKey: "rules.note.bomb" },
  { nameKey: "combo.rocket", cards: ["SJ", "BJ"], noteKey: "rules.note.rocket" },
];

function MiniRuleCard({ token }: { token: string }) {
  const { t } = useT();
  const joker = token === "SJ" || token === "BJ";
  const label = token === "SJ" ? t("card.smallJoker") : token === "BJ" ? t("card.bigJoker") : token;
  const red = joker ? token === "BJ" : token.startsWith("♥") || token.startsWith("♦");
  return <span className={`mini-card ${red ? "red" : "black"} ${joker ? "joker" : ""}`}>{label}</span>;
}

function KbdText({ id }: { id: string }) {
  const { t } = useT();
  const parts = t(id).split(/(\{[A-Za-z0-9]+\})/g);
  return (
    <>
      {parts.map((part, i) => {
        const match = /^\{([A-Za-z0-9]+)\}$/.exec(part);
        return match ? <kbd key={i}>{match[1]}</kbd> : <span key={i}>{part}</span>;
      })}
    </>
  );
}

export function RulesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useT();
  if (!open) return null;
  return (
    <div className="modal-backdrop rules-backdrop" onPointerDown={onClose}>
      <div
        className="modal rules-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("rules.title")}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="panel-corner tl" />
        <span className="panel-corner tr" />
        <span className="panel-corner bl" />
        <span className="panel-corner br" />
        <header className="rules-head">
          <div>
            <span className="modal-kicker">{t("rules.kicker")}</span>
            <h2>{t("rules.title")}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("rules.closeAria")}>
            <Icon name="close" size={18} />
          </button>
        </header>

        <div className="rules-grid">
          <div className="rules-combos">
            <h3>{t("rules.combosHeading")}</h3>
            <div className="combo-list">
              {COMBO_ROWS.map((row) => (
                <div className="combo-row" key={row.nameKey}>
                  <div className="combo-name">{t(row.nameKey)}</div>
                  <div className="combo-cards">
                    {row.cards.map((c, i) => (
                      <MiniRuleCard key={i} token={c} />
                    ))}
                  </div>
                  <div className="combo-note">{t(row.noteKey)}</div>
                </div>
              ))}
            </div>
          </div>

          <aside className="rules-side">
            <section>
              <h3>{t("rules.howHeading")}</h3>
              <ol>
                <li>{t("rules.step1")}</li>
                <li>{t("rules.step2")}</li>
                <li>{t("rules.step3")}</li>
                <li>{t("rules.step4")}</li>
                <li>{t("rules.step5")}</li>
                <li>{t("rules.step6")}</li>
              </ol>
            </section>
            <section>
              <h3>{t("rules.beansHeading")}</h3>
              <p className="formula">{t("rules.formula")}</p>
              <ul>
                <li>{t("rules.score1")}</li>
                <li>{t("rules.score2")}</li>
                <li>{t("rules.score3")}</li>
                <li>{t("rules.score4")}</li>
              </ul>
            </section>
            <section>
              <h3>{t("rules.controlsHeading")}</h3>
              <p>
                <KbdText id="rules.controls" />
              </p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
