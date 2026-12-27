import { Canvas } from "@react-three/fiber";
import { ACESFilmicToneMapping } from "three";
import { useEffect, useRef, useState } from "react";
import { installTouchControls, isTouchDevice } from "@fungame/game-sdk";
import { audio } from "./game/audio";
import { preloadModelLibrary } from "./game/assets/library";
import { preloadVfxTextures } from "./game/assets/vfxTextures";
import { preloadWorldTextures } from "./game/assets/worldTextures";
import { GameScene } from "./game/GameScene";
import { installDebugApi } from "./game/debug";
import { inputState, InputManager } from "./game/input";
import { useGameStore } from "./game/store";
import { DebugPanel } from "./ui/DebugPanel";
import { HUD } from "./ui/HUD";
import { Screens } from "./ui/Screens";

export default function App() {
  const phase = useGameStore((state) => state.phase);
  const runId = useGameStore((state) => state.runId);
  const masterVolume = useGameStore((state) => state.settings.masterVolume);
  const lockTargetRef = useRef<HTMLDivElement>(null);
  const inputManagerRef = useRef<InputManager | null>(null);
  const [lockError, setLockError] = useState<string | null>(null);

  useEffect(() => {
    installDebugApi();
    // 预加载 ComfyUI + Blender 产出的枪械 / 子弹 / 敌人 GLB 模型与骨骼动画
    preloadModelLibrary();
    // 预加载 ComfyUI 生成的枪口焰 / 曳光 / 弹着火星 / 烟尘 / 弹孔贴花
    preloadVfxTextures();
    // 预加载 ComfyUI 生成并后处理的仓库 PBR 表面贴图（地面 / 墙面 / 集装箱 / 卷帘门 / 厂房窗等）
    preloadWorldTextures();
  }, []);

  /* 触屏设备：左侧虚拟摇杆移动、拖动屏幕右侧转向、右下角动作按键（写入 inputState 的虚拟输入通道） */
  useEffect(() => {
    const handle = installTouchControls({
      joystick: {
        onAxis: (x, y) => inputState.setVirtualMove(-y, x),
      },
      onLook: (dx, dy) => inputState.virtualLook(dx * 2.4, dy * 2.4),
      dispatchKey: (code, down) => {
        if (down) inputState.virtualKeyDown(code);
        else inputState.virtualKeyUp(code);
      },
      buttons: [
        { label: "冲刺", key: "ShiftLeft", size: "sm" },
        { label: "换弹", key: "KeyR", size: "sm" },
        { label: "跳", key: "Space" },
        { label: "切枪", size: "sm", onDown: () => inputState.wheel(1) },
        {
          label: "瞄准",
          size: "md",
          onDown: () => inputState.virtualMouseDown(2),
          onUp: () => inputState.virtualMouseUp(2),
        },
        {
          label: "开火",
          size: "lg",
          primary: true,
          onDown: () => inputState.virtualMouseDown(0),
          onUp: () => inputState.virtualMouseUp(0),
        },
      ],
      hint: "左侧移动 · 右侧滑动转向 · 开火 / 瞄准",
    });
    return () => handle?.destroy();
  }, []);

  useEffect(() => {
    audio.setMasterVolume(masterVolume);
  }, [masterVolume]);

  useEffect(() => {
    audio.setGamePhase(phase);
  }, [phase]);

  useEffect(() => {
    const target = lockTargetRef.current;
    if (!target) return;
    const manager = new InputManager(target);
    manager.attach();
    inputManagerRef.current = manager;
    const unsubscribe = manager.onLockChange((locked) => {
      if (locked) return;
      const current = useGameStore.getState().phase;
      if (current === "playing" || current === "countdown") {
        inputState.clear();
        useGameStore.getState().pause();
      }
    });
    return () => {
      unsubscribe();
      manager.detach();
      inputManagerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const manager = inputManagerRef.current;
    if (!manager) return;
    // A results/title effect may flush after the user has already started a new
    // run. Never release the new run's pointer lock based on a stale phase.
    if (useGameStore.getState().phase !== phase) return;
    if (phase === "title" || phase === "results") {
      manager.exitLock();
      inputState.clear();
    } else if (phase === "paused") {
      inputState.clear();
      manager.exitLock();
    }
  }, [phase]);

  useEffect(() => {
    // Gamepad-resumed sessions intentionally run without Pointer Lock, so
    // window focus loss needs its own pause guard.
    const pauseIfRunning = () => {
      const current = useGameStore.getState().phase;
      if (current === "playing" || current === "countdown") {
        useGameStore.getState().pause();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) pauseIfRunning();
    };
    window.addEventListener("blur", pauseIfRunning);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("blur", pauseIfRunning);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const inGame = phase === "playing" || phase === "countdown";

  const enterGame = async (mode: "start" | "resume") => {
    const manager = inputManagerRef.current;
    if (!manager) {
      setLockError("游戏尚未准备好，请稍后重试。");
      return;
    }
    setLockError(null);
    void audio.init().then(() => audio.setMasterVolume(useGameStore.getState().settings.masterVolume));
    // 触屏设备不支持 Pointer Lock：直接进入游戏，由虚拟摇杆 / 触控视角接管输入
    if (!isTouchDevice()) {
      const locked = await manager.requestLock();
      if (!locked) {
        setLockError("鼠标锁定失败。请点击画面后重试，或检查浏览器是否允许 Pointer Lock。");
        return;
      }
    }
    if (mode === "resume") {
      useGameStore.getState().resume();
    } else {
      useGameStore.getState().startRun();
    }
  };

  const returnToTitle = () => {
    inputManagerRef.current?.exitLock();
    inputState.clear();
    setLockError(null);
    useGameStore.getState().returnToTitle();
  };

  return (
    <div className={`app ${inGame ? "in-game" : ""}`}>
      <div className="canvas-layer" ref={lockTargetRef} tabIndex={-1}>
        <Canvas
          shadows="percentage"
          dpr={[1, 1.75]}
          camera={{ fov: 75, near: 0.04, far: 220, position: [0, 1.65, 11.5] }}
          gl={{ antialias: false, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.toneMapping = ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.35;
          }}
        >
          <GameScene key={runId} />
        </Canvas>
      </div>
      <HUD />
      <Screens
        onStart={() => void enterGame("start")}
        onResume={() => void enterGame("resume")}
        onRestart={() => void enterGame("start")}
        onReturnTitle={returnToTitle}
        lockError={lockError}
      />
      {import.meta.env.DEV && <DebugPanel />}
    </div>
  );
}
