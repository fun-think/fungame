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
  cameraRecoilRecovery: 10.5,
  /** 开火 FOV 冲击的回落速度（指数衰减系数） */
  fovKickRecovery: 15,
  bobFrequency: 9,
  bobAmplitude: 0.02,
} as const;

export const WAVE_FLOW = {
  countdownSeconds: 3,
  intermissionSeconds: 8,
  /** 每波开场同时出现的敌人数（第 1 波）；后续每两波 +1，最多 maxInitialBatch 个 */
  initialBatch: 2,
  maxInitialBatch: 4,
  maxWaveEnemies: 16,
  maxBossEnemies: 4,
  /** 第 1 波后续出怪间隔（秒）；每推进一波缩短 spawnIntervalStep，最短 minSpawnInterval */
  spawnInterval: 2.6,
  minSpawnInterval: 1.0,
  spawnIntervalStep: 0.2,
  /** 第 1 波同时存活上限；每推进一波 +maxAliveStep，最高 maxWaveEnemies */
  maxAliveBase: 4,
  maxAliveStep: 1,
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
