import { Canvas } from "@react-three/fiber";
import { useCallback, useEffect, useState } from "react";
import * as THREE from "three";
import GameHud from "./components/GameHud.tsx";
import {
  ConfirmDialog,
  GameOverOverlay,
  LoadingVeil,
  MoveSheet,
  PauseOverlay,
} from "./components/Overlays.tsx";
import StartMenu from "./components/StartMenu.tsx";
import { QaHooks } from "./debug.tsx";
import { audio } from "./game/audio.ts";
import { useT } from "./game/i18n.ts";
import { detectQualityTier } from "./game/quality.ts";
import { useGame } from "./game/store.ts";
import { useView } from "./three/CameraRig.tsx";
import { preloadPieceModels } from "./three/pieceModels.tsx";
import Scene from "./three/Scene.tsx";

// 进入页面即预取 7 个棋子 GLB（与加载帷幕的进度条共用同一份 loader 缓存）
if (typeof window !== "undefined") preloadPieceModels();

const tier = detectQualityTier();

export default function App() {
  const { locale } = useT();
  const phase = useGame((s) => s.phase);
  const [overOpen, setOverOpen] = useState(false);
  const [confirm, setConfirm] = useState<null | "resign" | "restart">(null);
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);

  useEffect(() => {
    document.documentElement.lang = locale === "en" ? "en" : "zh-CN";
  }, [locale]);

  // 终局先让最后一手动画与「将军」印章落地，再弹出结算
  useEffect(() => {
    if (phase === "over") {
      const t = window.setTimeout(() => setOverOpen(true), 1050);
      return () => window.clearTimeout(t);
    }
    setOverOpen(false);
    if (phase === "playing") setMoveSheetOpen(false);
  }, [phase]);

  // 浏览器音频解锁：任何一次指针 / 键盘操作都尝试恢复 AudioContext
  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  // 全局快捷键
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const st = useGame.getState();
      if (confirm) {
        if (e.key === "Escape") {
          e.preventDefault();
          setConfirm(null);
        }
        return;
      }
      if (phase === "menu") return;
      if (phase === "paused") {
        if (e.key === "Escape") {
          e.preventDefault();
          st.resume();
        }
        return;
      }
      if (phase === "over") {
        if (e.key === "Escape" && overOpen) {
          e.preventDefault();
          setOverOpen(false);
        }
        return;
      }
      const key = e.key.toLowerCase();
      if (e.key === "Escape") {
        e.preventDefault();
        if (moveSheetOpen) {
          setMoveSheetOpen(false);
          return;
        }
        st.pause();
      } else if (key === "u" || (e.ctrlKey && key === "z")) {
        e.preventDefault();
        st.undo();
      } else if (key === "h") {
        e.preventDefault();
        st.requestHint();
      } else if (key === "m") {
        st.toggleMute();
      } else if (key === "c") {
        useView.getState().resetCamera();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, confirm, overOpen, moveSheetOpen]);

  const handleResign = useCallback(() => setConfirm("resign"), []);
  const handleRestart = useCallback(() => setConfirm("restart"), []);
  const handleOpenMoves = useCallback(() => setMoveSheetOpen(true), []);

  const doConfirm = useCallback(() => {
    const st = useGame.getState();
    if (confirm === "resign") {
      st.resign();
    } else if (confirm === "restart") {
      setOverOpen(false);
      st.restart();
    }
    setConfirm(null);
    setMoveSheetOpen(false);
  }, [confirm]);

  const doRestart = useCallback(() => {
    setOverOpen(false);
    setConfirm(null);
    useGame.getState().restart();
  }, []);

  const doMenu = useCallback(() => {
    setOverOpen(false);
    setConfirm(null);
    useGame.getState().toMenu();
  }, []);

  return (
    <div className={`app${locale === "en" ? " lang-en" : ""}`}>
      <div className="scene-layer">
        <Canvas
          shadows={tier.shadows}
          dpr={tier.dpr}
          camera={{ fov: 36, near: 0.1, far: 160, position: [0, 11.4, 12.9] }}
          gl={{ antialias: true, powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.05;
            gl.outputColorSpace = THREE.SRGBColorSpace;
          }}
          onPointerMissed={() => useGame.getState().clearSelection()}
        >
          <Scene tier={tier} />
          <QaHooks />
        </Canvas>
      </div>

      <GameHud onResign={handleResign} onRestart={handleRestart} onOpenMoves={handleOpenMoves} />
      <StartMenu />
      <PauseOverlay />
      <GameOverOverlay
        open={overOpen}
        onDismiss={() => setOverOpen(false)}
        onRestart={doRestart}
        onMenu={doMenu}
      />
      <ConfirmDialog
        open={confirm !== null}
        kind={confirm ?? "resign"}
        onCancel={() => setConfirm(null)}
        onConfirm={doConfirm}
      />
      <MoveSheet open={moveSheetOpen && phase === "playing"} onClose={() => setMoveSheetOpen(false)} />
      <LoadingVeil />
    </div>
  );
}
