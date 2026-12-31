/** 焰雷对决 · 应用外壳：Canvas、输入/手柄/触屏接入、主菜单/HUD/叠加层与调试钩子 */
import { installTouchControls, isTouchDevice } from "@fungame/game-sdk";
import { Canvas } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { audio } from "./game/audio";
import { DIFFICULTY_ORDER } from "./game/constants";
import { useT } from "./game/i18n";
import { input } from "./game/input";
import { debugApi, retryMatch, startMatch, tickSession, toMenu, toggleMuted, togglePause } from "./game/session";
import { useGameStore } from "./game/store";
import { GameScene } from "./scene/Scene";
import { LOW } from "./scene/Stage";
import { Hud } from "./ui/Hud";
import { BannerLayer, CutInLayer, FlashLayer, PauseOverlay, ResultOverlay } from "./ui/Overlays";
import { StartMenu } from "./ui/StartMenu";

const DEBUG = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug");
const PREVENT = new Set([
  "Space", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
  "Numpad0", "Numpad1", "Numpad2", "Numpad3", "Numpad4", "Numpad5", "Numpad6",
  "Tab",
]);

export default function App() {
  const { locale, t } = useT();
  const phase = useGameStore((s) => s.phase);
  const muted = useGameStore((s) => s.muted);
  const flash = useGameStore((s) => s.flash);
  const isTouch = useGameStore((s) => s.isTouch);
  const touchRef = useRef<ReturnType<typeof installTouchControls>>(null);
  const [focused, setFocused] = useState(() => typeof document === "undefined" || document.hasFocus());

  // 窗口失去键盘焦点（例如点了宿主页面的按钮/侧边栏）时给出提示，点击画面即可恢复操作
  useEffect(() => {
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    const unlock = () => {
      audio.unlock();
      if (!document.hasFocus()) window.focus();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const code = e.code;
      if (PREVENT.has(code)) e.preventDefault();
      input.handleKeyDown(code, e.repeat);
      if (e.repeat) return;
      const st = useGameStore.getState();
      const ph = st.phase;
      if (code === "KeyM") { toggleMuted(); return; }
      if (ph === "menu") {
        if (code === "Enter" || code === "NumpadEnter") { audio.unlock(); startMatch(); }
        else if (code === "ArrowLeft" || code === "KeyA" || code === "ArrowRight" || code === "KeyD") {
          audio.unlock(); audio.sfx("ui_select");
          st.setConfig({ playerId: st.playerId === "yan" ? "lei" : "yan" });
        } else if (code === "ArrowUp" || code === "ArrowDown" || code === "KeyW" || code === "KeyS") {
          if (st.mode !== "cpu") return;
          const idx = DIFFICULTY_ORDER.indexOf(st.difficulty);
          const next = DIFFICULTY_ORDER[(idx + (code === "ArrowUp" || code === "KeyW" ? -1 : 1) + DIFFICULTY_ORDER.length) % DIFFICULTY_ORDER.length];
          audio.unlock(); audio.sfx("ui");
          st.setConfig({ difficulty: next });
        }
        return;
      }
      if (ph === "playing" || ph === "paused") {
        if (code === "Escape" || code === "KeyP") { togglePause(); return; }
      }
      if (ph === "paused") {
        if (code === "Enter" || code === "Space") togglePause();
        else if (code === "KeyR") { togglePause(); retryMatch(); }
        else if (code === "KeyQ") toMenu();
        return;
      }
      if (ph === "over") {
        if (!st.resultReady) return;
        if (code === "Enter" || code === "NumpadEnter" || code === "Space" || code === "KeyR") startMatch();
        else if (code === "Escape" || code === "KeyQ") toMenu();
      }
    };
    const up = (e: KeyboardEvent) => input.handleKeyUp(e.code);
    const blur = () => input.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // 触屏控件（仅触屏设备或 ?touch=1 时启用）；语言切换时按当前语言重建按钮文案
  useEffect(() => {
    const forceTouch = new URLSearchParams(window.location.search).has("touch");
    if (!isTouchDevice() && !forceTouch) return;
    useGameStore.getState().patch({ isTouch: true });
    const touch = installTouchControls({
      enabled: true,
      dpad: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", repeat: 70 },
      buttons: [
        { label: t("touch.light"), key: "KeyJ", size: "sm" },
        { label: t("touch.heavy"), key: "KeyK", size: "sm" },
        { label: t("touch.kick"), key: "KeyL", size: "sm" },
        { label: t("touch.special"), key: "Space", size: "sm", primary: true },
        { label: t("touch.uppercut"), key: "KeyU", size: "sm", primary: true },
        { label: t("touch.super"), key: "KeyI", size: "sm", primary: true },
      ],
      hint: t("touch.hint"),
    });
    if (!touch) return;
    touchRef.current = touch;
    touch.setVisible(useGameStore.getState().phase === "playing");
    return () => {
      touch.destroy();
      touchRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  useEffect(() => {
    touchRef.current?.setVisible(phase === "playing");
  }, [phase]);

  // debug / QA 钩子 (?debug=1)
  useEffect(() => {
    if (!DEBUG) return;
    const w = window as unknown as { __fighter?: unknown };
    w.__fighter = {
      ...debugApi,
      startMatch,
      retryMatch,
      toMenu,
      togglePause,
      toggleMuted,
      tickSession,
      input,
      phase: () => useGameStore.getState().phase,
      store: useGameStore,
    };
  }, []);

  return (
    <div className={`app ${isTouch ? "is-touch" : ""} phase-${phase}${locale === "en" ? " lang-en" : ""}`}>
      <Canvas
        shadows
        dpr={LOW ? [1, 1.25] : [1, 1.6]}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        camera={{ fov: 36, near: 0.1, far: 80, position: [0, 1.55, 7.2] }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.type = THREE.PCFShadowMap;
        }}
      >
        <Suspense fallback={null}>
          <GameScene />
        </Suspense>
      </Canvas>

      {phase === "menu" ? <StartMenu /> : null}
      <Hud />
      <CutInLayer />
      <BannerLayer />
      <PauseOverlay />
      <ResultOverlay />
      {flash ? <FlashLayer key={flash.id} /> : null}
      {muted ? <div className="mute-pill" aria-hidden="true">{t("hud.mutedPill")}</div> : null}
      {!focused ? <div className="focus-hint" role="status">{t("hud.focusHint")}</div> : null}
    </div>
  );
}
