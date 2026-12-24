import { describe, expect, it } from "vitest";
import { WEAPONS } from "../config/weapons";
import { WeaponController, type WeaponInput } from "./WeaponController";

const idle: WeaponInput = {
  triggerHeld: false,
  triggerPressed: false,
  reloadPressed: false,
  switchTo: null,
  canFire: true,
};

function input(patch: Partial<WeaponInput>): WeaponInput {
  return { ...idle, ...patch };
}

function create(initial: "pistol" | "rifle" | "shotgun" = "pistol") {
  return new WeaponController(WEAPONS, initial);
}

describe("WeaponController", () => {
  it("fires a semi-auto weapon once per press", () => {
    const weapon = create("pistol");
    const first = weapon.update(0, input({ triggerHeld: true, triggerPressed: true }));
    expect(first.filter((event) => event.type === "fired")).toHaveLength(1);
    const held = weapon.update(0.01, input({ triggerHeld: true }));
    expect(held.filter((event) => event.type === "fired")).toHaveLength(0);
    weapon.update(0.25, idle);
    const second = weapon.update(0.26, input({ triggerHeld: true, triggerPressed: true }));
    expect(second.filter((event) => event.type === "fired")).toHaveLength(1);
    expect(weapon.getSnapshot(0.26).magazine).toBe(10);
  });

  it("fires an automatic weapon at its fire interval", () => {
    const weapon = create("rifle");
    expect(weapon.update(0, input({ triggerHeld: true, triggerPressed: true })).filter((e) => e.type === "fired")).toHaveLength(1);
    expect(weapon.update(0.05, input({ triggerHeld: true })).filter((e) => e.type === "fired")).toHaveLength(0);
    expect(weapon.update(0.11, input({ triggerHeld: true })).filter((e) => e.type === "fired")).toHaveLength(1);
    expect(weapon.getSnapshot(0.11).magazine).toBe(28);
  });

  it("completes reloads and respects infinite reserve", () => {
    const weapon = create("pistol");
    weapon.update(0, input({ triggerHeld: true, triggerPressed: true }));
    weapon.update(0.25, idle);
    weapon.update(0.26, input({ triggerHeld: true, triggerPressed: true }));
    expect(weapon.getSnapshot(0.26).magazine).toBe(10);
    const started = weapon.update(0.3, input({ reloadPressed: true }));
    expect(started.some((event) => event.type === "reload-start")).toBe(true);
    weapon.update(0.3 + WEAPONS.pistol.reloadDuration - 0.01, idle);
    expect(weapon.getSnapshot(0.3 + WEAPONS.pistol.reloadDuration - 0.01).magazine).toBe(10);
    const completed = weapon.update(0.3 + WEAPONS.pistol.reloadDuration, idle);
    expect(completed.some((event) => event.type === "reload-complete")).toBe(true);
    const snapshot = weapon.getSnapshot(0.3 + WEAPONS.pistol.reloadDuration);
    expect(snapshot.magazine).toBe(WEAPONS.pistol.magazineSize);
    expect(snapshot.reserve).toBeNull();
  });

  it("cancels reload and loses no ammo when switching weapons", () => {
    const weapon = create("rifle");
    weapon.update(0, input({ triggerHeld: true, triggerPressed: true }));
    expect(weapon.getSnapshot(0).magazine).toBe(29);
    weapon.update(0.1, input({ reloadPressed: true }));
    weapon.update(0.2, input({ switchTo: "pistol" }));
    weapon.update(0.6, idle);
    expect(weapon.getSnapshot(0.6).weaponId).toBe("pistol");
    const muchLater = weapon.update(2.5, idle);
    expect(muchLater.some((event) => event.type === "reload-complete")).toBe(false);
    weapon.update(2.6, input({ switchTo: "rifle" }));
    weapon.update(3.0, idle);
    const rifle = weapon.getSnapshot(3.0);
    expect(rifle.weaponId).toBe("rifle");
    expect(rifle.magazine).toBe(29);
    expect(rifle.reserve).toBe(180);
  });

  it("does not fire while the player cannot fire", () => {
    const weapon = create("rifle");
    const events = weapon.update(0, input({ triggerHeld: true, triggerPressed: true, canFire: false }));
    expect(events).toHaveLength(0);
    expect(weapon.getSnapshot(0).magazine).toBe(30);
  });

  it("resupplies reserve ammunition without filling the magazine", () => {
    const weapon = create("rifle");
    weapon.update(0, input({ triggerHeld: true, triggerPressed: true }));
    weapon.update(0.1, input({ reloadPressed: true }));
    weapon.update(0.1 + WEAPONS.rifle.reloadDuration, idle);
    expect(weapon.getSnapshot(2).reserve).toBeLessThan(180);
    weapon.resupply();
    expect(weapon.getSnapshot(2).reserve).toBe(180);
    expect(weapon.getSnapshot(2).magazine).toBe(30);
  });

  it("reports an empty magazine instead of firing", () => {
    const weapon = create("shotgun");
    for (let i = 0; i < WEAPONS.shotgun.magazineSize; i++) {
      const now = i * WEAPONS.shotgun.fireInterval;
      weapon.update(now, input({ triggerHeld: true, triggerPressed: true }));
      weapon.update(now + 0.01, idle);
    }
    expect(weapon.getSnapshot(10).magazine).toBe(0);
    const empty = weapon.update(10, input({ triggerHeld: true, triggerPressed: true }));
    expect(empty.some((event) => event.type === "dry-fire")).toBe(true);
  });
});
