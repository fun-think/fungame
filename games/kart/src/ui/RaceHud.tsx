/** 比赛 HUD：名次 / 圈数 / 计时 / 得分、道具槽与轮盘、金币、排行塔、小地图、速度与漂移蓄力、状态提示与屏幕闪光。 */
import { useEffect, useRef, useState } from "react";
import { CC_BY_VALUE, formatTime, ordinal } from "../game/data";
import { charName, trackName, useT } from "../game/i18n";
import { feel, type FlashInfo } from "../game/feel";
import { ITEM_ORDER } from "../game/items";
import { pauseOrResume } from "../game/session";
import { useGame } from "../game/store";
import { getTrackRuntime } from "../game/runtime";
import { CoinIcon, ItemIcon, PauseIcon } from "./Icons";
import { Minimap } from "./Minimap";

function RouletteIcon({ size }: { size: number }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * ITEM_ORDER.length));
  useEffect(() => {
    const t = window.setInterval(() => setI((v) => (v + 1 + Math.floor(Math.random() * 3)) % ITEM_ORDER.length), 65);
    return () => window.clearInterval(t);
  }, []);
  return <ItemIcon id={ITEM_ORDER[i]} size={size} />;
}

export function FlashLayer() {
  const [flash, setFlash] = useState<FlashInfo | null>(null);
  useEffect(() => {
    let raf = 0;
    let lastId = -1;
    const loop = () => {
      const f = feel.flash;
      if (f && f.id !== lastId) {
        lastId = f.id;
        setFlash(f);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  if (!flash) return null;
  return <div key={flash.id} className={`screen-flash screen-flash--${flash.kind}`} />;
}

function placeClass(place: number): string {
  if (place === 1) return "p1";
  if (place === 2) return "p2";
  if (place === 3) return "p3";
  return "pn";
}

export function RaceHud() {
  const { t } = useT();
  const hud = useGame((s) => s.hud);
  const setup = useGame((s) => s.setup);
  const screen = useGame((s) => s.screen);
  const phase = useGame((s) => s.phase);
  const isTouch = useGame((s) => s.isTouch);
  const muted = useGame((s) => s.muted);
  const liveScore = useGame((s) => s.liveScore);
  const prevPlace = useRef(0);
  const [placePop, setPlacePop] = useState(0);

  useEffect(() => {
    if (hud && hud.place !== prevPlace.current) {
      const prev = prevPlace.current;
      prevPlace.current = hud.place;
      if (prev > 0 && prev !== hud.place) setPlacePop((v) => v + 1);
    }
  }, [hud]);

  if (!hud) return null;
  const trackId = setup.trackId;
  const tr = getTrackRuntime(trackId);
  const cc = CC_BY_VALUE[setup.cc];
  const boosting = hud.boostTime > 0 || hud.starTime > 0;
  const sorted = [...hud.racers].sort((a, b) => a.place - b.place);
  const driftFill = Math.min(1, hud.driftCharge / 2.6);
  const driftColor = hud.driftTier >= 3 ? "#c084fc" : hud.driftTier === 2 ? "#fb923c" : hud.driftTier === 1 ? "#38bdf8" : "#e2e8f0";
  const showDrift = hud.drifting || hud.driftCharge > 0.02;
  const counting = screen === "countdown";
  const showHud = phase === "playing" && (screen === "racing" || screen === "countdown");

  return (
    <>
      {/* 屏幕闪光与速度线 */}
      <div className={`hud-fx ${boosting && !counting ? "is-boost" : ""} ${hud.starTime > 0 ? "is-star" : ""}`} aria-hidden="true">
        <div className="speedlines" />
        <div className="hud-fx__vignette" />
      </div>
      <FlashLayer />

      {showHud || phase === "paused" ? (
        <div className={`hud ${isTouch ? "is-touch" : ""} ${phase === "paused" ? "is-paused" : ""}`}>
          {/* 左上：名次 / 圈数 / 时间 / 得分 */}
          <div className="hud-tl">
            <div className={`pos-badge ${placeClass(hud.place)}`} key={placePop}>
              <span className="pos-badge__num">{hud.place}</span>
              <span className="pos-badge__ord">{ordinal(hud.place).replace(String(hud.place), "")}</span>
              <span className="pos-badge__total">/ {hud.totalRacers}</span>
            </div>
            <div className="hud-pills">
              <div className={`lap-pill ${hud.finalLap ? "is-final" : ""}`}>
                <span>LAP</span>
                <b>{hud.lap}<i>/{hud.totalLaps}</i></b>
              </div>
              <div className="time-pill">
                <span>TIME</span>
                <b>{formatTime(hud.raceTime)}</b>
              </div>
              <div className="score-pill">
                <span>SCORE</span>
                <b>{liveScore.toLocaleString()}</b>
                {hud.bestLap ? <em>{t("hud.bestLap", { time: formatTime(hud.bestLap) })}</em> : null}
              </div>
            </div>
          </div>

          {/* 顶部中央：道具槽 + 金币 */}
          <div className="hud-tc">
            <div className={`item-slot ${hud.item ? "has-item" : ""} ${hud.roulette > 0 ? "is-rolling" : ""}`}>
              <div className="item-slot__box">
                {hud.roulette > 0 ? <RouletteIcon size={isTouch ? 52 : 64} /> : hud.item ? <ItemIcon id={hud.item} size={isTouch ? 54 : 66} /> : null}
                {hud.item === "triple" && hud.itemCount > 1 ? <span className="item-slot__count">×{hud.itemCount}</span> : null}
              </div>
              <div className="item-slot__hint">
                {hud.roulette > 0 ? t("hud.rolling") : hud.item ? (isTouch ? t("hud.useItemTouch") : t("hud.useItemKey")) : t("hud.getItem")}
              </div>
            </div>
            <div className="coins-chip">
              <CoinIcon size={22} />
              <b>×{hud.coins}</b>
              <span className="coins-pips">
                {Array.from({ length: 10 }).map((_, i) => (
                  <i key={i} className={i < hud.coins ? "on" : ""} />
                ))}
              </span>
            </div>
            {hud.targeting && hud.spinTime <= 0 ? <div className="warn-chip">{t("hud.locked")}</div> : null}
            {hud.wrongWay > 0.55 && screen === "racing" ? (
              <div className="warn-chip warn-chip--hint">{setup.autoAccel ? t("hud.goHintAuto") : t("hud.goHint")}</div>
            ) : null}
          </div>

          {/* 右上：小工具 + 排行塔 */}
          <div className="hud-tr">
            <div className="hud-tools">
              <button type="button" className="hud-tool" onClick={pauseOrResume} aria-label={t("common.pause")}>
                <PauseIcon size={16} />
              </button>
              <span className={`hud-mute ${muted ? "off" : ""}`}>{muted ? t("common.muted") : t("common.sound")}</span>
            </div>
            <div className="tower">
              {sorted.map((r) => (
                <div key={r.id} className={`tower-row ${r.isPlayer ? "me" : ""} ${r.finished ? "done" : ""}`}>
                  <span className="tower-pos">{r.place}</span>
                  <i className="tower-dot" style={{ background: r.color }} />
                  <span className="tower-name">{charName(r.id, r.name)}</span>
                  {r.isPlayer ? <em>{t("common.you")}</em> : null}
                </div>
              ))}
            </div>
          </div>

          {/* 左下：小地图 */}
          <div className="hud-map">
            <Minimap
              tr={tr}
              size={isTouch ? 112 : 148}
              accent={cc.color}
              dots={hud.racers.map((r) => ({ s: r.s, color: r.color, isPlayer: r.isPlayer }))}
            />
            <span className="hud-map__label">{trackName(tr.def.id, tr.def.name)}</span>
          </div>

          {/* 右下：速度 / 状态 / 漂移蓄力 */}
          <div className="hud-br">
            {showDrift ? (
              <div className="drift-meter" style={{ ["--dc" as string]: driftColor }}>
                <span className="drift-meter__label">
                  {t("hud.driftCharge")} <b>{hud.driftTier >= 3 ? t("hud.driftPurple") : hud.driftTier === 2 ? t("hud.driftOrange") : hud.driftTier === 1 ? t("hud.driftBlue") : t("hud.driftCharging")}</b>
                </span>
                <span className="drift-meter__bar">
                  <i style={{ width: `${driftFill * 100}%` }} />
                  <em className="m1" /><em className="m2" /><em className="m3" />
                </span>
              </div>
            ) : null}
            <div className="status-chips">
              {hud.anti ? <span className="schip cyan">{t("hud.anti")}</span> : null}
              {hud.gliding ? <span className="schip sky">{t("hud.gliding")}</span> : null}
              {hud.airborne && !hud.gliding ? <span className="schip gold">{t("hud.airborne")}</span> : null}
              {hud.starTime > 0 ? <span className="schip gold">{t("hud.star", { t: hud.starTime.toFixed(1) })}</span> : null}
              {hud.boostTime > 0 ? <span className="schip orange">{t("hud.boost")}</span> : null}
              {hud.shockTime > 0 ? <span className="schip purple">{t("hud.shock", { t: hud.shockTime.toFixed(1) })}</span> : null}
            </div>
            <div className="speedo">
              <b className="speedo__num">{hud.speedKmh}</b>
              <span className="speedo__unit">km/h</span>
              <span className={`speedo__cc ${hud.boostTime > 0 ? "is-boost" : ""}`}>{setup.cc}cc</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default RaceHud;
