import { useCallback, useEffect, useMemo, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { World } from "./game/world";
import { FxSystem } from "./scene/fx";
import { medalFor } from "./game/logic";
import { sfx, type AudioScene } from "./game/audio";
import { useGame } from "./game/store";
import { GameScene } from "./scene/GameScene";
import { Hud } from "./ui/Hud";
import { FOG_COLOR } from "./scene/Environment3D";

const MUTE_KEY = "flappy3d.muted.v1";
/** 死亡后至少等多久才允许「一键重开」，防止致死的那一下点击顺手重开。 */
const RESTART_DELAY = 650;

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function App() {
  const fx = useMemo(() => new FxSystem(), []);
  const deadAt = useRef(0);

  const world = useMemo(() => {
    const w = new World({
      onStart() {
        useGame.getState().setPhase("playing");
      },
      onFlap() {
        sfx.flap();
        fx.onFlap(w.birdY, w.speed);
      },
      onScore(total) {
        sfx.score();
        useGame.getState().setScore(total, medalFor(total));
      },
      onHit() {
        deadAt.current = performance.now();
        sfx.hit();
        sfx.die();
        fx.onHit(w.birdY);
        const g = useGame.getState();
        g.setPhase("dead");
        g.triggerFlash();
      },
      onSettle() {
        const g = useGame.getState();
        if (w.score > g.best) sfx.best();
        g.setSettled(true, w.score);
      },
    });
    return w;
  }, [fx]);

  const restart = useCallback(() => {
    world.reset();
    fx.reset();
    const g = useGame.getState();
    g.setScore(0, "none");
    g.setSettled(false, g.best);
    g.setPaused(false);
    g.setPhase("ready");
  }, [world, fx]);

  /** 主输入：继续 / 重开 / 起飞 / 拍翅。 */
  const primary = useCallback(() => {
    sfx.unlock();
    const g = useGame.getState();
    if (g.paused) {
      g.setPaused(false);
      return;
    }
    if (world.phase === "dead") {
      if (world.settled && performance.now() - deadAt.current > RESTART_DELAY) restart();
      return;
    }
    if (world.phase === "ready") sfx.start();
    world.input();
  }, [world, restart]);

  const togglePause = useCallback(() => {
    const g = useGame.getState();
    if (g.phase === "ready") return;
    g.setPaused(!g.paused);
  }, []);

  const toggleMute = useCallback(() => {
    const next = !useGame.getState().muted;
    useGame.getState().setMuted(next);
    sfx.setMuted(next);
    try {
      localStorage.setItem(MUTE_KEY, next ? "1" : "0");
    } catch {
      /* 忽略 */
    }
  }, []);

  // 静音偏好恢复
  useEffect(() => {
    const m = readMuted();
    if (m) {
      useGame.getState().setMuted(true);
      sfx.setMuted(true);
    }
  }, []);

  // 背景音乐随游戏状态切换（菜单 / 游玩 / 暂停 / 结算）
  useEffect(() => {
    const sceneFor = (s: { phase: string; paused: boolean; settled: boolean }): AudioScene => {
      if (s.phase === "ready") return "menu";
      if (s.paused) return "paused";
      if (s.phase === "dead") return s.settled ? "over" : "playing";
      return "playing";
    };
    sfx.setScene(sceneFor(useGame.getState()));
    sfx.startBgm();
    return useGame.subscribe((state, prev) => {
      const next = sceneFor(state);
      const old = sceneFor(prev);
      if (next !== old) sfx.setScene(next);
    });
  }, []);

  // 仅开发构建暴露世界实例：便于在控制台/自动化里逐帧推演复现问题
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __flappy?: World };
    w.__flappy = world;
    return () => {
      delete w.__flappy;
    };
  }, [world]);

  // 键盘
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      switch (e.code) {
        case "Space":
        case "ArrowUp":
        case "KeyW":
        case "Enter":
          e.preventDefault();
          primary();
          break;
        case "KeyR":
          e.preventDefault();
          restart();
          break;
        case "KeyP":
        case "Escape":
          togglePause();
          break;
        case "KeyM":
          toggleMute();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [primary, restart, togglePause, toggleMute]);

  // 切到后台自动暂停，回来时停在暂停界面等待玩家
  useEffect(() => {
    const onHide = () => {
      const g = useGame.getState();
      if (document.visibilityState === "hidden" && g.phase === "playing" && !g.paused) {
        g.setPaused(true);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", onHide);
    };
  }, []);

  return (
    <div
      className="stage"
      onPointerDown={(e) => {
        e.preventDefault();
        primary();
      }}
    >
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: 52, near: 0.5, far: 1200, position: [-2, 5.6, 15.5] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        onCreated={({ gl, scene }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.12;
          scene.background = new THREE.Color(FOG_COLOR);
        }}
      >
        <GameScene world={world} fx={fx} />
      </Canvas>

      <Hud
        onPrimary={primary}
        onRestart={restart}
        onToggleMute={toggleMute}
        onTogglePause={togglePause}
      />
    </div>
  );
}
