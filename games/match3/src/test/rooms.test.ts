import { describe, expect, it } from "vitest";
import { ITEM_META } from "../game/items";
import {
  LEVELS,
  ROOM_SPECS,
  buildLevel,
  levelOfRoom,
  mulberry32,
} from "../game/rooms";
import { TRAY_CAPACITY, createGame, pickItem } from "../game/engine";

describe("rooms / 关卡数据", () => {
  it("三间房依次为卧室、厨房、客厅，且房间序号递增", () => {
    expect(ROOM_SPECS.map((s) => s.id)).toEqual(["bedroom", "kitchen", "living"]);
    expect(LEVELS.map((l) => l.index)).toEqual([0, 1, 2]);
    expect(levelOfRoom("kitchen").roomId).toBe("kitchen");
  });

  it("每间房物品数量为 3 的倍数、种类与配置一致、id 唯一", () => {
    for (const spec of ROOM_SPECS) {
      const level = levelOfRoom(spec.id);
      const counts = new Map<string, number>();
      const ids = new Set<string>();
      for (const item of level.items) {
        expect(ITEM_META[item.kind]).toBeDefined();
        counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
        expect(ids.has(item.id)).toBe(false);
        ids.add(item.id);
      }
      for (const { kind, count } of spec.kinds) {
        expect(count % 3).toBe(0);
        expect(counts.get(kind)).toBe(count);
      }
      expect(level.items.length % 3).toBe(0);
      expect(new Set(level.solution).size).toBe(level.items.length);
    }
  });

  it("难度递增：卧室 24 件 → 厨房 30 件 → 客厅 36 件", () => {
    expect(LEVELS.map((l) => l.items.length)).toEqual([24, 30, 36]);
    expect(LEVELS.map((l) => new Set(l.items.map((i) => i.kind)).size)).toEqual([4, 5, 6]);
  });

  it("遮挡关系只指向同一叠中位于上方的物品，且没有环", () => {
    for (const level of LEVELS) {
      const byId = new Map(level.items.map((item) => [item.id, item]));
      for (const item of level.items) {
        for (const aboveId of item.blockedBy) {
          const above = byId.get(aboveId);
          expect(above).toBeDefined();
          expect(above!.anchorId).toBe(item.anchorId);
          expect(above!.layer).toBeGreaterThan(item.layer);
        }
      }
    }
  });

  it("初始状态至少有若干件可拾取物品，且存在被压住的物品（体现堆叠遮挡）", () => {
    for (const level of LEVELS) {
      const state = createGame([level], 0, 0, "playing");
      const accessible = level.items.filter(
        (item) => !item.blockedBy.some((id) => state.remaining.includes(id)),
      );
      expect(accessible.length).toBeGreaterThanOrEqual(5);
      const blocked = level.items.filter((item) => item.blockedBy.length > 0);
      expect(blocked.length).toBeGreaterThan(0);
    }
  });

  it("构造出的通关顺序可以真实打通每一间房（托盘容量 7 格）", () => {
    for (let roomIndex = 0; roomIndex < LEVELS.length; roomIndex++) {
      const level = LEVELS[roomIndex];
      let state = createGame(LEVELS, roomIndex, 0, "playing");
      const maxTray = { value: 0 };
      for (let step = 0; step < level.solution.length; step++) {
        const itemId = level.solution[step];
        // 使用较大的时间间隔，确保连击窗口不干扰检查
        const res = pickItem(state, itemId, step * 60_000);
        expect(res.outcome.ok, `房间 ${level.name} 第 ${step} 步 ${itemId} 应可拾取`).toBe(true);
        state = res.state;
        maxTray.value = Math.max(maxTray.value, state.tray.length);
      }
      expect(maxTray.value).toBeLessThanOrEqual(3);
      expect(maxTray.value).toBeLessThan(TRAY_CAPACITY);
      expect(state.remaining).toHaveLength(0);
      expect(state.tray).toHaveLength(0);
      expect(state.phase).toBe(roomIndex === LEVELS.length - 1 ? "won" : "roomClear");
      expect(state.cleared).toBe(level.items.length);
      expect(state.score).toBeGreaterThan(0);
    }
  });

  it("同一种子生成相同布局（确定性），不同种子不同", () => {
    const a = buildLevel(ROOM_SPECS[0], 0);
    const b = buildLevel(ROOM_SPECS[0], 0);
    expect(a.items).toEqual(b.items);
    expect(a.solution).toEqual(b.solution);
    const c = buildLevel({ ...ROOM_SPECS[0], seed: 12345 }, 0);
    expect(c.items.map((i) => i.kind).join("")).not.toBe(a.items.map((i) => i.kind).join(""));
  });

  it("mulberry32 返回值在 [0,1) 且可复现", () => {
    const r1 = mulberry32(42);
    const r2 = mulberry32(42);
    for (let i = 0; i < 50; i++) {
      const v = r1();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      expect(v).toBe(r2());
    }
  });

  it("物品都落在房间范围内，且不压到收纳盒区域", () => {
    for (const level of LEVELS) {
      for (const item of level.items) {
        expect(item.x).toBeGreaterThan(-4.6);
        expect(item.x).toBeLessThan(4.6);
        expect(item.z).toBeGreaterThan(-3.3);
        // 托盘在 z=4.2 附近，物品不能超过 z=2.6
        expect(item.z).toBeLessThan(2.6);
        expect(item.y).toBeGreaterThanOrEqual(0);
        expect(item.y).toBeLessThan(3.2);
      }
    }
  });
});
