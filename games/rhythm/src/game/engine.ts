/** 节奏星球核心引擎：时间驱动的确定性判定（不依赖 React / three / DOM）。 */
import {
  ENERGY,
  FEVER_MULT,
  FEVER_TIME,
  HOLD_AUTO,
  HOLD_GRACE,
  JUDGE_RATIO,
  LANES,
  POINT_VALUE,
  RANK_THRESHOLDS,
  WINDOWS,
} from "./constants";
import type {
  Chart,
  EngineEvent,
  EngineResult,
  EngineStatus,
  Judgment,
  PointKind,
  Rank,
  RawNote,
  RtAnchor,
  RtNote,
} from "./types";

const STEP = 1 / 120;

export function rankFor(accuracy: number): Rank {
  for (const [rank, min] of RANK_THRESHOLDS) if (accuracy >= min) return rank as Rank;
  return "D";
}

export function timingJudgment(absDt: number): Judgment {
  if (absDt <= WINDOWS.perfect) return "perfect";
  if (absDt <= WINDOWS.great) return "great";
  if (absDt <= WINDOWS.good) return "good";
  return "miss";
}

export function pointValue(point: PointKind): number {
  return POINT_VALUE[point];
}

export function pointCount(note: RtNote): number {
  if (note.type === "hold") return 2;
  if (note.type === "slide") return Math.max(1, note.anchors.length);
  return 1;
}

export class RhythmEngine {
  readonly chart: Chart;
  readonly notes: RtNote[] = [];
  readonly totalPoints: number;
  readonly maxScore: number;
  readonly starTotal: number;

  time = 0;
  status: EngineStatus = "playing";
  failReason: "energy" | null = null;

  score = 0;
  baseScore = 0;
  combo = 0;
  maxCombo = 0;
  perfect = 0;
  great = 0;
  good = 0;
  miss = 0;
  judgedPoints = 0;
  judgedMax = 0;
  starHits = 0;
  feverCount = 0;
  energy: number = ENERGY.start;
  feverT = 0;
  feverActive = false;
  readonly lanesDown: boolean[] = [false, false, false, false];

  private events: EngineEvent[] = [];
  private missCursor = 0;
  private active: RtNote[] = [];

  constructor(chart: Chart) {
    this.chart = chart;
    const sorted = [...chart.notes].sort((a, b) => a.t - b.t || (a.lane ?? 0) - (b.lane ?? 0));
    let maxScore = 0;
    let totalPoints = 0;
    let stars = 0;
    sorted.forEach((raw, i) => {
      const note = compileNote(raw, i);
      this.notes.push(note);
      maxScore += noteMaxValue(note);
      totalPoints += pointCount(note);
      if (note.type === "star") stars++;
    });
    this.maxScore = chart.maxScore > 0 ? chart.maxScore : maxScore;
    this.totalPoints = totalPoints;
    this.starTotal = stars;
  }

  get mult(): number {
    return this.feverActive ? FEVER_MULT : 1;
  }

  get accuracy(): number {
    return this.maxScore > 0 ? Math.min(1, this.baseScore / this.maxScore) : 0;
  }

  /** 实时准确率：已判定音符里的得分比例（HUD 显示用，终局准确率见 result().accuracy） */
  get liveAccuracy(): number {
    return this.judgedMax > 0 ? Math.min(1, this.baseScore / this.judgedMax) : 1;
  }

  get progress(): number {
    return this.chart.duration > 0 ? Math.max(0, Math.min(1, this.time / this.chart.duration)) : 0;
  }

  get finished(): boolean {
    return this.status !== "playing";
  }

  drainEvents(): EngineEvent[] {
    const q = this.events;
    this.events = [];
    return q;
  }

  // 时钟推进
  advance(t: number): void {
    if (t <= this.time) return;
    let cur = this.time;
    while (cur < t - 1e-9) {
      cur = Math.min(t, cur + STEP);
      this.stepTo(cur);
      if (this.status !== "playing") {
        // 结束后不再产生任何判定；时钟停在结束瞬间，便于结果页展示进度
        this.time = cur;
        return;
      }
    }
    this.time = t;
  }

  update(t: number): void {
    this.advance(t);
  }

  private stepTo(cur: number): void {
    // 1) FEVER 倒计时
    if (this.feverT > 0) {
      this.feverT = Math.max(0, this.feverT - STEP);
      if (this.feverT <= 1e-9) {
        this.feverT = 0;
        this.feverActive = false;
        this.energy = ENERGY.afterFever;
        this.events.push({ kind: "feverEnd" });
      }
    }
    // 2) 未判定音符的超时 MISS（按时间顺序游标）
    while (this.missCursor < this.notes.length && this.notes[this.missCursor].t + WINDOWS.miss < cur - 1e-9) {
      const n = this.notes[this.missCursor++];
      if (n.status === "pending") {
        if (n.type === "star") this.missStar(n, cur);
        else this.missHead(n, cur);
        if (this.status !== "playing") return;
      }
    }
    // 3) 进行中的长按 / 滑动
    for (let i = this.active.length - 1; i >= 0; i--) {
      const n = this.active[i];
      if (n.status !== "active") {
        this.active.splice(i, 1);
        continue;
      }
      if (n.type === "hold") {
        if (cur >= n.end + HOLD_AUTO - 1e-9) {
          if (this.lanesDown[n.lane] || cur >= n.end + WINDOWS.miss) {
            // 一直按住 → 自动 PERFECT；若已松手（理论上 release 已处理）也兜底判定
            this.applyPoint(n, "holdTail", "perfect", cur);
            n.tailJudged = true;
            n.tailJudgment = "perfect";
            n.status = "done";
            this.active.splice(i, 1);
          }
        }
      } else if (n.type === "slide") {
        const next = n.anchors[n.nextAnchor];
        if (next && !next.judged && cur > next.abs + WINDOWS.miss + 1e-9) {
          // 锚点超时：记一次 MISS，整条滑动链中断
          this.applyPoint(n, "slideAnchor", "miss", cur);
          next.judged = true;
          n.broken = true;
          n.status = "done";
          this.active.splice(i, 1);
        }
      }
      if (this.status !== "playing") return;
    }
    // 4) 歌曲结束
    if (cur >= this.chart.duration - 1e-9 && this.status === "playing") {
      this.finishCleared(cur);
    }
  }

  // 输入
  press(lane: number, t: number): void {
    if (lane < 0 || lane >= LANES) return;
    this.advance(t);
    this.lanesDown[lane] = true;
    if (this.status !== "playing") return;
    const now = this.time;

    // 候选：该轨上可判定的待判定音符头 + 进行中滑动链的下一个锚点
    type Cand = { note: RtNote; target: number; anchor: RtAnchor | null };
    let best: Cand | null = null;
    let bestAbs = Infinity;
    for (const n of this.notes) {
      if (n.t - now > WINDOWS.miss) break; // 已按时间排序
      if (n.status === "pending" && n.type !== "star" && n.lane === lane) {
        const dt = now - n.t;
        if (Math.abs(dt) <= WINDOWS.miss) {
          const a = Math.abs(dt);
          if (a < bestAbs - 1e-9 || (Math.abs(a - bestAbs) <= 1e-9 && best && n.t < best.target)) {
            bestAbs = a;
            best = { note: n, target: n.t, anchor: null };
          }
        }
      }
    }
    for (const n of this.active) {
      if (n.type !== "slide" || n.status !== "active") continue;
      const next = n.anchors[n.nextAnchor];
      if (!next || next.lane !== lane) continue;
      const dt = now - next.abs;
      if (Math.abs(dt) <= WINDOWS.miss) {
        const a = Math.abs(dt);
        if (a < bestAbs - 1e-9 || (Math.abs(a - bestAbs) <= 1e-9 && best && next.abs < best.target)) {
          bestAbs = a;
          best = { note: n, target: next.abs, anchor: next };
        }
      }
    }
    if (!best) return;

    const j = timingJudgment(bestAbs);
    const n = best.note;
    if (best.anchor) {
      // 滑动链后续锚点
      best.anchor.judged = true;
      if (j === "miss") {
        this.applyPoint(n, "slideAnchor", "miss", now);
        n.broken = true;
        n.status = "done";
        this.removeActive(n);
        return;
      }
      this.applyPoint(n, "slideAnchor", j, now);
      n.hitAt = now;
      n.nextAnchor++;
      if (n.nextAnchor >= n.anchors.length) {
        n.status = "done";
        this.removeActive(n);
      }
      return;
    }

    // 音符头（点击 / 长按头 / 滑动头）
    n.headJudged = true;
    if (j === "miss") {
      n.headJudgment = "miss";
      n.status = "done";
      n.broken = true;
      const point: PointKind = n.type === "hold" ? "holdHead" : n.type === "slide" ? "slideHead" : "tap";
      this.applyPoint(n, point, "miss", now);
      return;
    }
    if (n.type === "tap") {
      n.headJudgment = j;
      n.status = "done";
      n.hitAt = now;
      this.applyPoint(n, "tap", j, now);
      return;
    }
    if (n.type === "hold") {
      n.headJudgment = j;
      n.status = "active";
      n.hitAt = now;
      this.active.push(n);
      this.applyPoint(n, "holdHead", j, now);
      return;
    }
    // slide head
    n.headJudgment = j;
    n.hitAt = now;
    n.anchors[0].judged = true;
    this.applyPoint(n, "slideHead", j, now);
    n.nextAnchor = 1;
    if (n.anchors.length <= 1) {
      n.status = "done";
    } else {
      n.status = "active";
      this.active.push(n);
    }
  }

  release(lane: number, t: number): void {
    if (lane < 0 || lane >= LANES) return;
    this.advance(t);
    this.lanesDown[lane] = false;
    if (this.status !== "playing") return;
    const now = this.time;
    for (const n of this.active) {
      if (n.type !== "hold" || n.lane !== lane || n.status !== "active" || n.tailJudged) continue;
      let j: Judgment;
      if (now < n.end - HOLD_GRACE) j = "miss";
      else j = timingJudgment(Math.abs(now - n.end));
      n.tailJudged = true;
      n.tailJudgment = j;
      n.status = "done";
      if (j === "miss") n.broken = true;
      this.applyPoint(n, "holdTail", j, now);
      this.removeActive(n);
      return;
    }
  }

  star(t: number): void {
    this.advance(t);
    if (this.status !== "playing") return;
    const now = this.time;
    for (const n of this.notes) {
      if (n.t - now > WINDOWS.miss) break;
      if (n.type !== "star" || n.status !== "pending") continue;
      const dt = Math.abs(now - n.t);
      if (dt > WINDOWS.miss) continue;
      const j = timingJudgment(dt);
      n.headJudged = true;
      n.headJudgment = j;
      n.status = "done";
      if (j === "miss") {
        n.broken = true;
        this.applyPoint(n, "star", "miss", now);
      } else {
        n.hitAt = now;
        this.applyPoint(n, "star", j, now);
      }
      return;
    }
  }

  // 判定结算
  private missHead(n: RtNote, now: number): void {
    n.headJudged = true;
    n.headJudgment = "miss";
    n.status = "done";
    n.broken = true;
    const point: PointKind = n.type === "hold" ? "holdHead" : n.type === "slide" ? "slideHead" : "tap";
    this.applyPoint(n, point, "miss", now);
  }

  private missStar(n: RtNote, now: number): void {
    n.headJudged = true;
    n.headJudgment = "miss";
    n.status = "done";
    n.broken = true;
    this.applyPoint(n, "star", "miss", now);
  }

  private removeActive(n: RtNote): void {
    const i = this.active.indexOf(n);
    if (i >= 0) this.active.splice(i, 1);
  }

  private applyPoint(n: RtNote, point: PointKind, judgment: Judgment, now: number): void {
    const value = POINT_VALUE[point];
    const ratio = JUDGE_RATIO[judgment];
    const mult = this.feverActive ? FEVER_MULT : 1;
    const gained = Math.round(value * ratio * mult);
    this.score += gained;
    this.baseScore += value * ratio;
    this.judgedPoints++;
    this.judgedMax += value;
    if (judgment === "miss") {
      this.miss++;
      this.combo = 0;
    } else {
      if (judgment === "perfect") this.perfect++;
      else if (judgment === "great") this.great++;
      else this.good++;
      this.combo++;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      if (point === "star") this.starHits++;
    }
    this.events.push({
      kind: "judge",
      judgment,
      point,
      noteType: n.type,
      lane: n.lane,
      value,
      score: gained,
      combo: this.combo,
      t: now,
      noteId: n.id,
    });
    if (this.status !== "playing") return;

    // 能量：FEVER 期间冻结
    if (!this.feverActive) {
      let delta: number = judgment === "miss" ? ENERGY.miss : judgment === "perfect" ? ENERGY.perfect : judgment === "great" ? ENERGY.great : ENERGY.good;
      if (point === "star" && judgment !== "miss") delta += ENERGY.starBonus;
      this.energy = Math.max(0, Math.min(ENERGY.max, this.energy + delta));
      if (this.energy <= 0) {
        this.fail();
        return;
      }
      if (this.energy >= ENERGY.max) this.startFever();
    }
  }

  private startFever(): void {
    this.feverActive = true;
    this.feverT = FEVER_TIME;
    this.feverCount++;
    this.energy = ENERGY.max;
    this.events.push({ kind: "feverStart" });
  }

  private fail(): void {
    this.status = "failed";
    this.failReason = "energy";
    this.active.length = 0;
    this.events.push({ kind: "failed" });
  }

  private finishCleared(now: number): void {
    // 收尾：仍在按住的长按若已到尾部给 PERFECT；其余未完成音符记 MISS（正常谱面不会出现）
    for (const n of [...this.active]) {
      if (n.type === "hold" && n.status === "active" && !n.tailJudged) {
        n.tailJudged = true;
        n.tailJudgment = "perfect";
        n.status = "done";
        this.applyPoint(n, "holdTail", "perfect", now);
      }
      if (this.status !== "playing") return;
    }
    this.active.length = 0;
    this.status = "cleared";
    this.events.push({ kind: "cleared" });
  }

  result(): EngineResult {
    const accuracy = this.maxScore > 0 ? Math.min(1, this.baseScore / this.maxScore) : 0;
    const cleared = this.status === "cleared";
    const miss = this.miss;
    return {
      songId: this.chart.songId,
      difficulty: this.chart.difficulty,
      status: this.status,
      failReason: this.failReason,
      score: this.score,
      maxScore: this.maxScore,
      baseScore: Math.round(this.baseScore),
      accuracy,
      rank: this.status === "failed" ? "-" : rankFor(accuracy),
      combo: this.combo,
      maxCombo: this.maxCombo,
      perfect: this.perfect,
      great: this.great,
      good: this.good,
      miss,
      totalPoints: this.totalPoints,
      judgedPoints: this.judgedPoints,
      feverCount: this.feverCount,
      starHits: this.starHits,
      starTotal: this.starTotal,
      fullCombo: cleared && miss === 0 && this.judgedPoints === this.totalPoints,
      allPerfect: cleared && this.perfect === this.totalPoints && this.judgedPoints === this.totalPoints,
      progress: this.progress,
      time: this.time,
      duration: this.chart.duration,
    };
  }
}

function compileNote(raw: RawNote, id: number): RtNote {
  const lane = raw.lane ?? 0;
  const anchors: RtAnchor[] = [];
  let end = raw.t;
  if (raw.type === "hold") end = raw.t + (raw.dur ?? 0);
  if (raw.type === "slide") {
    const list = raw.anchors && raw.anchors.length ? raw.anchors : [{ t: 0, lane }];
    for (const a of list) anchors.push({ rel: a.t, abs: raw.t + a.t, lane: a.lane, judged: false });
    end = anchors[anchors.length - 1].abs;
  }
  return {
    id,
    type: raw.type,
    lane,
    t: raw.t,
    end,
    dur: Math.max(0, end - raw.t),
    anchors,
    status: "pending",
    headJudged: false,
    headJudgment: null,
    tailJudged: false,
    tailJudgment: null,
    nextAnchor: 0,
    broken: false,
    hitAt: -1,
  };
}

function noteMaxValue(n: RtNote): number {
  if (n.type === "tap") return POINT_VALUE.tap;
  if (n.type === "hold") return POINT_VALUE.holdHead + POINT_VALUE.holdTail;
  if (n.type === "slide") return POINT_VALUE.slideHead + POINT_VALUE.slideAnchor * Math.max(0, n.anchors.length - 1);
  return POINT_VALUE.star;
}
