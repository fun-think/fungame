export interface MoveDirection {
  x: number;
  z: number;
}

export function computeMoveDirection(forwardAxis: number, rightAxis: number, yaw: number): MoveDirection {
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  let x = forwardX * forwardAxis + rightX * rightAxis;
  let z = forwardZ * forwardAxis + rightZ * rightAxis;
  const length = Math.hypot(x, z);
  if (length > 1) {
    x /= length;
    z /= length;
  }
  return { x, z };
}
