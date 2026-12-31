/** 叠加层：回合横幅、超必杀切入、KO 闪屏、暂停菜单与结算面板 */
import { DIFFICULTY_LABEL, FIGHTERS } from "../game/constants";
import { useT } from "../game/i18n";
import { retryMatch, setMuted, startMatch, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { ART } from "../scene/assets";
import { BoltIcon, FlameIcon, HomeIcon, PauseIcon, PlayIcon, RestartIcon, SoundIcon, TrophyIcon } from "./icons";

/** 按键 token → 当前语言下的显示文案 */
function keyLabel(token: string, t: (key: string, vars?: Record<string, string | number>) => string): string {
  if (token === "SPACE") return t("kbd.space");
  if (token === "STICK") return t("kbd.stick");
  if (token === "DPAD") return t("kbd.dpad");
  if (token.startsWith("NUM")) return t("kbd.numpad", { n: token.slice(3) });
  return token;
}

const KEY_HINTS: { keys: string[]; labelKey: string }[] = [
  { keys: ["A", "D"], labelKey: "key.move" },
  { keys: ["W"], labelKey: "key.jump" },
  { keys: ["S"], labelKey: "key.crouch" },
  { keys: ["J", "K", "L"], labelKey: "key.attacks" },
  { keys: ["SPACE"], labelKey: "key.special" },
  { keys: ["U"], labelKey: "key.uppercut" },
  { keys: ["I"], labelKey: "key.super" },
  { keys: ["Shift"], labelKey: "key.guard" },
];

const P2_KEY_HINTS: { keys: string[]; labelKey: string }[] = [
  { keys: ["←", "→"], labelKey: "key.move" },
  { keys: ["↑"], labelKey: "key.jump" },
  { keys: ["↓"], labelKey: "key.crouch" },
  { keys: ["NUM1", "2", "3"], labelKey: "key.attacks" },
  { keys: ["NUM5"], labelKey: "key.special" },
  { keys: ["NUM4"], labelKey: "key.uppercut" },
  { keys: ["NUM6"], labelKey: "key.super" },
  { keys: ["NUM0"], labelKey: "key.guard" },
];

const PAD_HINTS: { keys: string[]; labelKey: string }[] = [
  { keys: ["STICK", "DPAD"], labelKey: "key.padMove" },
  { keys: ["X", "Y", "B"], labelKey: "key.attacks" },
  { keys: ["A"], labelKey: "key.special" },
  { keys: ["RB"], labelKey: "key.uppercut" },
  { keys: ["RT"], labelKey: "key.super" },
  { keys: ["LB", "LT"], labelKey: "key.guard" },
  { keys: ["Start"], labelKey: "key.pause" },
];

export function BannerLayer() {
  const { t } = useT();
  const banner = useGameStore((s) => s.banner);
  if (!banner) return null;
  const vars = banner.subVars
    ? Object.fromEntries(
        Object.entries(banner.subVars).map(([k, v]) => [k, typeof v === "object" ? t(v.key) : v]),
      )
    : undefined;
  const sub = banner.subKey ? t(banner.subKey, vars) : undefined;
  return (
    <div key={banner.id} className={`banner banner-${banner.kind}`} aria-live="polite">
      <div className="banner-text" data-text={banner.text}>{banner.text}</div>
      {sub ? <div className="banner-sub">{sub}</div> : null}
    </div>
  );
}

export function CutInLayer() {
  const { locale, t } = useT();
  const cutIn = useGameStore((s) => s.cutIn);
  if (!cutIn) return null;
  const f = FIGHTERS[cutIn.fighter];
  const portrait = cutIn.fighter === "yan" ? ART.portraitYan : ART.portraitLei;
  const Icon = f.element === "fire" ? FlameIcon : BoltIcon;
  const superNameEn = t(`fighter.${cutIn.fighter}.superNameEn`);
  return (
    <div key={cutIn.id} className={`cutin cutin-${f.element} cutin-${cutIn.side === 0 ? "left" : "right"}`} style={{ ["--accent" as string]: f.accent, ["--accent2" as string]: f.accent2 }}>
      <div className="cutin-bg" aria-hidden="true" />
      <div className="cutin-lines" aria-hidden="true" />
      <div className="cutin-portrait" style={{ backgroundImage: `url(${portrait})` }} />
      <div className="cutin-text">
        <div className="cutin-kicker">
          <Icon size={18} /> {t("cutin.kicker")}
          {locale === "zh" ? <span>{t("cutin.kickerSub")}</span> : null}
        </div>
        <div className="cutin-name">{t(`fighter.${cutIn.fighter}.superName`)}</div>
        {superNameEn ? <div className="cutin-en">{superNameEn}</div> : null}
        <div className="cutin-user">{t(`fighter.${cutIn.fighter}.tag`)}</div>
      </div>
    </div>
  );
}

export function FlashLayer() {
  const flash = useGameStore((s) => s.flash);
  if (!flash) return null;
  return <div key={flash.id} className={`screen-flash flash-${flash.kind}`} aria-hidden="true" />;
}

function KeyRow({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="key-row">
      <span className="key-row-keys">{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>
      <span className="key-row-label">{label}</span>
    </div>
  );
}

export function PauseOverlay() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const muted = useGameStore((s) => s.muted);
  const mode = useGameStore((s) => s.mode);
  const difficulty = useGameStore((s) => s.difficulty);
  const playerId = useGameStore((s) => s.playerId);
  const opponentId = useGameStore((s) => s.opponentId);
  if (phase !== "paused") return null;
  const p1Name = t(`fighter.${playerId}.name`);
  const p2Name = t(`fighter.${opponentId}.name`);
  const modeLabel = mode === "cpu" ? t("pause.modeCpu", { level: t(`difficulty.${difficulty}`) }) : t("pause.mode2p");
  return (
    <div className="overlay pause-overlay">
      <div className="pause-card">
        <div className="pause-head">
          <span className="pause-kicker">{t("pause.kicker")}</span>
          <h2>{t("pause.title")}</h2>
          <p>{t("pause.summary", { p1: p1Name, p2: p2Name, mode: modeLabel })}</p>
        </div>
        <div className="pause-actions">
          <button type="button" className="btn primary" onClick={() => togglePause()}><PlayIcon size={18} /> {t("pause.continue")} <kbd>Enter</kbd></button>
          <button type="button" className="btn" onClick={() => { togglePause(); retryMatch(); }}><RestartIcon size={18} /> {t("pause.restart")} <kbd>R</kbd></button>
          <button type="button" className="btn" onClick={() => setMuted(!muted)}><SoundIcon muted={muted} size={18} /> {muted ? t("pause.soundOn") : t("pause.soundOff")} <kbd>M</kbd></button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}><HomeIcon size={18} /> {t("pause.menu")} <kbd>Esc</kbd></button>
        </div>
        <div className="pause-controls">
          <div className="controls-col">
            <h3><span className="pc-dot p1" /> {t("pause.p1Heading", { name: p1Name })}</h3>
            {KEY_HINTS.map((h) => <KeyRow key={h.labelKey} keys={h.keys.map((k) => keyLabel(k, t))} label={t(h.labelKey)} />)}
            <p className="controls-note">{t("pause.note")}</p>
          </div>
          <div className="controls-col">
            {mode === "2p" ? (
              <>
                <h3><span className="pc-dot p2" /> {t("pause.p2Heading", { name: p2Name })}</h3>
                {P2_KEY_HINTS.map((h) => <KeyRow key={h.labelKey} keys={h.keys.map((k) => keyLabel(k, t))} label={t(h.labelKey)} />)}
              </>
            ) : (
              <>
                <h3><span className="pc-dot pad" /> {t("pause.padHeading")}</h3>
                {PAD_HINTS.map((h) => <KeyRow key={h.labelKey} keys={h.keys.map((k) => keyLabel(k, t))} label={t(h.labelKey)} />)}
                <p className="controls-note">{t("pause.padNote")}</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResultOverlay() {
  const { t } = useT();
  const phase = useGameStore((s) => s.phase);
  const result = useGameStore((s) => s.result);
  const resultReady = useGameStore((s) => s.resultReady);
  const mode = useGameStore((s) => s.mode);
  if (phase !== "over" || !result || !resultReady) return null;
  const winId = result.winner === 0 ? result.playerId : result.opponentId;
  const winF = FIGHTERS[winId];
  const face = winId === "yan" ? ART.faceYan : ART.faceLei;
  const Icon = winF.element === "fire" ? FlameIcon : BoltIcon;
  const winnerSide = result.winner === 0 ? "P1" : "P2";
  const score = { a: result.roundsWon[0], b: result.roundsWon[1] };
  const title = mode === "2p"
    ? t("result.title2p", { side: winnerSide, name: t(`fighter.${winId}.name`) })
    : result.playerWon ? t("result.titleWin") : t("result.titleLose");
  const subtitle = mode === "2p"
    ? t("result.sub2p", { winner: t(`fighter.${winId}.roman`), ...score })
    : result.playerWon
      ? t("result.subWin", score)
      : t("result.subLose", score);
  const difficultyLabel = t(`difficulty.${result.difficulty}`);
  const difficultyBonus = DIFFICULTY_LABEL[result.difficulty].bonus;

  return (
    <div className={`overlay result-overlay ${result.playerWon ? "is-win" : "is-lose"}`}>
      <div className="result-card" style={{ ["--accent" as string]: winF.accent, ["--accent2" as string]: winF.accent2 }}>
        <div className="result-top">
          <div className="result-face" style={{ backgroundImage: `url(${face})` }}>
            <span className="result-face-tag"><Icon size={15} /> {t(`fighter.${winId}.tag`)}</span>
          </div>
          <div className="result-heading">
            <div className="result-kicker">{result.perfect ? t("result.kickerPerfect") : t("result.kicker")}</div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
            <div className="result-score-row">
              <span className="result-score-label">{mode === "2p" ? t("result.scoreLabel2p") : t("result.scoreLabel")}</span>
              <b className="result-score">{result.score.toLocaleString("en-US")}</b>
            </div>
            {result.perfect ? <span className="perfect-badge">{t("result.perfectBadge")}</span> : null}
          </div>
        </div>

        <div className="result-stats">
          <div><span>{t("result.rounds")}</span><b>{result.roundsWon[0]} : {result.roundsWon[1]}</b></div>
          <div><span>{t("result.maxCombo")}</span><b>{t("result.comboValue", { n: result.maxCombo })}</b></div>
          <div><span>{mode === "2p" ? t("result.damageP1") : t("result.damage")}</span><b>{result.damageDealt}</b></div>
          <div><span>{t("result.hpLeft")}</span><b>{result.hpLeft}</b></div>
          <div><span>{t("result.time")}</span><b>{t("result.timeValue", { time: result.timeUsed })}</b></div>
          <div>
            <span>{mode === "cpu" ? t("result.difficulty") : t("result.mode")}</span>
            <b>
              {mode === "cpu"
                ? t("result.difficultyValue", { level: difficultyLabel, bonus: difficultyBonus })
                : t("result.mode2p")}
            </b>
          </div>
        </div>

        <div className="result-actions">
          <button type="button" className="btn primary big" onClick={() => startMatch()}><RestartIcon size={19} /> {t("result.again")} <kbd>Enter</kbd></button>
          <button type="button" className="btn" onClick={() => toMenu()}><HomeIcon size={18} /> {t("result.menu")} <kbd>Esc</kbd></button>
        </div>
        <div className="result-foot"><TrophyIcon size={15} /> {mode === "2p" ? t("result.foot2p") : t("result.footCpu")}</div>
      </div>
    </div>
  );
}

export { PauseIcon };
