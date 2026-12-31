import { beforeAll, describe, expect, it } from "vitest";

/* 在导入 session 之前提供最小浏览器环境（Node 环境的 Vitest） */
const mem = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = {
  setTimeout: () => 0,
  clearTimeout: () => {},
};
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
  setItem: (k: string, v: string) => {
    mem.set(k, String(v));
  },
  removeItem: (k: string) => {
    mem.delete(k);
  },
};

type SessionModule = typeof import("../game/session");
type StoreModule = typeof import("../game/store");
type DataModule = typeof import("../game/data");

let S: SessionModule;
let storeMod: StoreModule;
let D: DataModule;

beforeAll(async () => {
  D = await import("../game/data");
  storeMod = await import("../game/store");
  S = await import("../game/session");
  S.initSession();
});

const get = () => storeMod.useGame.getState();
const sumPts = (rows: { pts: number }[]) => rows.reduce((a, b) => a + b.pts, 0);

describe("会话流程：菜单配置与道具接口", () => {
  it("初始化与菜单选择（模式 / 奖杯 / 赛道 / 车手 / 引擎 / 自动油门）", () => {
    S.initSession();
    expect(get().phase).toBe("menu");
    expect(get().setup.mode).toBe("gp");
    S.setMode("gp");
    S.selectCup("lime");
    S.selectCc(100);
    S.selectCharacter("fox");
    if (!get().setup.autoAccel) S.toggleAutoAccel();
    expect(get().setup).toMatchObject({ mode: "gp", cupId: "lime", trackId: "sunny-meadow", cc: 100, characterId: "fox", autoAccel: true });

    S.setMode("single");
    expect(get().setup.mode).toBe("single");
    S.selectCup("flame");
    expect(get().setup.cupId).toBe("flame");
    expect(get().setup.trackId).toBe("lava-canyon");
    S.selectTrack("frost-crystal");
    expect(get().setup.trackId).toBe("frost-crystal");
    expect(get().setup.cupId).toBe("flame");
    S.selectCharacter("unicorn");
    S.selectCc(150);
    S.toggleAutoAccel();
    expect(get().setup).toMatchObject({ characterId: "unicorn", cc: 150, autoAccel: false });
    expect(get().records.characterId).toBe("unicorn");
    expect(get().records.cc).toBe(150);
    expect(get().records.autoAccel).toBe(false);
    const saved = JSON.parse(mem.get("fungame.kart.records.v1") ?? "{}");
    expect(saved.characterId).toBe("unicorn");

    S.setMode("gp");
    expect(get().setup.trackId).toBe("lava-canyon");
    // 还原设置
    S.selectCharacter("fox");
    S.selectCc(100);
    if (!get().setup.autoAccel) S.toggleAutoAccel();
    S.selectCup("lime");
  });

  it("静音、导入存档与非法数据清洗", () => {
    S.setMuted(true);
    expect(get().muted).toBe(true);
    expect(mem.get("fungame.kart.muted.v1")).toBe("1");
    S.setMuted(false);
    expect(get().muted).toBe(false);
    S.importSave({ v: 1, records: { bestScore: 9876, bestGP: 5000, wins: 4, races: 10, characterId: "robot", cc: 150, autoAccel: false, bestLapByTrack: { "sunny-meadow": 17.5, bad: -3 }, cupBest: { lime: 9876 } } });
    expect(get().records.bestScore).toBe(9876);
    expect(get().records.characterId).toBe("robot");
    expect(get().setup.characterId).toBe("robot");
    expect(get().setup.cc).toBe(150);
    expect(get().records.bestLapByTrack["sunny-meadow"]).toBe(17.5);
    expect(get().records.bestLapByTrack.bad).toBeUndefined();
    // 非法数据不破坏现状
    S.importSave("garbage");
    S.importSave({ records: { bestScore: -5, characterId: "nobody", cc: 999 } });
    expect(get().records.bestScore).toBe(0);
    expect(get().records.characterId).toBe("fox");
    expect(get().records.cc).toBe(100);
    // 还原默认
    S.importSave({ records: { bestScore: 0, bestGP: 0, wins: 0, races: 0, characterId: "fox", cc: 100, autoAccel: true } });
  });

  it("暂停 / 继续 / 静音切换", () => {
    S.startSingleRace("sunny-meadow", 20261230);
    expect(get().phase).toBe("playing");
    S.pause();
    expect(get().phase).toBe("paused");
    S.resume();
    expect(get().phase).toBe("playing");
    S.pause();
    expect(get().phase).toBe("paused");
    S.toggleMute();
    expect(get().muted).toBe(true);
    S.toggleMute();
    expect(get().muted).toBe(false);
    S.toMenu();
    expect(get().phase).toBe("menu");
  });
});

describe("会话流程：大奖赛", () => {
  it("四场大奖赛：中间结算保持 playing、最终结算进入 over 且积分 / 得分 / 纪录自洽", () => {
    // 用干净纪录开始
    S.importSave({ records: { bestScore: 0, bestGP: 0, wins: 0, races: 0, characterId: "fox", cc: 100, autoAccel: true } });
    S.startGrandPrix("lime", 20261230);
    let st = get();
    expect(st.raceCount).toBe(4);
    expect(st.raceIndex).toBe(0);
    expect(st.raceIds).toEqual(D.CUP_BY_ID.lime.tracks);
    expect(st.setup.mode).toBe("gp");
    expect(st.cupStandings.length).toBe(8);
    expect(st.cupStandings.every((s) => s.pts === 0)).toBe(true);
    expect(st.phase).toBe("playing");
    expect(st.screen).toBe("countdown");

    const scores: number[] = [];
    let wins = 0;
    for (let race = 0; race < 4; race++) {
      S.debugFinishRace();
      st = get();
      const rr = st.raceResult!;
      expect(rr).not.toBeNull();
      expect(rr.raceIndex).toBe(race);
      expect(rr.rows.length).toBe(8);
      expect(rr.rows.map((r) => r.place)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      const me = rr.rows.find((r) => r.isPlayer)!;
      expect(rr.playerPlace).toBe(me.place);
      expect(rr.playerPoints).toBe(D.PLACE_POINTS[me.place - 1]);
      expect(rr.playerScore).toBeGreaterThan(0);
      scores.push(rr.playerScore);
      if (me.place === 1) wins += 1;
      expect(st.totalScore).toBe(scores.reduce((a, b) => a + b, 0));
      expect(st.liveScore).toBe(st.totalScore);
      expect(st.cupStandings.length).toBe(8);
      expect(st.cupStandings.every((r) => r.racePts.length === race + 1)).toBe(true);
      expect(sumPts(st.cupStandings)).toBe(58 * (race + 1));
      if (race < 3) {
        expect(rr.isFinal).toBe(false);
        expect(st.phase).toBe("playing");
        expect(st.screen).toBe("raceResult");
        expect(st.finalResult).toBeNull();
        S.nextRace();
        const after = get();
        expect(after.raceIndex).toBe(race + 1);
        expect(after.screen).toBe("countdown");
        expect(after.phase).toBe("playing");
        expect(after.setup.trackId).toBe(D.CUP_BY_ID.lime.tracks[race + 1]);
        expect(after.totalScore).toBe(st.totalScore);
      } else {
        expect(rr.isFinal).toBe(true);
        expect(st.phase).toBe("over");
        expect(st.screen).toBe("cupResult");
      }
    }
    st = get();
    const fr = st.finalResult!;
    expect(fr).not.toBeNull();
    expect(fr.mode).toBe("gp");
    expect(fr.cupId).toBe("lime");
    expect(fr.place).toBe(st.raceResult!.playerPlace);
    expect(fr.totalScore).toBe(st.totalScore);
    expect(fr.rows.length).toBe(8);
    expect(sumPts(fr.rows)).toBe(232);
    // 总积分降序
    for (let i = 1; i < fr.rows.length; i++) expect(fr.rows[i].pts).toBeLessThanOrEqual(fr.rows[i - 1].pts);
    expect(fr.newRecord).toBe(true);
    expect(fr.prevBest).toBe(0);
    expect(st.records.bestScore).toBe(fr.totalScore);
    expect(st.records.bestGP).toBe(fr.totalScore);
    expect(st.records.cupBest.lime).toBe(fr.totalScore);
    expect(st.records.races).toBe(4);
    expect(st.records.wins).toBe(wins);
    expect(st.records.bestLapByTrack["sunny-meadow"]).toBeGreaterThan(0);
    // 持久化
    const saved = JSON.parse(mem.get("fungame.kart.records.v1") ?? "{}");
    expect(saved.bestScore).toBe(fr.totalScore);
  });

  it("重开本场会回滚本场已结算的积分与得分", () => {
    S.startGrandPrix("lime", 20261230);
    S.debugFinishRace();
    const after1 = get();
    const total1 = after1.totalScore;
    const pts1 = after1.cupStandings.map((s) => ({ ...s, racePts: [...s.racePts] }));
    expect(after1.raceResult?.isFinal).toBe(false);
    S.nextRace();
    expect(get().raceIndex).toBe(1);

    // 比赛中重开
    S.hostRestart();
    let st = get();
    expect(st.phase).toBe("playing");
    expect(st.screen).toBe("countdown");
    expect(st.raceIndex).toBe(1);
    expect(st.totalScore).toBe(total1);
    expect(st.cupStandings.every((s) => s.racePts.length === 1)).toBe(true);

    // 完成第 2 场后，在中间结算界面重开本场 → 回滚到第 2 场之前
    S.debugFinishRace();
    st = get();
    expect(st.screen).toBe("raceResult");
    expect(st.raceIndex).toBe(1);
    expect(st.totalScore).toBeGreaterThan(total1);
    expect(st.cupStandings.every((s) => s.racePts.length === 2)).toBe(true);
    S.restartCurrentRace();
    st = get();
    expect(st.phase).toBe("playing");
    expect(st.screen).toBe("countdown");
    expect(st.raceIndex).toBe(1);
    expect(st.raceResult).toBeNull();
    expect(st.totalScore).toBe(total1);
    expect(st.cupStandings).toEqual(pts1);
    expect(st.cupStandings.every((s) => s.racePts.length === 1)).toBe(true);
  });

  it("hostNextLevel 在中间结算进入下一场；结束后再战重新开始；返回菜单清空进度", () => {
    S.startGrandPrix("star", 5566);
    S.debugFinishRace();
    expect(get().screen).toBe("raceResult");
    S.hostNextLevel();
    expect(get().raceIndex).toBe(1);
    expect(get().screen).toBe("countdown");
    expect(get().setup.trackId).toBe("cloud-stair".replace("cloud-stair", D.CUP_BY_ID.star.tracks[1]));
    // 跑到结束
    for (let i = 0; i < 3; i++) {
      S.debugFinishRace();
      if (get().phase !== "over") {
        if (get().screen === "raceResult") S.hostNextLevel();
      }
    }
    expect(get().phase).toBe("over");
    expect(get().screen).toBe("cupResult");
    const finalScore = get().totalScore;
    expect(finalScore).toBeGreaterThan(0);
    S.hostNextLevel(); // 结束后按“再来一次”
    const st = get();
    expect(st.phase).toBe("playing");
    expect(st.screen).toBe("countdown");
    expect(st.raceIndex).toBe(0);
    expect(st.totalScore).toBe(0);
    expect(st.finalResult).toBeNull();
    S.toMenu();
    expect(get().phase).toBe("menu");
    expect(get().cupStandings).toEqual([]);
    expect(get().totalScore).toBe(0);
    expect(get().hud).toBeNull();
  });
});

describe("会话流程：单场竞速", () => {
  it("单场完赛直接进入结算，retryRun 重开同一赛道", () => {
    S.selectCharacter("unicorn");
    S.selectCc(150);
    S.startSingleRace("rainbow-road", 123456);
    let st = get();
    expect(st.raceCount).toBe(1);
    expect(st.setup.mode).toBe("single");
    expect(st.setup.cupId).toBe("rainbow");
    expect(st.raceIds).toEqual(["rainbow-road"]);
    S.debugFinishRace();
    st = get();
    expect(st.phase).toBe("over");
    expect(st.screen).toBe("cupResult");
    const fr = st.finalResult!;
    expect(fr.mode).toBe("single");
    expect(fr.place).toBe(st.raceResult!.playerPlace);
    expect(fr.totalScore).toBe(st.raceResult!.playerScore);
    expect(fr.totalScore).toBe(st.totalScore);
    expect(fr.cc).toBe(150);
    expect(fr.playerChar).toBe("unicorn");
    expect(st.records.bestLapByTrack["rainbow-road"]).toBeGreaterThan(0);
    expect(st.records.races).toBeGreaterThanOrEqual(1);
    // 再跑一场
    S.retryRun();
    st = get();
    expect(st.phase).toBe("playing");
    expect(st.screen).toBe("countdown");
    expect(st.totalScore).toBe(0);
    expect(st.setup.trackId).toBe("rainbow-road");
    expect(st.setup.characterId).toBe("unicorn");
  });

  it("计时提示：多圈比赛进度随自动推进递增且无异常", () => {
    S.debugStartRace("orbit-highway", 100, "fox");
    const ok = S.debugAdvanceUntil("anti", 30, 2);
    expect(ok).toBe(true);
    const st = get();
    expect(st.phase).toBe("playing");
    expect(st.screen).toBe("racing");
    expect(st.hud?.anti).toBe(true);
    expect(st.hud?.racers.length).toBe(8);
    expect(st.liveScore).toBeGreaterThanOrEqual(0);
    S.toMenu();
  });
});
