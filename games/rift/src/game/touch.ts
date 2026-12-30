/** 触屏控件（手机 / 平板；?touch=1 强制开启）：左侧摇杆移动、滑动屏幕转视角、右侧动作键。 */
import { installTouchControls } from "@fungame/game-sdk";
import { input, setKey, setTouchMove } from "./input";
import { applyLook, pauseRun, toggleCameraMode } from "./session";

export function installRiftTouch(): void {
  installTouchControls({
    joystick: { onAxis: (x, y) => setTouchMove(x, y), size: 124 },
    onLook: (dx, dy) => applyLook(dx * 1.35, dy * 1.35),
    dispatchKey: (code, down) => setKey(code, down),
    // 顺序即布局顺序：小按钮在前（换到上一行），瞄准 / 开火在最后一排（右下角拇指位）
    buttons: [
      { label: "跳", key: "Space", size: "sm" },
      { label: "冲刺", key: "ShiftLeft", size: "sm" },
      { label: "换弹", key: "KeyR", size: "sm" },
      { label: "切枪", key: "KeyQ", size: "sm" },
      { label: "互动", key: "KeyE", size: "sm" },
      { label: "视角", size: "sm", onDown: () => toggleCameraMode() },
      { label: "暂停", size: "sm", onDown: () => pauseRun() },
      {
        label: "瞄准",
        size: "md",
        onDown: () => {
          input.ads = true;
        },
        onUp: () => {
          input.ads = false;
        },
      },
      {
        label: "开火",
        size: "lg",
        primary: true,
        onDown: () => {
          input.fire = true;
        },
        onUp: () => {
          input.fire = false;
        },
      },
    ],
    hint: "左侧摇杆移动 · 滑动屏幕转视角 · 右侧开火 / 瞄准",
  });
}
