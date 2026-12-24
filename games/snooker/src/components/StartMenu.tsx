// 开始菜单：本地双人 / 人机对战 + AI 难度。

import { useState } from "react";
import type { Difficulty } from "../game/ai.ts";
import type { Mode } from "../game/store.ts";
import { useGame } from "../game/store.ts";

const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: "easy", label: "轻松" },
  { id: "normal", label: "标准" },
  { id: "hard", label: "职业" },
];

export default function StartMenu() {
  const phase = useGame((s) => s.phase);
  const startGame = useGame((s) => s.startGame);
  const [mode, setMode] = useState<Mode>("ai");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");

  if (phase !== "menu") return null;

  return (
    <div className="menu">
      <div className="menu-card">
        <h1>8 球台球</h1>
        <p className="menu-sub">美式落袋 · 全色 / 花色 · 黑八决胜</p>
        <div className="menu-row">
          <span>对战方式</span>
          <div className="segmented">
            <button className={mode === "ai" ? "on" : ""} onClick={() => setMode("ai")}>
              人机对战
            </button>
            <button className={mode === "local" ? "on" : ""} onClick={() => setMode("local")}>
              本地双人
            </button>
          </div>
        </div>
        {mode === "ai" ? (
          <div className="menu-row">
            <span>AI 难度</span>
            <div className="segmented">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  className={difficulty === d.id ? "on" : ""}
                  onClick={() => setDifficulty(d.id)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <button className="primary" onClick={() => startGame(mode, difficulty)}>
          开球
        </button>
        <ul className="menu-help">
          <li>移动鼠标瞄准，按住左键向后拖拽蓄力，松开击球</li>
          <li>犯规后对手获得自由球：移动鼠标放母球，左键确认</li>
          <li>固定俯视视角，Esc 取消蓄力</li>
        </ul>
      </div>
    </div>
  );
}
