import { StrictMode } from "react";
import { installTouchControls } from "@fungame/game-sdk";
import "./fungame";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// 触屏设备：左侧摇杆移动，右侧跳跃 / 奔跑
installTouchControls({
  joystick: { keys: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } },
  buttons: [
    { label: "奔跑", key: "ShiftLeft" },
    { label: "跳跃", key: "Space", size: "lg", primary: true },
  ],
  hint: "左侧移动 · 右侧跳跃 / 奔跑",
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
