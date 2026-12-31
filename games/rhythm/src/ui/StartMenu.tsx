/** 开屏菜单：ComfyUI 主视觉 + 三首曲目卡片（封面 / BPM / 难度 / 最高纪录）+ 难度切换 + 登台指南。 */
import { assetUrl } from "../game/chart";
import { LANE_COLORS, LANE_KEYS } from "../game/constants";
import { i18n, useT } from "../game/i18n";
import { recordKey } from "../game/records";
import { selectDifficulty, selectSong, setMuted, setOffset, startSelected } from "../game/session";
import { useGameStore } from "../game/store";
import type { Difficulty } from "../game/types";
import { TEX } from "../scene/assets";
import { NoteIcon, SoundIcon, StarIcon } from "./icons";

function fmtScore(n: number): string {
  return n.toLocaleString("en-US");
}

function fmtTime(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function Pips({ level, max = 6 }: { level: number; max?: number }) {
  const { t } = useT();
  return (
    <span className="pips" aria-label={t("pips.aria", { level })}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < level ? "on" : ""} />
      ))}
    </span>
  );
}

export function StartMenu() {
  const { locale, t } = useT();
  const songs = useGameStore((s) => s.songs);
  const songsReady = useGameStore((s) => s.songsReady);
  const songsError = useGameStore((s) => s.songsError);
  const songId = useGameStore((s) => s.songId);
  const difficulty = useGameStore((s) => s.difficulty);
  const records = useGameStore((s) => s.records);
  const muted = useGameStore((s) => s.muted);
  const loading = useGameStore((s) => s.loading);
  const offset = useGameStore((s) => s.offset);
  const song = songs.find((x) => x.id === songId) ?? songs[0] ?? null;
  const meta = song?.charts.find((c) => c.difficulty === difficulty) ?? null;
  const laneNames = [0, 1, 2, 3].map((i) => t(`lane.${i}`)).join(" / ");
  const selectedSongTitle = song ? (locale === "zh" ? song.title : song.titleEn || song.title) : null;

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${TEX.backdrop})` }} data-locale={locale}>
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-bg-notes" aria-hidden="true">
        {LANE_COLORS.map((c, i) => (
          <span key={i} style={{ background: c, animationDelay: `${i * 0.7}s`, left: `${18 + i * 22}%` }} />
        ))}
      </div>

      <header className="menu-top">
        <div className="brand">
          <div className="brand-mark">
            <StarIcon />
          </div>
          <div>
            <p className="brand-eyebrow">{t("brand.eyebrow")}</p>
            <h1>
              {t("brand.titleLead")}
              <span>{t("brand.titleAccent")}</span>
            </h1>
            <p className="brand-en">{t("brand.subtitle")}</p>
          </div>
        </div>
        <div className="menu-tools">
          <div className="offset-tool" title={t("menu.offsetTitle")}>
            <span>{t("menu.offset")}</span>
            <button onClick={() => setOffset(offset - 0.01)} aria-label={t("menu.offsetEarlier")}>
              −
            </button>
            <b>
              {offset >= 0 ? "+" : ""}
              {Math.round(offset * 1000)}ms
            </b>
            <button onClick={() => setOffset(offset + 0.01)} aria-label={t("menu.offsetLater")}>
              +
            </button>
          </div>
          <button
            className="sound-btn"
            onClick={() => setMuted(!muted)}
            aria-label={muted ? t("menu.soundOffAria") : t("menu.soundOnAria")}
          >
            <SoundIcon muted={muted} />
            {muted ? t("menu.soundOff") : t("menu.soundOn")}
          </button>
        </div>
      </header>

      <div className="menu-grid">
        <section className="menu-left">
          <p className="menu-tagline">{t("menu.tagline")}</p>
          <p className="menu-blurb">
            {t("menu.blurb1")}
            <b>D F J K</b>
            {t("menu.blurb2")}
            <b>{t("menu.keySpace")}</b>
            {t("menu.blurb3")}
            <b>FEVER ×2</b>
            {t("menu.blurb4")}
          </p>

          <div className="song-list" role="listbox" aria-label={t("menu.songListAria")}>
            {!songsReady && !songsError ? (
              <div className="song-loading">{t("menu.songLoading")}</div>
            ) : songsError ? (
              <div className="song-error">{t("menu.songError", { error: songsError })}</div>
            ) : (
              songs.map((s, idx) => {
                const sel = s.id === songId;
                const bestEasy = records[recordKey(s.id, "easy")];
                const bestHard = records[recordKey(s.id, "hard")];
                const title = locale === "zh" ? s.title : s.titleEn || s.title;
                const tagKey = `song.${s.id}.tag`;
                const tag = i18n.has(tagKey) ? t(tagKey) : locale === "zh" ? s.titleEn : "";
                const hintKey = `song.${s.id}.hint`;
                const hint = i18n.has(hintKey) ? t(hintKey) : s.difficultyHint;
                return (
                  <button
                    key={s.id}
                    role="option"
                    aria-selected={sel}
                    className={`song-card ${sel ? "sel" : ""}`}
                    onClick={() => selectSong(s.id)}
                  >
                    <img src={assetUrl(s.cover)} alt="" className="song-cover" draggable={false} />
                    <span className="song-num">{idx + 1}</span>
                    <span className="song-body">
                      <span className="song-title">
                        {title}
                        {tag ? <em>{tag}</em> : null}
                      </span>
                      <span className="song-meta">
                        {t("menu.songMeta", { bpm: s.bpm, time: fmtTime(s.duration), hint })}
                      </span>
                      <span className="song-best">
                        <i className="diff-chip easy">{t("difficulty.easy")}</i>
                        {bestEasy ? (
                          <b>
                            <span className={`rank-mini r-${bestEasy.rank.replace("+", "p")}`}>{bestEasy.rank}</span>
                            {fmtScore(bestEasy.score)}
                            {bestEasy.fullCombo ? <u>FC</u> : null}
                          </b>
                        ) : (
                          <b className="none">{t("menu.songBestNone")}</b>
                        )}
                        <i className="diff-chip hard">{t("difficulty.hard")}</i>
                        {bestHard ? (
                          <b>
                            <span className={`rank-mini r-${bestHard.rank.replace("+", "p")}`}>{bestHard.rank}</span>
                            {fmtScore(bestHard.score)}
                            {bestHard.fullCombo ? <u>FC</u> : null}
                          </b>
                        ) : (
                          <b className="none">{t("menu.songBestNone")}</b>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="start-row">
            <div className="diff-toggle" role="group" aria-label={t("menu.diffAria")}>
              {(["easy", "hard"] as Difficulty[]).map((d) => {
                const cm = song?.charts.find((c) => c.difficulty === d);
                return (
                  <button key={d} className={`diff-btn ${difficulty === d ? "on" : ""} ${d}`} onClick={() => selectDifficulty(d)}>
                    <span>{t(`difficulty.${d}`)}</span>
                    <em>{d === "easy" ? "NORMAL" : "HARD"}</em>
                    {cm ? <Pips level={cm.level} /> : null}
                  </button>
                );
              })}
            </div>
            <button className="cta" onClick={() => void startSelected()} disabled={!songsReady || loading}>
              <span className="cta-main">{loading ? t("menu.tuning") : t("menu.start")}</span>
              <span className="cta-sub">
                {selectedSongTitle ? `${selectedSongTitle} · ${t(`difficulty.${difficulty}`)}` : t("menu.enter")}
                {meta ? ` · ${t("menu.noteCount", { n: meta.noteCount })}` : ""}
              </span>
            </button>
          </div>
          <p className="menu-keys">
            <kbd>←</kbd>
            <kbd>→</kbd> {t("menu.keysSong")} · <kbd>↑</kbd>
            <kbd>↓</kbd> {t("menu.keysDiff")} · <kbd>Enter</kbd> {t("menu.keysStart")}
          </p>
        </section>

        <aside className="guide-panel">
          <div className="guide-head">
            <span className="eyebrow">{t("guide.eyebrow")}</span>
            <span className="guide-badge">{t("guide.badge")}</span>
          </div>
          <div className="guide-row">
            <span className="keys">
              {LANE_KEYS.map((k, i) => (
                <kbd key={k} style={{ borderColor: LANE_COLORS[i], color: LANE_COLORS[i] }}>
                  {k}
                </kbd>
              ))}
            </span>
            <span className="desc">
              {t("guide.lanesDescPrefix")}
              <b>{t("guide.lanesBold")}</b>
              {t("guide.lanesDescSuffix", { names: laneNames })}
            </span>
          </div>
          <div className="guide-row">
            <span className="keys">
              <kbd className="wide">Space</kbd>
            </span>
            <span className="desc">
              <b>{t("guide.starName")}</b>
              {t("guide.starDesc")}
            </span>
          </div>
          <div className="guide-row">
            <span className="keys">
              <span className="touch-key">{t("guide.touchKey")}</span>
            </span>
            <span className="desc">{t("guide.touchDesc")}</span>
          </div>
          <div className="guide-row">
            <span className="keys">
              <kbd>Esc</kbd>
              <kbd>M</kbd>
            </span>
            <span className="desc">{t("guide.pauseDesc")}</span>
          </div>
          <div className="guide-legend">
            <span>
              <NoteIcon kind="tap" color={LANE_COLORS[0]} />
              {t("guide.legendTap")}
            </span>
            <span>
              <NoteIcon kind="hold" color={LANE_COLORS[1]} />
              {t("guide.legendHold")}
            </span>
            <span>
              <NoteIcon kind="slide" color={LANE_COLORS[3]} />
              {t("guide.legendSlide")}
            </span>
            <span>
              <NoteIcon kind="star" />
              {t("guide.legendStar")}
            </span>
          </div>
          <ol className="guide-rules">
            <li>
              <b>{t("guide.ruleTimingTitle")}</b>
              {t("guide.ruleTimingDesc")}
            </li>
            <li>
              <b>{t("guide.ruleEnergyTitle")}</b>
              {t("guide.ruleEnergyDesc1")}
              <b>{t("guide.ruleEnergyHi")}</b>
              {t("guide.ruleEnergyDesc2")}
            </li>
            <li>
              <b>{t("guide.ruleRankTitle")}</b>
              {t("guide.ruleRankDesc1")}
              <b>FC</b>
              {t("guide.ruleRankDesc2")}
              <b>AP</b>
              {t("guide.ruleRankDesc3")}
            </li>
          </ol>
        </aside>
      </div>

      <footer className="menu-foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI TRELLIS2</span>
        <span>BLENDER 5.2</span>
        <span>WEB AUDIO</span>
      </footer>
    </div>
  );
}
