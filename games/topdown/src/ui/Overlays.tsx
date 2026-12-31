/** 全屏浮层：升级三选一、暂停菜单、胜利 / 失败结算。 */
import { PASSIVE_MAX, RUN_DURATION, UPGRADE_DEFS, WEAPON_IDS, WEAPON_MAX, type PassiveId, type UpgradeId, type WeaponId } from "../game/constants";
import { useT } from "../game/i18n";
import { chooseCard, retryRun, setMuted, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { ArrowRightIcon, BurstIcon, HomeIcon, RestartIcon, SoundIcon } from "./icons";

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

function isWeapon(id: UpgradeId): id is WeaponId {
  return (WEAPON_IDS as UpgradeId[]).includes(id);
}

function maxLevelOf(id: UpgradeId): number {
  return isWeapon(id) ? WEAPON_MAX : PASSIVE_MAX[id as PassiveId];
}

function CardPips({ level, max, color }: { level: number; max: number; color: string }) {
  return (
    <span className="pips card-pips" aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <i key={i} style={{ background: i < level ? color : undefined }} />
      ))}
    </span>
  );
}

function LevelUpOverlay() {
  const { t } = useT();
  const cards = useGameStore((s) => s.cards);
  const level = useGameStore((s) => s.level);
  const pending = useGameStore((s) => s.pendingLevelUps);

  return (
    <div className="overlay levelup" role="dialog" aria-modal="true" aria-label={t("levelup.aria")}>
      <div className="levelup-glow" aria-hidden="true" />
      <div className="levelup-inner">
        <div className="levelup-head">
          <div className="levelup-kicker">
            <span className="kicker-line" />
            {t("levelup.kicker", { level })}
            <span className="kicker-line" />
          </div>
          <h2>{t("levelup.title")}</h2>
          <p>
            {t("levelup.press")} <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> {t("levelup.orClick")}
            {pending > 1 ? (
              <span className="pending-chip">
                {pending - 1 === 1 ? t("levelup.pendingOne") : t("levelup.pending", { n: pending - 1 })}
              </span>
            ) : null}
          </p>
        </div>

        <div className="cards">
          {cards.map((card, i) => {
            const def = UPGRADE_DEFS[card.id];
            const weapon = isWeapon(card.id);
            const max = maxLevelOf(card.id);
            const desc = weapon ? t(`upgrade.${card.id}.desc.${card.level}`) : t(`upgrade.${card.id}.desc`);
            return (
              <button
                key={`${card.id}-${card.level}`}
                type="button"
                className={`pick-card ${weapon ? "weapon" : "passive"} ${card.isNew ? "is-new" : ""} ${card.level >= max ? "is-max" : ""}`}
                style={{ ["--cc" as string]: def.color, animationDelay: `${i * 70}ms` }}
                onClick={() => chooseCard(i)}
              >
                <span className="pick-key">{i + 1}</span>
                <span className="pick-tag">{card.isNew ? t("card.tagNew") : weapon ? t("card.tagWeapon") : t("card.tagPassive")}</span>
                <span className="pick-ico">
                  <span>{t(`upgrade.${card.id}.icon`)}</span>
                </span>
                <span className="pick-name">{t(`upgrade.${card.id}.name`)}</span>
                <span className="pick-en">{t(`upgrade.${card.id}.tag`)}</span>
                <CardPips level={card.level} max={max} color={def.color} />
                <span className="pick-desc">{desc}</span>
                <span className="pick-foot">
                  {card.isNew ? t("card.unlock") : t("card.level", { from: card.level - 1, to: card.level })}
                  {card.level >= max ? " · MAX" : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const CONTROL_IDS = [0, 1, 2, 3, 4, 5] as const;

function PauseOverlay() {
  const { t } = useT();
  const muted = useGameStore((s) => s.muted);
  const level = useGameStore((s) => s.level);
  const time = useGameStore((s) => s.time);
  const score = useGameStore((s) => s.score);
  const kills = useGameStore((s) => s.kills);
  const weapons = useGameStore((s) => s.weapons);
  const passives = useGameStore((s) => s.passives);
  const passiveEntries = (Object.entries(passives) as [PassiveId, number][]).filter(([, v]) => v > 0);

  return (
    <div className="overlay pause" role="dialog" aria-modal="true" aria-label={t("pause.aria")}>
      <div className="panel pause-panel">
        <div className="panel-kicker">{t("pause.kicker")}</div>
        <h2 className="panel-title">{t("pause.title")}</h2>
        <p className="panel-sub">
          {t("pause.sub", { level, time: fmtTime(time), kills, score: fmtNum(score) })}
        </p>

        <div className="pause-build">
          <span className="build-label">{t("pause.build")}</span>
          <div className="build-items">
            {WEAPON_IDS.filter((id) => weapons[id] > 0).map((id) => (
              <span key={id} className="build-chip" style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
                <i>{t(`upgrade.${id}.icon`)}</i>
                {t(`upgrade.${id}.name`)} <b>Lv.{weapons[id]}</b>
              </span>
            ))}
            {passiveEntries.map(([id, lv]) => (
              <span key={id} className="build-chip passive" style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
                <i>{t(`upgrade.${id}.icon`)}</i>
                {t(`upgrade.${id}.name`)} <b>Lv.{lv}</b>
              </span>
            ))}
          </div>
        </div>

        <div className="pause-actions">
          <button type="button" className="btn primary" onClick={() => togglePause()}>
            <ArrowRightIcon size={18} />
            {t("pause.resume")}
            <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn" onClick={() => retryRun()}>
            <RestartIcon size={17} />
            {t("pause.restart")}
            <kbd>R</kbd>
          </button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}>
            <HomeIcon size={17} />
            {t("pause.menu")}
          </button>
          <button type="button" className="btn ghost" onClick={() => setMuted(!muted)}>
            <SoundIcon size={17} muted={muted} />
            {muted ? t("pause.soundOn") : t("pause.mute")}
            <kbd>M</kbd>
          </button>
        </div>

        <div className="pause-controls">
          {CONTROL_IDS.map((i) => (
            <div key={i} className="ctrl-row">
              <span>{t(`controls.${i}.key`)}</span>
              <b>{t(`controls.${i}.desc`)}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ResultOverlay() {
  const { t } = useT();
  const result = useGameStore((s) => s.result);
  if (!result) return null;
  const victory = result.victory;
  const title = victory ? t("result.titleWin") : t("result.titleLose");
  const kicker = victory ? t("result.kickerWin") : t("result.kickerLose");
  const reason =
    result.reason === "boss"
      ? t("result.reasonBoss")
      : result.reason === "dawn"
        ? t("result.reasonDawn")
        : t("result.reasonDead", { time: fmtTime(result.time) });
  const passiveEntries = (Object.entries(result.passives) as [PassiveId, number][]).filter(([, v]) => v > 0);
  const remaining = Math.max(0, RUN_DURATION - result.time);

  return (
    <div className={`overlay result ${victory ? "win" : "lose"}`} role="dialog" aria-modal="true" aria-label={t("result.aria")}>
      <div className="panel result-panel">
        <div className="result-burst" aria-hidden="true">
          <BurstIcon size={46} />
        </div>
        <div className="panel-kicker">{kicker}</div>
        <h2 className="result-title">{title}</h2>
        <p className="result-reason">{reason}</p>

        <div className="result-score-wrap">
          <span className="result-score-label">{t("result.scoreLabel")}</span>
          <div className="result-score">{fmtNum(result.score)}</div>
          <div className="result-score-meta">
            {result.newBest ? (
              <span className="record-badge">{t("result.record")}</span>
            ) : (
              <span>{t("result.best", { best: fmtNum(result.best) })}</span>
            )}
            {victory && result.reason === "boss" ? (
              <span className="bonus-chip">
                {t("result.earlyBonus", { bonus: fmtNum(Math.round(remaining * 12)) })}
              </span>
            ) : null}
          </div>
        </div>

        <div className="result-stats">
          <div><span>{t("result.kills")}</span><b>{result.kills}</b></div>
          <div><span>{t("result.maxCombo")}</span><b>{result.maxCombo}</b></div>
          <div><span>{t("result.time")}</span><b>{fmtTime(result.time)}</b></div>
          <div><span>{t("result.level")}</span><b>LV {result.level}</b></div>
          <div><span>{t("result.damage")}</span><b>{fmtNum(result.damageDealt)}</b></div>
          <div><span>{t("result.ults")}</span><b>{result.ultUses}</b></div>
        </div>

        <div className="result-extra">
          <span>{t("result.elites")} <b>{result.elitesKilled}</b></span>
          <span>{t("result.bosses")} <b>{result.bossesKilled}</b></span>
          <span>{t("result.taken")} <b>{fmtNum(result.damageTaken)}</b></span>
          <span>{t("result.cards")} <b>{result.cardsTaken}</b></span>
        </div>

        <div className="result-build">
          {WEAPON_IDS.filter((id) => result.weapons[id] > 0).map((id) => (
            <span key={id} className={`build-chip ${result.weapons[id] >= WEAPON_MAX ? "maxed" : ""}`} style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
              <i>{t(`upgrade.${id}.icon`)}</i>
              {t(`upgrade.${id}.name`)} <b>Lv.{result.weapons[id]}</b>
            </span>
          ))}
          {passiveEntries.map(([id, lv]) => (
            <span key={id} className="build-chip passive" style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
              <i>{t(`upgrade.${id}.icon`)}</i>
              {t(`upgrade.${id}.name`)} <b>Lv.{lv}</b>
            </span>
          ))}
        </div>

        <div className="result-actions">
          <button type="button" className="btn primary big" onClick={() => retryRun()}>
            <RestartIcon size={19} />
            {t("result.again")}
            <kbd>Enter</kbd>
          </button>
          <button type="button" className="btn ghost big" onClick={() => toMenu()}>
            <HomeIcon size={18} />
            {t("result.menu")}
            <kbd>Esc</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const levelUpOpen = useGameStore((s) => s.levelUpOpen);

  if (phase === "playing" && levelUpOpen) return <LevelUpOverlay />;
  if (phase === "paused") return <PauseOverlay />;
  if (phase === "over") return <ResultOverlay />;
  return null;
}
