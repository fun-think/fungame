/** 应用外壳：音频解锁、全局键盘 / 手柄输入、Canvas 挂载、菜单 / HUD / 叠加层 / 触屏控件。 */
import { isTouchDevice } from "@fungame/game-sdk";
import { useEffect } from "react";
import { audio } from "./game/audio";
import { PREVENT_CODES, input } from "./game/input";
import { detectQualityTier } from "./game/quality";
import {
  hostNextLevel,
  pauseOrResume,
  resetPlayer,
  restartCurrentRace,
  resume,
  retryRun,
  startFromMenu,
  toMenu,
  toggleMute,
  unlockAudio,
} from "./game/session";
import { useGame } from "./game/store";
import { SceneCanvas } from "./scene/Scene";
import { Overlays } from "./ui/Overlays";
import { RaceHud } from "./ui/RaceHud";
import { StartMenu } from "./ui/StartMenu";
import { TouchControls } from "./ui/TouchControls";

const tier = detectQualityTier();

export default function App() {
  const phase = useGame((s) => s.phase);
  const screen = useGame((s) => s.screen);
  const isTouch = useGame((s) => s.isTouch);

  /* 浏览器音频解锁：任何一次指针 / 键盘操作都尝试恢复 AudioContext */
  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  /* 触屏设备识别（?touch=1 强制开启、?touch=0 关闭） */
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const forced = params.get("touch");
    const touch = forced === "1" || (forced !== "0" && isTouchDevice());
    if (touch) useGame.getState().patch({ isTouch: true });
  }, []);

  useEffect(() => {
    if (isTouch) document.documentElement.classList.add("is-touch-root");
    else document.documentElement.classList.remove("is-touch-root");
  }, [isTouch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      const st = useGame.getState();
      const ph = st.phase;

      if (ph === "menu") {
        if (document.querySelector(".guide-modal")) return; // 手册自行处理 Esc / Enter
        if (code === "Enter" || code === "NumpadEnter") {
          e.preventDefault();
          unlockAudio();
          audio.sfx("start");
          startFromMenu();
        } else if (code === "KeyM") {
          unlockAudio();
          toggleMute();
        }
        return;
      }

      if (PREVENT_CODES.has(code)) e.preventDefault();
      if (ph === "playing" || ph === "paused") input.handleKeyDown(code, e.repeat);
      if (e.repeat) return;

      if (code === "KeyM") {
        toggleMute();
        return;
      }
      if (ph === "paused") {
        if (code === "Escape" || code === "KeyP" || code === "Enter") {
          e.preventDefault();
          resume();
        } else if (code === "KeyR") {
          e.preventDefault();
          restartCurrentRace();
        } else if (code === "KeyQ") {
          e.preventDefault();
          toMenu();
        }
        return;
      }
      if (ph === "playing") {
        if (st.screen === "raceResult") {
          if (code === "Enter" || code === "NumpadEnter" || code === "Space") {
            e.preventDefault();
            hostNextLevel();
          } else if (code === "Escape") {
            e.preventDefault();
            toMenu();
          }
          return;
        }
        if (st.screen === "countdown" || st.screen === "racing") {
          if (code === "Escape" || code === "KeyP") {
            e.preventDefault();
            pauseOrResume();
          } else if (st.screen === "racing" && code === "KeyC") {
            resetPlayer();
          }
        }
        return;
      }
      if (ph === "over") {
        if (st.screen === "cupResult") {
          if (code === "Enter" || code === "NumpadEnter") {
            e.preventDefault();
            retryRun();
          } else if (code === "Escape" || code === "KeyQ") {
            e.preventDefault();
            toMenu();
          }
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => input.handleKeyUp(e.code);
    const onBlur = () => input.clear();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  return (
    <div className={`app phase-${phase} screen-${screen} ${isTouch ? "is-touch" : ""}`}>
      {phase === "menu" ? (
        <StartMenu />
      ) : (
        <>
          <div className="scene-layer">
            <SceneCanvas tier={tier} />
          </div>
          <RaceHud />
          <Overlays />
          <TouchControls />
        </>
      )}
    </div>
  );
}
