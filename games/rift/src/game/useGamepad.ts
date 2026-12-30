/** 手柄轮询：每帧读取标准手柄 → 移动 / 视角 / 开火 / 瞄准 / 边沿动作；菜单 / 弹窗 / 结算也能操作。 */
import { useEffect } from "react";
import { engine } from "./engine";
import { EMPTY_PAD, padEdges, readPads, type PadSample } from "./gamepad";
import { queuePadEdge, PAD_EDGE, setPadFireAds, setPadMove } from "./input";
import { chooseChip, chooseEventOption, nextFloor, pauseRun, resumeRun, retryRun, startFromMenu, toMenu, toggleCameraMode } from "./session";
import { useGameStore } from "./store";

/** 右摇杆满推时的视角角速度（rad/s），再乘界面灵敏度与开镜倍率。 */
const PAD_LOOK_YAW = 3.0;
const PAD_LOOK_PITCH = 2.2;

export function useGamepad(): void {
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let prev: PadSample = EMPTY_PAD;
    let wasConnected = false;

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      const cur = readPads();
      if (cur.connected !== wasConnected) {
        wasConnected = cur.connected;
        useGameStore.setState({ padConnected: cur.connected });
      }
      const edges = padEdges(prev, cur);
      prev = cur;
      if (!cur.connected) return;

      const st = useGameStore.getState();
      const modalOpen = st.chipOptions !== null || st.event !== null || st.floorClear !== null;

      if (st.phase === "playing" && !modalOpen) {
        if (edges.pause) {
          pauseRun();
          setPadMove(0, 0);
          setPadFireAds(false, false);
          return;
        }
        if (edges.toggleView) toggleCameraMode();
        if (engine.frozen()) {
          setPadMove(0, 0);
          setPadFireAds(false, false);
          return;
        }
        const sens = st.sensitivity;
        if (cur.lookX !== 0 || cur.lookY !== 0) {
          engine.look(cur.lookX * PAD_LOOK_YAW * sens * dt, cur.lookY * PAD_LOOK_PITCH * sens * dt * (st.invertY ? -1 : 1));
        }
        setPadMove(cur.moveX, cur.moveZ);
        setPadFireAds(cur.fire, cur.ads);
        if (edges.jump) queuePadEdge(PAD_EDGE.jump);
        if (edges.dash) queuePadEdge(PAD_EDGE.dash);
        if (edges.reload) queuePadEdge(PAD_EDGE.reload);
        if (edges.switchWeapon) queuePadEdge(PAD_EDGE.switchWeapon);
        if (edges.interact) queuePadEdge(PAD_EDGE.interact);
        return;
      }

      // 非游玩 / 弹窗：松开移动与扳机，只用边沿操作界面
      setPadMove(0, 0);
      setPadFireAds(false, false);

      if (st.phase === "menu") {
        if (edges.confirm || edges.pause) startFromMenu();
      } else if (st.phase === "paused") {
        if (edges.pause || edges.confirm) resumeRun();
      } else if (st.phase === "over") {
        if (edges.confirm) retryRun();
        else if (edges.cancel) toMenu();
      } else if (st.phase === "playing") {
        if (st.chipOptions) {
          // 十字键：左 / 上 / 右 = 三选一的第 1 / 2 / 3 张
          if (edges.dpadLeft) chooseChip(st.chipOptions[0]);
          else if (edges.dpadUp) chooseChip(st.chipOptions[1]);
          else if (edges.dpadRight) chooseChip(st.chipOptions[2]);
        } else if (st.event) {
          // 十字键：左 = 选项 1，右 / 上 = 选项 2
          if (edges.dpadLeft) chooseEventOption(0);
          else if (edges.dpadUp || edges.dpadRight) chooseEventOption(1);
        } else if (st.floorClear !== null) {
          if (edges.confirm) nextFloor();
        }
      }
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}
