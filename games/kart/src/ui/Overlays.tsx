/** 叠加层：倒计时 / 圈数 / 状态横幅、得分飘字、暂停面板、大奖赛单场结算与最终颁奖结算。 */
import { useEffect } from "react";
import { CC_BY_VALUE, CHAR_BY_ID, SPEED_DISPLAY, TRACK_BY_ID, formatTime, ordinal } from "../game/data";
import { charName, cupName, trackName, trackSub, useT } from "../game/i18n";
import { nextRace, restartCurrentRace, resume, retryRun, toMenu, toggleMute } from "../game/session";
import { useGame, type BannerTone } from "../game/store";
import { ArrowLeftIcon, CheckIcon, CoinIcon, PlayIcon, TrophyIcon } from "./Icons";

export function BannerLayer() {
  const banner = useGame((s) => s.banner);
  if (!banner) return null;
  if (banner.kind === "countdown") {
    return (
      <div key={banner.id} className={`banner banner--countdown tone-${banner.tone}`}>
        <div className="countdown-ring">
          <span>{banner.title}</span>
        </div>
        {banner.sub ? <p className="banner__sub">{banner.sub}</p> : null}
      </div>
    );
  }
  if (banner.kind === "go" || banner.kind === "rocket") {
    return (
      <div key={banner.id} className={`banner banner--go banner--${banner.kind} tone-${banner.tone}`}>
        <span className="banner__big">{banner.title}</span>
        {banner.sub ? <p className="banner__sub">{banner.sub}</p> : null}
      </div>
    );
  }
  return (
    <div key={banner.id} className={`banner banner--${banner.kind} tone-${banner.tone}`}>
      <span className="banner__big">{banner.title}</span>
      {banner.sub ? <p className="banner__sub">{banner.sub}</p> : null}
    </div>
  );
}

export function ToastLayer() {
  const toast = useGame((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => useGame.getState().clearToast(toast.id), 1800);
    return () => window.clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <div key={toast.id} className={`toast-chip tone-${toast.tone}`}>
      {toast.text}
    </div>
  );
}

export function PauseOverlay() {
  const { t } = useT();
  const phase = useGame((s) => s.phase);
  const screen = useGame((s) => s.screen);
  const muted = useGame((s) => s.muted);
  const setup = useGame((s) => s.setup);
  if (phase !== "paused") return null;
  const track = TRACK_BY_ID[setup.trackId];
  const trackLabel = trackName(setup.trackId, track?.name ?? "");
  return (
    <div className="modal-backdrop pause-backdrop">
      <div className="pause-card">
        <span className="kicker">{t("pause.kicker")}</span>
        <h2>{t("pause.title")}</h2>
        <p className="pause-sub">
          {t(screen === "countdown" ? "pause.subCountdown" : "pause.sub", { track: trackLabel, cc: setup.cc })}
        </p>
        <div className="pause-actions">
          <button type="button" className="cta cta--sm" onClick={resume}>
            <PlayIcon size={18} /><span className="cta__main">{t("pause.resume")}</span><span className="cta__sub">Esc / P</span>
          </button>
          <button type="button" className="btn-ghost" onClick={() => restartCurrentRace()}>
            {t("pause.restart")}
          </button>
          <button type="button" className="btn-ghost" onClick={() => { toggleMute(); }}>
            {muted ? t("common.unmute") : t("common.mute")}
          </button>
          <button type="button" className="btn-ghost" onClick={toMenu}>
            <ArrowLeftIcon size={16} /> {t("common.toMenu")}
          </button>
        </div>
        <div className="pause-keys">
          <span><kbd>W</kbd>/<kbd>↑</kbd> {t("key.throttle")}</span>
          <span><kbd>A</kbd><kbd>D</kbd> {t("key.steer")}</span>
          <span><kbd>S</kbd>/<kbd>↓</kbd> {t("key.brake")}</span>
          <span><kbd>{t("key.space")}</kbd> {t("key.drift")}</span>
          <span><kbd>E</kbd> {t("key.item")}</span>
          <span><kbd>Esc</kbd> {t("key.resume")}</span>
        </div>
      </div>
    </div>
  );
}

function PlaceBadge({ place }: { place: number }) {
  return (
    <div className={`place-badge place-${place}`}>
      <span className="place-badge__num">{place}</span>
      <span className="place-badge__ord">{ordinal(place).replace(String(place), "")}</span>
    </div>
  );
}

function colorOf(id: string): string {
  return CHAR_BY_ID[id]?.body ?? "#8b9bb4";
}

/** 大奖赛中间场次结算（phase 仍为 playing） */
export function RaceResultOverlay() {
  const { t } = useT();
  const screen = useGame((s) => s.screen);
  const phase = useGame((s) => s.phase);
  const rr = useGame((s) => s.raceResult);
  const raceIds = useGame((s) => s.raceIds);
  const raceIndex = useGame((s) => s.raceIndex);
  if (!rr || screen !== "raceResult" || phase !== "playing") return null;
  const nextId = raceIds[raceIndex + 1];
  const nextTrack = nextId ? TRACK_BY_ID[nextId] : null;
  const ptsMap = new Map(rr.standings.map((s) => [s.id, s]));
  return (
    <div className="modal-backdrop result-backdrop">
      <div className="result-card">
        <header className="result-head">
          <div>
            <span className="kicker">{t("result.raceKicker", { i: rr.raceIndex + 1, n: rr.raceCount, cc: rr.cc })}</span>
            <h2>{trackName(rr.trackId, rr.trackName)} <small>{cupName(TRACK_BY_ID[rr.trackId]?.cup ?? "lime")}</small></h2>
          </div>
          <div className="result-head__score">
            <span>{t("result.raceScore")}</span>
            <b>+{rr.playerScore.toLocaleString()}</b>
          </div>
        </header>

        <div className="result-hero">
          <PlaceBadge place={rr.playerPlace} />
          <div className="result-hero__text">
            <b>{rr.playerPlace === 1 ? t("result.hero1") : rr.playerPlace <= 3 ? t("result.heroTop3") : t("result.heroKeep")}</b>
            <span>
              {t("result.heroLine", {
                pts: rr.playerPoints,
                time: formatTime(rr.playerTime),
                lap: formatTime(rr.playerBestLap),
                record: rr.playerNewBestLap ? t("result.newLap") : "",
              })}
            </span>
          </div>
        </div>

        <div className="table-wrap">
          <table className="result-table">
            <thead>
              <tr>
                <th>{t("result.colPlace")}</th>
                <th>{t("result.colRacer")}</th>
                <th>{t("result.colTime")}</th>
                <th>{t("result.colBestLap")}</th>
                <th>{t("result.colRacePts")}</th>
                <th>{t("result.colTotalPts")}</th>
              </tr>
            </thead>
            <tbody>
              {rr.rows.map((r) => {
                const st = ptsMap.get(r.id);
                return (
                  <tr key={r.id} className={r.isPlayer ? "me" : ""}>
                    <td><b className="pos-chip">{r.place}</b></td>
                    <td><i className="dot" style={{ background: colorOf(r.id) }} />{charName(r.id, r.name)}{r.isPlayer ? <em>{t("common.you")}</em> : null}</td>
                    <td>{formatTime(r.finishTime)}</td>
                    <td>{formatTime(r.bestLap)}</td>
                    <td><b>+{r.points}</b></td>
                    <td><b>{st?.pts ?? r.points}</b></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <footer className="result-foot">
          <span className="result-next">
            {nextTrack ? <>{t("result.next")} <b>{trackName(nextTrack.id, nextTrack.name)}</b> <small>{trackSub(nextTrack.id, nextTrack.cup)}</small></> : null}
          </span>
          <div className="result-actions">
            <button type="button" className="btn-ghost" onClick={toMenu}><ArrowLeftIcon size={16} /> {t("common.toMenu")}</button>
            <button type="button" className="cta cta--sm" onClick={nextRace}>
              <span className="cta__main">{t("result.nextRace")}</span>
              <span className="cta__sub">Enter</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 26 }).map((_, i) => (
        <span key={i} style={{ ["--i" as string]: i }} />
      ))}
    </div>
  );
}

/** 最终结算 / 颁奖（单场完赛或大奖赛四场总成绩） */
export function FinalResultOverlay() {
  const { locale, t } = useT();
  const screen = useGame((s) => s.screen);
  const fr = useGame((s) => s.finalResult);
  const rr = useGame((s) => s.raceResult);
  const setup = useGame((s) => s.setup);
  if (!fr || !rr || screen !== "cupResult") return null;
  const cc = CC_BY_VALUE[fr.cc];
  const char = CHAR_BY_ID[fr.playerChar];
  const podium = fr.rows.slice(0, 3);
  const order = [1, 0, 2]; // 2nd, 1st, 3rd
  const isGp = fr.mode === "gp";
  const cup = cupName(fr.cupId, fr.cupName);
  const placeText = locale === "zh" ? fr.place : ordinal(fr.place);
  const title = isGp
    ? fr.place === 1
      ? t("final.gpChampion", { cup })
      : fr.place === 2
        ? t("final.gpRunnerUp", { cup })
        : fr.place === 3
          ? t("final.gpThird", { cup })
          : t("final.gpPlace", { cup, place: placeText })
    : fr.place === 1
      ? t("final.singleWinner")
      : fr.place === 2
        ? t("final.singleRunnerUp")
        : fr.place === 3
          ? t("final.singleThird")
          : t("final.singlePlace", { place: placeText });
  const ptsMap = new Map(fr.rows.map((r) => [r.id, r]));
  const charLabel = char ? charName(char.id, char.name) : fr.playerChar;
  const charTitle = char ? t(`char.${char.id}.title`) : "";
  return (
    <div className="modal-backdrop final-backdrop">
      <div className={`final-card ${fr.place <= 3 ? "is-podium" : ""}`}>
        {fr.place <= 3 ? <Confetti /> : null}
        <header className="final-head">
          <div>
            <span className="kicker">
              {isGp ? t("final.kickerGp") : t("final.kickerSingle")} · {t(`cc.${fr.cc}.name`)} · {trackName(rr.trackId, rr.trackName)}
            </span>
            <h2>{title}</h2>
            <p>{charLabel} · {charTitle} · {fr.place <= 3 ? t("final.onPodium") : t("final.nextTime")}</p>
          </div>
          {fr.newRecord ? <div className="record-badge"><TrophyIcon size={22} /><span>{t("final.newRecord")}</span></div> : null}
        </header>

        <div className="final-body">
          <div className="final-left">
            <div className="podium">
              {order.map((idx) => {
                const r = podium[idx];
                if (!r) return <div className="podium-slot" key={idx} />;
                const ch = CHAR_BY_ID[r.id];
                const name = charName(r.id, ch?.name ?? r.id);
                return (
                  <div className={`podium-slot rank-${idx}`} key={idx}>
                    <div className="podium-avatar" style={{ ["--c1" as string]: ch?.body ?? "#888", ["--c2" as string]: ch?.accent ?? "#fff" }}>
                      {name.slice(0, 1)}
                    </div>
                    <b>{name}</b>
                    <span>
                      {isGp ? t("final.pts", { pts: r.pts }) : t("final.plusPts", { pts: rr.rows.find((x) => x.id === r.id)?.points ?? 0 })}
                    </span>
                    <div className="podium-block"><em>{idx + 1}</em></div>
                  </div>
                );
              })}
            </div>
            <div className="final-place-row">
              <PlaceBadge place={fr.place} />
              <div className="final-stats">
                <div className="fstat fstat--big">
                  <span>{isGp ? t("final.gpScore") : t("final.raceScore")}</span>
                  <b>{fr.totalScore.toLocaleString()}</b>
                  {fr.newRecord ? (
                    <em>{fr.prevBest > 0 ? t("final.beatRecord", { prev: fr.prevBest.toLocaleString() }) : t("final.firstRecord")}</em>
                  ) : fr.prevBest > 0 ? (
                    <em>{t("final.prevBest", { prev: fr.prevBest.toLocaleString() })}</em>
                  ) : null}
                </div>
                <div className="fstat"><span>{t("final.bestLap")}</span><b>{formatTime(fr.bestLap)}</b></div>
                <div className="fstat"><span>{t("final.topSpeed")}</span><b>{Math.round(fr.topSpeed * SPEED_DISPLAY)} <i>km/h</i></b></div>
                <div className="fstat"><span>{t("final.drifts")}</span><b>{fr.totalDrifts}</b></div>
                <div className="fstat"><span>{t("final.tricks")}</span><b>{fr.totalTricks}</b></div>
                <div className="fstat"><span>{t("final.hits")}</span><b>{fr.totalHits}</b></div>
                <div className="fstat"><span>{t("final.coins")}</span><b><CoinIcon size={16} /> {fr.totalCoins}</b></div>
              </div>
            </div>
          </div>

          <div className="final-right">
            <div className="table-wrap">
              <table className="result-table final-table">
                <thead>
                  <tr>
                    <th>{t("result.colPlace")}</th>
                    <th>{t("result.colRacer")}</th>
                    {isGp ? <th>{t("final.colPerRace")}</th> : <th>{t("final.colTime")}</th>}
                    <th>{isGp ? t("final.colTotal") : t("final.colScore")}</th>
                  </tr>
                </thead>
                <tbody>
                  {fr.rows.map((r, rank) => {
                    const ch = CHAR_BY_ID[r.id];
                    const raceRow = rr.rows.find((x) => x.id === r.id);
                    const me = r.id === fr.playerChar && ptsMap.has(r.id);
                    return (
                      <tr key={r.id} className={me ? "me" : ""}>
                        <td><b className="pos-chip">{rank + 1}</b></td>
                        <td><i className="dot" style={{ background: colorOf(r.id) }} />{charName(r.id, ch?.name ?? r.id)}{me ? <em>{t("common.you")}</em> : null}</td>
                        {isGp ? (
                          <td className="pts-seq">{r.racePts.join(" · ")}</td>
                        ) : (
                          <td>{formatTime(raceRow?.finishTime ?? 0)}</td>
                        )}
                        <td><b>{isGp ? r.pts : raceRow?.points ?? 0}</b></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {isGp ? <p className="final-note">{t("final.note", { mul: cc.scoreMul })}</p> : null}
          </div>
        </div>

        <footer className="result-foot final-foot">
          <span className="result-next">
            {isGp
              ? t("final.cupBest", { score: Math.max(useGame.getState().records.cupBest[setup.cupId] ?? 0, fr.totalScore).toLocaleString() })
              : fr.newRecord
                ? <><CheckIcon size={14} /> {t("final.recordSaved")}</>
                : null}
          </span>
          <div className="result-actions">
            <button type="button" className="btn-ghost" onClick={toMenu}><ArrowLeftIcon size={16} /> {t("common.toMenu")}</button>
            <button type="button" className="cta cta--sm" onClick={retryRun}>
              <span className="cta__main">{isGp ? t("final.retryGp") : t("final.retrySingle")}</span>
              <span className="cta__sub">Enter</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

export function Overlays() {
  return (
    <>
      <BannerLayer />
      <ToastLayer />
      <PauseOverlay />
      <RaceResultOverlay />
      <FinalResultOverlay />
    </>
  );
}

export default Overlays;

export type { BannerTone };
