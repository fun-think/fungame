type HapticActuator = {
  playEffect: (
    type: string,
    params: { duration: number; strongMagnitude: number; weakMagnitude: number },
  ) => Promise<unknown>;
};

export function getActiveGamepad(): Gamepad | null {
  if (typeof navigator === "undefined" || !navigator.getGamepads) return null;
  for (const gamepad of navigator.getGamepads()) {
    if (gamepad) return gamepad;
  }
  return null;
}

export function rumble(duration = 100, strong = 0.4, weak = 0.6) {
  const gamepad = getActiveGamepad();
  const actuator = (gamepad as unknown as { vibrationActuator?: HapticActuator } | null)
    ?.vibrationActuator;
  if (!actuator) return;
  void actuator
    .playEffect("dual-rumble", { duration, strongMagnitude: strong, weakMagnitude: weak })
    .catch(() => {});
}
