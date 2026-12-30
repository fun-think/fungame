/** 弹层：加载中 / 倒计时 / 暂停 / 演出结算（通关或能量耗尽）。 */
import { recordKey } from "../game/records";
import { retry, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";

function fmtScore(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

const RANK_TEXT: Record<string, string> = {
  "S+": "完美无瑕的舞台！",
  S: "巨星级的演出！",
  A: "非常精彩的合奏！",
  B: "稳稳完成了演出！",
  C: "顺利唱完了整首歌！",
  D: "再多练几遍会更好！",
  "-": "能量耗尽，舞台熄灯了…",
};

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const loading = useGameStore((s) => s.loading);
  const countdown = useGameStore((s) => s.countdown);
  const result = useGameStore((s) => s.result);
  const songs = useGameStore((s) => s.songs);
  const songId = useGameStore((s) => s.songId);
  const difficulty = useGameStore((s) => s.difficulty);
  const score = useGameStore((s) => s.score);
  const progress = useGameStore((s) => s.progress);
  const records = useGameStore((s) => s.records);
  const song = songs.find((x) => x.id === songId);

  if (loading) {
    return (
      <div className="overlay loading-overlay">
        <div className="loading-box">
          <span className="spinner" aria-hidden="true" />
          <b>正在调音…</b>
          <em>LOADING STAGE</em>
        </div>
      </div>
    );
  }

  if (phase === "countdown") {
    return (
      <div className="overlay countdown-overlay" aria-live="assertive">
        <div className="countdown-song">
          <span>{song?.title ?? "节奏星球"}</span>
          <em>
            {song?.titleEn ?? ""} · {difficulty === "easy" ? "普通" : "困难"}
          </em>
        </div>
        <div key={countdown} className={`countdown-num ${countdown === 0 ? "go" : ""}`}>
          {countdown === 0 ? "GO!" : countdown}
        </div>
        <p className="countdown-hint">D F J K 敲四轨 · 空格打响星拍</p>
      </div>
    );
  }

  if (phase === "paused") {
    return (
      <div className="overlay soft">
        <div className="panel small-panel">
          <p className="eyebrow">已暂停 · PAUSED</p>
          <h2>喘口气，灯光还在</h2>
          <p className="lead">
            当前得分 {fmtScore(score)} · 进度 {Math.round(progress * 100)}%
          </p>
          <div className="button-row">
            <button className="primary" onClick={togglePause}>
              继续演出
            </button>
            <button className="ghost" onClick={retry}>
              重新开始
            </button>
            <button className="ghost" onClick={toMenu}>
              返回选曲
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "over" && result) {
    const failed = result.status === "failed";
    const best = records[recordKey(result.songId, result.difficulty)]?.score ?? result.score;
    const acc = (result.accuracy * 100).toFixed(1);
    const rankCls = result.rank.replace("+", "p");
    return (
      <div className="overlay soft result-overlay">
        <div className={`panel result-panel ${failed ? "fail-panel" : "win-panel"}`}>
          <div className="result-top">
            <div className={`rank-crest r-${rankCls}`}>
              <span>{result.rank === "-" ? "×" : result.rank}</span>
            </div>
            <div className="result-title">
              <p className="eyebrow">{failed ? "STAGE BLACKOUT · 能量耗尽" : "STAGE CLEAR · 本曲完成"}</p>
              <h2>{failed ? "演出中断！" : "演出成功！"}</h2>
              <p className="result-meta">
                {result.songTitle} · {result.songTitleEn} · {result.difficultyLabel}
              </p>
            </div>
            <div className="result-score-box">
              <span>本次得分</span>
              <strong>{fmtScore(result.score)}</strong>
              <div className="result-badges">
                {result.newBest ? <em className="badge new">NEW RECORD</em> : null}
                {result.fullCombo ? <em className="badge fc">FULL COMBO</em> : null}
                {result.allPerfect ? <em className="badge ap">ALL PERFECT</em> : null}
              </div>
            </div>
          </div>

          <div className="stats campaign-stats">
            <div>
              <span>准确率</span>
              <strong>{acc}%</strong>
            </div>
            <div>
              <span>最大连击</span>
              <strong>{result.maxCombo}</strong>
            </div>
            <div className="s-perfect">
              <span>PERFECT</span>
              <strong>{result.perfect}</strong>
            </div>
            <div className="s-great">
              <span>GREAT</span>
              <strong>{result.great}</strong>
            </div>
            <div className="s-good">
              <span>GOOD</span>
              <strong>{result.good}</strong>
            </div>
            <div className="s-miss">
              <span>MISS</span>
              <strong>{result.miss}</strong>
            </div>
            <div>
              <span>星拍命中</span>
              <strong>
                {result.starHits}/{result.starTotal}
              </strong>
            </div>
            <div>
              <span>FEVER 次数</span>
              <strong>×{result.feverCount}</strong>
            </div>
            <div>
              <span>历史最高</span>
              <strong>{fmtScore(Math.max(best, result.prevBest))}</strong>
            </div>
            <div>
              <span>曲目进度</span>
              <strong>{Math.round(result.progress * 100)}%</strong>
            </div>
          </div>

          <p className="result-lead">
            {failed
              ? `坚持到 ${Math.round(result.progress * 100)}%，漏掉太多音符让能量见底了。先稳住长按与滑动链，再用星拍回能！`
              : `${RANK_TEXT[result.rank] ?? ""} 判定点 ${result.judgedPoints}/${result.totalPoints}，基础分 ${fmtScore(result.baseScore)} / ${fmtScore(result.maxScore)}。`}
          </p>

          <div className="button-row">
            <button className="primary" onClick={retry}>
              再来一次
            </button>
            <button className="ghost" onClick={toMenu}>
              返回选曲
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
