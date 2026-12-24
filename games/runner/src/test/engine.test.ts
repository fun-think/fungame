import { beforeEach, describe, expect, it } from "vitest";
import { engine } from "../game/engine.ts";

function step(seconds: number) {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i += 1) {
    engine.update(1 / 60);
  }
}

describe("RunnerEngine", () => {
  beforeEach(() => {
    engine.start();
    // 清掉随机生成的关卡，只测试手动摆放的障碍
    engine.obstacles.length = 0;
    engine.coinEntities.length = 0;
    engine.player.lane = 1;
    engine.player.x = 0;
    engine.player.y = 0;
    engine.player.vy = 0;
    engine.player.grounded = true;
    engine.player.roll = 0;
  });

  it("跳过低矮路障", () => {
    engine.obstacles.push({ id: 1, kind: "barrier", lane: 1, z: -4 });
    engine.action("jump");
    step(0.6);
    expect(engine.status).toBe("playing");
  });

  it("不跳会撞上低矮路障", () => {
    engine.obstacles.push({ id: 1, kind: "barrier", lane: 1, z: -4 });
    step(0.6);
    expect(engine.status).toBe("over");
  });

  it("翻滚通过横杆", () => {
    engine.obstacles.push({ id: 1, kind: "gate", lane: 1, z: -4 });
    engine.action("roll");
    step(0.5);
    expect(engine.status).toBe("playing");
  });

  it("站着不动会撞上横杆", () => {
    engine.obstacles.push({ id: 1, kind: "gate", lane: 1, z: -4 });
    step(0.6);
    expect(engine.status).toBe("over");
  });

  it("变道可以躲开列车", () => {
    engine.obstacles.push({ id: 1, kind: "train", lane: 1, z: -8 });
    engine.action("left");
    step(0.9);
    expect(engine.status).toBe("playing");
  });

  it("收集金币会累加", () => {
    engine.coinEntities.push({ id: 1, lane: 1, y: 0.9, z: -1 });
    step(0.2);
    expect(engine.coins).toBe(1);
  });
});
