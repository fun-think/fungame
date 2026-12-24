import { describe, expect, it } from "vitest";
import { InputState } from "./input";

describe("InputState", () => {
  it("normalizes diagonal movement", () => {
    const input = new InputState();
    input.keyDown("KeyW");
    input.keyDown("KeyD");
    const axes = input.getMoveAxes();
    expect(Math.hypot(axes.forward, axes.right)).toBeCloseTo(1);
    expect(axes.forward).toBeCloseTo(Math.SQRT1_2);
    expect(axes.right).toBeCloseTo(Math.SQRT1_2);
  });

  it("only reports an edge press once until the key is released", () => {
    const input = new InputState();
    input.keyDown("KeyR");
    input.keyDown("KeyR");
    expect(input.consumeKeyPress("KeyR")).toBe(true);
    expect(input.consumeKeyPress("KeyR")).toBe(false);
    input.keyUp("KeyR");
    input.keyDown("KeyR");
    expect(input.consumeKeyPress("KeyR")).toBe(true);
  });

  it("consumes wheel input", () => {
    const input = new InputState();
    input.wheel(3);
    expect(input.consumeWheel()).toBe(3);
    expect(input.consumeWheel()).toBe(0);
  });

  it("clears held keys, mouse buttons and pending wheel input", () => {
    const input = new InputState();
    input.keyDown("KeyW");
    input.keyDown("Space");
    input.mouseDown(0);
    input.wheel(-1);
    input.clear();
    expect(input.getMoveAxes()).toEqual({ forward: 0, right: 0 });
    expect(input.isKeyDown("Space")).toBe(false);
    expect(input.isMouseDown(0)).toBe(false);
    expect(input.consumeWheel()).toBe(0);
    expect(input.consumeMousePress(0)).toBe(false);
  });

  it("merges virtual gamepad input with keyboard and mouse input", () => {
    const input = new InputState();
    input.keyDown("KeyW");
    input.setVirtualMove(0.5, 0.5);
    const axes = input.getMoveAxes();
    expect(Math.hypot(axes.forward, axes.right)).toBeCloseTo(1);
    input.virtualMouseDown(0);
    expect(input.isMouseDown(0)).toBe(true);
    expect(input.consumeMousePress(0)).toBe(true);
    input.virtualMouseUp(0);
    expect(input.isMouseDown(0)).toBe(false);
  });

  it("produces one virtual key edge per press", () => {
    const input = new InputState();
    input.virtualKeyDown("Space");
    input.virtualKeyDown("Space");
    input.virtualKeyUp("Space");
    expect(input.consumeKeyPress("Space")).toBe(true);
    expect(input.consumeKeyPress("Space")).toBe(false);
    input.virtualKeyDown("Space");
    expect(input.consumeKeyPress("Space")).toBe(true);
  });

  it("accumulates and consumes gamepad look separately from mouse look", () => {
    const input = new InputState();
    input.virtualLook(10, -4);
    input.virtualLook(2, 1);
    expect(input.consumeVirtualLook()).toEqual({ x: 12, y: -3 });
    expect(input.consumeVirtualLook()).toEqual({ x: 0, y: 0 });
    input.virtualLook(5, 5);
    input.clearVirtual();
    expect(input.consumeVirtualLook()).toEqual({ x: 0, y: 0 });
  });

  it("clears virtual input independently from physical input", () => {
    const input = new InputState();
    input.keyDown("KeyW");
    input.keyDown("ShiftLeft");
    input.virtualKeyDown("ShiftLeft");
    input.setVirtualMove(0, 1);
    input.clearVirtual();
    expect(input.isSprinting()).toBe(true);
    expect(input.getMoveAxes()).toEqual({ forward: 1, right: 0 });
    input.keyUp("ShiftLeft");
    expect(input.isSprinting()).toBe(false);
  });
});
