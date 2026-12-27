import { createRoot } from "react-dom/client";
import { installTouchControls } from "@fungame/game-sdk";
import App from "./App";
import { preloadAll } from "./game/assets";
import { initInput } from "./game/runtime";
import "./index.css";
import "./fungame";

// 触屏设备：左侧摇杆移动，右侧互动 / 冲刺 / 跳跃
installTouchControls({
  joystick: { keys: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } },
  buttons: [
    { label: "冲刺", key: "ShiftLeft" },
    { label: "互动", key: "KeyE" },
    { label: "跳跃", key: "Space", size: "lg", primary: true },
  ],
  hint: "左侧移动 · 右侧跳跃 / 互动 / 冲刺",
});

preloadAll();
initInput();

createRoot(document.getElementById("root")!).render(<App />);
