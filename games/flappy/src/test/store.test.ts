import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { useGame } from "../game/store";

/** 节点环境默认没有 localStorage：装一个假的，用来盯住真正落盘的值。 */
function installFakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (data.has(k) ? data.get(k)! : null),
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
  return data;
}

function uninstallStorage() {
  delete (globalThis as { localStorage?: unknown }).localStorage;
}

/**
 * store 是 world 事件与 DOM 之间的胶水，最容易出「看起来没事、其实数据被冲掉」的错。
 * 节点环境下没有 localStorage，读写都走 try/catch，因此这里只断言内存态。
 */
describe("useGame.setSettled", () => {
  beforeEach(() => {
    useGame.setState({ best: 5, newBest: false, settled: false, score: 0 });
  });

  it("低分结算不会覆盖已有的最高分", () => {
    useGame.getState().setSettled(true, 2);
    const s = useGame.getState();
    expect(s.best).toBe(5);
    expect(s.newBest).toBe(false);
    expect(s.settled).toBe(true);
  });

  it("零分结算同样不能冲掉最高分", () => {
    useGame.getState().setSettled(true, 0);
    expect(useGame.getState().best).toBe(5);
    expect(useGame.getState().newBest).toBe(false);
  });

  it("刷新纪录会抬高 best 并标记 newBest", () => {
    useGame.getState().setSettled(true, 9);
    const s = useGame.getState();
    expect(s.best).toBe(9);
    expect(s.newBest).toBe(true);
  });

  it("平纪录不算新纪录", () => {
    useGame.getState().setSettled(true, 5);
    expect(useGame.getState().newBest).toBe(false);
    expect(useGame.getState().best).toBe(5);
  });

  it("尚未落地结算时不标记 newBest", () => {
    useGame.getState().setSettled(false, 99);
    const s = useGame.getState();
    expect(s.newBest).toBe(false);
    expect(s.settled).toBe(false);
  });
});

describe("useGame 其余动作", () => {
  it("setScore 同步分数与奖章", () => {
    useGame.getState().setScore(12, "bronze");
    expect(useGame.getState().score).toBe(12);
    expect(useGame.getState().medal).toBe("bronze");
  });

  it("triggerFlash 每次自增，供闪白动画重新触发", () => {
    const before = useGame.getState().flash;
    useGame.getState().triggerFlash();
    useGame.getState().triggerFlash();
    expect(useGame.getState().flash).toBe(before + 2);
  });
});

/** 这条正是实际跑出来的 bug：本局 0 分把 localStorage 里的历史最高分冲掉了。 */
describe("最高分落盘", () => {
  let data: Map<string, string>;

  beforeEach(() => {
    data = installFakeStorage();
    useGame.setState({ best: 7, newBest: false, settled: false });
  });
  afterEach(uninstallStorage);

  it("刷新纪录才写盘，写的是新的最高分", () => {
    useGame.getState().setSettled(true, 11);
    expect(data.get("flappy3d.best.v1")).toBe("11");
    expect(useGame.getState().newBest).toBe(true);
  });

  it("更差的一局不写盘，历史最高分不被冲掉", () => {
    data.set("flappy3d.best.v1", "7");
    useGame.getState().setSettled(true, 0);
    expect(data.get("flappy3d.best.v1")).toBe("7");
    expect(useGame.getState().best).toBe(7);
  });

  it("还没落地结算时不写盘", () => {
    useGame.getState().setSettled(false, 99);
    expect(data.has("flappy3d.best.v1")).toBe(false);
  });
});
