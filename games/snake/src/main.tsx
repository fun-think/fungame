import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { installTouchControls } from "@fungame/game-sdk";
import App from "./App";
import { i18n } from "./game/i18n";
import "./styles.css";
import "./fungame";

// 触屏设备：左侧虚拟摇杆控制转向
installTouchControls({
  joystick: {
    keys: { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" },
  },
  hint: i18n.t("touch.hint"),
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
