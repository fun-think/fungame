/** 开屏菜单：ComfyUI 主视觉 + 三首曲目卡片（封面 / BPM / 难度 / 最高纪录）+ 难度切换 + 登台指南。 */
import { assetUrl } from "../game/chart";
import { LANE_COLORS, LANE_KEYS, LANE_NAMES } from "../game/constants";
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
  return (
    <span className="pips" aria-label={`等级 ${level}`}>
      {Array.from({ length: max }, (_, i) => (
        <i key={i} className={i < level ? "on" : ""} />
      ))}
    </span>
  );
}

export function StartMenu() {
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

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${TEX.backdrop})` }}>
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
            <p className="brand-eyebrow">3D 音游 · 太空演唱会 · 60 秒舞台</p>
            <h1>
              节奏<span>星球</span>
            </h1>
            <p className="brand-en">RHYTHM PLANET 3D</p>
          </div>
        </div>
        <div className="menu-tools">
          <div className="offset-tool" title="判定校准：画面与声音不同步时微调">
            <span>偏移</span>
            <button onClick={() => setOffset(offset - 0.01)} aria-label="提前 10 毫秒">−</button>
            <b>{offset >= 0 ? "+" : ""}{Math.round(offset * 1000)}ms</b>
            <button onClick={() => setOffset(offset + 0.01)} aria-label="延后 10 毫秒">+</button>
          </div>
          <button className="sound-btn" onClick={() => setMuted(!muted)}>
            <SoundIcon muted={muted} />
            {muted ? "静音" : "音效"}
          </button>
        </div>
      </header>

      <div className="menu-grid">
        <section className="menu-left">
          <p className="menu-tagline">跟着节拍敲响四件乐器，把星环舞台点亮！</p>
          <p className="menu-blurb">
            四轨音阶从乐队脚下延伸到你的指尖：<b>D F J K</b> 对应鼓手 / 贝斯 / 键盘 / 吉他，长按拖住光束、顺着菱形滑动链横扫，<b>空格</b> 在乐句重音打响星拍。别让能量见底——攒满就进入 <b>FEVER ×2</b>！
          </p>

          <div className="song-list" role="listbox" aria-label="选择曲目">
            {!songsReady && !songsError ? (
              <div className="song-loading">正在连接舞台音响…</div>
            ) : songsError ? (
              <div className="song-error">曲目加载失败：{songsError}</div>
            ) : (
              songs.map((s, idx) => {
                const sel = s.id === songId;
                const bestEasy = records[recordKey(s.id, "easy")];
                const bestHard = records[recordKey(s.id, "hard")];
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
                        {s.title}
                        <em>{s.titleEn}</em>
                      </span>
                      <span className="song-meta">
                        {s.bpm} BPM · {fmtTime(s.duration)} · 难度{s.difficultyHint}
                      </span>
                      <span className="song-best">
                        <i className="diff-chip easy">普通</i>
                        {bestEasy ? (
                          <b>
                            <span className={`rank-mini r-${bestEasy.rank.replace("+", "p")}`}>{bestEasy.rank}</span>
                            {fmtScore(bestEasy.score)}
                            {bestEasy.fullCombo ? <u>FC</u> : null}
                          </b>
                        ) : (
                          <b className="none">未登台</b>
                        )}
                        <i className="diff-chip hard">困难</i>
                        {bestHard ? (
                          <b>
                            <span className={`rank-mini r-${bestHard.rank.replace("+", "p")}`}>{bestHard.rank}</span>
                            {fmtScore(bestHard.score)}
                            {bestHard.fullCombo ? <u>FC</u> : null}
                          </b>
                        ) : (
                          <b className="none">未登台</b>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="start-row">
            <div className="diff-toggle" role="group" aria-label="选择难度">
              {(["easy", "hard"] as Difficulty[]).map((d) => {
                const cm = song?.charts.find((c) => c.difficulty === d);
                return (
                  <button key={d} className={`diff-btn ${difficulty === d ? "on" : ""} ${d}`} onClick={() => selectDifficulty(d)}>
                    <span>{d === "easy" ? "普通" : "困难"}</span>
                    <em>{d === "easy" ? "NORMAL" : "HARD"}</em>
                    {cm ? <Pips level={cm.level} /> : null}
                  </button>
                );
              })}
            </div>
            <button className="cta" onClick={() => void startSelected()} disabled={!songsReady || loading}>
              <span className="cta-main">{loading ? "正在调音…" : "开始演出"}</span>
              <span className="cta-sub">
                {song ? `${song.title} · ${difficulty === "easy" ? "普通" : "困难"}` : "按 ENTER 开始"} · {meta ? `${meta.noteCount} 音符` : ""}
              </span>
            </button>
          </div>
          <p className="menu-keys">
            <kbd>←</kbd>
            <kbd>→</kbd> 选曲 · <kbd>↑</kbd>
            <kbd>↓</kbd> 换难度 · <kbd>Enter</kbd> 开演
          </p>
        </section>

        <aside className="guide-panel">
          <div className="guide-head">
            <span className="eyebrow">登台指南</span>
            <span className="guide-badge">4K · 音游</span>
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
              四个轨道依次是<b>鼓手 · 贝斯 · 键盘 · 吉他</b>（{LANE_NAMES.join(" / ")}）
            </span>
          </div>
          <div className="guide-row">
            <span className="keys">
              <kbd className="wide">Space</kbd>
            </span>
            <span className="desc">
              <b>星拍</b>：乐句重音落下时按下，+1500 分与大量能量；也可以点右下角星钮
            </span>
          </div>
          <div className="guide-row">
            <span className="keys">
              <span className="touch-key">点 / 滑</span>
            </span>
            <span className="desc">触屏 / 鼠标直接点按轨道区，按住拖动可连续命中滑动链</span>
          </div>
          <div className="guide-row">
            <span className="keys">
              <kbd>Esc</kbd>
              <kbd>M</kbd>
            </span>
            <span className="desc">暂停 / 静音 · 手柄：A B X Y 四轨，LB / RB 星拍，Start 暂停</span>
          </div>
          <div className="guide-legend">
            <span>
              <NoteIcon kind="tap" color={LANE_COLORS[0]} />
              点击
            </span>
            <span>
              <NoteIcon kind="hold" color={LANE_COLORS[1]} />
              长按到光条结束
            </span>
            <span>
              <NoteIcon kind="slide" color={LANE_COLORS[3]} />
              滑动 · 沿菱形依次按下
            </span>
            <span>
              <NoteIcon kind="star" />
              星拍重音
            </span>
          </div>
          <ol className="guide-rules">
            <li>
              <b>判定</b>：PERFECT ±45ms · GREAT ±90ms · GOOD ±135ms；漏掉音符会清空连击并扣 7 点能量。
            </li>
            <li>
              <b>能量与 FEVER</b>：开局 50 能量，命中回能、星拍 +12；满 100 进入 8 秒 <b>FEVER（得分 ×2、不掉能量）</b>，结束时回落到 50；能量归零演出中断。
            </li>
            <li>
              <b>评级</b>：准确率 98% S+ · 95% S · 90% A · 80% B · 70% C；全程无 MISS 即 <b>FC</b>，全 PERFECT 为 <b>AP</b>。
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
