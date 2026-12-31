/** QA 探针（仅 ?debug=1 安装 window.__kart）：状态查询、开始演示比赛、快进、直接结算与截图摆拍。 */
import { audio } from "./game/audio";
import {
  debugAdvance,
  debugAdvanceUntil,
  debugFreeze,
  debugFastSim,
  debugFinishRace,
  debugNextRace,
  debugSetAuto,
  debugStartRace,
  getLiveEngine,
  pauseOrResume,
  retryRun,
  startFromMenu,
  startGrandPrix,
  toMenu,
} from "./game/session";
import { useGame } from "./game/store";
import type { ItemId } from "./game/items";
import type { CcClass } from "./game/types";

export function installDebug(): void {
  const api = {
    store: useGame,
    audio,
    info() {
      const s = useGame.getState();
      const e = getLiveEngine();
      const p = e?.racers[0];
      const frame = (window as unknown as { __kartFrame?: unknown }).__kartFrame;
      return {
        phase: s.phase,
        screen: s.screen,
        mode: s.setup.mode,
        trackId: s.setup.trackId,
        cc: s.setup.cc,
        char: s.setup.characterId,
        raceIndex: s.raceIndex,
        totalScore: s.totalScore,
        liveScore: s.liveScore,
        records: s.records,
        player: p
          ? {
              id: p.id,
              dist: Math.round(p.dist * 10) / 10,
              x: Math.round(p.x * 100) / 100,
              speed: Math.round(p.speed * 10) / 10,
              place: p.place,
              lap: p.lap,
              coins: p.coins,
              item: p.item,
              drifting: p.drifting,
              driftTier: p.driftTier,
              boostTime: p.boostTime,
              airborne: p.airborne,
              glider: p.glider,
              anti: p.inAnti,
              drifts: p.drifts,
              tricks: p.tricks,
              hits: p.hits,
              lapTimes: p.lapTimes,
            }
          : null,
        engine: e
          ? {
              time: Math.round(e.raceTime * 10) / 10,
              projectiles: e.projectiles.length,
              hazards: e.hazards.length,
              racers: e.racers.map((r) => ({ id: r.id, place: r.place, dist: Math.round(r.dist), lap: r.lap, finished: r.finished })),
            }
          : null,
        hud: s.hud,
        raceResult: s.raceResult
          ? { place: s.raceResult.playerPlace, pts: s.raceResult.playerPoints, score: s.raceResult.playerScore, isFinal: s.raceResult.isFinal }
          : null,
        finalResult: s.finalResult,
        audio: audio.info(),
        frame,
      };
    },
    start() {
      startFromMenu();
    },
    pause() {
      pauseOrResume();
    },
    toMenu() {
      toMenu();
    },
    retry() {
      retryRun();
    },
    next() {
      debugNextRace();
    },
    /** 开始一场自动演示（自动玩家），skip=true 时跳过倒计时并推进 initialSeconds 秒 */
    demo(trackId: string, cc: CcClass = 100, charId = "fox", advanceSeconds = 0) {
      debugStartRace(trackId, cc, charId);
      if (advanceSeconds > 0) debugAdvance(advanceSeconds);
      return api.info();
    },
    /** 给玩家直接塞一个道具（仅调试） */
    give(item: ItemId = "mushroom") {
      const e = getLiveEngine();
      if (!e) return false;
      const p = e.racers[0];
      p.item = item;
      p.itemCount = item === "triple" ? 3 : 1;
      p.roulette = 0;
      p.rollItem = null;
      return true;
    },
    startRace: debugStartRace,
    advance: debugAdvance,
    advanceUntil(kind: "glider" | "airborne" | "drifting" | "anti" | "star" | "item" | "targeting", maxSeconds = 45, advanceFirst = 0) {
      return debugAdvanceUntil(kind, maxSeconds, advanceFirst);
    },
    freeze(v: boolean) {
      debugFreeze(v);
    },
    finish: debugFinishRace,
    setAuto: debugSetAuto,
    fastSim: debugFastSim,
    /** 直接摆出某杯赛的最终结算画面（用自动玩家快速跑完） */
    demoCup(cupId: "lime" | "flame" | "star" | "rainbow", cc: CcClass = 100, charId = "fox") {
      useGame.getState().setSetup({ characterId: charId, cc });
      // 使用大奖赛路径，第一场直接快进完赛
      startGrandPrix(cupId, 20261230);
      debugFinishRace();
      return api.info();
    },
  };
  (window as unknown as { __kart?: typeof api }).__kart = api;
}
