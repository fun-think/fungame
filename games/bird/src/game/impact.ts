import type { ContactForcePayload } from "@react-three/rapier";
import { DAMAGE } from "./constants";

function speedOf(body: ContactForcePayload["target"]["rigidBody"]) {
  const velocity = body?.linvel();
  return velocity ? Math.hypot(velocity.x, velocity.y) : 0;
}

export function impactDamage(payload: ContactForcePayload) {
  const otherBody = payload.other.rigidBody;
  const againstStatic = !otherBody || otherBody.isFixed();
  const speed = Math.max(speedOf(otherBody), speedOf(payload.target.rigidBody));
  if (!againstStatic && speed < DAMAGE.minSpeed) return 0;
  const floor = againstStatic ? DAMAGE.fixedFloor : DAMAGE.floor;
  return Math.max(0, (payload.totalForceMagnitude - floor) / DAMAGE.scale);
}
