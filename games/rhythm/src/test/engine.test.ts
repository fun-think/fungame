import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENERGY, FEVER_MULT, FEVER_TIME, HOLD_GRACE, JUDGE_RATIO, POINT_VALUE, WINDOWS } from "../game/constants";
import { RhythmEngine, rankFor, timingJudgment } from "../game/engine";
import { applyResult, emptyRecords, recordKey } from "../game/records";
import type { Chart, EngineResult, RawNote } from "../game/types";

function mkChart(notes: RawNote[], duration = 20, difficulty: "easy" | "hard" = "easy"): Chart {
  const maxScore = notes.reduce((sum, n) => {
    if (n.type === "tap") return sum + POINT_VALUE.tap;
    if (n.type === "hold") return sum + POINT_VALUE.holdHead + POINT_VALUE.holdTail;
    if (n.type === "slide") return sum + POINT_VALUE.slideHead + POINT_VALUE.slideAnchor * Math.max(0, (n.anchors?.length ?? 1) - 1);
    return sum + POINT_VALUE.star;
  }, 0);
  return {
    songId: "test",
    difficulty,
    label: difficulty === "hard" ? "困难" : "普通",
    labelEn: difficulty === "hard" ? "HARD" : "NORMAL",
    level: 1,
    bpm: 120,
    offset: 0,
    duration,
    maxScore,
    noteCount: notes.length,
    starCount: notes.filter((n) => n.type === "star").length,
    notes,
  };
}

/** 以 1/120 s 步进模拟完美演奏（与 session.driveBot 同一策略）。 */
function perfectBot(chart: Chart): RhythmEngine {
  const e = new RhythmEngine(chart);
  const dt = 1 / 120;
  const releaseAt = [0, 0, 0, 0];
  const tap = (lane: number, t: number) => {
    if (e.lanesDown[lane]) e.release(lane, t);
    e.press(lane, t);
    const hold = e.notes.find((n) => n.type === "hold" && n.lane === lane && n.status === "active" && !n.tailJudged);
    releaseAt[lane] = hold ? hold.end - 0.045 : t + 0.04;
  };
  for (let t = 0; t <= chart.duration + 0.5; t += dt) {
    for (let l = 0; l < 4; l++) if (e.lanesDown[l] && t >= releaseAt[l]) e.release(l, t);
    for (const n of e.notes) {
      if (n.t - t > 0.05) break;
      if (n.status === "pending" && Math.abs(t - n.t) <= dt * 0.5 + 1e-6) {
        if (n.type === "star") e.star(t);
        else tap(n.lane, t);
      }
    }
    for (const n of e.notes) {
      if (n.status !== "active" || n.type !== "slide") continue;
      const a = n.anchors[n.nextAnchor];
      if (a && Math.abs(t - a.abs) <= dt * 0.5 + 1e-6) tap(a.lane, t);
    }
    e.update(t);
    if (e.finished) break;
  }
  return e;
}

describe("timing windows & ranks", () => {
  it("maps |dt| to PERFECT / GREAT / GOOD / MISS at the exact window edges", () => {
    expect(timingJudgment(0)).toBe("perfect");
    expect(timingJudgment(WINDOWS.perfect)).toBe("perfect");
    expect(timingJudgment(WINDOWS.perfect + 1e-4)).toBe("great");
    expect(timingJudgment(WINDOWS.great)).toBe("great");
    expect(timingJudgment(WINDOWS.great + 1e-4)).toBe("good");
    expect(timingJudgment(WINDOWS.good)).toBe("good");
    expect(timingJudgment(WINDOWS.good + 1e-4)).toBe("miss");
  });

  it("rank thresholds S+ / S / A / B / C / D", () => {
    expect(rankFor(1)).toBe("S+");
    expect(rankFor(0.98)).toBe("S+");
    expect(rankFor(0.979)).toBe("S");
    expect(rankFor(0.95)).toBe("S");
    expect(rankFor(0.94)).toBe("A");
    expect(rankFor(0.9)).toBe("A");
    expect(rankFor(0.899)).toBe("B");
    expect(rankFor(0.8)).toBe("B");
    expect(rankFor(0.79)).toBe("C");
    expect(rankFor(0.7)).toBe("C");
    expect(rankFor(0.69)).toBe("D");
    expect(rankFor(0)).toBe("D");
  });

  it("judge ratio table", () => {
    expect(JUDGE_RATIO).toEqual({ perfect: 1, great: 0.7, good: 0.4, miss: 0 });
  });
});

describe("tap judgment", () => {
  it("perfect hit: 1000 points, combo 1, energy +2.5, baseScore 1000", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "tap", lane: 2 }]));
    e.press(2, 1.0);
    expect(e.perfect).toBe(1);
    expect(e.combo).toBe(1);
    expect(e.score).toBe(1000);
    expect(e.baseScore).toBe(1000);
    expect(e.energy).toBe(ENERGY.start + ENERGY.perfect);
    expect(e.notes[0].status).toBe("done");
    const ev = e.drainEvents();
    expect(ev[0]).toMatchObject({ kind: "judge", judgment: "perfect", point: "tap", lane: 2, score: 1000 });
  });

  it("great (70 ms late) = 700, good (110 ms early) = 400", () => {
    const a = new RhythmEngine(mkChart([{ t: 1, type: "tap", lane: 0 }]));
    a.press(0, 1.07);
    expect(a.great).toBe(1);
    expect(a.score).toBe(700);
    const b = new RhythmEngine(mkChart([{ t: 1, type: "tap", lane: 0 }]));
    b.press(0, 0.89);
    expect(b.good).toBe(1);
    expect(b.score).toBe(400);
  });

  it("pressing in the 135–180 ms zone is consumed as a MISS", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "tap", lane: 1 }]));
    e.press(1, 0.86); // 140 ms early
    expect(e.miss).toBe(1);
    expect(e.notes[0].status).toBe("done");
    expect(e.score).toBe(0);
  });

  it("auto-misses a pending note once it is 180 ms overdue (single miss, combo reset)", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "tap", lane: 0 }, { t: 1.5, type: "tap", lane: 1 }]));
    e.press(0, 1.0);
    expect(e.combo).toBe(1);
    e.update(1.65); // 1.5 + 0.18 = 1.68 还没到
    expect(e.miss).toBe(0);
    e.update(1.7);
    expect(e.miss).toBe(1);
    expect(e.combo).toBe(0);
    expect(e.maxCombo).toBe(1);
    expect(e.energy).toBeCloseTo(ENERGY.start + ENERGY.perfect - 7, 5);
    e.update(1.8);
    expect(e.miss).toBe(1); // 不会重复计 MISS
  });

  it("an empty press (no note in window) does nothing", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "tap", lane: 0 }]));
    e.press(3, 1.0);
    expect(e.judgedPoints).toBe(0);
    expect(e.combo).toBe(0);
    expect(e.energy).toBe(ENERGY.start);
  });

  it("picks the nearest pending note on the lane when two are in window", () => {
    const e = new RhythmEngine(mkChart([{ t: 1.0, type: "tap", lane: 0 }, { t: 1.25, type: "tap", lane: 0 }]));
    e.press(0, 1.06); // nearer to 1.0 (60 ms) than 1.25 (190 ms)
    expect(e.notes[0].status).toBe("done");
    expect(e.notes[1].status).toBe("pending");
    expect(e.great).toBe(1);
  });
});

describe("hold notes", () => {
  it("head (400) + held to the end → tail auto PERFECT (600) = 1000, combo 2", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "hold", lane: 1, dur: 1.0 }]));
    e.press(1, 1.0);
    expect(e.notes[0].status).toBe("active");
    expect(e.score).toBe(400);
    e.update(1.95);
    expect(e.notes[0].status).toBe("active");
    e.update(2.0);
    expect(e.notes[0].status).toBe("active");
    e.update(2.13);
    expect(e.notes[0].status).toBe("done");
    expect(e.notes[0].tailJudgment).toBe("perfect");
    expect(e.score).toBe(1000);
    expect(e.perfect).toBe(2);
    expect(e.combo).toBe(2);
  });

  it("early release (before end − 100 ms) → tail MISS: keeps 400, combo reset", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "hold", lane: 2, dur: 1.0 }]));
    e.press(2, 1.0);
    e.release(2, 1.85);
    expect(e.notes[0].status).toBe("done");
    expect(e.notes[0].tailJudgment).toBe("miss");
    expect(e.score).toBe(400);
    expect(e.miss).toBe(1);
    expect(e.combo).toBe(0);
    expect(e.energy).toBeCloseTo(ENERGY.start + ENERGY.perfect - 7, 5);
  });

  it("release inside the grace window judges by release timing (60 ms early → GREAT, +420)", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "hold", lane: 3, dur: 1.0 }]));
    e.press(3, 1.0);
    e.release(3, 1.94);
    expect(e.notes[0].tailJudgment).toBe("great");
    expect(e.score).toBe(400 + Math.round(POINT_VALUE.holdTail * JUDGE_RATIO.great));
    expect(e.combo).toBe(2);
  });

  it("release within 50 ms of the end is PERFECT", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "hold", lane: 0, dur: 1.0 }]));
    e.press(0, 1.0);
    e.release(0, 1.96);
    expect(e.notes[0].tailJudgment).toBe("perfect");
    expect(e.score).toBe(1000);
  });

  it("missing the hold head is a single MISS for the whole note", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "hold", lane: 0, dur: 1.0 }]));
    e.update(1.3);
    expect(e.miss).toBe(1);
    expect(e.judgedPoints).toBe(1);
    expect(e.score).toBe(0);
    expect(e.notes[0].status).toBe("done");
    expect(e.energy).toBeCloseTo(ENERGY.start - 7, 5);
  });

  it("HOLD_GRACE and windows are exported as documented", () => {
    expect(HOLD_GRACE).toBe(0.1);
  });
});

describe("slide notes", () => {
  const slide: RawNote = { t: 2, type: "slide", lane: 0, anchors: [{ t: 0, lane: 0 }, { t: 0.25, lane: 1 }, { t: 0.5, lane: 2 }] };

  it("head 400 + two anchors 300 each = 1000 and 3 combo", () => {
    const e = new RhythmEngine(mkChart([slide]));
    e.press(0, 2.0);
    expect(e.notes[0].status).toBe("active");
    expect(e.notes[0].nextAnchor).toBe(1);
    e.press(1, 2.25);
    expect(e.notes[0].nextAnchor).toBe(2);
    e.press(2, 2.5);
    expect(e.notes[0].status).toBe("done");
    expect(e.score).toBe(400 + 300 + 300);
    expect(e.perfect).toBe(3);
    expect(e.combo).toBe(3);
  });

  it("missing an anchor breaks the chain: one MISS, remaining anchors dropped", () => {
    const e = new RhythmEngine(mkChart([slide]));
    e.press(0, 2.0);
    e.update(2.5);
    expect(e.notes[0].status).toBe("done");
    expect(e.notes[0].broken).toBe(true);
    expect(e.miss).toBe(1);
    expect(e.judgedPoints).toBe(2);
    expect(e.score).toBe(400);
    expect(e.combo).toBe(0);
  });

  it("anchor timing is judged with the same PERFECT/GREAT/GOOD windows", () => {
    const e = new RhythmEngine(mkChart([slide]));
    e.press(0, 2.0);
    e.press(1, 2.31); // 60 ms late → great (210)
    e.press(2, 2.48); // 20 ms early → perfect (300)
    expect(e.score).toBe(400 + 210 + 300);
    expect(e.great).toBe(1);
    expect(e.perfect).toBe(2);
  });

  it("pressing the same lane again does not re-trigger the head", () => {
    const e = new RhythmEngine(mkChart([slide]));
    e.press(0, 2.0);
    e.press(0, 2.02);
    expect(e.perfect).toBe(1);
    expect(e.notes[0].nextAnchor).toBe(1);
  });
});

describe("star accent", () => {
  it("judged like a tap, worth 1500, grants +12 energy bonus", () => {
    const e = new RhythmEngine(mkChart([{ t: 3, type: "star" }]));
    e.star(3.0);
    expect(e.notes[0].status).toBe("done");
    expect(e.score).toBe(1500);
    expect(e.starHits).toBe(1);
    expect(e.energy).toBeCloseTo(ENERGY.start + ENERGY.perfect + ENERGY.starBonus, 5);
  });

  it("auto-misses after the window (−7 energy) and counts toward starTotal", () => {
    const e = new RhythmEngine(mkChart([{ t: 3, type: "star" }]));
    expect(e.starTotal).toBe(1);
    e.update(3.3);
    expect(e.miss).toBe(1);
    expect(e.starHits).toBe(0);
    expect(e.energy).toBeCloseTo(ENERGY.start - 7, 5);
  });

  it("does not collide with lane presses", () => {
    const e = new RhythmEngine(mkChart([{ t: 3, type: "star" }]));
    e.press(0, 3.0);
    expect(e.notes[0].status).toBe("pending");
    e.star(3.01);
    expect(e.perfect).toBe(1);
  });
});

describe("energy, FEVER and failure", () => {
  it("fills at 100 → FEVER 8 s: ×2 score, frozen energy, misses don't drain; back to 50 after", () => {
    // 20 perfects at 0.25 s spacing → 50 + 20×2.5 = 100 → fever starts on the 20th hit (t = 4.75)
    const notes: RawNote[] = [];
    for (let i = 0; i < 30; i++) notes.push({ t: 0.5 + i * 0.25, type: "tap", lane: i % 4 });
    const e = new RhythmEngine(mkChart(notes, 16));
    // 命中前 19 个（能量 97.5）
    for (let i = 0; i < 19; i++) e.press(i % 4, 0.5 + i * 0.25);
    expect(e.feverActive).toBe(false);
    expect(e.score).toBe(19 * 1000);
    // 第 20 个触发 fever：这一锤本身仍是 ×1，之后 ×2
    e.press(19 % 4, 0.5 + 19 * 0.25);
    expect(e.feverActive).toBe(true);
    expect(e.mult).toBe(FEVER_MULT);
    expect(e.feverCount).toBe(1);
    expect(e.score).toBe(20 * 1000);
    const evAfter20 = e.drainEvents();
    expect(evAfter20[evAfter20.length - 1].kind).toBe("feverStart");
    // fever 中的命中 ×2，baseScore 只记 ×1
    e.press(20 % 4, 0.5 + 20 * 0.25);
    expect(e.score).toBe(20 * 1000 + 2000);
    expect(e.baseScore).toBe(21 * 1000);
    // 漏掉第 21 个：能量冻结在 100、不失败
    e.update(0.5 + 21 * 0.25 + 0.2);
    expect(e.miss).toBe(1);
    expect(e.energy).toBe(100);
    expect(e.status).toBe("playing");
    // 8 秒后 fever 结束：能量回到 50
    e.update(5.25 + FEVER_TIME + 0.05);
    expect(e.feverActive).toBe(false);
    expect(e.energy).toBe(ENERGY.afterFever);
    expect(e.drainEvents().some((x) => x.kind === "feverEnd")).toBe(true);
  });

  it("energy reaching 0 fails the show: status failed, rank '-', inputs ignored", () => {
    const notes: RawNote[] = [];
    for (let i = 0; i < 12; i++) notes.push({ t: 0.5 + i * 0.5, type: "tap", lane: i % 4 });
    const e = new RhythmEngine(mkChart(notes, 8));
    // 50 / 7 → 第 8 次 MISS 让能量落到 0
    e.update(0.5 + 7 * 0.5 + 0.25);
    expect(e.miss).toBe(8);
    expect(e.status).toBe("failed");
    expect(e.failReason).toBe("energy");
    expect(e.energy).toBe(0);
    const r = e.result();
    expect(r.status).toBe("failed");
    expect(r.rank).toBe("-");
    expect(r.progress).toBeLessThan(1);
    // 失败后输入无效
    const before = e.judgedPoints;
    e.press(6 % 4, 4.25);
    expect(e.judgedPoints).toBe(before);
  });

  it("a star hit can push energy over the top into FEVER", () => {
    const e = new RhythmEngine(mkChart([{ t: 1, type: "star" }]));
    e.energy = 95;
    e.star(1.0);
    expect(e.feverActive).toBe(true);
    expect(e.energy).toBe(100);
  });
});

describe("clearing & results", () => {
  it("clears at chart.duration; a perfect run is FC + AP + S+ with 100% accuracy", () => {
    const chart = mkChart([{ t: 0.5, type: "tap", lane: 0 }, { t: 1.0, type: "hold", lane: 1, dur: 0.5 }, { t: 2.2, type: "star" }], 3);
    const e = perfectBot(chart);
    const r = e.result();
    expect(r.status).toBe("cleared");
    expect(r.accuracy).toBe(1);
    expect(r.rank).toBe("S+");
    expect(r.fullCombo).toBe(true);
    expect(r.allPerfect).toBe(true);
    expect(r.judgedPoints).toBe(r.totalPoints);
    expect(r.totalPoints).toBe(1 + 2 + 1);
    expect(r.baseScore).toBe(chart.maxScore);
    expect(r.score).toBeGreaterThanOrEqual(chart.maxScore); // FEVER ×2 可能让实得分更高
  });

  it("one miss breaks full combo; accuracy reflects lost value", () => {
    const chart = mkChart([{ t: 0.5, type: "tap", lane: 0 }, { t: 1.0, type: "hold", lane: 1, dur: 0.5 }, { t: 2.5, type: "tap", lane: 2 }], 3);
    const e = new RhythmEngine(chart);
    e.press(0, 0.5);
    e.press(1, 1.0);
    e.release(1, 1.5);
    e.update(3.1);
    const r = e.result();
    expect(r.status).toBe("cleared");
    expect(r.miss).toBe(1);
    expect(r.fullCombo).toBe(false);
    expect(r.allPerfect).toBe(false);
    expect(r.accuracy).toBeCloseTo(2000 / 3000, 5);
    expect(r.rank).toBe("D");
  });

  it("result() summarises counts and accuracy", () => {
    const e = new RhythmEngine(mkChart([{ t: 0.5, type: "tap", lane: 0 }, { t: 1.0, type: "tap", lane: 1 }], 2));
    e.press(0, 0.5);
    e.press(1, 1.06); // great
    e.update(2.1);
    const r: EngineResult = e.result();
    expect(r.perfect).toBe(1);
    expect(r.great).toBe(1);
    expect(r.combo).toBe(2);
    expect(r.maxCombo).toBe(2);
    expect(r.accuracy).toBeCloseTo(1700 / 2000, 5);
    expect(r.rank).toBe("B");
  });
});

describe("records", () => {
  it("keeps the highest cleared score; failed runs are never recorded", () => {
    let map = emptyRecords();
    const base: EngineResult = {
      songId: "starlight", difficulty: "easy", status: "cleared", failReason: null, score: 50000, maxScore: 100000, baseScore: 40000,
      accuracy: 0.4, rank: "D", combo: 10, maxCombo: 20, perfect: 10, great: 5, good: 2, miss: 1, totalPoints: 40, judgedPoints: 40,
      feverCount: 0, starHits: 0, starTotal: 3, fullCombo: false, allPerfect: false, progress: 1, time: 60, duration: 60,
    };
    let r = applyResult(map, base);
    expect(r.isNew).toBe(true);
    map = r.map;
    expect(map[recordKey("starlight", "easy")].score).toBe(50000);
    // 更低分不覆盖
    r = applyResult(map, { ...base, score: 40000, accuracy: 0.5 });
    expect(r.isNew).toBe(false);
    expect(r.prevBest).toBe(50000);
    // 更高分覆盖
    r = applyResult(map, { ...base, score: 90000, accuracy: 0.9, rank: "A", fullCombo: true });
    expect(r.isNew).toBe(true);
    map = r.map;
    expect(map[recordKey("starlight", "easy")].rank).toBe("A");
    expect(map[recordKey("starlight", "easy")].fullCombo).toBe(true);
    // 失败的局不进记录
    r = applyResult(map, { ...base, status: "failed", score: 999999 });
    expect(r.isNew).toBe(false);
    expect(r.map[recordKey("starlight", "easy")].score).toBe(90000);
  });
});

describe("shipped charts (public/songs/*.json)", () => {
  const manifest = JSON.parse(readFileSync(new URL("../../public/songs/manifest.json", import.meta.url), "utf-8")) as {
    songs: { id: string; audio: string; duration: number; charts: { file: string; difficulty: "easy" | "hard"; maxScore: number; noteCount: number; starCount: number }[] }[];
  };
  const charts: Chart[] = [];
  for (const song of manifest.songs) {
    for (const c of song.charts) {
      charts.push(JSON.parse(readFileSync(new URL(`../../public/${c.file}`, import.meta.url), "utf-8")) as Chart);
    }
  }

  it("manifest lists 3 songs × 2 difficulties with matching metadata", () => {
    expect(manifest.songs.map((s) => s.id)).toEqual(["starlight", "neon", "supernova"]);
    expect(charts.length).toBe(6);
    for (const song of manifest.songs) {
      expect(song.charts.map((c) => c.difficulty)).toEqual(["easy", "hard"]);
      for (const cm of song.charts) {
        const ch = charts.find((c) => c.songId === song.id && c.difficulty === cm.difficulty)!;
        expect(ch.maxScore).toBe(cm.maxScore);
        expect(ch.notes.length).toBeGreaterThan(100);
        expect(ch.duration).toBeCloseTo(song.duration, 3);
        expect(ch.notes.filter((n) => n.type === "star").length).toBe(cm.starCount);
        expect(ch.notes.filter((n) => n.type !== "star").length).toBe(cm.noteCount);
      }
    }
  });

  it("every chart is structurally valid: sorted, in range, unique lanes, no overlaps, clear star windows", () => {
    for (const ch of charts) {
      const label = `${ch.songId}/${ch.difficulty}`;
      expect(ch.bpm, label).toBeGreaterThan(100);
      const beat = 60 / ch.bpm;
      const points: { lane: number; t0: number; t1: number }[] = [];
      const stars: number[] = [];
      let prevT = -1;
      for (const n of ch.notes) {
        expect(n.t, label).toBeGreaterThanOrEqual(prevT);
        prevT = n.t;
        expect(n.t).toBeLessThanOrEqual(ch.duration - 0.5);
        if (n.type === "star") {
          stars.push(n.t);
          continue;
        }
        if (n.type === "tap") {
          points.push({ lane: n.lane!, t0: n.t, t1: n.t });
        } else if (n.type === "hold") {
          expect(n.dur, label).toBeGreaterThanOrEqual(0.5 * beat - 1e-6);
          expect(n.t + n.dur!, label).toBeLessThanOrEqual(ch.duration - 0.2);
          points.push({ lane: n.lane!, t0: n.t, t1: n.t + n.dur! });
        } else if (n.type === "slide") {
          const a = n.anchors!;
          expect(a.length, label).toBeGreaterThanOrEqual(2);
          expect(a[0].t, label).toBe(0);
          expect(a[0].lane, label).toBe(n.lane);
          const lanes = new Set(a.map((x) => x.lane));
          expect(lanes.size, label).toBe(a.length); // 同一滑动链不重复轨道
          for (let i = 0; i < a.length; i++) {
            if (i > 0) expect(a[i].t, label).toBeGreaterThan(a[i - 1].t);
            points.push({ lane: a[i].lane, t0: n.t + a[i].t, t1: n.t + a[i].t });
          }
        }
      }
      // 同轨不重叠、最小间隔 ≥ 0.11 s
      for (const lane of [0, 1, 2, 3]) {
        const ps = points.filter((p) => p.lane === lane).sort((a, b) => a.t0 - b.t0);
        for (let i = 1; i < ps.length; i++) {
          expect(ps[i].t0 - ps[i - 1].t1, `${label} lane ${lane} @${ps[i].t0}`).toBeGreaterThanOrEqual(0.11);
        }
      }
      // 星拍窗口（±0.30 s）内没有别的音符
      for (const s of stars) {
        for (const p of points) expect(Math.abs(p.t0 - s), `${label} star @${s}`).toBeGreaterThanOrEqual(0.3);
      }
      // 同刻最多 2 轨同时按下
      const byTime = new Map<number, Set<number>>();
      for (const p of points) {
        const k = Math.round(p.t0 * 1000);
        if (!byTime.has(k)) byTime.set(k, new Set());
        byTime.get(k)!.add(p.lane);
      }
      for (const [, lanes] of byTime) expect(lanes.size, label).toBeLessThanOrEqual(2);
    }
  });

  it("maxScore matches the engine's computed maximum for all 6 charts", () => {
    for (const ch of charts) {
      const e = new RhythmEngine(ch);
      expect(e.maxScore, `${ch.songId}/${ch.difficulty}`).toBe(ch.maxScore);
      expect(e.totalPoints, `${ch.songId}/${ch.difficulty}`).toBeGreaterThanOrEqual(ch.noteCount);
    }
  });

  it("a perfect bot clears all 6 charts with 100% accuracy, full combo and all perfect", () => {
    for (const ch of charts) {
      const e = perfectBot(ch);
      const r = e.result();
      const label = `${ch.songId}/${ch.difficulty}`;
      expect(r.status, label).toBe("cleared");
      expect(r.miss, label).toBe(0);
      expect(r.accuracy, label).toBe(1);
      expect(r.rank, label).toBe("S+");
      expect(r.fullCombo, label).toBe(true);
      expect(r.allPerfect, label).toBe(true);
      expect(r.judgedPoints, label).toBe(r.totalPoints);
      expect(r.baseScore, label).toBe(ch.maxScore);
      expect(r.feverCount, label).toBeGreaterThanOrEqual(3); // 约 50–60 s 内至少触发 3 次 FEVER
      expect(r.starHits, label).toBe(r.starTotal);
      expect(r.score, label).toBeGreaterThan(ch.maxScore); // FEVER ×2 加成
    }
  });

  it("an idle player fails every chart on energy before it ends", () => {
    for (const ch of charts) {
      const e = new RhythmEngine(ch);
      for (let t = 0; t <= ch.duration + 0.1; t += 1 / 30) {
        e.update(t);
        if (e.finished) break;
      }
      const r = e.result();
      const label = `${ch.songId}/${ch.difficulty}`;
      expect(r.status, label).toBe("failed");
      expect(r.failReason, label).toBe("energy");
      expect(r.score, label).toBe(0);
      expect(r.combo, label).toBe(0);
    }
  });
});
