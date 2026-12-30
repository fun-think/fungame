import { describe, expect, it } from "vitest";
import type { ItemKind } from "../game/items";
import type { Level } from "../game/rooms";
import {
  BASE_CLEAR_SCORE,
  COMBO_WINDOW_MS,
  MAX_COMBO,
  ROOM_CLEAR_BONUS,
  TRAY_CAPACITY,
  advanceRoom,
  createGame,
  createMenuState,
  getAccessibleIds,
  getBlockers,
  isAccessible,
  isComboActive,
  pauseGame,
  pickItem,
  restartRoom,
  resumeGame,
  startFromMenu,
} from "../game/engine";

function makeLevel(
  kinds: ItemKind[],
  blockedBy: Record<string, string[]> = {},
  index = 0,
): Level {
  return {
    roomId: "bedroom",
    name: "测试房",
    title: "测试房",
    blurb: "",
    index,
    items: kinds.map((kind, i) => ({
      id: `it${i}`,
      kind,
      x: 0,
      y: 0,
      z: 0,
      rotY: 0,
      anchorId: "a",
      layer: 0,
      blockedBy: blockedBy[`it${i}`] ?? [],
    })),
    solution: [],
  };
}

/** 三个 A、三个 B、三个 C，全部可取 */
const tripleLevel = makeLevel([
  "apple",
  "apple",
  "apple",
  "mug",
  "mug",
  "mug",
  "book",
  "book",
  "book",
]);

describe("engine / 基础流程", () => {
  it("新开局：全部物品在场，顶层物品可拾取", () => {
    const state = createGame([tripleLevel]);
    expect(state.phase).toBe("playing");
    expect(state.remaining).toHaveLength(9);
    expect(state.tray).toEqual([]);
    expect(getAccessibleIds(state)).toHaveLength(9);
    expect(state.score).toBe(0);
  });

  it("主菜单状态不能拾取，startFromMenu 后可以", () => {
    const menu = createMenuState([tripleLevel]);
    expect(menu.phase).toBe("menu");
    const blocked = pickItem(menu, "it0", 0);
    expect(blocked.outcome.ok).toBe(false);
    expect(blocked.outcome.reason).toBe("not-playing");
    const started = startFromMenu(menu);
    expect(started.phase).toBe("playing");
    expect(pickItem(started, "it0", 0).outcome.ok).toBe(true);
  });

  it("同类物品相邻归组，凑满 3 件立刻消除并计分", () => {
    let state = createGame([tripleLevel]);

    // A, A, B
    let res = pickItem(state, "it0", 1000);
    expect(res.outcome.ok).toBe(true);
    expect(res.outcome.trayIndex).toBe(0);
    state = res.state;
    res = pickItem(state, "it1", 2000);
    expect(res.outcome.trayIndex).toBe(1);
    state = res.state;
    res = pickItem(state, "it3", 3000); // mug 插到 A 后面
    expect(res.outcome.trayIndex).toBe(2);
    state = res.state;
    expect(state.tray).toEqual(["it0", "it1", "it3"]);

    // 第三件 A 插到同类的最后一件之后 -> 触发三消
    res = pickItem(state, "it2", 4000);
    expect(res.outcome.ok).toBe(true);
    expect(res.outcome.trayIndex).toBe(2);
    expect(res.outcome.matched).toBeDefined();
    expect(res.outcome.matched?.ids).toEqual(["it0", "it1", "it2"]);
    expect(res.outcome.matched?.slots).toEqual([0, 1, 2]);
    expect(res.outcome.matched?.kind).toBe("apple");
    expect(res.outcome.scoreGained).toBe(BASE_CLEAR_SCORE);
    state = res.state;
    expect(state.tray).toEqual(["it3"]); // 只剩 B
    expect(state.cleared).toBe(3);
    expect(state.score).toBe(BASE_CLEAR_SCORE);
  });

  it("连击：窗口内连续消除倍率递增，超时重置", () => {
    // 6 种物品各 3 件，共 6 次消除
    const kinds: ItemKind[] = [
      "apple",
      "apple",
      "apple",
      "mug",
      "mug",
      "mug",
      "book",
      "book",
      "book",
      "pot",
      "pot",
      "pot",
      "vase",
      "vase",
      "vase",
      "car",
      "car",
      "car",
    ];
    let state = createGame([makeLevel(kinds)]);
    const clearAt = (startIndex: number, now: number) => {
      let res = pickItem(state, `it${startIndex}`, now);
      res = pickItem(res.state, `it${startIndex + 1}`, now);
      res = pickItem(res.state, `it${startIndex + 2}`, now);
      state = res.state;
      return res.outcome;
    };

    expect(clearAt(0, 10_000).matched?.combo).toBe(1);
    expect(state.score).toBe(100);
    expect(clearAt(3, 10_000 + COMBO_WINDOW_MS).matched?.combo).toBe(2);
    expect(state.score).toBe(100 + 200);
    expect(isComboActive(state, 10_000 + COMBO_WINDOW_MS + 100)).toBe(true);
    expect(clearAt(6, 15_000 + 4_000).matched?.combo).toBe(3);
    expect(state.score).toBe(100 + 200 + 300);
    // 下一次超出窗口 -> 重置为 1
    const late = 19_000 + COMBO_WINDOW_MS + 1;
    expect(clearAt(9, late).matched?.combo).toBe(1);
    expect(clearAt(12, late + 100).matched?.combo).toBe(2);
    expect(clearAt(15, late + 200).matched?.combo).toBe(3);
    expect(state.combo).toBe(3);
    expect(isComboActive(state, late + 200 + COMBO_WINDOW_MS + 1)).toBe(false);
  });

  it("连击倍率封顶在 MAX_COMBO", () => {
    // 8 组同类三连，间隔都在连击窗口内
    const groups: ItemKind[] = [];
    for (let i = 0; i < 8; i++) groups.push("apple", "apple", "apple");
    let state = createGame([makeLevel(groups)]);
    const combos: number[] = [];
    for (let g = 0; g < 8; g++) {
      let res = pickItem(state, `it${g * 3}`, 1000 + g * 100);
      res = pickItem(res.state, `it${g * 3 + 1}`, 1000 + g * 100);
      res = pickItem(res.state, `it${g * 3 + 2}`, 1000 + g * 100);
      state = res.state;
      combos.push(res.outcome.matched!.combo);
    }
    expect(MAX_COMBO).toBe(5);
    expect(combos).toEqual([1, 2, 3, 4, 5, 5, 5, 5]);
  });
});

describe("engine / 堆叠遮挡", () => {
  const stacked = makeLevel(
    ["pillow", "pillow", "pillow", "book"],
    { it0: ["it1", "it2"], it1: ["it2"] }, // it2 压着 it1，it1/it2 压着 it0
  );

  it("被压住的物品不可拾取，返回压在上面的物品列表", () => {
    const state = createGame([stacked]);
    expect(isAccessible(state, "it2")).toBe(true);
    expect(isAccessible(state, "it1")).toBe(false);
    expect(isAccessible(state, "it0")).toBe(false);
    expect(getBlockers(state, "it0")).toEqual(["it1", "it2"]);
    expect(getAccessibleIds(state).sort()).toEqual(["it2", "it3"]);

    const res = pickItem(state, "it0", 0);
    expect(res.outcome.ok).toBe(false);
    expect(res.outcome.reason).toBe("blocked");
    expect(res.outcome.blockers).toEqual(["it1", "it2"]);
    expect(res.state).toBe(state); // 状态不变
  });

  it("移走上面的物品后，下面的物品才可拾取", () => {
    let state = createGame([stacked]);
    let res = pickItem(state, "it2", 0);
    expect(res.outcome.ok).toBe(true);
    state = res.state;
    expect(isAccessible(state, "it1")).toBe(true);
    expect(isAccessible(state, "it0")).toBe(false);
    expect(getBlockers(state, "it0")).toEqual(["it1"]);

    res = pickItem(state, "it1", 100);
    expect(res.outcome.ok).toBe(true);
    state = res.state;
    expect(isAccessible(state, "it0")).toBe(true);
    expect(getBlockers(state, "it0")).toEqual([]);
  });
});

describe("engine / 胜负与房间流转", () => {
  it("托盘放满 7 格且未消除 -> 失败（lost），之后不可再拾取", () => {
    expect(TRAY_CAPACITY).toBe(7);
    const kinds: ItemKind[] = [
      "apple",
      "apple",
      "mug",
      "mug",
      "book",
      "book",
      "pot",
      // 剩下 2 件凑不成三连
      "vase",
      "plate",
    ];
    let state = createGame([makeLevel(kinds)]);
    for (let i = 0; i < TRAY_CAPACITY - 1; i++) {
      const res = pickItem(state, `it${i}`, i);
      expect(res.outcome.ok).toBe(true);
      expect(res.state.phase).toBe("playing");
      state = res.state;
    }
    const last = pickItem(state, `it${TRAY_CAPACITY - 1}`, 99);
    expect(last.outcome.ok).toBe(true);
    expect(last.outcome.phase).toBe("lost");
    expect(last.state.phase).toBe("lost");
    expect(last.state.tray).toHaveLength(TRAY_CAPACITY);
    const after = pickItem(last.state, "it7", 100);
    expect(after.outcome.ok).toBe(false);
    expect(after.outcome.reason).toBe("not-playing");
  });

  it("清空非最后一间 -> roomClear，advanceRoom 进入下一间并保留分数", () => {
    const roomA = makeLevel(["apple", "apple", "apple"], {}, 0);
    const roomB = makeLevel(["mug", "mug", "mug"], {}, 1);
    let state = createGame([roomA, roomB], 0, 0, "playing");
    let res = pickItem(state, "it0", 0);
    res = pickItem(res.state, "it1", 0);
    res = pickItem(res.state, "it2", 0);
    state = res.state;
    expect(state.phase).toBe("roomClear");
    expect(state.score).toBe(BASE_CLEAR_SCORE + ROOM_CLEAR_BONUS);
    expect(res.outcome.bonus).toBe(ROOM_CLEAR_BONUS);
    expect(state.bankedScore).toBe(0);

    const next = advanceRoom(state, [roomA, roomB]);
    expect(next.phase).toBe("playing");
    expect(next.roomIndex).toBe(1);
    expect(next.score).toBe(BASE_CLEAR_SCORE + ROOM_CLEAR_BONUS);
    expect(next.bankedScore).toBe(BASE_CLEAR_SCORE + ROOM_CLEAR_BONUS);
    expect(next.tray).toEqual([]);
    expect(next.combo).toBe(1);
  });

  it("清空最后一间 -> won；restartRoom 回到本间开局分数", () => {
    const roomA = makeLevel(["apple", "apple", "apple"], {}, 0);
    const roomB = makeLevel(["mug", "mug", "mug"], {}, 1);
    let state = createGame([roomA, roomB], 1, 500, "playing");
    let res = pickItem(state, "it0", 0);
    res = pickItem(res.state, "it1", 0);
    res = pickItem(res.state, "it2", 0);
    state = res.state;
    expect(state.phase).toBe("won");
    expect(state.score).toBe(500 + BASE_CLEAR_SCORE + ROOM_CLEAR_BONUS);

    const retried = restartRoom(state, [roomA, roomB]);
    expect(retried.phase).toBe("playing");
    expect(retried.roomIndex).toBe(1);
    expect(retried.score).toBe(500);
    expect(retried.bankedScore).toBe(500);
    expect(retried.remaining).toHaveLength(3);
  });

  it("暂停与继续", () => {
    const s = createGame([tripleLevel]);
    const p = pauseGame(s);
    expect(p.phase).toBe("paused");
    expect(pickItem(p, "it0", 0).outcome.reason).toBe("not-playing");
    expect(resumeGame(p).phase).toBe("playing");
    // 非 playing 状态不可暂停
    expect(pauseGame(p).phase).toBe("paused");
  });

  it("重复或非法物品 id 返回 invalid", () => {
    let state = createGame([tripleLevel]);
    const res = pickItem(state, "nope", 0);
    expect(res.outcome.ok).toBe(false);
    expect(res.outcome.reason).toBe("invalid");
    state = pickItem(state, "it0", 0).state;
    const again = pickItem(state, "it0", 1);
    expect(again.outcome.ok).toBe(false);
    expect(again.outcome.reason).toBe("invalid");
  });
});
