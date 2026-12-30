import { describe, expect, it } from "vitest";
import { EMPTY_PAD, PAD_DEADZONE, padCurve, padEdges, pickPad, readPads, samplePad, type PadSample } from "../game/gamepad";
import { buildStep, clearInput, input, PAD_EDGE, queuePadEdge, setPadFireAds, setPadMove, setTouchMove } from "../game/input";

type FakeButton = { pressed: boolean; value: number };

function fakePad(opts: {
  connected?: boolean;
  axes?: number[];
  pressed?: number[];
  values?: Record<number, number>;
} = {}): Gamepad {
  const pressed = new Set(opts.pressed ?? []);
  const values = opts.values ?? {};
  const buttons: FakeButton[] = Array.from({ length: 17 }, (_, i) => ({
    pressed: pressed.has(i),
    value: values[i] ?? (pressed.has(i) ? 1 : 0),
  }));
  return {
    id: "Fake Pad",
    index: 0,
    connected: opts.connected ?? true,
    mapping: "standard",
    timestamp: 0,
    axes: opts.axes ?? [0, 0, 0, 0],
    buttons,
    hapticActuators: [],
    vibrationActuator: null,
  } as unknown as Gamepad;
}

describe("手柄采样（标准映射）", () => {
  it("未连接 / 空输入返回 EMPTY_PAD", () => {
    expect(samplePad(null)).toBe(EMPTY_PAD);
    expect(samplePad(fakePad({ connected: false }))).toBe(EMPTY_PAD);
    expect(pickPad([null, undefined, null])).toBe(EMPTY_PAD);
    expect(pickPad(null)).toBe(EMPTY_PAD);
  });

  it("左摇杆去死区、上为前进，超过单位长度会归一化；十字键并入移动", () => {
    const still = samplePad(fakePad({ axes: [PAD_DEADZONE * 0.5, -PAD_DEADZONE * 0.5, 0, 0] }));
    expect(still.moveX).toBe(0);
    expect(still.moveZ).toBe(0);
    const up = samplePad(fakePad({ axes: [0, -1, 0, 0] }));
    expect(up.moveX).toBe(0);
    expect(up.moveZ).toBeCloseTo(1, 6);
    const diag = samplePad(fakePad({ axes: [1, -1, 0, 0] }));
    expect(Math.hypot(diag.moveX, diag.moveZ)).toBeCloseTo(1, 6);
    expect(diag.moveX).toBeCloseTo(Math.SQRT1_2, 5);
    expect(diag.moveZ).toBeCloseTo(Math.SQRT1_2, 5);
    const pad = samplePad(fakePad({ pressed: [14] })); // 十字键左
    expect(pad.moveX).toBe(-1);
    expect(pad.dpadLeft).toBe(true);
  });

  it("右摇杆响应曲线：死区内为 0、满推为 1、单调递增且保留方向", () => {
    expect(padCurve(0.1)).toBe(0);
    expect(padCurve(-PAD_DEADZONE)).toBe(0);
    expect(padCurve(1)).toBeCloseTo(1, 6);
    expect(padCurve(-1)).toBeCloseTo(-1, 6);
    expect(padCurve(0.6)).toBeGreaterThan(padCurve(0.4));
    expect(padCurve(0.6)).toBeLessThan(0.6);
    const s = samplePad(fakePad({ axes: [0, 0, 0.9, -1] }));
    expect(s.lookX).toBeGreaterThan(0);
    expect(s.lookY).toBeCloseTo(-1, 6);
  });

  it("扳机阈值与按键映射：RT 开火 / LT 瞄准 / A 跳 / B 冲刺 / X 换弹 / Y 切枪 / LB 视角 / RB 互动 / Start 暂停", () => {
    const low = samplePad(fakePad({ values: { 6: 0.2, 7: 0.25 } }));
    expect(low.ads).toBe(false);
    expect(low.fire).toBe(false);
    const full = samplePad(fakePad({ values: { 6: 0.5, 7: 0.9 }, pressed: [0, 1, 2, 3, 4, 5, 9] }));
    expect(full.ads).toBe(true);
    expect(full.fire).toBe(true);
    expect(full.jump && full.confirm).toBe(true);
    expect(full.dash && full.cancel).toBe(true);
    expect(full.reload).toBe(true);
    expect(full.switchWeapon).toBe(true);
    expect(full.toggleView).toBe(true);
    expect(full.interact).toBe(true);
    expect(full.pause).toBe(true);
  });

  it("pickPad 取第一个已连接手柄；readPads 用注入 provider / 异常时返回空", () => {
    const second = fakePad({ axes: [1, 0, 0, 0] });
    const picked = pickPad([null, fakePad({ connected: false }), second]);
    expect(picked.connected).toBe(true);
    expect(picked.moveX).toBe(1);
    const r = readPads(() => [null, fakePad({ pressed: [0] })]);
    expect(r.jump).toBe(true);
    const boom = readPads(() => {
      throw new Error("no gamepad api");
    });
    expect(boom).toBe(EMPTY_PAD);
  });

  it("padEdges 只在按下的那一帧产生边沿；断开时无边沿", () => {
    const idle = samplePad(fakePad());
    const jump = samplePad(fakePad({ pressed: [0, 12] }));
    const e1 = padEdges(idle, jump);
    expect(e1.jump).toBe(true);
    expect(e1.confirm).toBe(true);
    expect(e1.dpadUp).toBe(true);
    expect(e1.dash).toBe(false);
    const e2 = padEdges(jump, jump);
    expect(e2.jump).toBe(false);
    expect(e2.confirm).toBe(false);
    const off = padEdges(jump, EMPTY_PAD);
    expect(Object.values(off).every((v) => v === false)).toBe(true);
    const fromOff = padEdges(EMPTY_PAD, jump);
    expect(fromOff.jump).toBe(true);
  });
});

describe("输入合流（键鼠 + 触屏 + 手柄）", () => {
  it("触屏摇杆：y 向下为正映射为前进为负、后退为正", () => {
    clearInput();
    setTouchMove(0, -1);
    let s = buildStep();
    expect(s.moveX).toBe(0);
    expect(s.moveZ).toBeCloseTo(1, 6);
    setTouchMove(0.5, 0);
    s = buildStep();
    expect(s.moveX).toBeCloseTo(0.5, 6);
    expect(s.moveZ).toBe(0);
    setTouchMove(0, 1);
    expect(buildStep().moveZ).toBeCloseTo(-1, 6);
    clearInput();
    expect(input.touchMoveX).toBe(0);
    expect(input.touchMoveZ).toBe(0);
  });

  it("手柄移动与键盘 / 摇杆叠加后限幅到 1；开火与瞄准为或关系", () => {
    clearInput();
    setPadMove(1, 0);
    input.keys.add("KeyW");
    let s = buildStep();
    expect(Math.hypot(s.moveX, s.moveZ)).toBeCloseTo(1, 6);
    expect(s.moveX).toBeCloseTo(Math.SQRT1_2, 5);
    expect(s.moveZ).toBeCloseTo(Math.SQRT1_2, 5);
    setPadFireAds(true, false);
    expect(buildStep().fire).toBe(true);
    expect(buildStep().ads).toBe(false);
    input.fire = true;
    setPadFireAds(false, true);
    s = buildStep();
    expect(s.fire).toBe(true);
    expect(s.ads).toBe(true);
    clearInput();
    s = buildStep();
    expect(s.fire || s.ads).toBe(false);
    expect(input.padMoveX || input.padMoveZ || input.padFire || input.padAds).toBe(false);
  });

  it("手柄边沿（虚拟键）被 buildStep 消费一次即失效", () => {
    clearInput();
    queuePadEdge(PAD_EDGE.jump);
    queuePadEdge(PAD_EDGE.dash);
    queuePadEdge(PAD_EDGE.reload);
    queuePadEdge(PAD_EDGE.switchWeapon);
    queuePadEdge(PAD_EDGE.interact);
    const s = buildStep();
    expect(s.jump && s.dash && s.reload && s.switchWeapon && s.interact).toBe(true);
    const again = buildStep();
    expect(again.jump || again.dash || again.reload || again.switchWeapon || again.interact).toBe(false);
  });

  it("StepInput 不暴露额外字段（纯 9 键）", () => {
    clearInput();
    const s: PadSample = samplePad(fakePad({ axes: [0, -1, 0, 0], pressed: [0] }));
    expect(s.connected).toBe(true);
    expect(Object.keys(buildStep()).sort()).toEqual(["ads", "dash", "fire", "interact", "jump", "moveX", "moveZ", "reload", "switchWeapon"]);
  });
});
