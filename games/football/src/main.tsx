import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installTouchControls } from "@fungame/game-sdk";
import App from "./App";
import "./styles.css";
import "./fungame";

// 触屏设备：左侧摇杆移动，右侧传球 / 射门 / 冲刺
installTouchControls({
  joystick: { keys: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } },
  buttons: [
    { label: "冲刺", key: "ShiftLeft" },
    { label: "传球", key: "KeyE" },
    { label: "射门", key: "Space", size: "lg", primary: true },
  ],
  hint: "左侧移动 · 右侧传球 / 射门 / 冲刺",
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
