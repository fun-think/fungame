/** 手柄轮询：左摇杆移动、右摇杆视角、RT 开火、LT 瞄准、A 跳、B 蹲、X 换弹、Y 切枪、RB 互动、LB 燃烧瓶、十字键上 医疗、Start 暂停。 */
import { useEffect } from "react";
import { addEdge, input } from "./input";
import { applyLook, togglePause } from "./session";
import { useGameStore } from "./store";

export function useGamepad(): void {
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.getGamepads) return;
    let raf = 0;
    let hadPad = false;
    const prev = { a: false, x: false, y: false, rb: false, lb: false, up: false, start: false };
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      let gp: Gamepad | null = null;
      for (const p of pads) {
        if (p && p.connected) {
          gp = p;
          break;
        }
      }
      const st = useGameStore.getState();
      if (!gp) {
        if (hadPad) {
          hadPad = false;
          input.padMoveX = 0;
          input.padMoveZ = 0;
          input.padFire = false;
          input.padAds = false;
          input.padCrouch = false;
          input.padSprint = false;
          input.padBinoc = false;
        }
        return;
      }
      hadPad = true;
      if (st.phase !== "playing" || st.perkOptions || st.revivePrompt) {
        input.padMoveX = 0;
        input.padMoveZ = 0;
        input.padFire = false;
        input.padAds = false;
        input.padCrouch = false;
        input.padSprint = false;
        input.padBinoc = false;
        return;
      }
      const b = (i: number) => !!gp!.buttons[i]?.pressed;
      const dz = 0.22;
      const lx = gp.axes[0] ?? 0;
      const ly = gp.axes[1] ?? 0;
      input.padMoveX = Math.abs(lx) > dz ? lx : 0;
      input.padMoveZ = Math.abs(ly) > dz ? -ly : 0;
      input.padSprint = b(10) || b(8);
      const rx = gp.axes[2] ?? 0;
      const ry = gp.axes[3] ?? 0;
      if (Math.abs(rx) > 0.16 || Math.abs(ry) > 0.16) applyLook(rx * 15, ry * 10, 1);
      input.padFire = b(7);
      input.padAds = b(6);
      input.padCrouch = b(1);
      input.padBinoc = b(11);
      const edge = (on: boolean, key: keyof typeof prev, code: string) => {
        if (on && !prev[key]) addEdge(code);
        prev[key] = on;
      };
      edge(b(0), "a", "Space");
      edge(b(2), "x", "KeyR");
      edge(b(3), "y", "KeyQ");
      edge(b(5), "rb", "KeyE");
      edge(b(4), "lb", "KeyG");
      edge(b(12), "up", "KeyH");
      const start = b(9);
      if (start && !prev.start) togglePause();
      prev.start = start;
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, []);
}
