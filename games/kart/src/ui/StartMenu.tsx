/** 开屏菜单：ComfyUI 主视觉背景 + 模式 / 奖杯 / 赛道 / 车手 / 引擎级别选择 + 操作指南。 */
import { useCallback, useEffect, useState } from "react";
import { asset } from "../asset";
import {
  CC_CLASSES,
  CHARACTERS,
  CHAR_BY_ID,
  CUPS,
  CUP_BY_ID,
  CUP_ORDER,
  TRACK_BY_ID,
  formatTime,
} from "../game/data";
import { charName, cupName, trackName, trackSub, useT } from "../game/i18n";
import { ITEM_ORDER } from "../game/items";
import {
  selectCc,
  selectCharacter,
  selectCup,
  setMode as selectMode,
  selectTrack,
  startFromMenu,
  toggleAutoAccel,
  toggleMute,
  unlockAudio,
} from "../game/session";
import { getTrackRuntime } from "../game/runtime";
import { useGame } from "../game/store";
import { audio } from "../game/audio";
import type { CupId } from "../game/types";
import { BrandMark, CheckIcon, CoinIcon, CupIcon, ItemIcon, SoundOffIcon, SoundOnIcon, TrophyIcon } from "./Icons";
import { Minimap } from "./Minimap";

export function GuideModal({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div className="guide-backdrop" onPointerDown={onClose}>
      <div className="guide-modal" onPointerDown={(e) => e.stopPropagation()}>
        <header className="guide-modal__head">
          <div>
            <span className="guide-modal__kicker">{t("guide.kicker")}</span>
            <h2>{t("guide.title")}</h2>
          </div>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {t("guide.close")} <kbd>Esc</kbd>
          </button>
        </header>
        <div className="guide-modal__grid">
          <section className="guide-col">
            <h3>{t("guide.basics")}</h3>
            <ul className="keys-list">
              <li><span><kbd>W</kbd>/<kbd>↑</kbd></span><b>{t("guide.throttle")}</b><em>{t("guide.throttleDesc")}</em></li>
              <li><span><kbd>S</kbd>/<kbd>↓</kbd></span><b>{t("guide.brake")}</b><em>{t("guide.brakeDesc")}</em></li>
              <li><span><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd></span><b>{t("guide.steer")}</b><em>{t("guide.steerDesc")}</em></li>
              <li><span><kbd>{t("key.space")}</kbd>/<kbd>Shift</kbd></span><b>{t("guide.driftTrick")}</b><em>{t("guide.driftTrickDesc")}</em></li>
              <li><span><kbd>E</kbd>/<kbd>F</kbd></span><b>{t("guide.item")}</b><em>{t("guide.itemDesc")}</em></li>
              <li><span><kbd>C</kbd></span><b>{t("guide.reset")}</b><em>{t("guide.resetDesc")}</em></li>
              <li><span><kbd>Esc</kbd> / <kbd>P</kbd> · <kbd>M</kbd></span><b>{t("guide.pauseMute")}</b><em>{t("guide.pauseMuteDesc")}</em></li>
            </ul>
            <h3>{t("guide.driftTitle")}</h3>
            <ol className="rules-list">
              <li><i className="dot blue" />{t("guide.drift1")}</li>
              <li><i className="dot orange" />{t("guide.drift2")}</li>
              <li><i className="dot purple" />{t("guide.drift3")}</li>
              <li><i className="dot cyan" />{t("guide.drift4")}</li>
            </ol>
          </section>
          <section className="guide-col">
            <h3>{t("guide.trackTitle")}</h3>
            <div className="guide-cards">
              <div className="guide-card"><b>{t("guide.trackCoin")}</b><span>{t("guide.trackCoinDesc")}</span></div>
              <div className="guide-card"><b>{t("guide.trackBox")}</b><span>{t("guide.trackBoxDesc")}</span></div>
              <div className="guide-card"><b>{t("guide.trackPad")}</b><span>{t("guide.trackPadDesc")}</span></div>
              <div className="guide-card"><b>{t("guide.trackAnti")}</b><span>{t("guide.trackAntiDesc")}</span></div>
              <div className="guide-card"><b>{t("guide.trackEngine")}</b><span>{t("guide.trackEngineDesc")}</span></div>
            </div>
            <h3>{t("guide.itemsTitle")}</h3>
            <div className="items-grid">
              {ITEM_ORDER.map((id) => (
                <div className="item-row" key={id}>
                  <ItemIcon id={id} size={34} />
                  <div>
                    <b>{t(`item.${id}.name`)}</b>
                    <span>{t(`item.${id}.desc`)}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="stars" aria-label={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= value ? "on" : ""} />
      ))}
    </span>
  );
}

export function StartMenu() {
  const { locale, t } = useT();
  const setup = useGame((s) => s.setup);
  const records = useGame((s) => s.records);
  const muted = useGame((s) => s.muted);
  const [guideOpen, setGuideOpen] = useState(false);

  const cup = CUP_BY_ID[setup.cupId];
  const char = CHAR_BY_ID[setup.characterId] ?? CHARACTERS[0];
  const track = TRACK_BY_ID[setup.trackId] ?? TRACK_BY_ID[CUPS[0].tracks[0]];
  const cc = CC_CLASSES.find((c) => c.cc === setup.cc) ?? CC_CLASSES[1];

  const start = useCallback(() => {
    unlockAudio();
    audio.sfx("start");
    startFromMenu();
  }, []);

  const onCup = (id: CupId) => {
    unlockAudio();
    selectCup(id);
  };

  const cupBest = records.cupBest[setup.cupId];
  const ctaSub =
    setup.mode === "gp"
      ? `${cupName(cup.id)} · ${t("menu.gpSub")} · ${t(`cc.${cc.cc}.name`)} · ${t(`char.${char.id}.name`)}`
      : `${trackName(track.id)} · ${t(`cc.${cc.cc}.name`)} · ${t(`char.${char.id}.name`)}`;

  return (
    <div className={`menu ${locale === "en" ? "is-en" : ""}`} style={{ backgroundImage: `url(${asset("art/keyart.jpg")})` }}>
      <div className="menu__wash" aria-hidden="true" />

      <header className="menu__top">
        <div className="brand">
          <BrandMark size={40} />
          <div>
            <p className="brand__name">{t("brand.title")} <span>{t("brand.kicker")}</span></p>
            <p className="brand__sub">{t("brand.subtitle")}</p>
          </div>
        </div>
        <div className="menu__tools">
          <button type="button" className="pill-btn" onClick={() => setGuideOpen(true)}>
            {t("menu.guide")}
          </button>
          <button type="button" className="icon-pill" onClick={() => { unlockAudio(); toggleMute(); }} aria-label={muted ? t("common.unmute") : t("common.mute")}>
            {muted ? <SoundOffIcon size={18} /> : <SoundOnIcon size={18} />}
            <span>{muted ? t("common.muted") : t("common.sound")}</span>
          </button>
        </div>
      </header>

      <main className="menu__main">
        <section className="hero">
          <p className="hero__kicker"><span className="hero__dot" /> {t("menu.kicker")}</p>
          <h1 className="hero__logo">
            <span className="hero__logo-cn">{t("brand.title")}</span>
            <span className="hero__logo-en">
              {locale === "zh" ? <>COSMIC KART <b>GP</b></> : t("brand.subtitle")}
            </span>
          </h1>
          <p className="hero__tag">{t("menu.tag")}</p>
          <p className="hero__desc">{t("menu.desc")}</p>

          <div className="hero__cta">
            <button type="button" className="cta" onClick={start}>
              <span className="cta__main">{setup.mode === "gp" ? t("menu.startGp") : t("menu.startSingle")}</span>
              <span className="cta__sub">{ctaSub}</span>
            </button>
            <div className="record">
              <span className="record__label"><TrophyIcon size={18} /> {t("menu.best")}</span>
              <b className="record__score">{records.bestScore > 0 ? records.bestScore.toLocaleString() : "—"}</b>
              <span className="record__sub">
                {t("menu.recordSub", { wins: records.wins, races: records.races })}
                {cupBest ? ` · ${t("menu.cupBestInline", { score: cupBest.toLocaleString() })}` : ""}
              </span>
            </div>
          </div>
        </section>

        <aside className="setup">
          <div className="setup__head">
            <div className="seg" role="tablist" aria-label={t("menu.modeAria")}>
              <button type="button" className={setup.mode === "gp" ? "on" : ""} onClick={() => { unlockAudio(); selectMode("gp"); }} title={t("menu.modeGpDesc")}>
                {t("menu.modeGp")} <small>{t("menu.modeGpSub")}</small>
              </button>
              <button type="button" className={setup.mode === "single" ? "on" : ""} onClick={() => { unlockAudio(); selectMode("single"); }} title={t("menu.modeSingleDesc")}>
                {t("menu.modeSingle")} <small>{t("menu.modeSingleSub")}</small>
              </button>
            </div>
            <div className="cc-pills" aria-label={t("menu.ccAria")}>
              {CC_CLASSES.map((c) => (
                <button
                  key={c.cc}
                  type="button"
                  className={`cc-pill ${setup.cc === c.cc ? "on" : ""}`}
                  style={{ ["--cc" as string]: c.color }}
                  onClick={() => { unlockAudio(); selectCc(c.cc); }}
                  title={t(`cc.${c.cc}.desc`)}
                >
                  <b>{c.cc}cc</b>
                  <span>{t(`cc.${c.cc}.tier`)}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="setup__body">
            {setup.mode === "gp" ? (
              <div className="cups" role="tablist" aria-label={t("menu.cupsAria")}>
                {CUP_ORDER.map((id) => {
                  const c = CUP_BY_ID[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`cup-card ${setup.cupId === id ? "on" : ""}`}
                      onClick={() => onCup(id)}
                      style={{ ["--cup" as string]: c.color, ["--cup2" as string]: c.color2 }}
                      title={t(`cup.${id}.tagline`)}
                    >
                      <img src={asset(c.image)} alt="" draggable={false} />
                      <span className="cup-card__shade" />
                      <span className="cup-card__name"><CupIcon id={id} size={18} /> {cupName(id)}</span>
                      <span className="cup-card__en">{t(`cup.${id}.en`)}</span>
                      {setup.cupId === id ? <span className="cup-card__check"><CheckIcon size={13} /></span> : null}
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="cup-tabs">
                  {CUP_ORDER.map((id) => (
                    <button key={id} type="button" className={setup.cupId === id ? "on" : ""} onClick={() => onCup(id)} style={{ ["--cup" as string]: CUP_BY_ID[id].color }}>
                      <CupIcon id={id} size={16} /> {cupName(id)}
                    </button>
                  ))}
                </div>
                <div className="tracks">
                  {cup.tracks.map((tid) => {
                    const trk = TRACK_BY_ID[tid];
                    const tr = getTrackRuntime(tid);
                    const lapRec = records.bestLapByTrack[tid] ?? 0;
                    return (
                      <button
                        key={tid}
                        type="button"
                        className={`track-card ${setup.trackId === tid ? "on" : ""}`}
                        onClick={() => { unlockAudio(); selectTrack(tid); }}
                        style={{ ["--t1" as string]: themeA(trk.theme), ["--t2" as string]: themeB(trk.theme) }}
                        title={t(`track.${tid}.blurb`)}
                      >
                        <span className="track-card__map"><Minimap tr={tr} size={54} accent={themeA(trk.theme)} /></span>
                        <span className="track-card__text">
                          <b>{trackName(tid)}</b>
                          <em>{trackSub(tid, trk.cup)}</em>
                          <small>
                            {lapRec > 0
                              ? t("menu.bestLap", { time: formatTime(lapRec) })
                              : t("menu.laps", { stars: `${"★".repeat(trk.difficulty)}${"☆".repeat(3 - trk.difficulty)}`, n: trk.laps })}
                          </small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="chars" role="radiogroup" aria-label={t("menu.racersAria")}>
              {CHARACTERS.map((c) => {
                const name = charName(c.id, c.name);
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={setup.characterId === c.id}
                    className={`char-chip ${setup.characterId === c.id ? "on" : ""}`}
                    onClick={() => { unlockAudio(); selectCharacter(c.id); }}
                    style={{ ["--c1" as string]: c.body, ["--c2" as string]: c.fur, ["--c3" as string]: c.accent }}
                  >
                    <span className="char-chip__face">{name.slice(0, 1)}</span>
                    <span className="char-chip__name">{name}</span>
                  </button>
                );
              })}
            </div>

            <div className="charinfo" style={{ ["--c1" as string]: char.body, ["--c2" as string]: char.accent }}>
              <div className="charinfo__who">
                <b>{charName(char.id, char.name)} <small>{t(`char.${char.id}.title`)}</small></b>
                <span>{t(`char.${char.id}.blurb`)}</span>
              </div>
              <div className="charinfo__stats">
                {(
                  [
                    ["stat.speed", char.stars.speed],
                    ["stat.accel", char.stars.accel],
                    ["stat.handling", char.stars.handling],
                    ["stat.drift", char.stars.drift],
                    ["stat.weight", char.stars.weight],
                  ] as const
                ).map(([labelKey, v]) => (
                  <div className="stat" key={labelKey}>
                    <span>{t(labelKey)}</span>
                    <span className="stat__bar"><i style={{ width: `${v * 20}%` }} /></span>
                    <Stars value={v} />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="setup__foot">
            <button type="button" className={`toggle-btn ${setup.autoAccel ? "on" : ""}`} onClick={() => { unlockAudio(); toggleAutoAccel(); }} aria-pressed={setup.autoAccel}>
              <span className="toggle-btn__dot" />
              {t("menu.autoAccel")} {setup.autoAccel ? t("common.on") : t("common.off")}
            </button>
            <span className="setup__note">{t(`cc.${cc.cc}.desc`)} · {t("menu.scoreMul", { mul: cc.scoreMul })}</span>
          </div>
        </aside>
      </main>

      <footer className="menu__foot">
        <span><kbd>Enter</kbd> {t("menu.footStart")}</span>
        <span><kbd>A</kbd><kbd>D</kbd> {t("key.steer")}</span>
        <span><kbd>{t("key.space")}</kbd> {t("key.drift")}</span>
        <span><kbd>E</kbd> {t("key.item")}</span>
        <span><kbd>Esc</kbd> {t("common.pause")}</span>
        <span className="menu__foot-right"><CoinIcon size={14} /> ACE-STEP BGM · COMFYUI ART · REACT THREE FIBER</span>
      </footer>

      {guideOpen ? <GuideModal onClose={() => setGuideOpen(false)} /> : null}
    </div>
  );
}

/* 赛道主题代表色（卡片描边） */
const THEME_COLORS: Record<string, [string, string]> = {
  meadow: ["#5ed44a", "#ffd23f"], beach: ["#22d3ee", "#ff9f43"], candy: ["#ff6fb5", "#ffe066"], flower: ["#ffd23f", "#ff7eb6"],
  volcano: ["#ff7a2f", "#ffd23f"], desert: ["#ffb347", "#38bdf8"], ice: ["#35d6ff", "#b388ff"], neon: ["#ff3fae", "#35e6ff"],
  sky: ["#5eead4", "#c084fc"], ocean: ["#22d3ee", "#ff9a6b"], factory: ["#ffb020", "#35e6ff"], space: ["#7cd8ff", "#b388ff"],
  starway: ["#35e6ff", "#ff5ad1"], aurora: ["#5ef0c9", "#b388ff"], sakura: ["#ff7aa8", "#ffd23f"], rainbow: ["#ffd23f", "#35e6ff"],
};
function themeA(theme: string): string {
  return THEME_COLORS[theme]?.[0] ?? "#35e6ff";
}
function themeB(theme: string): string {
  return THEME_COLORS[theme]?.[1] ?? "#ffd23f";
}

export default StartMenu;
