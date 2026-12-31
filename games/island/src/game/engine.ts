/** 荒岛英雄 · 核心引擎（纯 TS，无 three / DOM 依赖，可在 Vitest 中完整测试）。 */
import { awarenessRate, canSeePlayer, effectiveSightRange, isBehindEnemy, yawTo } from "./ai";
import {
  ALARM_BOXES,
  DIFFICULTIES,
  ENEMIES,
  FIRE,
  GRAVITY,
  OUTPOSTS,
  OUTPOST_ORDER,
  PERK_ORDER,
  PLAYER,
  START_AMMO,
  WATER_LEVEL,
  WEAPONS,
  WEAPON_ORDER,
  WIND,
  XP,
  levelForXp,
  xpTotalForLevel,
  type DifficultyDef,
  type EnemyDef,
  type OutpostDef,
  type PropSpec,
  type WeaponDef,
} from "./config";
import { FireGrid } from "./fire";
import {
  anglesToDir,
  circleVsCircle,
  circleVsObb,
  clamp,
  dist2D,
  lerp,
  mulberry32,
  rayCylinder,
  rayObb,
  raySphere,
  turnToward,
  wrapAngle,
} from "./math";
import { isGrass, tallGrassAt, terrainHeight } from "./terrain";
import type {
  Collider,
  Difficulty,
  EnemyAI,
  EnemyState,
  EnemyType,
  EngineOut,
  FxEvent,
  GrenadeWarn,
  GunId,
  OutpostBrief,
  OutpostId,
  OutpostState,
  PerkId,
  PickupState,
  PlayerState,
  PromptInfo,
  RunStats,
  SfxName,
  StepInput,
  Throwable,
  WeaponId,
  WeaponState,
} from "./types";

const DEG = Math.PI / 180;

let fireMaskCache: Uint8Array | null = null;

/** 世界可燃网格掩码（静态数据，所有 Engine 实例共享，避免重复计算） */
function getFireMask(): Uint8Array {
  if (fireMaskCache) return fireMaskCache;
  const total = FIRE.n * FIRE.n;
  const mask = new Uint8Array(total);
  for (let iz = 0; iz < FIRE.n; iz++) {
    for (let ix = 0; ix < FIRE.n; ix++) {
      const x = FIRE.minX + (ix + 0.5) * FIRE.cell;
      const z = FIRE.minZ + (iz + 0.5) * FIRE.cell;
      if (isGrass(x, z) || (tallGrassAt(x, z) && terrainHeight(x, z) > 2)) mask[ix + iz * FIRE.n] = 1;
    }
  }
  fireMaskCache = mask;
  return mask;
}

interface RayHit {
  type: "enemy" | "collider" | "terrain" | "water" | "none";
  t: number;
  x: number;
  y: number;
  z: number;
  enemy?: EnemyState;
  collider?: Collider;
  crit?: boolean;
}

type ColliderInput = Omit<Collider, "id" | "hitT">;

export interface EngineOptions {
  difficulty: Difficulty;
  seed?: number;
}

export class Engine {
  readonly difficulty: Difficulty;
  readonly diff: DifficultyDef;
  readonly seed: number;
  private readonly rng: () => number;

  time = 0;
  player: PlayerState;
  weapons: Record<WeaponId, WeaponState>;
  slot: WeaponId = "rifle";
  prevGun: GunId = "rifle";
  enemies: EnemyState[] = [];
  colliders: Collider[] = [];
  pickups: PickupState[] = [];
  outposts!: Record<OutpostId, OutpostState>;
  fire!: FireGrid;
  throwables: Throwable[] = [];
  grenades: GrenadeWarn[] = [];
  events: EngineOut[] = [];
  stats: RunStats = {
    kills: 0,
    headshots: 0,
    stealthKills: 0,
    chests: 0,
    outposts: 0,
    silentOutposts: 0,
    shots: 0,
    hits: 0,
    damageTaken: 0,
    alarmCount: 0,
  };
  xp = 0;
  level = 1;
  xpNext = xpTotalForLevel(2);
  ownedPerks = new Set<PerkId>();
  perkOptions: PerkId[] | null = null;
  perkPending = false;
  playerDown = false;
  victory = false;
  over = false;
  reviveUsed = false;
  lastRespawn: { x: number; z: number };
  respawnOutpost: OutpostId | null = null;
  switchT = 0;
  kick = 0;
  ads = false;
  adsT = 0;
  combatHeat = false;
  prompt: PromptInfo | null = null;

  private prevHeld = false;
  private nextId = 1;
  private pendingBooms: { collider: Collider; t: number }[] = [];
  private alarmByOutpost: Record<OutpostId, Collider[]> = { cove: [], sawmill: [], lighthouse: [], keep: [] };
  private heartbeatT = 0;
  private footstepIdx = 0;
  private totalEnemies = new Map<OutpostId, number>();
  private sprinting = false;

  constructor(opts: EngineOptions) {
    this.difficulty = opts.difficulty;
    this.diff = DIFFICULTIES[opts.difficulty];
    this.seed = opts.seed ?? 20261231;
    this.rng = mulberry32(this.seed);
    this.lastRespawn = { x: PLAYER.spawn.x, z: PLAYER.spawn.z };
    this.player = {
      x: PLAYER.spawn.x,
      y: terrainHeight(PLAYER.spawn.x, PLAYER.spawn.z),
      z: PLAYER.spawn.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: PLAYER.spawn.yaw,
      pitch: 0,
      hp: PLAYER.maxHp,
      maxHp: PLAYER.maxHp,
      onGround: true,
      crouchT: 0,
      walkPhase: 0,
      medkits: this.diff.medkits,
      maxMedkits: PLAYER.maxMedkits,
      firebombs: this.diff.firebombs,
      maxFirebombs: PLAYER.maxFirebombs,
      healCd: 0,
      meleeCd: 0,
      throwCd: 0,
      binoc: false,
      lastDamageT: 99,
      stepDist: 0,
    };
    const weapons = {} as Record<WeaponId, WeaponState>;
    for (const id of WEAPON_ORDER) {
      const owned = id === "pistol" || id === "rifle" || id === "molotov";
      weapons[id] = {
        id,
        owned,
        ammo: START_AMMO[id].ammo,
        reserve: START_AMMO[id].reserve,
        reloading: false,
        reloadT: 0,
        cooldown: 0,
      };
    }
    this.weapons = weapons;
    this.syncWeaponAmmo();
    this.buildWorld();
    this.updatePrompt();
  }

  /* ----------------------------- 世界构建 ----------------------------- */

  private fx(ev: FxEvent): void {
    this.events.push(ev);
  }

  private sfx(name: SfxName, vol?: number, rate?: number): void {
    this.events.push({ type: "sfx", name, vol, rate });
  }

  drainEvents(): EngineOut[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  hasPerk(id: PerkId): boolean {
    return this.ownedPerks.has(id);
  }

  private addCollider(c: ColliderInput): Collider {
    const col: Collider = { ...c, id: this.nextId++, hitT: 0 };
    this.colliders.push(col);
    return col;
  }

  private addPropCollider(prop: PropSpec, outpost: OutpostId): void {
    const y = terrainHeight(prop.x, prop.z);
    const rot = prop.rot ?? 0;
    const base = { x: prop.x, z: prop.z, y0: y, rot, hp: 0, maxHp: 0, dead: false, outpost, shootable: false };
    switch (prop.kind) {
      case "hut":
        this.addCollider({ ...base, kind: "box", hx: (prop.w ?? 4) / 2, hz: (prop.d ?? 3.2) / 2, y1: y + (prop.h ?? 2.7) });
        break;
      case "tower":
        this.addCollider({ ...base, kind: "box", hx: 0.95, hz: 0.95, y1: y + (prop.h ?? 4.2) });
        break;
      case "lighthouse":
        this.addCollider({ ...base, kind: "post", hx: 2.45, hz: 2.45, y1: y + (prop.h ?? 13) });
        break;
      case "wall":
        this.addCollider({ ...base, kind: "box", hx: (prop.len ?? 8) / 2, hz: 0.45, y1: y + (prop.h ?? 3.2) });
        break;
      case "fence":
        this.addCollider({ ...base, kind: "box", hx: (prop.len ?? 6) / 2, hz: 0.16, y1: y + 1.1 });
        break;
      case "crate":
        this.addCollider({ ...base, kind: "box", hx: 0.55, hz: 0.55, y1: y + 1.1 });
        break;
      case "barrel":
        this.addCollider({ ...base, kind: "barrel", hx: 0.36, hz: 0.36, y1: y + 1.08, hp: 35, maxHp: 35, shootable: true });
        break;
      default:
        break;
    }
  }

  private buildWorld(): void {
    const ops = {} as Record<OutpostId, OutpostState>;
    for (const id of OUTPOST_ORDER) {
      const def = OUTPOSTS[id];
      const flagY = terrainHeight(def.flag.x, def.flag.z);
      const alarmY = terrainHeight(def.alarm.x, def.alarm.z);
      ops[id] = {
        id,
        liberated: false,
        flagReady: false,
        alarmTriggered: false,
        alarmDisabled: false,
        alerted: false,
        silent: true,
        discovered: false,
        alarmX: def.alarm.x,
        alarmZ: def.alarm.z,
        alarmY,
        flagX: def.flag.x,
        flagZ: def.flag.z,
        flagY,
        raisedT: 0,
        pendingWave: null,
        alarmT: 0,
      };
      this.addCollider({
        kind: "post",
        x: def.flag.x,
        z: def.flag.z,
        y0: flagY,
        y1: flagY + 5.2,
        hx: 0.12,
        hz: 0.12,
        rot: 0,
        hp: 0,
        maxHp: 0,
        dead: false,
        shootable: false,
        outpost: id,
      });
      for (const prop of def.props) this.addPropCollider(prop, id);
      for (const sp of def.enemies) {
        this.enemies.push(this.makeEnemy(sp.type, id, sp.x, sp.z, sp.yaw, sp.patrol, sp.towerH));
      }
      for (const pk of def.pickups) {
        this.pickups.push({ id: this.nextId++, kind: pk.kind, outpost: id, x: pk.x, y: terrainHeight(pk.x, pk.z) + 0.32, z: pk.z, taken: false });
      }
      this.totalEnemies.set(id, def.enemies.length);
    }
    for (const box of ALARM_BOXES) {
      const y = terrainHeight(box.x, box.z);
      const c = this.addCollider({
        kind: "alarm",
        x: box.x,
        z: box.z,
        y0: y,
        y1: y + 1.45,
        hx: 0.32,
        hz: 0.32,
        rot: 0,
        hp: 30,
        maxHp: 30,
        dead: false,
        shootable: true,
        outpost: box.outpost,
      });
      this.alarmByOutpost[box.outpost].push(c);
    }
    this.outposts = ops;
    this.fire = new FireGrid({
      windX: WIND.x,
      windZ: WIND.z,
      seed: this.seed + 7,
      flammableMask: getFireMask(),
      heightAt: terrainHeight,
    });
  }

  private makeEnemy(type: EnemyType, outpost: OutpostId, x: number, z: number, yaw: number, patrol?: [number, number][], towerH?: number): EnemyState {
    const def = ENEMIES[type];
    const groundY = terrainHeight(x, z);
    const y = groundY + (towerH ? towerH + 0.15 : 0);
    const hp = Math.max(1, Math.round(def.hp * this.diff.hpMul));
    const pts: [number, number][] = patrol && patrol.length ? patrol : [[x, z]];
    return {
      id: this.nextId++,
      type,
      outpost,
      x,
      y,
      z,
      fixedY: !!towerH,
      yaw,
      baseYaw: yaw,
      hp,
      maxHp: hp,
      state: "patrol",
      stateT: 0,
      awareness: 0,
      active: false,
      patrol: pts,
      wpIndex: pts.length > 1 ? 1 : 0,
      pauseT: 0,
      lastKnownX: x,
      lastKnownZ: z,
      investigateX: x,
      investigateZ: z,
      lostT: 0,
      lookT: 0,
      searchT: 0,
      fireCd: 0.4 + this.rng() * 0.9,
      burstLeft: 0,
      burstT: 0,
      aimT: 0,
      strafeDir: 1,
      strafeT: 1.2,
      stagger: 0,
      flash: 0,
      shotFlash: 0,
      shotSeq: 0,
      tagT: 0,
      dead: false,
      deadT: 0,
      headshot: false,
      phase2: false,
      summonA: false,
      summonB: false,
      grenadeCd: 0,
      attackCount: 0,
      alarmRunner: false,
      stuckT: 0,
      sidestepT: 0,
      sidestepX: 0,
      sidestepZ: 0,
    };
  }

  private spawnEnemy(type: EnemyType, outpost: OutpostId, x: number, z: number, yaw: number, state: EnemyAI): EnemyState {
    const e = this.makeEnemy(type, outpost, x, z, yaw);
    e.active = true;
    e.state = state;
    if (state === "combat") {
      e.awareness = 1;
      e.lastKnownX = this.player.x;
      e.lastKnownZ = this.player.z;
      e.fireCd = 0.9 + this.rng() * 0.8;
    }
    this.enemies.push(e);
    return e;
  }

  /* ----------------------------- 视图辅助 ----------------------------- */

  private syncWeaponAmmo(): void {
    this.weapons.molotov.ammo = this.player.firebombs;
  }

  /** 枪械备弹上限（弹药专家 +40%） */
  reserveMaxOf(id: WeaponId): number {
    const base = WEAPONS[id].reserveMax;
    return Math.round(base * (this.hasPerk("scavenger") ? 1.4 : 1));
  }

  get weapon(): WeaponState {
    return this.weapons[this.slot];
  }

  get weaponDef(): WeaponDef {
    return WEAPONS[this.slot];
  }

  /** 当前相机是否处于开镜 / 望远镜缩放状态 */
  get zoomed(): boolean {
    return this.player.binoc || this.ads;
  }

  getViewFov(): number {
    if (this.player.binoc) return PLAYER.binocFov;
    if (this.ads) return WEAPONS[this.slot].adsFov;
    return PLAYER.baseFov;
  }

  eyePos(): { x: number; y: number; z: number } {
    const p = this.player;
    return { x: p.x, y: p.y + lerp(PLAYER.eyeStand, PLAYER.eyeCrouch, p.crouchT), z: p.z };
  }

  eyeHeight(): number {
    return lerp(PLAYER.eyeStand, PLAYER.eyeCrouch, this.player.crouchT);
  }

  applyLook(dx: number, dy: number, sensMul = 1): void {
    const p = this.player;
    const zoomMul = Math.max(0.25, this.getViewFov() / PLAYER.baseFov);
    const s = PLAYER.lookSens * sensMul * zoomMul;
    p.yaw = wrapAngle(p.yaw - dx * s);
    p.pitch = clamp(p.pitch - dy * s, -1.45, 1.45);
  }

  /* ----------------------------- 射线求交 ----------------------------- */

  private rayCollider(c: Collider, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number): number | null {
    if (c.kind === "post") return rayCylinder(ox, oy, oz, dx, dy, dz, c.x, c.z, c.hx, c.y0, c.y1);
    return rayObb(ox, oy, oz, dx, dy, dz, c.x, c.z, c.hx, c.hz, c.y0, c.y1, c.rot);
  }

  /** 全场景射线：敌人（头 / 身体球体）+ 碰撞体 + 地形 + 海面 */
  private raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number, includeEnemies: boolean): RayHit {
    let bestT = maxDist;
    let result: RayHit = { type: "none", t: maxDist, x: ox + dx * maxDist, y: oy + dy * maxDist, z: oz + dz * maxDist };
    if (includeEnemies) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const def = ENEMIES[e.type];
        const th = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + def.headY, e.z, def.headR * 1.05);
        const tb = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + def.bodyY, e.z, def.bodyR);
        let t: number | null = null;
        let crit = false;
        if (th !== null && th <= bestT) {
          t = th;
          crit = true;
        }
        if (tb !== null && (t === null || tb < t) && tb <= bestT) {
          // 身体更近时不算爆头（除非头部命中点也在身体前）
          t = tb;
          crit = th !== null && th < tb + 0.35;
        }
        if (t !== null && t < bestT) {
          bestT = t;
          result = { type: "enemy", t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, enemy: e, crit };
        }
      }
    }
    for (const c of this.colliders) {
      if (c.dead) continue;
      const t = this.rayCollider(c, ox, oy, oz, dx, dy, dz);
      if (t !== null && t >= 0 && t < bestT) {
        bestT = t;
        result = { type: "collider", t, x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, collider: c };
      }
    }
    // 地形步进 + 二分细化
    const stepLen = 0.7;
    const maxSteps = Math.min(420, Math.ceil(maxDist / stepLen));
    let prevT = 0.35;
    for (let i = 1; i <= maxSteps; i++) {
      const t = Math.min(maxDist, 0.35 + i * stepLen);
      const x = ox + dx * t;
      const y = oy + dy * t;
      const z = oz + dz * t;
      if (y <= terrainHeight(x, z)) {
        let lo = prevT;
        let hi = t;
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hi) / 2;
          if (oy + dy * mid <= terrainHeight(ox + dx * mid, oz + dz * mid)) hi = mid;
          else lo = mid;
        }
        if (hi < bestT) {
          const hy = oy + dy * hi;
          bestT = hi;
          result = { type: hy < WATER_LEVEL ? "water" : "terrain", t: hi, x: ox + dx * hi, y: hy, z: oz + dz * hi };
        }
        break;
      }
      prevT = t;
      if (t >= maxDist) break;
    }
    // 海面
    if (dy < -1e-6) {
      const tw = (WATER_LEVEL - oy) / dy;
      if (tw > 0.05 && tw < bestT) {
        bestT = tw;
        result = { type: "water", t: tw, x: ox + dx * tw, y: WATER_LEVEL, z: oz + dz * tw };
      }
    }
    return result;
  }

  /** 射线与玩家胶囊（头 / 身体球体近似）最近命中 */
  private rayPlayer(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number): number | null {
    const p = this.player;
    const h = lerp(PLAYER.heightStand, PLAYER.heightCrouch, p.crouchT);
    const th = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y + h - 0.2, p.z, 0.26);
    const tb = raySphere(ox, oy, oz, dx, dy, dz, p.x, p.y + h * 0.52, p.z, 0.42);
    let best: number | null = null;
    if (th !== null && th <= maxDist) best = th;
    if (tb !== null && tb <= maxDist && (best === null || tb < best)) best = tb;
    return best;
  }

  /** 敌人视线是否被地形 / 掩体遮挡 */
  private enemyLos(e: EnemyState, def: EnemyDef): boolean {
    const p = this.player;
    const ox = e.x;
    const oy = e.y + def.height * 0.85;
    const oz = e.z;
    const tx = p.x;
    const ty = p.y + lerp(0.72, 1.2, 1 - p.crouchT);
    const tz = p.z;
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.4) return false;
    const ux = dx / dist;
    const uy = dy / dist;
    const uz = dz / dist;
    const steps = Math.min(44, Math.ceil(dist / 2.2));
    for (let i = 1; i < steps; i++) {
      const t = (i / steps) * dist;
      if (terrainHeight(ox + ux * t, oz + uz * t) > oy + uy * t) return true;
    }
    for (const c of this.colliders) {
      if (c.dead) continue;
      // 快速包围球剔除
      const mx = (ox + tx) / 2 - c.x;
      const mz = (oz + tz) / 2 - c.z;
      const half = dist / 2 + Math.max(c.hx, c.hz) + 0.5;
      if (mx * mx + mz * mz > half * half) continue;
      const t = this.rayCollider(c, ox, oy, oz, ux, uy, uz);
      if (t !== null && t > 0.1 && t < dist - 0.35) return true;
    }
    return false;
  }

  /* ----------------------------- 主循环 ----------------------------- */

  step(dt: number, input: StepInput): void {
    if (this.over || this.perkPending || this.playerDown) return;
    this.time += dt;
    this.stepPlayer(dt, input);
    this.stepWeapons(dt, input);
    this.stepThrowables(dt);
    this.stepGrenades(dt);
    this.stepFire(dt);
    this.stepBooms(dt);
    this.stepEnemies(dt);
    this.stepOutposts(dt);
    this.updatePrompt();
  }

  private stepPlayer(dt: number, input: StepInput): void {
    const p = this.player;
    p.healCd = Math.max(0, p.healCd - dt);
    p.meleeCd = Math.max(0, p.meleeCd - dt);
    p.throwCd = Math.max(0, p.throwCd - dt);
    p.lastDamageT += dt;
    this.kick = Math.max(0, this.kick - dt * 7);
    this.switchT = Math.max(0, this.switchT - dt);

    p.binoc = input.binoc && this.switchT <= 0;
    if (p.binoc) this.stepTagging();

    // 蹲伏
    const wantCrouch = input.crouch && p.onGround ? 1 : 0;
    p.crouchT = clamp(p.crouchT + (wantCrouch ? 1 : -1) * dt * 8, 0, 1);

    // 移动方向
    const sy = Math.sin(p.yaw);
    const cy = Math.cos(p.yaw);
    const fx = -sy;
    const fz = -cy;
    const rx = cy;
    const rz = -sy;
    let wx = rx * input.moveX + fx * input.moveZ;
    let wz = rz * input.moveX + fz * input.moveZ;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) {
      wx /= wl;
      wz /= wl;
    }
    const movingInput = wl > 0.05;
    const crouched = p.crouchT > PLAYER.crouchThreshold;
    const sprinting = input.sprint && !input.ads && !p.binoc && !crouched && input.moveZ > 0.05 && movingInput;
    this.sprinting = sprinting;
    let speed: number = PLAYER.walkSpeed;
    if (crouched) speed = PLAYER.crouchSpeed * (this.hasPerk("ghost") ? 1.28 : 1);
    else if (sprinting) speed = PLAYER.sprintSpeed;
    if (input.ads && !p.binoc) speed *= PLAYER.adsSpeedMul;
    if (p.binoc) speed *= 0.5;
    const accel = p.onGround ? 42 : 13;
    const tvx = wx * speed;
    const tvz = wz * speed;
    p.vx += clamp(tvx - p.vx, -accel * dt, accel * dt);
    p.vz += clamp(tvz - p.vz, -accel * dt, accel * dt);
    if (!movingInput && p.onGround) {
      const dec = 34 * dt;
      const sp = Math.hypot(p.vx, p.vz);
      if (sp <= dec) {
        p.vx = 0;
        p.vz = 0;
      } else {
        p.vx -= (p.vx / sp) * dec;
        p.vz -= (p.vz / sp) * dec;
      }
    }

    if (input.jump && p.onGround && !crouched && p.vy <= 0.01) {
      p.vy = PLAYER.jumpSpeed;
      p.onGround = false;
    }
    p.vy = Math.max(-45, p.vy - GRAVITY * dt);

    // 水平位移 + 碰撞 + 水域阻挡
    let nx = p.x + p.vx * dt;
    let nz = p.z + p.vz * dt;
    const pushed = this.pushOutCircle(nx, nz, PLAYER.radius, p.y);
    nx = pushed[0];
    nz = pushed[1];
    const hOK = (x: number, z: number) => terrainHeight(x, z) >= WATER_LEVEL - 0.28 && Math.hypot(x, z) <= 178;
    if (!hOK(nx, nz)) {
      if (hOK(nx, p.z)) {
        nz = p.z;
      } else if (hOK(p.x, nz)) {
        nx = p.x;
      } else {
        nx = p.x;
        nz = p.z;
      }
      p.vx *= 0.4;
      p.vz *= 0.4;
    }
    const moved = Math.hypot(nx - p.x, nz - p.z);
    p.x = nx;
    p.z = nz;

    // 垂直位移
    const groundY = terrainHeight(p.x, p.z);
    p.y += p.vy * dt;
    if (p.y <= groundY) {
      p.y = groundY;
      if (p.vy < 0) p.vy = 0;
      p.onGround = true;
    } else {
      p.onGround = false;
    }

    // 步伐 / 脚步声
    const hSpeed = moved / dt;
    if (p.onGround && hSpeed > 0.4) {
      p.walkPhase += hSpeed * dt * 1.85;
      p.stepDist += hSpeed * dt;
      const stride = sprinting ? 2.3 : crouched ? 1.45 : 1.75;
      if (p.stepDist >= stride) {
        p.stepDist = 0;
        const volBase = crouched ? 0.07 : sprinting ? 0.32 : 0.19;
        this.footstepIdx = (this.footstepIdx + 1) % 3;
        this.sfx(("footstep_" + (this.footstepIdx + 1)) as SfxName, volBase, 0.92 + this.rng() * 0.16);
        if (sprinting) this.emitNoise(p.x, p.z, 7);
      }
    }
    // 低血量心跳
    if (p.hp <= 32 && p.hp > 0) {
      this.heartbeatT -= dt;
      if (this.heartbeatT <= 0) {
        this.heartbeatT = 1.15;
        this.sfx("heartbeat", 0.45);
      }
    } else {
      this.heartbeatT = 0;
    }

    if (input.interact) this.interact();
  }

  /** 把圆形实体从所有碰撞体中推出（两轮迭代） */
  private pushOutCircle(x: number, z: number, radius: number, feetY: number): [number, number] {
    let px = x;
    let pz = z;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        if (c.dead) continue;
        if (c.y1 <= feetY + 0.45 || c.y0 >= feetY + 1.5) continue;
        const push = c.kind === "post" ? circleVsCircle(px, pz, radius, c.x, c.z, c.hx) : circleVsObb(px, pz, radius, c.x, c.z, c.hx, c.hz, c.rot);
        if (push) {
          px += push[0];
          pz += push[1];
        }
      }
    }
    return [px, pz];
  }

  /** 两点之间是否无地形 / 掩体遮挡 */
  private losClear(ox: number, oy: number, oz: number, tx: number, ty: number, tz: number): boolean {
    const dx = tx - ox;
    const dy = ty - oy;
    const dz = tz - oz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.2) return true;
    const ux = dx / dist;
    const uy = dy / dist;
    const uz = dz / dist;
    const steps = Math.min(44, Math.ceil(dist / 2.2));
    for (let i = 1; i < steps; i++) {
      const t = (i / steps) * dist;
      if (terrainHeight(ox + ux * t, oz + uz * t) > oy + uy * t) return false;
    }
    for (const c of this.colliders) {
      if (c.dead) continue;
      const t = this.rayCollider(c, ox, oy, oz, ux, uy, uz);
      if (t !== null && t > 0.1 && t < dist - 0.35) return false;
    }
    return true;
  }

  /** 望远镜：标记准星中心锥内的敌人 */
  private stepTagging(): void {
    const p = this.player;
    const eye = this.eyePos();
    const [fx, fy, fz] = anglesToDir(p.yaw, p.pitch);
    const range = PLAYER.tagRange * (this.hasPerk("eagle") ? 1.4 : 1);
    const dur = PLAYER.tagDuration * (this.hasPerk("eagle") ? 1.6 : 1);
    for (const e of this.enemies) {
      if (e.dead) continue;
      const def = ENEMIES[e.type];
      const dx = e.x - eye.x;
      const dy = e.y + def.height * 0.7 - eye.y;
      const dz = e.z - eye.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > range || d < 1) continue;
      const dot = (dx * fx + dy * fy + dz * fz) / d;
      if (dot < 0.984) continue;
      if (this.losClear(eye.x, eye.y, eye.z, e.x, e.y + def.height * 0.7, e.z)) {
        e.tagT = Math.max(e.tagT, dur);
      }
    }
  }

  /* ----------------------------- 武器与战斗 ----------------------------- */

  private switchTo(id: WeaponId, silent = false): void {
    if (id === this.slot) return;
    const w = this.weapons[id];
    if (!w.owned) return;
    if (id === "molotov" && this.player.firebombs <= 0 && this.slot !== "molotov") return;
    this.slot = id;
    this.switchT = 0.32;
    if (id !== "molotov") this.prevGun = id;
    const cur = this.weapon;
    cur.reloading = false;
    cur.reloadT = 0;
    if (!silent) this.sfx("switch", 0.4);
  }

  private cycleWeapon(dir: number): void {
    const n = WEAPON_ORDER.length;
    let idx = WEAPON_ORDER.indexOf(this.slot);
    for (let i = 0; i < n; i++) {
      idx = (idx + dir + n) % n;
      const id = WEAPON_ORDER[idx];
      const w = this.weapons[id];
      if (!w.owned) continue;
      if (id === "molotov" && this.player.firebombs <= 0 && this.slot !== "molotov") continue;
      this.switchTo(id);
      return;
    }
  }

  private startReload(): void {
    const w = this.weapon;
    const def = this.weaponDef;
    if (def.kind !== "gun" || w.reloading) return;
    if (w.ammo >= def.mag || w.reserve <= 0) return;
    w.reloading = true;
    w.reloadT = def.reload * (this.hasPerk("scavenger") ? 0.8 : 1);
    this.sfx("reload", 0.55);
  }

  private stepWeapons(dt: number, input: StepInput): void {
    const p = this.player;
    const w = this.weapon;
    const def = this.weaponDef;

    for (const id of WEAPON_ORDER) {
      const st = this.weapons[id];
      if (st.cooldown > 0) st.cooldown = Math.max(0, st.cooldown - dt);
    }
    if (w.reloading) {
      w.reloadT -= dt;
      if (w.reloadT <= 0) {
        const need = Math.min(def.mag - w.ammo, w.reserve);
        w.ammo += need;
        w.reserve -= need;
        w.reloading = false;
        w.reloadT = 0;
      }
    }

    if (input.select !== null) {
      const id = WEAPON_ORDER[input.select];
      if (id) this.switchTo(id);
    } else if (input.switchWeapon) {
      this.cycleWeapon(1);
    }

    if (input.heal) this.tryHeal();
    if (input.melee) this.tryMelee();
    if (input.throwable) this.tryThrowMolotov();

    const cur = this.weapon;
    const cdef = this.weaponDef;
    const busy = p.binoc || this.switchT > 0;

    this.ads = input.ads && !p.binoc && cdef.kind === "gun" && !cur.reloading && this.switchT <= 0;
    this.adsT = clamp(this.adsT + (this.ads ? 1 : -1) * dt * 9, 0, 1);

    if (cdef.kind === "throwable") {
      if (input.fire && !busy && cur.cooldown <= 0 && p.firebombs > 0) {
        if (this.tryThrowMolotov()) cur.cooldown = cdef.interval;
      }
      this.prevHeld = input.fire;
      return;
    }

    if (input.reload) this.startReload();

    const wantFire = input.fire && !busy && p.healCd <= 0;
    if (wantFire && !cur.reloading) {
      if (cur.ammo <= 0) {
        if (!this.prevHeld) {
          if (cur.reserve > 0) this.startReload();
          else {
            cur.cooldown = 0.25;
            this.sfx("empty", 0.5);
          }
        }
      } else if (cur.cooldown <= 0 && (cdef.auto || !this.prevHeld)) {
        this.fireGun(cur, cdef);
      }
    }
    this.prevHeld = input.fire;
  }

  private fireGun(w: WeaponState, def: WeaponDef): void {
    const p = this.player;
    w.ammo--;
    w.cooldown = def.interval;
    this.stats.shots++;
    const eye = this.eyePos();
    const moving = Math.hypot(p.vx, p.vz) > 1.4;
    const crouched = p.crouchT > PLAYER.crouchThreshold;
    const steady = this.hasPerk("steady");
    let spread = lerp(def.spreadHip, def.spreadAds, this.ads ? 1 : 0);
    if (moving) spread += (def.spreadMove - def.spreadHip) * 0.45;
    if (crouched) spread *= 0.8;
    if (steady) spread *= 0.76;
    if (this.sprinting) spread *= 1.5;
    const suppress = def.id === "pistol" && this.hasPerk("suppressor");
    let anyCrit = false;
    let anyKill = false;
    let hitSomething = false;
    let primary: RayHit | null = null;
    for (let i = 0; i < def.pellets; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = Math.sqrt(this.rng()) * spread * DEG;
      const yaw = p.yaw + Math.cos(a) * r;
      const pitch = clamp(p.pitch + Math.sin(a) * r, -1.5, 1.5);
      const [dx, dy, dz] = anglesToDir(yaw, pitch);
      const hit = this.raycast(eye.x, eye.y, eye.z, dx, dy, dz, def.range, true);
      if (!primary) primary = hit;
      if (hit.type === "enemy" && hit.enemy) {
        hitSomething = true;
        const e = hit.enemy;
        const falloff =
          def.falloffEnd > def.falloffStart
            ? lerp(1, def.falloffMin, clamp((hit.t - def.falloffStart) / (def.falloffEnd - def.falloffStart), 0, 1))
            : 1;
        const crit = !!hit.crit;
        let dmg = def.dmg * falloff * (crit ? def.headMul * (this.hasPerk("marksman") ? 1.5 : 1) : 1);
        if (suppress) dmg *= 1.1;
        e.hp -= dmg;
        e.flash = 1;
        if (e.type !== "boss") e.stagger = Math.min(0.5, e.stagger + 0.1);
        if (crit) anyCrit = true;
        this.fx({ type: "impact", kind: "spark", x: hit.x, y: hit.y, z: hit.z });
        if (e.hp <= 0) {
          anyKill = true;
          this.killEnemy(e, crit, false);
        } else {
          this.alertEnemy(e);
        }
      } else if (hit.type === "collider" && hit.collider) {
        const c = hit.collider;
        if (c.shootable) this.damageCollider(c, def.dmg * (this.ads ? 1 : 0.8));
        this.fx({ type: "impact", kind: c.kind === "barrel" || c.kind === "alarm" ? "metal" : "wood", x: hit.x, y: hit.y, z: hit.z });
      } else if (hit.type === "terrain") {
        this.fx({ type: "impact", kind: "dust", x: hit.x, y: hit.y, z: hit.z });
      } else if (hit.type === "water") {
        this.fx({ type: "impact", kind: "water", x: hit.x, y: hit.y, z: hit.z });
      }
    }
    if (hitSomething) this.stats.hits++;
    const rec = def.recoil * (this.ads ? 0.78 : 1) * (steady ? 0.7 : 1);
    p.pitch = clamp(p.pitch + rec * DEG * 0.62, -1.45, 1.45);
    p.yaw += (this.rng() - 0.5) * rec * DEG * 0.5;
    this.kick += def.kick * (steady ? 0.75 : 1);

    if (suppress) this.sfx(def.sfx, 0.34, 1.4);
    else this.sfx(def.sfx, 0.72);
    const fwd = anglesToDir(p.yaw, p.pitch);
    const mx = eye.x + fwd[0] * 0.9 + Math.cos(p.yaw) * 0.16;
    const my = eye.y - 0.14;
    const mz = eye.z + fwd[2] * 0.9 - Math.sin(p.yaw) * 0.16;
    const end = primary;
    const hitKind: "enemy" | "world" | "water" | "none" = !end || end.type === "none" ? "none" : end.type === "enemy" ? "enemy" : end.type === "water" ? "water" : "world";
    this.fx({
      type: "shot",
      weapon: def.id,
      ox: mx,
      oy: my,
      oz: mz,
      dx: fwd[0],
      dy: fwd[1],
      dz: fwd[2],
      dist: end ? end.t : def.range,
      hit: hitKind,
      hx: end ? end.x : mx + fwd[0] * def.range,
      hy: end ? end.y : my + fwd[1] * def.range,
      hz: end ? end.z : mz + fwd[2] * def.range,
      crit: anyCrit,
    });
    if (hitSomething) {
      this.fx({ type: "hitmarker", crit: anyCrit, kill: anyKill });
      if (anyKill) this.sfx("kill", 0.42);
      else if (anyCrit) this.sfx("headshot", 0.5);
      else this.sfx("hit", 0.45);
    }
    this.emitNoise(p.x, p.z, suppress ? 10 : def.noise);
  }

  private tryHeal(): void {
    const p = this.player;
    if (p.healCd > 0 || p.medkits <= 0 || p.hp >= p.maxHp) return;
    const amount = PLAYER.medkitHeal * (this.hasPerk("medic") ? 1.3 : 1);
    p.hp = Math.min(p.maxHp, p.hp + amount);
    p.medkits--;
    p.healCd = PLAYER.healCd;
    this.sfx("heal", 0.6);
    this.fx({ type: "heal", x: p.x, y: p.y + 1.1, z: p.z });
  }

  private tryMelee(): void {
    const p = this.player;
    if (p.meleeCd > 0 || p.binoc) return;
    p.meleeCd = 0.62;
    const sy = Math.sin(p.yaw);
    const cy = Math.cos(p.yaw);
    const fx = -sy;
    const fz = -cy;
    let best: EnemyState | null = null;
    let bestD: number = PLAYER.meleeRange;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d > bestD || Math.abs(e.y - p.y) > 2.2) continue;
      if ((dx * fx + dz * fz) / (d || 1) < 0.45) continue;
      best = e;
      bestD = d;
    }
    if (!best) return;
    this.sfx("melee_hit", 0.72);
    const def = ENEMIES[best.type];
    best.hp -= PLAYER.meleeDmg;
    best.flash = 1;
    if (best.type !== "boss") best.stagger = Math.max(best.stagger, 0.7);
    this.fx({ type: "impact", kind: "dust", x: best.x, y: best.y + def.bodyY, z: best.z });
    if (best.hp <= 0) this.killEnemy(best, false, false);
    else this.alertEnemy(best);
    this.emitNoise(p.x, p.z, 8);
  }

  private tryThrowMolotov(): boolean {
    const p = this.player;
    if (p.throwCd > 0 || p.firebombs <= 0 || p.binoc) return false;
    p.throwCd = 0.85;
    p.firebombs--;
    this.syncWeaponAmmo();
    const eye = this.eyePos();
    const [fx, fy, fz] = anglesToDir(p.yaw, p.pitch + 0.14);
    const speed = 14.5;
    const t: Throwable = {
      id: this.nextId++,
      x: eye.x + fx * 0.5 + Math.cos(p.yaw) * 0.22,
      y: eye.y + fy * 0.5 - 0.1,
      z: eye.z + fz * 0.5 - Math.sin(p.yaw) * 0.22,
      vx: fx * speed + p.vx * 0.6,
      vy: fy * speed + 3.4,
      vz: fz * speed + p.vz * 0.6,
      fuse: 3.5,
    };
    this.throwables.push(t);
    this.sfx("molotov_throw", 0.6);
    this.fx({ type: "molotov", x: t.x, y: t.y, z: t.z, vx: t.vx, vy: t.vy, vz: t.vz });
    if (this.slot === "molotov") {
      if (this.weapons[this.prevGun].owned) this.switchTo(this.prevGun, true);
    }
    return true;
  }

  private stepThrowables(dt: number): void {
    if (this.throwables.length === 0) return;
    for (let i = this.throwables.length - 1; i >= 0; i--) {
      const t = this.throwables[i];
      t.fuse -= dt;
      t.vy -= 18 * dt;
      t.x += t.vx * dt;
      t.y += t.vy * dt;
      t.z += t.vz * dt;
      const ground = terrainHeight(t.x, t.z);
      let hit = false;
      for (const c of this.colliders) {
        if (c.dead) continue;
        if (t.y > c.y1 || t.y < c.y0) continue;
        if (c.kind === "post") {
          if (Math.hypot(t.x - c.x, t.z - c.z) < c.hx + 0.15) {
            hit = true;
            break;
          }
        } else if (Math.abs(t.x - c.x) < c.hx + 0.15 && Math.abs(t.z - c.z) < c.hz + 0.15) {
          hit = true;
          break;
        }
      }
      for (const e of this.enemies) {
        if (e.dead) continue;
        const def = ENEMIES[e.type];
        if (Math.hypot(t.x - e.x, t.z - e.z) < def.radius + 0.35 && t.y < e.y + def.height && t.y > e.y) {
          hit = true;
          break;
        }
      }
      if (hit || t.y <= ground || t.fuse <= 0) {
        this.throwables.splice(i, 1);
        if (t.y <= ground && ground < WATER_LEVEL - 0.05) {
          this.fx({ type: "impact", kind: "water", x: t.x, y: WATER_LEVEL, z: t.z });
          this.sfx("splash", 0.55);
        } else {
          this.explodeMolotov(t.x, t.z);
        }
      }
    }
  }

  private explodeMolotov(x: number, z: number): void {
    const pyro = this.hasPerk("pyromaniac");
    const y = terrainHeight(x, z);
    const radius = FIRE.molotovRadius * (pyro ? 1.4 : 1);
    this.fire.igniteCircle(x, z, radius);
    this.fx({ type: "explosion", x, y: y + 0.5, z, radius: 3.6, fire: true });
    this.fx({ type: "fireIgnite", x, z, radius });
    this.sfx("molotov_break", 0.75);
    this.sfx("fire_ignite", 0.55);
    this.emitNoise(x, z, 16);
    const dmg = FIRE.molotovDmg * (pyro ? 1.5 : 1);
    for (const e of this.enemies) {
      if (e.dead) continue;
      const def = ENEMIES[e.type];
      const d = Math.hypot(e.x - x, e.z - z);
      if (d > 4.6 + def.radius) continue;
      const fall = 1 - clamp(d / 5.2, 0, 0.75);
      e.hp -= dmg * fall;
      e.flash = 1;
      if (e.hp <= 0) this.killEnemy(e, false, false);
      else this.alertEnemy(e);
    }
  }

  private stepGrenades(dt: number): void {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.t -= dt;
      if (g.t > 0) continue;
      this.grenades.splice(i, 1);
      this.fx({ type: "grenadeBoom", id: g.id, x: g.x, z: g.z });
      this.explode(g.x, terrainHeight(g.x, g.z) + 0.4, g.z, 5.2, 34 * this.diff.dmgMul, 0, true, false);
    }
  }

  private explode(x: number, y: number, z: number, radius: number, dmg: number, fireRadius: number, hurtPlayerFlag: boolean, hurtEnemiesFlag: boolean): void {
    if (fireRadius > 0) {
      const pyro = this.hasPerk("pyromaniac");
      this.fire.igniteCircle(x, z, fireRadius * (pyro ? 1.35 : 1));
      this.fx({ type: "fireIgnite", x, z, radius: fireRadius });
    }
    this.fx({ type: "explosion", x, y, z, radius, fire: fireRadius > 0 });
    this.sfx("explosion", 0.85);
    this.emitNoise(x, z, 70);
    if (hurtEnemiesFlag) {
      for (const e of this.enemies) {
        if (e.dead) continue;
        const def = ENEMIES[e.type];
        const d = Math.hypot(e.x - x, e.z - z);
        if (d > radius + def.radius) continue;
        const fall = 1 - clamp((d - def.radius) / radius, 0, 0.8);
        let amt = dmg * fall;
        if (fireRadius > 0 && this.hasPerk("pyromaniac")) amt *= 1.3;
        e.hp -= amt;
        e.flash = 1;
        if (e.hp <= 0) this.killEnemy(e, false, false);
        else this.alertEnemy(e);
      }
    }
    if (hurtPlayerFlag) {
      const p = this.player;
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < radius) {
        const fall = 1 - clamp(d / radius, 0, 0.85);
        this.hurtPlayer(dmg * fall * 0.8, x, z);
      }
    }
    for (const c of this.colliders) {
      if (c.dead || c.kind !== "barrel") continue;
      const d = Math.hypot(c.x - x, c.z - z);
      if (d <= radius && !this.pendingBooms.some((b) => b.collider === c)) {
        this.pendingBooms.push({ collider: c, t: 0.08 + this.rng() * 0.18 });
      }
    }
  }

  private stepBooms(dt: number): void {
    if (this.pendingBooms.length === 0) return;
    for (let i = this.pendingBooms.length - 1; i >= 0; i--) {
      const b = this.pendingBooms[i];
      b.t -= dt;
      if (b.t > 0) continue;
      this.pendingBooms.splice(i, 1);
      if (!b.collider.dead) this.blowUpBarrel(b.collider);
    }
  }

  private blowUpBarrel(c: Collider): void {
    if (c.dead) return;
    c.dead = true;
    c.hp = 0;
    const y = terrainHeight(c.x, c.z) + 0.5;
    const r = FIRE.explosionRadius * (this.hasPerk("pyromaniac") ? 1.15 : 1);
    this.explode(c.x, y, c.z, r, FIRE.explosionDmg, FIRE.explosionFireRadius, true, true);
  }

  private damageCollider(c: Collider, dmg: number): void {
    if (c.dead || !c.shootable) return;
    c.hp -= dmg;
    c.hitT = 0.25;
    if (c.kind === "barrel") {
      this.sfx("barrel_ping", 0.5);
      if (c.hp <= 0) this.blowUpBarrel(c);
    } else if (c.kind === "alarm") {
      if (c.hp <= 0) {
        c.dead = true;
        this.fx({ type: "alarmBreak", x: c.x, y: c.y0 + 1.1, z: c.z });
        this.sfx("alarm_break", 0.7);
        if (c.outpost) this.refreshAlarmDisabled(this.outposts[c.outpost]);
      } else {
        this.sfx("barrel_ping", 0.32, 1.25);
      }
    }
  }

  private refreshAlarmDisabled(op: OutpostState): void {
    const list = this.alarmByOutpost[op.id];
    if (list.length === 0) return;
    const allDead = list.every((c) => c.dead);
    if (allDead && !op.alarmDisabled) {
      op.alarmDisabled = true;
      for (const e of this.enemies) {
        if (!e.dead && e.outpost === op.id && e.state === "alarm") {
          e.alarmRunner = false;
          e.state = "combat";
          e.stateT = 0;
        }
      }
    }
  }

  private stepFire(dt: number): void {
    this.fire.step(dt);
    if (this.fire.burningCount() === 0) return;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dps = this.fire.damageAt(e.x, e.z);
      if (dps <= 0) continue;
      e.hp -= dps * dt;
      e.flash = Math.max(e.flash, 0.5);
      if (e.hp <= 0) this.killEnemy(e, false, false);
      else if (e.state === "patrol" || e.state === "investigate" || e.state === "search") this.alertEnemy(e);
    }
    const p = this.player;
    const pdps = this.fire.damageAt(p.x, p.z);
    if (pdps > 0) this.hurtPlayer(pdps * 0.55 * dt, p.x, p.z, true);
  }

  hurtPlayer(amount: number, fromX: number, fromZ: number, silent = false): void {
    if (this.over || this.playerDown) return;
    const p = this.player;
    let amt = amount;
    if (this.hasPerk("armor")) amt *= 0.8;
    if (amt <= 0) return;
    p.hp -= amt;
    p.lastDamageT = 0;
    this.stats.damageTaken += amt;
    if (!silent) {
      this.sfx("hurt", 0.68);
      this.fx({ type: "hurt", amount: amt, fromX, fromZ });
    }
    if (p.hp <= 0) {
      p.hp = 0;
      this.playerDown = true;
      p.vx = 0;
      p.vz = 0;
      this.sfx("hurt", 0.8, 0.85);
    }
  }

  /* ----------------------------- 敌人 AI ----------------------------- */

  private stepEnemies(dt: number): void {
    const p = this.player;
    let anyCombat = false;
    for (const e of this.enemies) {
      if (e.dead) {
        if (e.deadT < 30) e.deadT += dt;
        continue;
      }
      if (e.tagT > 0) e.tagT = Math.max(0, e.tagT - dt);
      e.flash = Math.max(0, e.flash - dt * 4);
      e.shotFlash = Math.max(0, e.shotFlash - dt * 9);
      e.stagger = Math.max(0, e.stagger - dt);
      const op = this.outposts[e.outpost];
      const def = ENEMIES[e.type];
      const dp = Math.hypot(p.x - e.x, p.z - e.z);
      if (!e.active) {
        if (dp < 88 || op.alarmTriggered) e.active = true;
        else continue;
      }
      if (op.liberated) continue;
      if (e.stagger > 0) {
        e.stateT += dt;
        continue;
      }
      e.stateT += dt;
      e.fireCd = Math.max(0, e.fireCd - dt);

      const losBlocked = this.enemyLos(e, def);
      const inGrass = tallGrassAt(p.x, p.z);
      const perc = {
        enemyX: e.x,
        enemyZ: e.z,
        enemyYaw: e.yaw,
        playerX: p.x,
        playerZ: p.z,
        dist: dp,
        crouchT: p.crouchT,
        playerInGrass: inGrass,
        playerSprinting: this.sprinting,
        sight: def.sight,
        fovDeg: def.fov,
        losBlocked,
        sightMul: this.diff.sightMul,
        alerted: op.alarmTriggered,
      };
      const sees = !this.playerDown && canSeePlayer(perc);
      if (sees) {
        e.awareness = Math.min(1.25, e.awareness + awarenessRate(dp, effectiveSightRange(perc), p.crouchT, this.diff.awarenessMul) * dt);
      } else {
        e.awareness = Math.max(0, e.awareness - dt * 0.35);
      }

      if (e.awareness >= 1) {
        if (e.state !== "combat" && e.state !== "alarm") this.enterCombat(e, op);
      } else if (sees && e.awareness > 0.45 && (e.state === "patrol" || e.state === "search")) {
        e.state = "investigate";
        e.investigateX = p.x;
        e.investigateZ = p.z;
        e.lookT = 0;
        e.stateT = 0;
      }

      switch (e.state) {
        case "patrol":
          this.aiPatrol(e, def, dt);
          break;
        case "investigate":
          this.aiInvestigate(e, def, dt);
          break;
        case "search":
          this.aiSearch(e, def, dt);
          break;
        case "alarm":
          this.aiAlarm(e, def, op, dt);
          break;
        case "combat":
          anyCombat = true;
          this.aiCombat(e, def, dt, sees, dp);
          break;
        default:
          break;
      }
    }
    this.combatHeat = anyCombat;
  }

  private alertEnemy(e: EnemyState): void {
    if (e.dead) return;
    const op = this.outposts[e.outpost];
    e.awareness = Math.max(e.awareness, 1);
    if (e.state === "combat" || e.state === "alarm") {
      e.lastKnownX = this.player.x;
      e.lastKnownZ = this.player.z;
      e.lostT = 0;
      return;
    }
    this.enterCombat(e, op);
  }

  private enterCombat(e: EnemyState, op: OutpostState): void {
    const p = this.player;
    e.awareness = Math.max(e.awareness, 1);
    e.state = "combat";
    e.stateT = 0;
    e.lostT = 0;
    e.lastKnownX = p.x;
    e.lastKnownZ = p.z;
    e.burstLeft = 0;
    e.aimT = 0;
    e.fireCd = Math.max(e.fireCd, 0.35);
    op.alerted = true;
    op.discovered = true;
    for (const o of this.enemies) {
      if (o === e || o.dead || o.outpost !== e.outpost) continue;
      const d = Math.hypot(o.x - e.x, o.z - e.z);
      if (d > 16) continue;
      o.awareness = Math.max(o.awareness, 0.8);
      if (o.state === "patrol" || o.state === "search") {
        o.state = "investigate";
        o.investigateX = p.x;
        o.investigateZ = p.z;
        o.lookT = 0;
        o.stateT = 0;
      }
    }
    if (!op.alarmTriggered && !op.alarmDisabled && e.type !== "boss" && e.type !== "sniper") {
      const boxes = this.alarmByOutpost[op.id].filter((c) => !c.dead);
      const runnerExists = this.enemies.some((o) => o !== e && !o.dead && o.outpost === op.id && o.alarmRunner && o.state === "alarm");
      if (boxes.length > 0 && !runnerExists) {
        let best: EnemyState | null = null;
        let bestD = 36;
        for (const o of this.enemies) {
          if (o.dead || o.outpost !== op.id || o.type === "boss" || o.type === "sniper" || o.stagger > 0) continue;
          let dAlarm = Infinity;
          for (const b of boxes) dAlarm = Math.min(dAlarm, Math.hypot(o.x - b.x, o.z - b.z));
          if (dAlarm < bestD) {
            bestD = dAlarm;
            best = o;
          }
        }
        if (best) {
          best.alarmRunner = true;
          best.state = "alarm";
          best.stateT = 0;
          best.burstLeft = 0;
          best.aimT = 0;
        }
      }
    }
  }

  private aiPatrol(e: EnemyState, def: EnemyDef, dt: number): void {
    if (e.patrol.length <= 1) {
      e.yaw = turnToward(e.yaw, e.baseYaw + Math.sin(e.stateT * 0.55 + e.id * 1.7) * 0.85, 1.3 * dt);
      return;
    }
    if (e.pauseT > 0) {
      e.pauseT -= dt;
      e.yaw = turnToward(e.yaw, e.baseYaw + Math.sin(e.stateT * 0.8 + e.id) * 0.7, 1.8 * dt);
      return;
    }
    const wp = e.patrol[e.wpIndex % e.patrol.length];
    const d = Math.hypot(wp[0] - e.x, wp[1] - e.z);
    if (d < 0.75) {
      e.wpIndex = (e.wpIndex + 1) % e.patrol.length;
      e.pauseT = 1.2 + this.rng() * 1.6;
      e.stateT = 0;
      return;
    }
    this.moveEnemy(e, wp[0], wp[1], def.patrolSpeed, dt, def);
    this.faceEnemy(e, yawTo(wp[0] - e.x, wp[1] - e.z), dt, 4.5);
  }

  private nearestPatrolIndex(e: EnemyState): number {
    let bestI = 0;
    let bestD = Infinity;
    for (let i = 0; i < e.patrol.length; i++) {
      const dd = Math.hypot(e.patrol[i][0] - e.x, e.patrol[i][1] - e.z);
      if (dd < bestD) {
        bestD = dd;
        bestI = i;
      }
    }
    return bestI;
  }

  private aiInvestigate(e: EnemyState, def: EnemyDef, dt: number): void {
    if (e.lookT > 0) {
      e.lookT -= dt;
      e.yaw = turnToward(e.yaw, e.baseYaw + Math.sin(e.stateT * 2.1) * 1.1, 2.2 * dt);
      if (e.lookT <= 0) {
        e.state = "patrol";
        e.stateT = 0;
        e.pauseT = 0.8 + this.rng() * 1.2;
        if (e.patrol.length > 1) e.wpIndex = this.nearestPatrolIndex(e);
      }
      return;
    }
    const d = Math.hypot(e.investigateX - e.x, e.investigateZ - e.z);
    if (d > 1.7) {
      if (def.runSpeed > 0) {
        this.moveEnemy(e, e.investigateX, e.investigateZ, def.runSpeed * 0.72, dt, def);
        this.faceEnemy(e, yawTo(e.investigateX - e.x, e.investigateZ - e.z), dt, 5.5);
      } else {
        e.lookT = 2.4;
        e.stateT = 0;
      }
    } else {
      e.lookT = 2.4;
      e.stateT = 0;
    }
  }

  private aiSearch(e: EnemyState, def: EnemyDef, dt: number): void {
    const d = Math.hypot(e.lastKnownX - e.x, e.lastKnownZ - e.z);
    if (d > 1.9 && def.runSpeed > 0) {
      e.searchT = Math.max(0, e.searchT - dt * 0.4);
      this.moveEnemy(e, e.lastKnownX, e.lastKnownZ, def.runSpeed * 0.8, dt, def);
      this.faceEnemy(e, yawTo(e.lastKnownX - e.x, e.lastKnownZ - e.z), dt, 5.5);
    } else {
      e.searchT += dt;
      e.yaw = turnToward(e.yaw, e.baseYaw + Math.sin(e.stateT * 1.6) * 1.5, 2.4 * dt);
    }
    if (e.searchT > 5.5) {
      e.state = "patrol";
      e.searchT = 0;
      e.stateT = 0;
      e.awareness = 0.2;
      e.pauseT = 1.4;
      if (e.patrol.length > 1) e.wpIndex = this.nearestPatrolIndex(e);
    }
  }

  private aiAlarm(e: EnemyState, def: EnemyDef, op: OutpostState, dt: number): void {
    const boxes = this.alarmByOutpost[op.id].filter((c) => !c.dead);
    if (boxes.length === 0 || op.alarmTriggered) {
      e.alarmRunner = false;
      e.state = "combat";
      e.stateT = 0;
      return;
    }
    let target = boxes[0];
    let td = Infinity;
    for (const b of boxes) {
      const d = Math.hypot(b.x - e.x, b.z - e.z);
      if (d < td) {
        td = d;
        target = b;
      }
    }
    if (td < 2.0) {
      e.alarmRunner = false;
      this.triggerAlarm(op);
      e.state = "combat";
      e.stateT = 0;
      e.lostT = 0;
      e.lastKnownX = this.player.x;
      e.lastKnownZ = this.player.z;
      return;
    }
    this.moveEnemy(e, target.x, target.z, 5.3, dt, def);
    this.faceEnemy(e, yawTo(target.x - e.x, target.z - e.z), dt, 7);
  }

  private aiCombat(e: EnemyState, def: EnemyDef, dt: number, sees: boolean, dp: number): void {
    const p = this.player;
    if (this.playerDown) {
      e.burstLeft = 0;
      e.aimT = 0;
      return;
    }
    if (sees) {
      e.lastKnownX = p.x;
      e.lastKnownZ = p.z;
      e.lostT = 0;
    } else {
      e.lostT += dt;
      if (e.lostT > 6) {
        e.state = "search";
        e.searchT = 0;
        e.stateT = 0;
        e.lookT = 0;
        e.burstLeft = 0;
        e.aimT = 0;
        return;
      }
    }
    if (e.type === "sniper") {
      this.faceEnemy(e, yawTo(p.x - e.x, p.z - e.z), dt, 3.2);
      if (sees && dp < def.range) {
        e.aimT += dt;
        if (e.aimT >= def.aimTime && e.fireCd <= 0) {
          this.fireEnemyShot(e, def);
          e.aimT = 0;
          e.fireCd = def.fireGap;
          e.shotFlash = 1;
          e.shotSeq += 1;
        }
      } else {
        e.aimT = Math.max(0, e.aimT - dt * 0.6);
      }
      return;
    }
    if (e.type === "boss") {
      this.aiBoss(e, def, dt, sees, dp);
      return;
    }
    if (sees) {
      this.faceEnemy(e, yawTo(p.x - e.x, p.z - e.z), dt, 7);
      const idealMin = e.type === "heavy" ? 3.5 : 7;
      const idealMax = e.type === "heavy" ? 9 : 22;
      const dirX = (p.x - e.x) / (dp || 1);
      const dirZ = (p.z - e.z) / (dp || 1);
      e.strafeT -= dt;
      if (e.strafeT <= 0) {
        e.strafeT = 1.4 + this.rng() * 1.8;
        e.strafeDir = this.rng() < 0.5 ? -1 : 1;
      }
      let mvx = -dirZ * e.strafeDir * (dp < idealMax ? 0.7 : 0.25);
      let mvz = dirX * e.strafeDir * (dp < idealMax ? 0.7 : 0.25);
      let sp = def.runSpeed * 0.62;
      if (dp > idealMax) {
        mvx += dirX;
        mvz += dirZ;
        sp = def.runSpeed;
      } else if (dp < idealMin) {
        mvx -= dirX * 0.9;
        mvz -= dirZ * 0.9;
        sp = def.runSpeed * 0.72;
      }
      this.moveEnemyDir(e, mvx, mvz, sp, dt, def);
      if (e.burstLeft > 0) {
        e.burstT -= dt;
        if (e.burstT <= 0) {
          this.fireEnemyShot(e, def);
          e.burstLeft--;
          e.burstT = def.burstGap;
          e.shotFlash = 1;
          e.shotSeq += 1;
          if (e.burstLeft === 0) e.fireCd = def.fireGap * (0.8 + this.rng() * 0.4);
        }
      } else if (e.fireCd <= 0 && dp < def.range) {
        e.aimT += dt;
        if (e.aimT >= def.aimTime) {
          e.aimT = 0;
          e.burstLeft = def.burst;
          e.burstT = 0;
        }
      } else {
        e.aimT = 0;
      }
    } else {
      const d = Math.hypot(e.lastKnownX - e.x, e.lastKnownZ - e.z);
      if (d > 3) {
        this.moveEnemy(e, e.lastKnownX, e.lastKnownZ, def.runSpeed * 0.78, dt, def);
        this.faceEnemy(e, yawTo(e.lastKnownX - e.x, e.lastKnownZ - e.z), dt, 5.5);
      } else {
        e.yaw = turnToward(e.yaw, e.baseYaw + Math.sin(e.stateT * 2) * 1.2, 2.6 * dt);
      }
      e.burstLeft = 0;
      e.aimT = 0;
    }
  }

  private aiBoss(e: EnemyState, def: EnemyDef, dt: number, sees: boolean, dp: number): void {
    const p = this.player;
    if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
      e.phase2 = true;
      e.fireCd = 0.7;
      this.fx({ type: "bossPhase", phase2: true });
      this.sfx("alarm", 0.5, 0.72);
    }
    if (!e.summonA && e.hp <= e.maxHp * 0.78) {
      e.summonA = true;
      this.bossSummon(3);
    }
    if (!e.summonB && e.hp <= e.maxHp * 0.4) {
      e.summonB = true;
      this.bossSummon(3);
    }
    if (sees || e.lostT < 3) this.faceEnemy(e, yawTo(p.x - e.x, p.z - e.z), dt, 3.4);
    const dirX = (p.x - e.x) / (dp || 1);
    const dirZ = (p.z - e.z) / (dp || 1);
    e.strafeT -= dt;
    if (e.strafeT <= 0) {
      e.strafeT = 2.2 + this.rng() * 1.6;
      e.strafeDir = this.rng() < 0.5 ? -1 : 1;
    }
    let mvx = -dirZ * e.strafeDir * 0.55;
    let mvz = dirX * e.strafeDir * 0.55;
    if (dp > 16) {
      mvx += dirX;
      mvz += dirZ;
    } else if (dp < 8) {
      mvx -= dirX;
      mvz -= dirZ;
    }
    this.moveEnemyDir(e, mvx, mvz, def.runSpeed * (e.phase2 ? 1.12 : 1), dt, def);
    if (sees && dp < def.range) {
      if (e.burstLeft > 0) {
        e.burstT -= dt;
        if (e.burstT <= 0) {
          this.fireEnemyShot(e, def);
          e.burstLeft--;
          e.burstT = def.burstGap;
          e.shotFlash = 1;
          e.shotSeq += 1;
          if (e.burstLeft === 0) e.fireCd = def.fireGap * (e.phase2 ? 0.72 : 1) * (0.85 + this.rng() * 0.3);
        }
      } else {
        e.aimT += dt;
        if (e.fireCd <= 0 && e.aimT >= def.aimTime) {
          e.aimT = 0;
          e.attackCount++;
          if (e.phase2 && e.attackCount % 3 === 0) {
            this.bossGrenades();
            e.fireCd = 0.9;
          } else {
            e.burstLeft = def.burst;
            e.burstT = 0;
          }
        }
      }
    } else {
      e.aimT = 0;
      e.burstLeft = 0;
    }
  }

  private bossSummon(count: number): void {
    const def = OUTPOSTS.keep;
    for (let i = 0; i < count; i++) {
      const ox = def.reinforce.x + (this.rng() - 0.5) * 5;
      const oz = def.reinforce.z + (this.rng() - 0.5) * 5;
      const yaw = yawTo(this.player.x - ox, this.player.z - oz);
      this.spawnEnemy("militia", "keep", ox, oz, yaw, "combat");
    }
    this.fx({ type: "waveSpawn", outpost: "keep", count, x: def.reinforce.x, y: terrainHeight(def.reinforce.x, def.reinforce.z), z: def.reinforce.z });
    this.sfx("alarm", 0.42, 1.1);
  }

  private bossGrenades(): void {
    const p = this.player;
    for (let i = 0; i < 3; i++) {
      const x = p.x + p.vx * 0.55 + (this.rng() - 0.5) * 8;
      const z = p.z + p.vz * 0.55 + (this.rng() - 0.5) * 8;
      const id = this.nextId++;
      this.grenades.push({ id, x, z, t: 1.35, total: 1.35 });
      this.fx({ type: "grenadeWarn", id, x, z });
    }
    this.sfx("molotov_throw", 0.4, 0.8);
  }

  private fireEnemyShot(e: EnemyState, def: EnemyDef): void {
    const p = this.player;
    const ox = e.x;
    const oy = e.y + def.height * 0.82;
    const oz = e.z;
    const ty = p.y + lerp(0.85, 1.15, 1 - p.crouchT);
    const yaw = yawTo(p.x - ox, p.z - oz);
    const pitchBase = Math.atan2(ty - oy, Math.hypot(p.x - ox, p.z - oz));
    let hitPlayerFlag = false;
    let hx = p.x;
    let hy = ty;
    let hz = p.z;
    for (let i = 0; i < def.pellets; i++) {
      const acc = def.accuracy * DEG * (this.sprinting ? 1.25 : 1) * (p.crouchT > 0.5 ? 0.9 : 1);
      const sy2 = yaw + (this.rng() - 0.5) * 2 * acc;
      const sp = pitchBase + (this.rng() - 0.5) * 2 * acc;
      const [dx, dy, dz] = anglesToDir(sy2, sp);
      const maxDist = def.range * 1.8;
      let worldT = maxDist;
      for (const c of this.colliders) {
        if (c.dead) continue;
        const t = this.rayCollider(c, ox, oy, oz, dx, dy, dz);
        if (t !== null && t > 0.05 && t < worldT) worldT = t;
      }
      const tPlayer = this.rayPlayer(ox, oy, oz, dx, dy, dz, maxDist);
      const probe = Math.min(maxDist, tPlayer ?? maxDist, worldT, 70);
      const steps = Math.max(1, Math.ceil(probe / 2.5));
      let terrainT = worldT;
      for (let k = 1; k <= steps; k++) {
        const t = (k / steps) * probe;
        if (terrainHeight(ox + dx * t, oz + dz * t) > oy + dy * t) {
          terrainT = t;
          break;
        }
      }
      const worldHit = Math.min(worldT, terrainT);
      if (tPlayer !== null && tPlayer <= worldHit) {
        hitPlayerFlag = true;
        hx = ox + dx * tPlayer;
        hy = oy + dy * tPlayer;
        hz = oz + dz * tPlayer;
        this.hurtPlayer(def.dmg * this.diff.dmgMul, e.x, e.z);
      } else if (i === 0) {
        const tEnd = Math.min(worldHit, def.range * 1.4);
        hx = ox + dx * tEnd;
        hy = oy + dy * tEnd;
        hz = oz + dz * tEnd;
      }
    }
    this.fx({ type: "enemyShot", ex: ox, ey: oy, ez: oz, tx: hx, ty: hy, tz: hz, hit: hitPlayerFlag, sniper: e.type === "sniper" });
    if (e.type === "sniper") this.sfx("enemy_sniper", 0.72);
    else this.sfx("enemy_shot", e.type === "boss" ? 0.55 : 0.48, e.type === "boss" ? 0.85 : 1);
  }

  private faceEnemy(e: EnemyState, targetYaw: number, dt: number, rate: number): void {
    e.yaw = turnToward(e.yaw, targetYaw, rate * dt);
  }

  private moveEnemy(e: EnemyState, tx: number, tz: number, speed: number, dt: number, def: EnemyDef): void {
    const dx = tx - e.x;
    const dz = tz - e.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05 || speed <= 0) return;
    this.moveEnemyDir(e, dx / d, dz / d, speed, dt, def);
  }

  private moveEnemyDir(e: EnemyState, ux: number, uz: number, speed: number, dt: number, def: EnemyDef): void {
    let len = Math.hypot(ux, uz);
    if (len < 0.01 || speed <= 0) return;
    ux /= len;
    uz /= len;
    if (e.sidestepT > 0) {
      e.sidestepT -= dt;
      ux = e.sidestepX;
      uz = e.sidestepZ;
    }
    len = Math.hypot(ux, uz) || 1;
    ux /= len;
    uz /= len;
    let nx = e.x + ux * speed * dt;
    let nz = e.z + uz * speed * dt;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.colliders) {
        if (c.dead) continue;
        if (c.y1 <= e.y + 0.45 || c.y0 >= e.y + 1.6) continue;
        const push = c.kind === "post" ? circleVsCircle(nx, nz, def.radius, c.x, c.z, c.hx) : circleVsObb(nx, nz, def.radius, c.x, c.z, c.hx, c.hz, c.rot);
        if (push) {
          nx += push[0];
          nz += push[1];
        }
      }
    }
    if (terrainHeight(nx, nz) < -0.12) {
      nx = e.x;
      nz = e.z;
    }
    for (const o of this.enemies) {
      if (o === e || o.dead || o.outpost !== e.outpost) continue;
      const push = circleVsCircle(nx, nz, def.radius * 0.9, o.x, o.z, ENEMIES[o.type].radius * 0.9);
      if (push) {
        nx += push[0] * 0.5;
        nz += push[1] * 0.5;
      }
    }
    const moved = Math.hypot(nx - e.x, nz - e.z);
    if (moved < speed * dt * 0.35) {
      e.stuckT += dt;
      if (e.stuckT > 1.1) {
        e.stuckT = 0;
        e.sidestepT = 0.85;
        const sign = this.rng() < 0.5 ? -1 : 1;
        e.sidestepX = -uz * sign;
        e.sidestepZ = ux * sign;
      }
    } else {
      e.stuckT = Math.max(0, e.stuckT - dt * 2);
    }
    e.x = nx;
    e.z = nz;
    if (!e.fixedY) e.y = terrainHeight(nx, nz);
  }

  private emitNoise(x: number, z: number, radius: number): void {
    if (radius <= 0) return;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const op = this.outposts[e.outpost];
      if (op.liberated) continue;
      const d = dist2D(e.x, e.z, x, z);
      if (d > radius) continue;
      if (e.state === "combat") {
        if (!e.alarmRunner) {
          e.lastKnownX = x;
          e.lastKnownZ = z;
        }
        continue;
      }
      if (e.state === "alarm") continue;
      e.awareness = Math.max(e.awareness, 0.3);
      if (e.state !== "investigate" || d < 12) {
        e.investigateX = x + (this.rng() - 0.5) * 3;
        e.investigateZ = z + (this.rng() - 0.5) * 3;
        e.state = "investigate";
        e.lookT = 0;
        e.stateT = 0;
      }
    }
  }

  private killEnemy(e: EnemyState, headshot: boolean, stealth: boolean): void {
    if (e.dead) return;
    const def = ENEMIES[e.type];
    e.dead = true;
    e.state = "dead";
    e.deadT = 0;
    e.headshot = headshot;
    e.burstLeft = 0;
    e.aimT = 0;
    e.alarmRunner = false;
    e.tagT = 0;
    this.stats.kills++;
    if (headshot) this.stats.headshots++;
    if (stealth) this.stats.stealthKills++;
    let gain = stealth ? def.stealthScore : def.score + (headshot ? def.headBonus : 0);
    if (e.type === "boss") gain = Math.max(gain, XP.bossKill);
    this.addXp(gain);
    this.fx({ type: "enemyDied", id: e.id, kind: e.type, x: e.x, y: e.y, z: e.z, headshot, stealth, xp: gain });
    if (stealth) this.sfx("takedown", 0.6);
    else if (headshot) {
      this.sfx("headshot", 0.5);
      this.sfx("kill", 0.36);
    } else this.sfx("kill", 0.38);
    this.checkOutpostClear(this.outposts[e.outpost]);
  }

  private checkOutpostClear(op: OutpostState): void {
    if (op.liberated || op.flagReady || op.pendingWave) return;
    for (const e of this.enemies) {
      if (e.outpost === op.id && !e.dead) return;
    }
    op.flagReady = true;
    this.fx({ type: "outpostCleared", outpost: op.id });
  }

  /* ----------------------------- 据点 / 互动 / 进程 ----------------------------- */

  private triggerAlarm(op: OutpostState): void {
    if (op.alarmTriggered || op.liberated || op.alarmDisabled) return;
    op.alarmTriggered = true;
    op.alerted = true;
    op.silent = false;
    op.alarmT = 0;
    this.stats.alarmCount++;
    const def = OUTPOSTS[op.id];
    const boxes = this.alarmByOutpost[op.id].filter((c) => !c.dead);
    const bx = boxes.length ? boxes[0].x : def.alarm.x;
    const bz = boxes.length ? boxes[0].z : def.alarm.z;
    const by = (boxes.length ? boxes[0].y0 : op.alarmY) + 1.2;
    const count = op.id === "lighthouse" ? 5 : 4;
    const delay = op.id === "lighthouse" ? 6 : 7.5;
    op.pendingWave = { at: delay, count };
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead || e.outpost !== op.id) continue;
      e.active = true;
      e.awareness = 1;
      e.lastKnownX = p.x;
      e.lastKnownZ = p.z;
      e.lostT = 0;
      if (e.state !== "combat" && e.state !== "alarm") {
        e.state = "combat";
        e.stateT = 0;
        e.burstLeft = 0;
        e.aimT = 0;
      }
      e.fireCd = Math.min(e.fireCd, 0.9);
    }
    this.fx({ type: "alarm", x: bx, y: by, z: bz });
    this.fx({ type: "waveIncoming", outpost: op.id, count, delay });
    this.sfx("alarm", 0.72);
  }

  private stepOutposts(dt: number): void {
    for (const id of OUTPOST_ORDER) {
      const op = this.outposts[id];
      if (op.liberated) {
        if (op.raisedT < 4) op.raisedT += dt;
        continue;
      }
      if (op.alarmTriggered) op.alarmT += dt;
      if (op.pendingWave) {
        op.pendingWave.at -= dt;
        if (op.pendingWave.at <= 0) {
          const def = OUTPOSTS[id];
          const count = op.pendingWave.count;
          op.pendingWave = null;
          const baseAng = Math.atan2(this.player.z - def.reinforce.z, this.player.x - def.reinforce.x);
          for (let i = 0; i < count; i++) {
            const a = baseAng + (i - (count - 1) / 2) * 0.4;
            const x = def.reinforce.x + Math.cos(a) * 1.6 + (this.rng() - 0.5) * 1.2;
            const z = def.reinforce.z + Math.sin(a) * 1.6 + (this.rng() - 0.5) * 1.2;
            this.spawnEnemy("militia", id, x, z, yawTo(def.x - x, def.z - z), "combat");
          }
          this.fx({ type: "waveSpawn", outpost: id, count, x: def.reinforce.x, y: terrainHeight(def.reinforce.x, def.reinforce.z), z: def.reinforce.z });
          this.sfx("alarm", 0.48, 1.08);
        }
      }
    }
  }

  /** 互动：升旗 / 拾取 / 背后潜行击倒（按优先级） */
  interact(): void {
    const p = this.player;
    for (const id of OUTPOST_ORDER) {
      const op = this.outposts[id];
      if (op.liberated) continue;
      if (dist2D(p.x, p.z, op.flagX, op.flagZ) <= PLAYER.interactRange + 1.4) {
        if (op.flagReady) this.raiseFlag(op);
        return;
      }
    }
    let best: PickupState | null = null;
    let bestD: number = PLAYER.interactRange;
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const d = dist2D(p.x, p.z, pk.x, pk.z);
      if (d < bestD && Math.abs(pk.y - (p.y + 0.8)) < 2.2) {
        bestD = d;
        best = pk;
      }
    }
    if (best) {
      this.takePickup(best);
      return;
    }
    let target: EnemyState | null = null;
    let td: number = PLAYER.takedownRange;
    for (const e of this.enemies) {
      if (e.dead || e.type === "boss") continue;
      const d = dist2D(p.x, p.z, e.x, e.z);
      if (d > td || Math.abs(e.y - p.y) > 2.2) continue;
      if (!isBehindEnemy(e.yaw, e.x, e.z, p.x, p.z)) continue;
      td = d;
      target = e;
    }
    if (target) this.performTakedown(target);
  }

  private takePickup(pk: PickupState): void {
    pk.taken = true;
    const p = this.player;
    if (pk.kind === "chest") {
      this.stats.chests++;
      this.addXp(XP.chest);
      p.medkits = Math.min(p.maxMedkits, p.medkits + 1);
      this.sfx("chest", 0.65);
    } else if (pk.kind === "ammo") {
      for (const id of WEAPON_ORDER) {
        if (id === "molotov") continue;
        const w = this.weapons[id];
        if (!w.owned) continue;
        const cap = this.reserveMaxOf(id);
        w.reserve = Math.min(cap, w.reserve + Math.ceil(cap * 0.5));
      }
      this.sfx("pickup", 0.6);
    } else {
      p.medkits = Math.min(p.maxMedkits, p.medkits + 1);
      this.sfx("pickup", 0.6);
    }
    this.fx({ type: "pickup", kind: pk.kind, x: pk.x, y: pk.y + 0.3, z: pk.z });
  }

  private performTakedown(e: EnemyState): void {
    this.fx({ type: "takedown", x: e.x, y: e.y + 1, z: e.z });
    this.sfx("takedown", 0.66);
    this.emitNoise(e.x, e.z, 2.5);
    this.killEnemy(e, false, true);
  }

  private raiseFlag(op: OutpostState): void {
    if (!op.flagReady || op.liberated) return;
    op.liberated = true;
    op.raisedT = 0;
    op.silent = !op.alarmTriggered;
    this.stats.outposts++;
    if (op.silent) this.stats.silentOutposts++;
    this.addXp(XP.outpost + (op.silent ? XP.silentBonus : 0));
    const p = this.player;
    for (const id of WEAPON_ORDER) {
      if (id === "molotov") continue;
      const w = this.weapons[id];
      const wd = WEAPONS[id];
      if (w.owned) {
        w.ammo = wd.mag;
        w.reserve = this.reserveMaxOf(id);
        w.reloading = false;
        w.reloadT = 0;
      }
    }
    p.medkits = Math.min(p.maxMedkits, p.medkits + 2);
    p.firebombs = p.maxFirebombs;
    const def: OutpostDef = OUTPOSTS[op.id];
    if (def.reward === "firebombs") {
      p.maxFirebombs = PLAYER.firebombCapMax;
      p.firebombs = p.maxFirebombs;
    } else if (def.reward) {
      const w = this.weapons[def.reward];
      const wd = WEAPONS[def.reward];
      w.owned = true;
      w.ammo = wd.mag;
      w.reserve = wd.reserveMax;
      w.reloading = false;
      w.reloadT = 0;
    }
    this.syncWeaponAmmo();
    this.lastRespawn = { x: op.flagX + 1.8, z: op.flagZ + 1.8 };
    this.respawnOutpost = op.id;
    for (const e of this.enemies) {
      if (e.dead || e.outpost !== op.id) continue;
      e.state = "patrol";
      e.awareness = 0;
      e.active = false;
    }
    this.fx({ type: "flagRaise", outpost: op.id, x: op.flagX, y: op.flagY, z: op.flagZ });
    this.fx({ type: "outpostLiberated", outpost: op.id, silent: op.silent, x: op.flagX, y: op.flagY, z: op.flagZ });
    this.sfx("flag_raise", 0.68);
    this.sfx("outpost_liberated", 0.6);
    if (op.id === "keep") {
      this.victory = true;
      this.over = true;
      this.sfx("victory", 0.72);
    }
  }

  updatePrompt(): void {
    const p = this.player;
    for (const id of OUTPOST_ORDER) {
      const op = this.outposts[id];
      if (op.liberated) continue;
      if (dist2D(p.x, p.z, op.flagX, op.flagZ) <= PLAYER.interactRange + 1.4) {
        this.prompt = op.flagReady ? { kind: "flag", labelKey: "prompt.flag" } : { kind: "flagLocked", labelKey: "prompt.flagLocked" };
        return;
      }
    }
    let bestKind: PromptInfo["kind"] | null = null;
    let bestD: number = PLAYER.interactRange;
    for (const pk of this.pickups) {
      if (pk.taken) continue;
      const d = dist2D(p.x, p.z, pk.x, pk.z);
      if (d < bestD && Math.abs(pk.y - (p.y + 0.8)) < 2.2) {
        bestD = d;
        bestKind = pk.kind;
      }
    }
    if (bestKind) {
      this.prompt = {
        kind: bestKind,
        labelKey: bestKind === "chest" ? "prompt.chest" : bestKind === "ammo" ? "prompt.ammo" : "prompt.med",
      };
      return;
    }
    for (const e of this.enemies) {
      if (e.dead || e.type === "boss") continue;
      const d = dist2D(p.x, p.z, e.x, e.z);
      if (d <= PLAYER.takedownRange && Math.abs(e.y - p.y) < 2.2 && isBehindEnemy(e.yaw, e.x, e.z, p.x, p.z)) {
        this.prompt = { kind: "takedown", labelKey: "prompt.takedown" };
        return;
      }
    }
    this.prompt = null;
  }

  /* ----------------------------- 经验 / 技能 / 复活 ----------------------------- */

  addXp(n: number): void {
    if (n <= 0) return;
    this.xp += n;
    this.level = levelForXp(this.xp);
    this.xpNext = xpTotalForLevel(this.level + 1);
    this.maybeLevelUp();
  }

  private maybeLevelUp(): void {
    if (this.perkPending || this.over) return;
    if (this.ownedPerks.size >= PERK_ORDER.length) return;
    if (levelForXp(this.xp) > this.ownedPerks.size + 1) {
      const pool = PERK_ORDER.filter((p) => !this.ownedPerks.has(p));
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
      this.perkOptions = pool.slice(0, 3);
      this.perkPending = true;
      this.sfx("levelup", 0.68);
    }
  }

  choosePerk(perk: PerkId): boolean {
    if (!this.perkPending || !this.perkOptions || !this.perkOptions.includes(perk)) return false;
    this.ownedPerks.add(perk);
    if (perk === "medic") {
      this.player.maxMedkits += 2;
      this.player.medkits = Math.min(this.player.maxMedkits, this.player.medkits + 1);
    } else if (perk === "pyromaniac") {
      this.player.firebombs = Math.min(this.player.maxFirebombs, this.player.firebombs + 1);
      this.syncWeaponAmmo();
    }
    this.perkOptions = null;
    this.perkPending = false;
    this.sfx("choose", 0.68);
    this.level = levelForXp(this.xp);
    this.xpNext = xpTotalForLevel(this.level + 1);
    this.maybeLevelUp();
    return true;
  }

  /** 广告复活：回到最后解放据点，敌人失去目标 */
  revive(): boolean {
    if (!this.playerDown || this.reviveUsed || this.over) return false;
    this.reviveUsed = true;
    this.playerDown = false;
    const p = this.player;
    p.x = this.lastRespawn.x;
    p.z = this.lastRespawn.z;
    p.y = terrainHeight(p.x, p.z);
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.hp = PLAYER.reviveHp;
    p.crouchT = 0;
    p.healCd = 0;
    p.lastDamageT = 99;
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.awareness = 0;
      e.burstLeft = 0;
      e.aimT = 0;
      e.alarmRunner = false;
      e.lostT = 0;
      e.lastKnownX = e.x;
      e.lastKnownZ = e.z;
      e.investigateX = e.x;
      e.investigateZ = e.z;
      if (e.state === "combat" || e.state === "search" || e.state === "alarm") {
        e.state = "patrol";
        e.stateT = 0;
        e.pauseT = 1.4;
        if (e.patrol.length > 1) e.wpIndex = this.nearestPatrolIndex(e);
      }
    }
    this.combatHeat = false;
    this.sfx("heal", 0.65);
    this.fx({ type: "heal", x: p.x, y: p.y + 1, z: p.z });
    this.updatePrompt();
    return true;
  }

  endRun(victory: boolean): void {
    if (this.over) return;
    this.over = true;
    this.victory = victory;
    if (!victory) this.sfx("defeat", 0.72);
  }

  outpostBriefs(): OutpostBrief[] {
    return OUTPOST_ORDER.map((id) => {
      const op = this.outposts[id];
      let alive = 0;
      for (const e of this.enemies) if (e.outpost === id && !e.dead) alive++;
      return {
        id,
        liberated: op.liberated,
        flagReady: op.flagReady,
        alarmTriggered: op.alarmTriggered,
        alarmDisabled: op.alarmDisabled,
        alerted: op.alerted,
        silent: op.silent,
        alive,
        total: this.totalEnemies.get(id) ?? 0,
        pendingReinforce: op.pendingWave ? op.pendingWave.count : 0,
      };
    });
  }
}
