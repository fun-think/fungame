export const PLAYER = {
  maxHealth: 100,
  waveHeal: 30,
  walkSpeed: 6,
  sprintSpeed: 9,
  adsSpeed: 3.5,
  jumpSpeed: 6,
  gravity: 22,
  groundAccel: 40,
  airAccel: 12,
  friction: 30,
  radius: 0.35,
  totalHeight: 1.8,
  colliderHalfHeight: 0.55,
  eyeHeight: 1.65,
  autostep: 0.3,
  snapToGround: 0.5,
  maxSlopeDeg: 50,
  pitchLimitDeg: 89,
  baseFov: 75,
  baseLookSensitivity: 0.0022,
  cameraRecoilRecovery: 14,
  bobFrequency: 9,
  bobAmplitude: 0.02,
} as const;

export const WAVE_FLOW = {
  countdownSeconds: 3,
  intermissionSeconds: 8,
  initialBatch: 8,
  maxWaveEnemies: 16,
  maxBossEnemies: 4,
  spawnInterval: 1.2,
  spawnWarningSeconds: 0.8,
  spawnMinPlayerDistance: 10,
  meleeAttackSlots: 3,
  navigationCellSize: 1,
  pathRefreshSeconds: 0.5,
} as const;

export const ARENA = {
  width: 36,
  depth: 28,
  height: 10,
  playerSpawn: [0, 0.9, 11.5] as [number, number, number],
  playerYaw: 0,
  bossSpawn: [0, 0.9, -11.5] as [number, number, number],
} as const;

export const LIMITS = {
  maxDecals: 64,
  dprMax: 1.75,
  maxAudioVoices: 28,
} as const;
