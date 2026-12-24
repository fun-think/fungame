// 一杆的事实采集：本杆落袋、母球首撞、碰库、停球计数。
// 刻意放在 React 之外：每步只改这里，只有结算时才写 store，避免每帧触发重渲染。

import { PHYS } from "../game/config.ts";
import { type ShotFacts } from "../game/rules.ts";
import { getBall } from "./registry.ts";

/** 出杆后至少要经过这么多物理步才允许判定结束，避免起手瞬间被误判为静止 */
const MIN_SHOT_STEPS = 60;
/** 兜底：单杆最多推进 8 秒，残余自转不能把这一杆永远卡在 shooting */
const MAX_SHOT_STEPS = Math.ceil(8 / PHYS.timeStep);

export class ShotRuntime {
  private potted = new Set<number>();
  private firstContact: number | null = null;
  private railOrPot = false;
  private stillSteps = 0;
  private shotSteps = 0;
  active = false;

  begin(): void {
    this.potted.clear();
    this.firstContact = null;
    this.railOrPot = false;
    this.stillSteps = 0;
    this.shotSteps = 0;
    this.active = true;
  }

  markContact(id: number): void {
    if (!this.active || this.firstContact !== null) return;
    this.firstContact = id;
  }

  markRail(): void {
    if (!this.active) return;
    this.railOrPot = true;
  }

  markPotted(id: number): void {
    if (!this.active || this.potted.has(id)) return;
    this.potted.add(id);
    this.railOrPot = true;
  }

  /** 每个物理步调用一次；全部静止且满足最短时长时返回 true */
  step(): boolean {
    if (!this.active) return false;
    this.shotSteps++;
    if (this.shotSteps >= MAX_SHOT_STEPS) return true;
    let count = 0;
    let moving = false;
    for (let id = 0; id <= 15; id++) {
      const body = getBall(id);
      if (!body || !body.isEnabled()) continue;
      count++;
      // rapier 的 linvel/angvel 返回裸 Vector，没有 length()
      const v = body.linvel();
      const w = body.angvel();
      if (
        Math.hypot(v.x, v.y, v.z) > PHYS.stopLinear ||
        Math.hypot(w.x, w.y, w.z) > PHYS.stopAngular
      ) {
        moving = true;
        break;
      }
    }
    if (count === 0) return false;
    if (moving) {
      this.stillSteps = 0;
      return false;
    }
    this.stillSteps++;
    return this.shotSteps >= MIN_SHOT_STEPS && this.stillSteps >= PHYS.stopSteps;
  }

  /**
   * 结算前把所有球强制入睡。
   * 落袋球不再禁用刚体：它留在袋井里，显示与碰撞都在，下一杆进同一个袋的球会撞到它。
   */
  freeze(): void {
    for (let id = 0; id <= 15; id++) {
      const body = getBall(id);
      if (!body || !body.isEnabled()) continue;
      body.setLinvel({ x: 0, y: 0, z: 0 }, false);
      body.setAngvel({ x: 0, y: 0, z: 0 }, false);
      body.sleep();
    }
  }

  facts(): ShotFacts {
    return {
      firstContact: this.firstContact,
      pocketed: [...this.potted],
      railOrPot: this.railOrPot,
    };
  }

  end(): void {
    this.active = false;
  }
}

export const runtime = new ShotRuntime();
