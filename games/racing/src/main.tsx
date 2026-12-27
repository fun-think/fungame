import { createRoot } from "react-dom/client";
import { installTouchControls } from "@fungame/game-sdk";
import App from "./App";
import "./styles.css";
import "./fungame";

// 触屏设备：左侧摇杆驾驶，右侧氮气 / 刹车
installTouchControls({
  joystick: { keys: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } },
  buttons: [
    { label: "氮气", key: "ShiftLeft" },
    { label: "刹车", key: "Space", size: "lg", primary: true },
  ],
  hint: "左侧摇杆驾驶 · 右侧氮气 / 刹车",
});

const container = document.getElementById("root");

if (container) {
  createRoot(container).render(<App />);
}
