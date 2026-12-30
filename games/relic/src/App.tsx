import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect } from "react";
import * as THREE from "three";
import { audio } from "./game/audio";
import { cellToWorldX, cellToWorldZ, RELICS } from "./game/constants";
import { hoveredCell, moveCursor } from "./game/hover";
import { findPath, findValidPair } from "./game/path";
import {
  continueNow,
  debugSetEngine,
  getEngine,
  kickCamera,
  pickCell,
  requestHint,
  requestShuffle,
  retryRun,
  setMuted,
  startRun,
  toMenu,
  togglePause,
} from "./game/session";
import { useGameStore } from "./game/store";
import { debugCam } from "./scene/debugCam";
import { GameScene } from "./scene/Scene";
import { Hud } from "./ui/Hud";
import { Overlays } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";

const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");

/** 透明拾取平面所在高度：取棋子中段，点击棋子上下都不容易偏到相邻行。 */
const PICK_Y = 0.5;

export default function App() {
  const phase = useGameStore((s) => s.phase);

  // 键盘操作 + 首次交互解锁音频
  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      audio.startBgm();
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });

    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(code)) e.preventDefault();
      if (e.repeat) return;
      const st = useGameStore.getState();
      const ph = st.phase;
      if (code === "KeyM") {
        setMuted(!st.muted);
        return;
      }
      if (code === "Escape" || code === "KeyP") {
        if (ph === "playing" || ph === "paused") togglePause();
        return;
      }
      if (ph === "menu") {
        if (code === "Enter" || code === "Space") startRun();
        return;
      }
      if (ph === "over") {
        if (code === "Enter" || code === "Space") retryRun();
        return;
      }
      if (ph === "paused") {
        if (code === "Enter" || code === "Space") togglePause();
        return;
      }
      // playing
      const eng = getEngine();
      if (!eng) return;
      if (eng.intermission > 0) {
        if (code === "Enter" || code === "Space") continueNow();
        return;
      }
      if (code === "ArrowLeft") moveCursor(0, -1, eng.rows, eng.cols);
      else if (code === "ArrowRight") moveCursor(0, 1, eng.rows, eng.cols);
      else if (code === "ArrowUp") moveCursor(-1, 0, eng.rows, eng.cols);
      else if (code === "ArrowDown") moveCursor(1, 0, eng.rows, eng.cols);
      else if (code === "Enter" || code === "Space") {
        const h = hoveredCell(eng.rows, eng.cols);
        if (h) pickCell(h.r, h.c);
      } else if (code === "KeyH") requestHint();
      else if (code === "KeyS") requestShuffle();
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, []);

  // 手柄：摇杆 / 十字键移光标，A 选中，Y 提示，X 重排，Start 开始 / 暂停 / 继续
  useEffect(() => {
    let prevStart = false;
    let prevA = false;
    let prevY = false;
    let prevX = false;
    let moveCd = 0;
    const timer = window.setInterval(() => {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (const p of pads) if (p && p.connected) { gp = p; break; }
      if (!gp) return;
      const st = useGameStore.getState();
      const ph = st.phase;
      const eng = getEngine();
      const ax = gp.axes[0] ?? 0;
      const ay = gp.axes[1] ?? 0;
      const left = ax < -0.55 || !!gp.buttons[14]?.pressed;
      const right = ax > 0.55 || !!gp.buttons[15]?.pressed;
      const up = ay < -0.55 || !!gp.buttons[12]?.pressed;
      const down = ay > 0.55 || !!gp.buttons[13]?.pressed;
      if (ph === "playing" && eng && eng.intermission <= 0 && Date.now() >= moveCd) {
        if (left) { moveCursor(0, -1, eng.rows, eng.cols); moveCd = Date.now() + 170; }
        else if (right) { moveCursor(0, 1, eng.rows, eng.cols); moveCd = Date.now() + 170; }
        else if (up) { moveCursor(-1, 0, eng.rows, eng.cols); moveCd = Date.now() + 170; }
        else if (down) { moveCursor(1, 0, eng.rows, eng.cols); moveCd = Date.now() + 170; }
      }
      const a = !!gp.buttons[0]?.pressed;
      const y = !!gp.buttons[3]?.pressed;
      const x = !!gp.buttons[2]?.pressed;
      if (ph === "playing" && eng) {
        if (eng.intermission > 0) {
          if (a && !prevA) continueNow();
        } else {
          if (a && !prevA) {
            const h = hoveredCell(eng.rows, eng.cols);
            if (h) pickCell(h.r, h.c);
          }
          if (y && !prevY) requestHint();
          if (x && !prevX) requestShuffle();
        }
      }
      const start = !!gp.buttons[9]?.pressed;
      if (start && !prevStart) {
        if (ph === "menu") startRun();
        else if (ph === "playing" || ph === "paused") togglePause();
        else if (ph === "over") retryRun();
      }
      prevStart = start;
      prevA = a;
      prevY = y;
      prevX = x;
    }, 16);
    return () => window.clearInterval(timer);
  }, []);

  // 调试 / QA 钩子（仅 ?debug=1）
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __relic?: unknown; __clFrame?: Record<string, number> };
    w.__relic = {
      store: useGameStore,
      engine: getEngine,
      start: (seed?: number) => startRun(seed),
      retry: retryRun,
      menu: toMenu,
      pause: togglePause,
      continue: continueNow,
      hint: requestHint,
      shuffle: requestShuffle,
      pick: (r: number, c: number) => pickCell(r, c),
      setEngine: debugSetEngine,
      validPair: () => {
        const e = getEngine();
        return e ? findValidPair(e.board, e.rows, e.cols) : null;
      },
      board: () => {
        const e = getEngine();
        return e ? e.board.map((row) => row.slice()) : null;
      },
      /** 找一对同类但连不通（>2 次转弯或被堵死）的棋子，供真实点击的「卡住」测试。 */
      blockedPair: () => {
        const e = getEngine();
        if (!e) return null;
        const cells: { r: number; c: number }[] = [];
        for (let r = 0; r < e.rows; r++) for (let c = 0; c < e.cols; c++) if (e.board[r][c] >= 0) cells.push({ r, c });
        for (let i = 0; i < cells.length; i++) {
          for (let j = i + 1; j < cells.length; j++) {
            const a = cells[i];
            const b = cells[j];
            if (e.board[a.r][a.c] !== e.board[b.r][b.c]) continue;
            if (!findPath(e.board, e.rows, e.cols, a, b)) return { a, b };
          }
        }
        return null;
      },
      solveOne: () => {
        const e = getEngine();
        if (!e) return null;
        const pair = findValidPair(e.board, e.rows, e.cols);
        if (!pair) return null;
        pickCell(pair.a.r, pair.a.c);
        pickCell(pair.b.r, pair.b.c);
        return pair;
      },
      forceTime: (t: number) => {
        const e = getEngine();
        if (e) e.timeLeft = t;
      },
      kick: (v: number) => kickCamera(v),
      /** 把真实棋盘格投影成屏幕像素（与拾取平面同一高度，供真实鼠标 / 触屏点击测试）。 */
      cellScreen: (r: number, c: number) => {
        const cam = debugCam.camera;
        const st = useGameStore.getState();
        if (!cam) return null;
        const v = new THREE.Vector3(cellToWorldX(c, st.cols), PICK_Y, cellToWorldZ(r, st.rows)).project(cam);
        return { x: Math.round((v.x * 0.5 + 0.5) * window.innerWidth), y: Math.round((-v.y * 0.5 + 0.5) * window.innerHeight) };
      },
      info: () => {
        const e = getEngine();
        const s = useGameStore.getState();
        const f = w.__clFrame ?? {};
        return {
          phase: s.phase,
          stageIndex: s.stageIndex,
          stagesCleared: e?.stagesCleared ?? 0,
          score: s.score,
          best: s.best,
          combo: s.combo,
          mult: s.mult,
          comboTimer: s.comboTimer,
          time: s.time,
          timeLeftExact: e ? +e.timeLeft.toFixed(2) : 0,
          remainingPairs: s.remainingPairs,
          totalPairs: s.totalPairs,
          hintsLeft: s.hintsLeft,
          shufflesLeft: s.shufflesLeft,
          intermission: s.intermission,
          rows: s.rows,
          cols: s.cols,
          layoutVersion: s.layoutVersion,
          selected: e?.selected ?? null,
          hint: e?.hintState ? { a: e.hintState.a, b: e.hintState.b, turns: e.hintState.path.length - 2 } : null,
          blocked: e?.blocked ? { a: e.blocked.a, b: e.blocked.b } : null,
          engine: e
            ? {
                status: e.status,
                overReason: e.overReason,
                seed: e.seed,
                matches: e.matches,
                maxCombo: e.maxCombo,
                hintsUsed: e.hintsUsed,
                shufflesUsed: e.shufflesUsed,
                autoShuffles: e.autoShuffles,
                invalidTries: e.invalidTries,
                clearBonus: e.clearBonus,
                victoryBonus: e.victoryBonus,
                elapsed: +e.elapsed.toFixed(2),
              }
            : null,
          result: s.result,
          relics: RELICS.length,
          ...f,
          audio: audio.audioInfo(),
        };
      },
    };
    return () => {
      delete w.__relic;
    };
  }, []);

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 38, near: 0.1, far: 220, position: [0, 12, 10] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          const el = gl.domElement;
          el.addEventListener("contextmenu", (ev) => ev.preventDefault());
          el.addEventListener("pointerdown", () => {
            audio.unlock();
            audio.startBgm();
          });
        }}
      >
        <Suspense fallback={null}>
          <GameScene />
        </Suspense>
      </Canvas>

      {phase === "menu" ? <StartMenu /> : null}
      <Hud />
      <Overlays />
    </div>
  );
}
