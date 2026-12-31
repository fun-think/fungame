import { createGameBridge, type PlayState } from "@fungame/game-sdk";
import { audio } from "./game/audio";
import type { TetrisEngine } from "./game/engine";
import { i18n } from "./game/i18n";

/** 方块坠落：游戏状态由 TetrisEngine（非 zustand）维护，这里通过 engine.subscribe 订阅快照并转发给宿主。 */
export const bridge = createGameBridge("tetris", {
  onCommand(command) {
    switch (command.type) {
      case "init":
        i18n.setLocale(command.settings.locale);
        audio.setMuted(command.settings.muted);
        break;
      case "setMute":
        audio.setMuted(command.muted);
        break;
      case "setLocale":
        i18n.setLocale(command.locale);
        break;
      default:
        break;
    }
  },
});
// 通知宿主已就绪（否则大厅会一直停留在加载遮罩）
bridge.ready();

let current: TetrisEngine | null = null;
let lastState: PlayState | null = null;
let lastScore = -1;
let overReported = false;

export function attachTetrisBridge(engine: TetrisEngine): void {
  if (current === engine) return;
  current = engine;
  lastState = null;
  lastScore = -1;
  overReported = false;

  const sync = () => {
    if (current !== engine) return;
    const snap = engine.getSnapshot();
    const state: PlayState = snap.status === "playing" ? "playing" : snap.status === "paused" ? "paused" : "over";
    if (state !== lastState) {
      lastState = state;
      bridge.setState(state);
    }
    if (snap.score !== lastScore) {
      lastScore = snap.score;
      bridge.reportScore(snap.score, undefined, { lines: snap.lines, level: snap.level });
    }
    if (state === "over" && !overReported) {
      overReported = true;
      bridge.reportGameOver({ score: snap.score, isRecord: false, extra: { lines: snap.lines, level: snap.level } });
    }
  };

  engine.subscribe(sync);
  sync();

  bridge.onCommand((command) => {
    if (current !== engine) return;
    const status = engine.getSnapshot().status;
    if (command.type === "pause" && status === "playing") engine.togglePause();
    else if (command.type === "resume" && status === "paused") engine.togglePause();
  });
}
