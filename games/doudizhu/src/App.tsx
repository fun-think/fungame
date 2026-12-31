import { Canvas } from "@react-three/fiber";
import { useCallback, useEffect, useState } from "react";
import * as THREE from "three";
import { audio } from "./game/audio.ts";
import { HUMAN } from "./game/engine.ts";
import { useT } from "./game/i18n.ts";
import { detectQualityTier } from "./game/quality.ts";
import { useGame } from "./game/store.ts";
import Scene from "./scene/Scene.tsx";
import GameHud from "./ui/GameHud.tsx";
import { BannerLayer, GameOverOverlay, PauseOverlay, RulesModal } from "./ui/Overlays.tsx";
import StartMenu from "./ui/StartMenu.tsx";

const tier = detectQualityTier();

export default function App() {
  const { locale, t } = useT();
  const phase = useGame((s) => s.phase);
  const [rulesOpen, setRulesOpen] = useState(false);
  const openRules = useCallback(() => setRulesOpen(true), []);
  const closeRules = useCallback(() => setRulesOpen(false), []);

  // 文档标题与语言随界面语言切换
  useEffect(() => {
    document.title = t("doc.title");
    document.documentElement.lang = locale === "en" ? "en" : "zh-CN";
  }, [locale, t]);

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

  // QA 截图时通过事件打开规则弹层
  useEffect(() => {
    const onOpen = () => setRulesOpen(true);
    window.addEventListener("doudizhu:open-rules", onOpen);
    return () => window.removeEventListener("doudizhu:open-rules", onOpen);
  }, []);

  // 停止响应旧一轮的提示音（进入菜单 / 结算时由 store 管理场景）
  useEffect(() => {
    if (phase === "menu") setRulesOpen(false);
  }, [phase]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && rulesOpen) {
        e.preventDefault();
        setRulesOpen(false);
        return;
      }
      if (rulesOpen) return;
      const st = useGame.getState();
      const key = e.key.toLowerCase();

      if (st.phase === "menu") return; // 开屏菜单自行处理 Enter
      if (st.phase === "paused") {
        if (e.key === "Escape") {
          e.preventDefault();
          st.resume();
        } else if (key === "m") {
          st.toggleMute();
        }
        return;
      }
      if (st.phase === "over") {
        if (e.repeat) return;
        if (e.key === "Enter") {
          const el = document.activeElement;
          if (el instanceof HTMLButtonElement && el.closest(".over-modal")) return; // 交给聚焦按钮
          e.preventDefault();
          st.restart();
        } else if (e.key === "Escape") {
          e.preventDefault();
          st.toMenu();
        } else if (key === "m") {
          st.toggleMute();
        }
        return;
      }
      if (e.repeat) return;
      if (e.key === "Escape") {
        e.preventDefault();
        st.pause();
        return;
      }
      if (key === "m") {
        st.toggleMute();
        return;
      }
      if (st.dealing || st.revealing || st.settling) return;

      if (st.round.stage === "bidding") {
        if (st.round.bidTurn === HUMAN && !st.auto && ["0", "1", "2", "3"].includes(e.key)) {
          e.preventDefault();
          st.bid(Number(e.key));
        }
        return;
      }
      if (st.round.stage === "playing") {
        if (st.round.turn !== HUMAN || st.auto) return;
        if (e.key === "Enter") {
          e.preventDefault();
          st.playSelected();
        } else if (e.code === "Space" || e.key === " ") {
          e.preventDefault();
          st.hint();
        } else if (key === "q") {
          e.preventDefault();
          st.pass();
        } else if (e.key === "Backspace" || e.key === "Delete") {
          e.preventDefault();
          useGame.setState({ selected: [], hintOptions: [], hintCursor: 0 });
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rulesOpen]);

  return (
    <div className="app" data-locale={locale} lang={locale === "en" ? "en" : "zh-CN"}>
      <div className={`scene-layer ${phase === "menu" ? "is-menu" : ""}`}>
        <Canvas
          shadows={tier.shadows}
          dpr={tier.dpr}
          camera={{ fov: 32, near: 0.1, far: 140, position: [0, 14.6, 9.6] }}
          gl={{ antialias: tier.kind !== "software", powerPreference: "high-performance" }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.05;
            gl.outputColorSpace = THREE.SRGBColorSpace;
          }}
        >
          <Scene tier={tier} />
        </Canvas>
      </div>

      <GameHud onOpenRules={openRules} />
      <BannerLayer />
      <StartMenu onOpenRules={openRules} />
      <PauseOverlay onOpenRules={openRules} />
      <GameOverOverlay onOpenRules={openRules} />
      <RulesModal open={rulesOpen} onClose={closeRules} />
    </div>
  );
}
