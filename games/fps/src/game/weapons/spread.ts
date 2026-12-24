import { Vector3 } from "three";

/**
 * Returns a unit direction perturbed inside a cone around `direction`.
 * `spreadDeg` is the half-angle of the cone.
 */
export function spreadDirection(
  direction: Vector3,
  spreadDeg: number,
  rng: () => number = Math.random,
): Vector3 {
  if (spreadDeg <= 0.0001) return direction.clone().normalize();
  const forward = direction.clone().normalize();
  const up = Math.abs(forward.y) > 0.95 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const right = new Vector3().crossVectors(forward, up).normalize();
  const actualUp = new Vector3().crossVectors(right, forward).normalize();
  const angle = (spreadDeg * Math.PI) / 180;
  const radial = Math.sqrt(rng()) * Math.tan(angle);
  const theta = rng() * Math.PI * 2;
  const offset = right.multiplyScalar(Math.cos(theta) * radial).add(actualUp.multiplyScalar(Math.sin(theta) * radial));
  return forward.add(offset).normalize();
}
