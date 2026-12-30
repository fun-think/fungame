/** RIFT RAID 3D 核心模拟（M3 三层完整流程）：三层 × 6 房间、8 种敌人（3 Boss）、稀有度 / 词缀武器、12 枚芯片三选一、商店 / 事件 / 补给 / 休整、合金货币、Boss 二阶段、复活、难度与元进度加成。与 DOM / 渲染解耦。 */
import { ARENA, COLLIDERS, DOOR_SPOTS, FLY_COLLIDERS, PEDESTAL_SPOTS, SIGHT_COLLIDERS, SPAWN_POINTS } from "./arena";
import {
  CHIP_ORDER,
  ENEMIES,
  EVENT_ORDER,
  FLOORS,
  PLAYER,
  RULES,
  ROOM_CHOICES,
  ROOM_TOTAL,
  WEAPONS,
  WEAPON_ORDER,
  computeMods,
  difficultyDef,
  rerollRarity,
  rollAffixes,
  rollRarity,
  wavesForRoom,
  type Mods,
  type WaveDef,
} from "./config";
import { angleDelta, circleCollides, clamp, damp, raycastColliders, raySphere, resolveCircle, segmentBlocked } from "./math";
import { mulberry32 } from "./rng";
import type {
  BossType,
  CameraMode,
  ChipId,
  Collider,
  DoorState,
  EnemyState,
  EnemyType,
  EngineEvent,
  EventId,
  Particle,
  PedestalState,
  PlayerState,
  Projectile,
  Rarity,
  RoomPhase,
  RoomType,
  RunResult,
  StepInput,
  Tracer,
  WeaponAffixId,
  WeaponId,
  WeaponState,
} from "./types";
import { IDLE_STEP } from "./types";
import { computeView } from "./view";

const TICK = 1 / 60;

interface SpawnEntry {
  type: EnemyType;
  elite: boolean;
}

export interface WeaponStats {
  damage: number;
  headMult: number;
  fireInterval: number;
  magSize: number;
  reloadTime: number;
  pierce: number;
  volatile: boolean;
  volatileDamage: number;
  volatileRadius: number;
  lifesteal: number;
}

export interface StartRunOptions {
  seed?: number;
  difficulty?: number;
  meta?: { vitality: number; firepower: number; salvage: number };
  /** 测试用：把一局缩短到 N 层（默认 3 层） */
  floorTotal?: number;
}

function createPlayer(): PlayerState {
  return {
    x: ARENA.playerSpawn.x,
    y: 0,
    z: ARENA.playerSpawn.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: ARENA.playerYaw,
    pitch: 0,
    hp: PLAYER.maxHp,
    onGround: true,
    dashT: 0,
    dashCd: 0,
    dashDx: 0,
    dashDz: 0,
    invuln: 0,
    walkPhase: 0,
  };
}

function createWeapon(id: WeaponId, rarity: Rarity = "common", affixes: WeaponAffixId[] = []): WeaponState {
  const def = WEAPONS[id];
  return { id, rarity, affixes: [...affixes], ammo: def.magSize, reserve: def.reserveStart, reloading: false, reloadT: 0, cooldown: 0 };
}

function expandWave(wave: WaveDef): SpawnEntry[] {
  const counts: Record<EnemyType, number> = {
    striker: wave.strikers ?? 0,
    crawler: wave.crawlers ?? 0,
    gunner: wave.gunners ?? 0,
    wisp: wave.wisps ?? 0,
    bulwark: wave.bulwarks ?? 0,
    sentinel: wave.sentinel ?? 0,
    reaper: wave.reaper ?? 0,
    core: wave.core ?? 0,
  };
  const order: EnemyType[] = ["striker", "crawler", "gunner", "wisp", "bulwark", "sentinel", "reaper", "core"];
  const out: SpawnEntry[] = [];
  let eliteDone = false;
  for (const type of order) {
    for (let i = 0; i < counts[type]; i++) {
      const elite = !eliteDone && wave.elite === type;
      if (elite) eliteDone = true;
      out.push({ type, elite });
    }
  }
  return out;
}

export class GameEngine {
  status: "idle" | "running" | "over" = "idle";
  result: RunResult | null = null;
  time = 0;
  cameraMode: CameraMode = "fps";
  ads = false;

  player: PlayerState = createPlayer();
  weapons: [WeaponState, WeaponState | null] = [createWeapon("pulse_rifle"), null];
  activeSlot: 0 | 1 = 0;
  chips: ChipId[] = [];
  mods: Mods = computeMods([]);
  meta: { vitality: number; firepower: number; salvage: number } = { vitality: 0, firepower: 0, salvage: 0 };
  /** 事件（medbay 强化体格）带来的本局额外最大生命 */
  bonusMaxHp = 0;
  difficulty = 1;
  floor = 1;
  floorTotal = FLOORS.length;

  enemies: EnemyState[] = [];
  projectiles: Projectile[] = [];
  tracers: Tracer[] = [];
  particles: Particle[] = [];
  events: EngineEvent[] = [];

  // 房间 / 波次
  roomIndex = 0;
  roomType: RoomType = "combat";
  roomPhase: RoomPhase = "cleared";
  waveIndex = 0;
  waves: WaveDef[] = [];
  waveTimer = 0;
  spawnQueue: SpawnEntry[] = [];
  spawnTimer = 0;
  doors: DoorState[] = [];
  pedestals: PedestalState[] = [];
  chipOptions: ChipId[] = [];
  awaitingChoice = false;
  awaitingEvent = false;
  awaitingFloor = false;
  eventId: EventId | null = null;
  interactPrompt: string | null = null;
  credits = 0;
  revived = false;
  private curseNext = false;
  private roomCurseMult = 1;

  // 统计
  kills = 0;
  headshots = 0;
  shotsFired = 0;
  shotsHit = 0;
  score = 0;
  roomsCleared = 0;

  // 视觉反馈量（引擎统一推进，渲染只读）
  spreadBloom = 0;
  kick = 0;
  muzzleFlash = 1;
  hurtFlash = 1;
  emptyCd = 0;
  switchT = 1;

  colliders: readonly Collider[] = COLLIDERS;
  private sightColliders: readonly Collider[] = SIGHT_COLLIDERS;
  private flyColliders: readonly Collider[] = FLY_COLLIDERS;
  private nextId = 1;
  private rng: () => number;

  constructor(seed = 20261229) {
    this.rng = mulberry32(seed);
  }

  /** 当前武器（HUD / 渲染 / view 读取）。 */
  get weapon(): WeaponState {
    return this.weapons[this.activeSlot] ?? this.weapons[0];
  }

  get maxHp(): number {
    return this.mods.maxHp + 10 * this.meta.vitality + this.bonusMaxHp;
  }

  get offhand(): WeaponState | null {
    return this.activeSlot === 0 ? this.weapons[1] : this.weapons[0];
  }

  reset(seed?: number): void {
    if (seed !== undefined) this.rng = mulberry32(seed);
    this.status = "idle";
    this.result = null;
    this.time = 0;
    this.ads = false;
    this.player = createPlayer();
    this.weapons = [createWeapon("pulse_rifle"), null];
    this.activeSlot = 0;
    this.chips = [];
    this.mods = computeMods([]);
    this.meta = { vitality: 0, firepower: 0, salvage: 0 };
    this.bonusMaxHp = 0;
    this.difficulty = 1;
    this.floor = 1;
    this.floorTotal = FLOORS.length;
    this.enemies = [];
    this.projectiles = [];
    this.tracers = [];
    this.particles = [];
    this.events = [];
    this.roomIndex = 0;
    this.roomType = "combat";
    this.roomPhase = "cleared";
    this.waveIndex = 0;
    this.waves = [];
    this.waveTimer = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.doors = [];
    this.pedestals = [];
    this.chipOptions = [];
    this.awaitingChoice = false;
    this.awaitingEvent = false;
    this.awaitingFloor = false;
    this.eventId = null;
    this.interactPrompt = null;
    this.credits = 0;
    this.revived = false;
    this.curseNext = false;
    this.roomCurseMult = 1;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.score = 0;
    this.roomsCleared = 0;
    this.spreadBloom = 0;
    this.kick = 0;
    this.muzzleFlash = 1;
    this.hurtFlash = 1;
    this.emptyCd = 0;
    this.switchT = 1;
    this.nextId = 1;
  }

  startRun(starter: WeaponId = "pulse_rifle", opts: StartRunOptions = {}): void {
    this.reset(opts.seed);
    this.status = "running";
    this.weapons = [createWeapon(starter), null];
    this.activeSlot = 0;
    this.chips = [];
    this.meta = { vitality: opts.meta?.vitality ?? 0, firepower: opts.meta?.firepower ?? 0, salvage: opts.meta?.salvage ?? 0 };
    this.difficulty = Math.min(3, Math.max(1, opts.difficulty ?? 1));
    this.floorTotal = Math.max(1, opts.floorTotal ?? FLOORS.length);
    this.floor = 1;
    this.roomsCleared = 0;
    this.mods = computeMods([]);
    this.player.hp = this.maxHp;
    this.credits = 15 * this.meta.salvage;
    this.beginRoom("combat", 0);
  }

  aliveEnemies(): EnemyState[] {
    return this.enemies.filter((e) => !e.dead);
  }

  /** 当前武器的有效数值（稀有度 × 词缀 × 芯片 × 元进度）。 */
  stats(w: WeaponState = this.weapon): WeaponStats {
    const d = WEAPONS[w.id];
    const r = rollRarityMeta(w.rarity);
    const m = this.mods;
    let damage = d.damage * r * m.damage * (1 + 0.05 * this.meta.firepower);
    let head = d.headMult * m.head;
    let fire = d.fireInterval;
    let mag = d.magSize;
    let reload = d.reloadTime;
    let pierce = d.pierce;
    let volatile = m.volatile;
    let volatileDamage: number = RULES.volatileDamage;
    let volatileRadius: number = RULES.volatileRadius;
    let lifesteal = m.lifesteal;
    for (const a of w.affixes) {
      switch (a) {
        case "rapid":
          fire *= 0.88;
          break;
        case "hollow":
          damage *= 1.15;
          break;
        case "extended":
          mag *= 1.25;
          break;
        case "quickload":
          reload *= 0.8;
          break;
        case "piercing":
          pierce += 1;
          break;
        case "weakpoint":
          head *= 1.25;
          break;
        case "volatile_round":
          if (!volatile) {
            volatileDamage = 25;
            volatileRadius = 2.2;
          }
          volatile = true;
          break;
        case "vampiric_round":
          lifesteal += 4;
          break;
      }
    }
    fire /= m.fireRate;
    mag = Math.floor(mag * m.mag);
    reload *= m.reload;
    return { damage, headMult: head, fireInterval: fire, magSize: Math.max(1, mag), reloadTime: reload, pierce, volatile, volatileDamage, volatileRadius, lifesteal };
  }

  /** 鼠标视角增量（已乘灵敏度）；俯仰限制 ±83°。 */
  look(dx: number, dy: number): void {
    if (this.status !== "running" || this.frozen()) return;
    const k = this.ads ? 0.72 : 1;
    this.player.yaw -= dx * k;
    this.player.pitch = clamp(this.player.pitch - dy * k, -1.45, 1.45);
  }

  frozen(): boolean {
    return this.awaitingChoice || this.awaitingEvent || this.awaitingFloor;
  }

  update(dt: number, input: StepInput = IDLE_STEP): void {
    const frame = Math.min(Math.max(dt, 0), 0.1);
    if (this.status !== "running") {
      this.updateOverState(frame);
      return;
    }
    if (this.frozen()) return;
    let remaining = frame;
    let first = true;
    while (remaining > 1e-6) {
      const h = Math.min(remaining, TICK);
      this.tick(h, first ? input : { ...input, jump: false, dash: false, reload: false, switchWeapon: false, interact: false });
      remaining -= h;
      first = false;
      if (this.status !== "running") break;
    }
  }

  // ------------------------------------------------------------------ tick ---

  private tick(h: number, input: StepInput): void {
    this.time += h;
    this.kick = Math.max(0, this.kick - h * 9);
    this.muzzleFlash += h;
    this.hurtFlash += h;
    this.switchT = Math.min(1, this.switchT + h * 5);
    this.emptyCd = Math.max(0, this.emptyCd - h);
    this.spreadBloom = Math.max(0, this.spreadBloom - WEAPONS[this.weapon.id].bloomRecover * h);

    this.updatePlayer(h, input);
    this.updateWeapon(h, input);
    this.updateRoom(h);
    this.updateEnemies(h);
    this.updateProjectiles(h);
    this.separate();
    this.updateEffects(h);
    this.updateInteractPrompt();
  }

  private updateEffects(h: number): void {
    if (h <= 0) return;
    for (const tr of this.tracers) tr.t += h;
    if (this.tracers.length) this.tracers = this.tracers.filter((tr) => tr.t < tr.life);
    for (const p of this.particles) {
      p.life -= h;
      p.x += p.vx * h;
      p.y += p.vy * h;
      p.z += p.vz * h;
      p.vy -= p.gravity * h;
    }
    if (this.particles.length) this.particles = this.particles.filter((p) => p.life > 0);
  }

  private updateOverState(dt: number): void {
    if (dt <= 0) return;
    this.updateEffects(dt);
    let anyDead = false;
    for (const e of this.enemies) {
      if (e.dead) {
        e.deadT -= dt;
        anyDead = true;
      }
    }
    if (anyDead) this.enemies = this.enemies.filter((e) => !(e.dead && e.deadT <= 0));
  }

  private updatePlayer(h: number, input: StepInput): void {
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - h);
    p.dashCd = Math.max(0, p.dashCd - h);
    this.ads = input.ads && !this.weapon.reloading;

    const sy = Math.sin(p.yaw);
    const cy = Math.cos(p.yaw);
    let wx = -sy * input.moveZ + cy * input.moveX;
    let wz = -cy * input.moveZ - sy * input.moveX;
    const wl = Math.hypot(wx, wz);
    if (wl > 1) {
      wx /= wl;
      wz /= wl;
    }

    if (input.dash && p.dashCd <= 0) {
      const dl = Math.hypot(wx, wz);
      if (dl > 0.01) {
        p.dashDx = wx / dl;
        p.dashDz = wz / dl;
      } else {
        p.dashDx = -sy;
        p.dashDz = -cy;
      }
      p.dashT = PLAYER.dashTime;
      p.dashCd = PLAYER.dashCd * this.mods.dashCd;
      p.invuln = Math.max(p.invuln, PLAYER.dashInvuln + this.mods.dashInvuln);
      this.events.push({ type: "dash" });
      this.spawnSparks(p.x, p.y + 0.9, p.z, -p.dashDx * 0.5, 0.2, -p.dashDz * 0.5, 0x7fe9ff, 6, 2.2);
    }

    if (p.dashT > 0) {
      p.dashT -= h;
      p.vx = p.dashDx * PLAYER.dashSpeed;
      p.vz = p.dashDz * PLAYER.dashSpeed;
    } else {
      const maxSpeed = (this.ads ? PLAYER.adsSpeed : PLAYER.speed) * this.mods.move;
      const tx = wx * maxSpeed;
      const tz = wz * maxSpeed;
      const rate = wl > 0.01 ? PLAYER.accel * h : PLAYER.friction * h;
      p.vx += clamp(tx - p.vx, -rate, rate);
      p.vz += clamp(tz - p.vz, -rate, rate);
    }

    if (input.jump && p.onGround) {
      p.vy = PLAYER.jumpVel;
      p.onGround = false;
    }
    if (!p.onGround) {
      p.vy -= PLAYER.gravity * h;
      p.y += p.vy * h;
      if (p.y <= 0) {
        p.y = 0;
        p.vy = 0;
        p.onGround = true;
      }
    }

    const nx = p.x + p.vx * h;
    const nz = p.z + p.vz * h;
    const [rx, rz] = resolveCircle(nx, nz, PLAYER.radius, this.colliders);
    if (Math.abs(rx - nx) > 1e-4) p.vx = 0;
    if (Math.abs(rz - nz) > 1e-4) p.vz = 0;
    p.x = rx;
    p.z = rz;

    const sp = Math.hypot(p.vx, p.vz);
    if (p.onGround && sp > 0.4) p.walkPhase += sp * h * 1.9;
  }

  // ----------------------------------------------------------------- 武器 ---

  private updateWeapon(h: number, input: StepInput): void {
    const w = this.weapon;
    const st = this.stats(w);
    w.cooldown = Math.max(0, w.cooldown - h);

    if (input.switchWeapon) this.switchWeapon();
    if (input.interact) this.tryInteract();

    const cur = this.weapon;
    if (cur.reloading) {
      cur.reloadT += h;
      if (cur.reloadT >= st.reloadTime) {
        const need = st.magSize - cur.ammo;
        const take = Math.min(need, cur.reserve);
        cur.ammo += take;
        cur.reserve -= take;
        cur.reloading = false;
        cur.reloadT = 0;
        this.events.push({ type: "reloadEnd" });
      }
      return;
    }

    if (input.reload && cur.ammo < st.magSize && cur.reserve > 0) {
      this.startReload();
      return;
    }

    if (!input.fire || cur.cooldown > 0) return;
    if (cur.ammo <= 0) {
      if (this.emptyCd <= 0) {
        this.events.push({ type: "empty" });
        this.emptyCd = 0.25;
      }
      if (cur.reserve > 0) this.startReload();
      return;
    }
    this.fire();
  }

  private startReload(): void {
    const w = this.weapon;
    if (w.reloading) return;
    w.reloading = true;
    w.reloadT = 0;
    this.events.push({ type: "reloadStart" });
  }

  switchWeapon(): boolean {
    if (!this.weapons[1]) return false;
    this.activeSlot = this.activeSlot === 0 ? 1 : 0;
    const w = this.weapon;
    w.reloading = false;
    w.reloadT = 0;
    w.cooldown = Math.max(w.cooldown, 0.22);
    this.switchT = 0;
    this.events.push({ type: "weaponSwitch", weapon: w.id });
    return true;
  }

  /** E 键互动：补给房免费拾取武器；商店按价格购买武器 / 芯片 / 修复。 */
  tryInteract(): boolean {
    if (this.status !== "running" || this.frozen()) return false;
    if (this.roomType !== "supply" && this.roomType !== "shop") return false;
    const p = this.player;
    let best: PedestalState | null = null;
    let bestD: number = RULES.interactRadius;
    for (const ped of this.pedestals) {
      if (ped.taken) continue;
      const d = Math.hypot(p.x - ped.x, p.z - ped.z);
      if (d < bestD) {
        bestD = d;
        best = ped;
      }
    }
    if (!best) return false;
    if (best.price > 0) {
      if (this.credits < best.price) {
        this.events.push({ type: "deny" });
        return false;
      }
      this.credits -= best.price;
    }
    const ped = best;
    if (ped.kind === "weapon") {
      const id = ped.weapon;
      const cur = this.weapons[this.activeSlot];
      if (cur && cur.id === id) {
        const def = WEAPONS[id];
        cur.ammo = this.stats(cur).magSize;
        cur.reserve = def.reserveMax;
        cur.reloading = false;
        cur.rarity = ped.rarity;
        cur.affixes = [...ped.affixes];
      } else if (!this.weapons[1]) {
        this.weapons[1] = createWeapon(id, ped.rarity, ped.affixes);
        this.activeSlot = 1;
      } else {
        this.weapons[this.activeSlot] = createWeapon(id, ped.rarity, ped.affixes);
      }
      this.switchT = 0;
      this.events.push(ped.price > 0 ? { type: "buy", kind: "weapon" } : { type: "weaponPickup", weapon: id });
    } else if (ped.kind === "chip" && ped.chip) {
      this.addChip(ped.chip);
      this.events.push({ type: "buy", kind: "chip" });
    } else if (ped.kind === "heal") {
      const heal = Math.min(RULES.shopHealAmount, this.maxHp - this.player.hp);
      this.player.hp += heal;
      this.events.push({ type: "heal", amount: heal });
      this.events.push({ type: "buy", kind: "heal" });
    }
    ped.taken = true;
    return true;
  }

  private updateInteractPrompt(): void {
    this.interactPrompt = null;
    if ((this.roomType !== "supply" && this.roomType !== "shop") || this.status !== "running" || this.frozen()) return;
    const p = this.player;
    let best: PedestalState | null = null;
    let bestD: number = RULES.interactRadius;
    for (const ped of this.pedestals) {
      if (ped.taken) continue;
      const d = Math.hypot(p.x - ped.x, p.z - ped.z);
      if (d < bestD) {
        bestD = d;
        best = ped;
      }
    }
    if (!best) return;
    const priceTag = best.price > 0 ? `（${best.price} 合金）` : "";
    if (best.kind === "weapon") this.interactPrompt = `${best.price > 0 ? "购买" : "拾取"}「${WEAPONS[best.weapon].name}」${priceTag}`;
    else if (best.kind === "chip" && best.chip) this.interactPrompt = `购买芯片「${CHIP_LABEL[best.chip]}」${priceTag}`;
    else this.interactPrompt = `修复 ${RULES.shopHealAmount} 生命${priceTag}`;
  }

  private fire(): void {
    const w = this.weapon;
    const p = this.player;
    const st = this.stats(w);
    const def = WEAPONS[w.id];
    const view = computeView(this, this.colliders);
    const ox = view.x;
    const oy = view.y;
    const oz = view.z;
    const rightX = view.rx;
    const rightZ = view.rz;
    const upX = Math.sin(p.yaw) * Math.sin(p.pitch);
    const upY = Math.cos(p.pitch);
    const upZ = Math.cos(p.yaw) * Math.sin(p.pitch);
    const spread = (this.ads ? def.spreadAds : def.spreadHip) + this.spreadBloom;

    let anyHit = false;
    let anyCrit = false;
    let pelletHits = 0;

    for (let i = 0; i < def.pellets; i++) {
      const a = (this.rng() + this.rng() - 1) * spread;
      const b = (this.rng() + this.rng() - 1) * spread;
      let dx = view.fx + rightX * a + upX * b;
      let dy = view.fy + upY * b;
      let dz = view.fz + rightZ * a + upZ * b;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl;
      dy /= dl;
      dz /= dl;

      const world = raycastColliders(ox, oy, oz, dx, dy, dz, def.range, this.colliders);
      const worldT = world ? world.t : def.range;

      const hits: Array<{ t: number; e: EnemyState; crit: boolean }> = [];
      for (const e of this.enemies) {
        if (e.dead || e.spawnT < RULES.spawnSafeTime) continue;
        const ed = ENEMIES[e.type];
        const tBody = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + ed.bodyY, e.z, ed.bodyR);
        const tHead = raySphere(ox, oy, oz, dx, dy, dz, e.x, e.y + ed.headY, e.z, ed.headR);
        let tEnemy: number | null = null;
        let isCrit = false;
        if (tHead !== null && (tBody === null || tHead < tBody)) {
          tEnemy = tHead;
          isCrit = true;
        } else if (tBody !== null) {
          tEnemy = tBody;
        }
        if (tEnemy !== null && tEnemy < worldT) hits.push({ t: tEnemy, e, crit: isCrit });
      }
      hits.sort((h1, h2) => h1.t - h2.t);
      const chosen = hits.slice(0, 1 + st.pierce);

      let endT: number;
      if (chosen.length > 0) {
        anyHit = true;
        pelletHits += 1;
        for (let k = 0; k < chosen.length; k++) {
          const h = chosen[k];
          if (h.crit) anyCrit = true;
          const dmg = st.damage * (h.crit ? st.headMult : 1) * Math.pow(0.85, k);
          const hx = ox + dx * h.t;
          const hy = oy + dy * h.t;
          const hz = oz + dz * h.t;
          const blocked = this.applyHit(h.e, dmg, h.crit, dx, dz, ox, oz);
          this.spawnSparks(hx, hy, hz, -dx * 0.7, 0.35, -dz * 0.7, blocked ? 0x8fd8ff : h.crit ? 0xffd166 : 0x8ff6ff, h.crit ? 12 : 6, h.crit ? 3.0 : 2.4);
        }
        endT = st.pierce > 0 ? (world ? worldT : chosen[chosen.length - 1].t) : chosen[0].t;
      } else if (world) {
        endT = worldT;
        this.spawnSparks(ox + dx * endT, oy + dy * endT, oz + dz * endT, -dx * 0.8, 0.4, -dz * 0.8, 0x9fd8ff, 3, 1.9);
      } else {
        endT = def.range;
      }

      this.tracers.push({
        x1: view.muzzleX,
        y1: view.muzzleY,
        z1: view.muzzleZ,
        x2: ox + dx * endT,
        y2: oy + dy * endT,
        z2: oz + dz * endT,
        t: 0,
        life: st.pierce > 0 ? 0.11 : 0.07,
        enemy: false,
        color: def.tracerColor,
      });
    }

    w.ammo -= 1;
    w.cooldown = st.fireInterval;
    this.shotsFired += def.pellets;
    this.shotsHit += pelletHits;
    this.spreadBloom = Math.min(def.bloomMax, this.spreadBloom + def.bloomPerShot);
    this.kick = 1;
    this.muzzleFlash = 0;
    p.pitch = clamp(p.pitch + def.recoilPitch * (this.ads ? 0.72 : 1) * (0.85 + this.rng() * 0.3), -1.45, 1.45);
    p.yaw += (this.rng() - 0.5) * 2 * def.recoilYaw;
    this.events.push({ type: "shot" });
    if (anyHit) this.events.push({ type: "hit", crit: anyCrit });
  }

  /** 对单个敌人结算伤害（含重装兵正面护盾）。返回是否被护盾挡下。 */
  private applyHit(e: EnemyState, dmg: number, crit: boolean, dirX: number, dirZ: number, originX: number, originZ: number): boolean {
    if (e.dead) return false;
    const ed = ENEMIES[e.type];
    let finalDmg = dmg;
    let blocked = false;
    if (ed.shieldHp > 0 && !e.shieldBroken && e.shield > 0) {
      const fx = -Math.sin(e.yaw);
      const fz = -Math.cos(e.yaw);
      let ax = originX - e.x;
      let az = originZ - e.z;
      const al = Math.hypot(ax, az) || 1;
      ax /= al;
      az /= al;
      if (fx * ax + fz * az > 0.15) {
        blocked = true;
        e.shield -= dmg;
        finalDmg = dmg * 0.15;
        e.flash = Math.max(e.flash, 0.08);
        this.events.push({ type: "shieldHit" });
        if (e.shield <= 0) {
          e.shield = 0;
          e.shieldBroken = true;
          e.stagger = Math.max(e.stagger, 1.8);
          this.events.push({ type: "shieldBreak" });
          this.spawnSparks(e.x + fx * 0.8, 1.5, e.z + fz * 0.8, fx, 0.4, fz, 0x8fd8ff, 14, 3.6);
        }
      }
    }
    e.hp -= finalDmg;
    e.flash = Math.max(e.flash, 0.14);
    e.stagger = Math.max(e.stagger, crit ? 0.28 : 0.08);
    if (!ed.boss) {
      const kb = ed.knockOnHit * (e.elite ? 0.7 : 1) * (blocked ? 0.15 : 1);
      e.vx += dirX * kb;
      e.vz += dirZ * kb;
    }
    if (e.type === "striker" && e.state === "windup") this.setState(e, "chase", 0);
    if (e.hp <= 0) this.killEnemy(e, crit);
    return blocked;
  }

  private killEnemy(e: EnemyState, crit: boolean, selfDestruct = false): void {
    if (e.dead) return;
    const ed = ENEMIES[e.type];
    e.dead = true;
    e.deadT = ed.boss ? 1.1 : 0.55;
    e.hp = 0;
    if (selfDestruct) {
      e.deadT = 0.08;
      return;
    }
    const st = this.stats(this.weapon);
    this.kills += 1;
    if (crit) this.headshots += 1;
    const gain = Math.round((ed.score * (e.elite ? RULES.eliteScoreMult : 1) + (crit ? RULES.critKillBonus : 0)) * difficultyDef(this.difficulty).score);
    this.score += gain;
    this.credits += Math.round(ed.credits * (e.elite ? 2 : 1));
    this.events.push({ type: "kill", crit });
    this.spawnSparks(e.x, e.y + 1.0, e.z, 0, 0.6, 0, 0xffc46b, ed.boss ? 26 : 10, ed.boss ? 5 : 3.4);

    if (st.lifesteal > 0) {
      this.player.hp = Math.min(this.maxHp, this.player.hp + st.lifesteal);
    }
    if (e.type === "crawler") {
      this.crawlerExplode(e.x, e.z, true);
    }
    if (st.volatile) {
      this.volatileExplode(e.x, e.z, e.id, st.volatileDamage, st.volatileRadius);
    }
  }

  private crawlerExplode(x: number, z: number, byPlayerKill: boolean): void {
    const r = ENEMIES.crawler.explodeRadius;
    this.spawnSparks(x, 0.6, z, 0, 0.7, 0, 0xff8a3a, 16, 4.6);
    this.spawnSparks(x, 0.5, z, 0, 0.4, 0, 0xffd166, 8, 3.2);
    this.events.push({ type: "explode" });
    const p = this.player;
    if (Math.hypot(p.x - x, p.z - z) < r) {
      this.damagePlayer((byPlayerKill ? RULES.crawlerKillPlayerDamage : ENEMIES.crawler.damage) * (byPlayerKill ? 1 : this.dmgScale()), x, z);
    }
    const dmg = byPlayerKill ? RULES.crawlerKillEnemyDamage : RULES.crawlerSelfEnemyDamage;
    for (const o of this.enemies) {
      if (o.dead) continue;
      if (Math.hypot(o.x - x, o.z - z) < r) {
        o.hp -= dmg;
        o.flash = 0.14;
        o.stagger = Math.max(o.stagger, 0.2);
        if (o.hp <= 0) this.killEnemy(o, false);
      }
    }
  }

  private volatileExplode(x: number, z: number, sourceId: number, dmg: number, r: number): void {
    this.spawnSparks(x, 0.8, z, 0, 0.7, 0, 0xffb454, 12, 4.2);
    this.spawnSparks(x, 0.6, z, 0, 0.5, 0, 0x8ff6ff, 6, 3.0);
    this.events.push({ type: "explode" });
    for (const o of this.enemies) {
      if (o.dead || o.id === sourceId) continue;
      if (Math.hypot(o.x - x, o.z - z) < r) {
        o.hp -= dmg;
        o.flash = 0.14;
        o.stagger = Math.max(o.stagger, 0.2);
        if (o.hp <= 0) this.killEnemy(o, false);
      }
    }
  }

  /** 玩家受伤（受无敌帧保护）。返回是否真正扣血。 */
  damagePlayer(amount: number, fromX: number, fromZ: number): boolean {
    const p = this.player;
    if (this.status !== "running" || p.invuln > 0) return false;
    p.hp -= amount;
    p.invuln = PLAYER.hitInvuln;
    this.hurtFlash = 0;
    const dx = p.x - fromX;
    const dz = p.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    p.vx += (dx / d) * PLAYER.knockback;
    p.vz += (dz / d) * PLAYER.knockback;
    this.events.push({ type: "hurt", hp: Math.max(0, p.hp) });
    if (p.hp <= 0) {
      p.hp = 0;
      this.endRun("defeat");
    }
    return true;
  }

  private endRun(result: RunResult): void {
    if (this.status !== "running") return;
    this.status = "over";
    this.result = result;
    this.awaitingChoice = false;
    this.awaitingEvent = false;
    this.awaitingFloor = false;
    this.events.push({ type: result });
  }

  /** 观看激励广告后复活：50% 生命、3 秒无敌、清除弹幕并对全部敌人造成冲击伤害。每局一次。 */
  revive(): boolean {
    if (this.status !== "over" || this.result !== "defeat" || this.revived) return false;
    this.revived = true;
    this.status = "running";
    this.result = null;
    const p = this.player;
    p.hp = Math.ceil(this.maxHp * RULES.reviveHpRatio);
    p.invuln = RULES.reviveInvuln;
    p.dashT = 0;
    this.projectiles = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dmg = ENEMIES[e.type].boss ? 120 : RULES.reviveShockDamage;
      e.hp -= dmg;
      e.flash = 0.14;
      e.stagger = Math.max(e.stagger, 0.6);
      e.hp <= 0 ? this.killEnemy(e, false) : undefined;
    }
    this.spawnSparks(p.x, 1.0, p.z, 0, 0.8, 0, 0x7fe9ff, 30, 5.5);
    this.events.push({ type: "revive" });
    return true;
  }

  // ----------------------------------------------------------------- 房间 ---

  private makeWeaponPedestal(weapon: WeaponId, x: number, z: number, price: number): PedestalState {
    const rarity = rollRarity(this.floor, this.rng);
    return { id: this.nextId++, kind: "weapon", weapon, rarity, affixes: rollAffixes(rarity, this.rng), price, x, z, taken: false };
  }

  private beginRoom(type: RoomType, index: number): void {
    this.roomIndex = index;
    this.roomsCleared = (this.floor - 1) * (ROOM_TOTAL - 1) + index;
    this.roomType = type;
    this.roomPhase = "intro";
    this.waveIndex = 0;
    this.waves = wavesForRoom(type, index, this.floor);
    this.waveTimer = type === "boss" ? RULES.bossIntro : RULES.waveIntro;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.doors = [];
    this.pedestals = [];
    this.chipOptions = [];
    this.awaitingChoice = false;
    this.awaitingEvent = false;
    this.eventId = null;
    this.interactPrompt = null;
    this.enemies = [];
    this.projectiles = [];
    this.tracers = [];
    this.particles = [];
    if (type === "combat" || type === "elite" || type === "boss") {
      this.roomCurseMult = this.curseNext ? 1.25 : 1;
      this.curseNext = false;
    } else {
      this.roomCurseMult = 1;
    }

    const p = this.player;
    p.x = ARENA.playerSpawn.x;
    p.z = ARENA.playerSpawn.z;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.yaw = ARENA.playerYaw;
    p.pitch = 0;
    p.onGround = true;
    p.dashT = 0;
    p.dashCd = 0;
    p.invuln = 0.6;
    p.walkPhase = 0;

    for (const w of this.weapons) {
      if (!w) continue;
      const def = WEAPONS[w.id];
      w.ammo = this.stats(w).magSize;
      w.reserve = def.reserveMax;
      w.reloading = false;
      w.reloadT = 0;
      w.cooldown = 0;
    }
    this.spreadBloom = 0;
    this.ads = false;

    this.events.push({ type: "roomEnter", room: type, index, total: ROOM_TOTAL });

    if (type === "supply") {
      const others = WEAPON_ORDER.filter((id) => id !== this.weapon.id);
      this.pedestals = others.slice(0, 2).map((weapon, i) => this.makeWeaponPedestal(weapon, PEDESTAL_SPOTS[i].x, PEDESTAL_SPOTS[i].z, 0));
      this.roomPhase = "cleared";
      this.buildDoors();
    } else if (type === "shop") {
      const offers: PedestalState[] = [];
      const wId = WEAPON_ORDER[Math.floor(this.rng() * WEAPON_ORDER.length) % WEAPON_ORDER.length];
      const wPed = this.makeWeaponPedestal(wId, PEDESTAL_SPOTS[0].x, PEDESTAL_SPOTS[0].z, RULES.shopWeaponPrice + (this.floor - 1) * 10);
      offers.push(wPed);
      const chip = this.rollChips(1)[0];
      offers.push({ id: this.nextId++, kind: "chip", weapon: "pulse_rifle", rarity: "common", affixes: [], chip, price: RULES.shopChipPrice + (this.floor - 1) * 5, x: PEDESTAL_SPOTS[1].x, z: PEDESTAL_SPOTS[1].z, taken: false });
      offers.push({ id: this.nextId++, kind: "heal", weapon: "pulse_rifle", rarity: "common", affixes: [], price: RULES.shopHealPrice, x: PEDESTAL_SPOTS[2].x, z: PEDESTAL_SPOTS[2].z, taken: false });
      this.pedestals = offers;
      this.roomPhase = "cleared";
      this.buildDoors();
    } else if (type === "event") {
      const id = EVENT_ORDER[Math.floor(this.rng() * EVENT_ORDER.length) % EVENT_ORDER.length];
      this.eventId = id;
      this.roomPhase = "event";
      this.awaitingEvent = true;
      this.events.push({ type: "eventOpen", id });
    } else if (type === "rest") {
      const heal = Math.min(RULES.restHeal, this.maxHp - p.hp);
      p.hp += heal;
      this.events.push({ type: "heal", amount: heal });
      this.roomPhase = "cleared";
      this.buildDoors();
    }
  }

  private buildDoors(): void {
    const options = ROOM_CHOICES[this.roomIndex] ?? ["boss"];
    const spots = options.length === 1 ? [DOOR_SPOTS[0]] : [DOOR_SPOTS[0], DOOR_SPOTS[2]];
    this.doors = options.map((type, i) => ({ id: this.nextId++, type, x: spots[i].x, z: spots[i].z, rotY: spots[i].rotY }));
  }

  private beginWave(i: number): void {
    const wave = this.waves[i];
    this.spawnQueue = expandWave(wave);
    this.spawnTimer = wave.sentinel || wave.reaper || wave.core ? 0.3 : RULES.firstSpawnDelay;
    this.roomPhase = "fighting";
    this.events.push({ type: "waveStart", wave: i, waves: this.waves.length });
  }

  private updateRoom(h: number): void {
    if (this.roomPhase === "intro") {
      this.waveTimer -= h;
      if (this.waveTimer <= 0) this.beginWave(0);
      return;
    }
    if (this.roomPhase === "break") {
      this.waveTimer -= h;
      if (this.waveTimer <= 0) this.beginWave(this.waveIndex);
      return;
    }
    if (this.roomPhase === "fighting") {
      if (this.spawnQueue.length > 0) {
        this.spawnTimer -= h;
        if (this.spawnTimer <= 0) {
          const entry = this.spawnQueue.shift()!;
          this.spawnEnemy(entry.type, entry.elite);
          this.spawnTimer = RULES.spawnInterval;
        }
        return;
      }
      if (this.aliveEnemies().length > 0) return;

      const clearedWave = this.waveIndex;
      this.score += Math.round(RULES.waveClearBonus * difficultyDef(this.difficulty).score);
      this.credits += RULES.waveClearCredits;
      this.player.hp = Math.min(this.maxHp, this.player.hp + RULES.healPerWave);
      this.events.push({ type: "waveClear", wave: clearedWave });
      if (clearedWave + 1 < this.waves.length) {
        this.waveIndex = clearedWave + 1;
        this.roomPhase = "break";
        this.waveTimer = RULES.waveBreak;
        return;
      }
      this.finishRoom();
      return;
    }
    if (this.roomPhase === "cleared" && !this.frozen()) {
      const p = this.player;
      for (const d of this.doors) {
        if (Math.hypot(p.x - d.x, p.z - d.z) < RULES.doorRadius) {
          this.beginRoom(d.type, this.roomIndex + 1);
          return;
        }
      }
    }
  }

  private finishRoom(): void {
    if (this.roomType === "boss") {
      this.roomsCleared = (this.floor - 1) * (ROOM_TOTAL - 1) + (ROOM_TOTAL - 1);
      if (this.floor < this.floorTotal) {
        this.score += RULES.floorClearBonus * this.floor;
        this.player.hp = Math.min(this.maxHp, this.player.hp + RULES.floorHeal);
        this.roomPhase = "floorClear";
        this.awaitingFloor = true;
        this.events.push({ type: "floorClear", floor: this.floor });
      } else {
        this.endRun("victory");
      }
      return;
    }
    const elite = this.roomType === "elite";
    this.score += Math.round((elite ? RULES.eliteClearBonus : RULES.combatClearBonus) * difficultyDef(this.difficulty).score);
    this.credits += RULES.roomClearCredits;
    this.player.hp = Math.min(this.maxHp, this.player.hp + (elite ? 16 : 10));
    this.events.push({ type: "roomClear", room: this.roomType });
    this.roomPhase = "reward";
    this.chipOptions = this.rollChips(3);
    this.awaitingChoice = true;
    this.events.push({ type: "chipChoice", options: [...this.chipOptions] });
  }

  /** 进入下一层（层末 Boss 击破后由 UI 触发）。 */
  nextFloor(): boolean {
    if (!this.awaitingFloor || this.floor >= this.floorTotal) return false;
    this.awaitingFloor = false;
    this.floor += 1;
    this.curseNext = false;
    this.beginRoom("combat", 0);
    this.events.push({ type: "nextFloor", floor: this.floor });
    return true;
  }

  private rollChips(n: number): ChipId[] {
    const pool = CHIP_ORDER.filter((id) => !(id === "glass_cannon" && this.maxHp - 20 < 60));
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    return pool.slice(0, n);
  }

  /** 直接获得一枚芯片（不进入三选一）。 */
  private addChip(chip: ChipId): void {
    const prevMax = this.maxHp;
    this.chips.push(chip);
    this.mods = computeMods(this.chips);
    const newMax = this.maxHp;
    if (newMax > prevMax) this.player.hp = Math.min(newMax, this.player.hp + (newMax - prevMax));
    if (newMax < prevMax) this.player.hp = Math.min(this.player.hp, newMax);
    this.events.push({ type: "chipChosen", chip });
  }

  private grantRandomChip(): ChipId {
    const chip = this.rollChips(1)[0];
    this.addChip(chip);
    return chip;
  }

  /** 选择芯片（三选一）：应用加成并开启传送门。 */
  chooseChip(chip: ChipId): boolean {
    if (!this.awaitingChoice || !this.chipOptions.includes(chip)) return false;
    this.addChip(chip);
    this.awaitingChoice = false;
    this.chipOptions = [];
    this.roomPhase = "cleared";
    this.buildDoors();
    return true;
  }

  /** 事件房间：选择一个选项（0 或 1），结算效果并开启传送门。 */
  chooseEventOption(option: number): boolean {
    if (!this.awaitingEvent || !this.eventId) return false;
    const id = this.eventId;
    let ok = false;
    if (option === 0) {
      switch (id) {
        case "gambler": {
          const cost = Math.min(25, Math.max(0, this.player.hp - 1));
          this.player.hp -= cost;
          this.grantRandomChip();
          ok = true;
          break;
        }
        case "recycler": {
          const w = this.weapon;
          const r = rerollRarity(this.floor, this.rng);
          w.rarity = r;
          w.affixes = rollAffixes(r, this.rng);
          ok = true;
          break;
        }
        case "medbay": {
          const heal = Math.min(30, this.maxHp - this.player.hp);
          this.player.hp += heal;
          this.events.push({ type: "heal", amount: heal });
          ok = true;
          break;
        }
        case "rift_bet": {
          this.grantRandomChip();
          this.curseNext = true;
          ok = true;
          break;
        }
      }
    } else if (option === 1) {
      switch (id) {
        case "gambler":
          ok = true;
          break;
        case "recycler":
          this.credits += 45;
          ok = true;
          break;
        case "medbay":
          this.bonusMaxHp += 10;
          this.player.hp = Math.min(this.maxHp, this.player.hp + 10);
          this.events.push({ type: "heal", amount: 10 });
          ok = true;
          break;
        case "rift_bet":
          this.credits += 70;
          ok = true;
          break;
      }
    }
    if (!ok) return false;
    this.awaitingEvent = false;
    this.eventId = null;
    this.roomPhase = "cleared";
    this.buildDoors();
    this.events.push({ type: "eventResolved", id, option });
    return true;
  }

  // --------------------------------------------------------------- 刷怪点 ---

  private pickSpawnPoint(radius: number): { x: number; z: number } {
    const p = this.player;
    const valid = SPAWN_POINTS.filter((s) => {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      return d >= RULES.spawnMinDist && !circleCollides(s.x, s.z, radius + 0.25, this.colliders);
    });
    const pool = valid.length ? valid : SPAWN_POINTS;
    if (valid.length) return pool[Math.floor(this.rng() * pool.length) % pool.length];
    let best = pool[0];
    let bestD = -1;
    for (const s of pool) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d > bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  private hpScale(): number {
    return (1 + 0.25 * (this.floor - 1)) * difficultyDef(this.difficulty).hp * this.roomCurseMult;
  }

  private dmgScale(): number {
    return (1 + 0.15 * (this.floor - 1)) * difficultyDef(this.difficulty).dmg;
  }

  private spawnEnemy(type: EnemyType, elite = false, atX?: number, atZ?: number): EnemyState {
    const def = ENEMIES[type];
    let sx: number;
    let sz: number;
    if (atX !== undefined && atZ !== undefined) {
      [sx, sz] = resolveCircle(atX, atZ, def.radius, type === "wisp" ? this.flyColliders : this.colliders);
    } else if (def.boss) {
      sx = 0;
      sz = -9.0;
    } else {
      const pt = this.pickSpawnPoint(def.radius);
      sx = pt.x;
      sz = pt.z;
    }
    const p = this.player;
    const hpMult = elite ? RULES.eliteHpMult : 1;
    const e: EnemyState = {
      id: this.nextId++,
      type,
      x: sx,
      y: def.hoverY,
      z: sz,
      vx: 0,
      vz: 0,
      yaw: Math.atan2(-(p.x - sx), -(p.z - sz)),
      hp: def.maxHp * hpMult * this.hpScale(),
      maxHp: def.maxHp * hpMult * this.hpScale(),
      state: type === "striker" || type === "bulwark" || type === "crawler" ? "chase" : "move",
      stateT: 0,
      stateAge: 0,
      attackCd: def.boss ? 1.3 : 0.7 + this.rng() * 0.9,
      strafeDir: this.rng() < 0.5 ? 1 : -1,
      strafeT: 1.4 + this.rng() * 1.6,
      burstLeft: 0,
      burstT: 0,
      flash: 0,
      stagger: 0,
      spawnT: 0,
      dead: false,
      deadT: 0,
      elite,
      shield: def.shieldHp * (elite ? 1.5 : 1),
      shieldBroken: false,
      attackIdx: 0,
      phase2: false,
    };
    this.enemies.push(e);
    this.events.push({ type: "spawn", enemy: type });
    if (def.boss) this.events.push({ type: "bossSpawn", boss: type as BossType });
    return e;
  }

  // --------------------------------------------------------------- 敌人 ---

  private setState(e: EnemyState, state: EnemyState["state"], t: number): void {
    e.state = state;
    e.stateT = t;
    e.stateAge = 0;
  }

  private dmgOf(e: EnemyState): number {
    return ENEMIES[e.type].damage * this.dmgScale() * (e.elite ? 1.25 : 1);
  }

  private speedOf(e: EnemyState): number {
    return ENEMIES[e.type].speed * (e.elite ? RULES.eliteSpeedMult : 1);
  }

  private updateEnemies(h: number): void {
    for (const e of this.enemies) {
      e.spawnT = Math.min(1, e.spawnT + h * 3.5);
      e.flash = Math.max(0, e.flash - h);
      if (e.dead) {
        e.deadT -= h;
        continue;
      }
      e.stateAge += h;
      e.stagger = Math.max(0, e.stagger - h);
      if (e.stagger > 0) {
        e.vx = damp(e.vx, 0, 7, h);
        e.vz = damp(e.vz, 0, 7, h);
        this.moveEnemy(e, e.vx, e.vz, h);
        continue;
      }
      switch (e.type) {
        case "striker":
          this.updateStriker(e, h);
          break;
        case "gunner":
          this.updateGunner(e, h);
          break;
        case "bulwark":
          this.updateBulwark(e, h);
          break;
        case "wisp":
          this.updateWisp(e, h);
          break;
        case "crawler":
          this.updateCrawler(e, h);
          break;
        case "sentinel":
          this.updateBoss(e, h);
          break;
        case "reaper":
          this.updateReaper(e, h);
          break;
        case "core":
          this.updateCore(e, h);
          break;
      }
    }
    if (this.enemies.length) this.enemies = this.enemies.filter((e) => !(e.dead && e.deadT <= 0));

    // 玩家与敌人碰撞：普通敌人被推开，Boss 反过来推开玩家
    const p = this.player;
    for (const e of this.enemies) {
      if (e.dead || e.type === "wisp") continue;
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const d = Math.hypot(dx, dz);
      const min = ENEMIES[e.type].radius + PLAYER.radius;
      if (d >= min || d <= 1e-4) continue;
      if (ENEMIES[e.type].boss) {
        const push = min - d;
        const [rx, rz] = resolveCircle(p.x - (dx / d) * push, p.z - (dz / d) * push, PLAYER.radius, this.colliders);
        p.x = rx;
        p.z = rz;
      } else {
        const push = min - d;
        const [rx, rz] = resolveCircle(e.x + (dx / d) * push, e.z + (dz / d) * push, ENEMIES[e.type].radius, this.colliders);
        e.x = rx;
        e.z = rz;
      }
    }
  }

  private moveEnemy(e: EnemyState, vx: number, vz: number, h: number, colliders: readonly Collider[] = this.colliders): void {
    const radius = ENEMIES[e.type].radius;
    const [rx, rz] = resolveCircle(e.x + vx * h, e.z + vz * h, radius, colliders);
    e.x = rx;
    e.z = rz;
  }

  private facePlayer(e: EnemyState, h: number, rate: number): { dist: number; dirX: number; dirZ: number; toYaw: number } {
    const p = this.player;
    const px = p.x - e.x;
    const pz = p.z - e.z;
    const dist = Math.hypot(px, pz) || 1e-4;
    const toYaw = Math.atan2(-px, -pz);
    e.yaw += angleDelta(e.yaw, toYaw) * Math.min(1, h * rate);
    return { dist, dirX: px / dist, dirZ: pz / dist, toYaw };
  }

  private updateStriker(e: EnemyState, h: number): void {
    const def = ENEMIES.striker;
    const { dist, dirX, dirZ, toYaw } = this.facePlayer(e, h, 8);
    const speed = this.speedOf(e);
    if (e.state === "chase") {
      if (dist < def.strikeDist) {
        this.setState(e, "windup", def.windup);
        e.vx = 0;
        e.vz = 0;
      } else {
        e.vx = damp(e.vx, dirX * speed, 8, h);
        e.vz = damp(e.vz, dirZ * speed, 8, h);
        this.moveEnemy(e, e.vx, e.vz, h);
      }
    } else if (e.state === "windup") {
      e.stateT -= h;
      this.moveEnemy(e, dirX * 0.55, dirZ * 0.55, h);
      if (e.stateT <= 0) {
        const facing = Math.abs(angleDelta(e.yaw, toYaw));
        if (dist <= def.strikeDist + 0.35 && facing < 1.0) this.damagePlayer(this.dmgOf(e), e.x, e.z);
        e.vx = dirX * 7.5;
        e.vz = dirZ * 7.5;
        this.setState(e, "recover", def.recover);
        this.spawnSparks(e.x + dirX * 0.6, 1.0, e.z + dirZ * 0.6, dirX * 0.6, 0.25, dirZ * 0.6, 0xff8a3d, 5, 3);
      }
    } else {
      e.stateT -= h;
      e.vx = damp(e.vx, 0, 10, h);
      e.vz = damp(e.vz, 0, 10, h);
      this.moveEnemy(e, e.vx, e.vz, h);
      if (e.stateT <= 0) this.setState(e, "chase", 0);
    }
  }

  private updateBulwark(e: EnemyState, h: number): void {
    const def = ENEMIES.bulwark;
    const { dist, dirX, dirZ, toYaw } = this.facePlayer(e, h, 5);
    const speed = this.speedOf(e);
    if (e.state === "chase") {
      if (dist < def.strikeDist) {
        this.setState(e, "windup", def.windup);
        e.vx = 0;
        e.vz = 0;
      } else {
        e.vx = damp(e.vx, dirX * speed, 6, h);
        e.vz = damp(e.vz, dirZ * speed, 6, h);
        this.moveEnemy(e, e.vx, e.vz, h);
      }
    } else if (e.state === "windup") {
      e.stateT -= h;
      this.moveEnemy(e, dirX * 0.4, dirZ * 0.4, h);
      if (e.stateT <= 0) {
        const facing = Math.abs(angleDelta(e.yaw, toYaw));
        if (dist <= def.strikeDist + 0.5 && facing < 1.1) this.damagePlayer(this.dmgOf(e), e.x, e.z);
        e.vx = dirX * 5.2;
        e.vz = dirZ * 5.2;
        this.setState(e, "recover", def.recover);
        this.spawnSparks(e.x + dirX * 0.9, 0.5, e.z + dirZ * 0.9, dirX * 0.5, 0.5, dirZ * 0.5, 0xffb454, 10, 3.6);
      }
    } else {
      e.stateT -= h;
      e.vx = damp(e.vx, 0, 8, h);
      e.vz = damp(e.vz, 0, 8, h);
      this.moveEnemy(e, e.vx, e.vz, h);
      if (e.stateT <= 0) this.setState(e, "chase", 0);
    }
  }

  private updateCrawler(e: EnemyState, h: number): void {
    const def = ENEMIES.crawler;
    const { dist, dirX, dirZ } = this.facePlayer(e, h, 10);
    const speed = this.speedOf(e);
    if (e.state === "chase") {
      if (dist < def.strikeDist) {
        this.setState(e, "windup", def.windup);
        e.vx = 0;
        e.vz = 0;
      } else {
        e.vx = damp(e.vx, dirX * speed, 10, h);
        e.vz = damp(e.vz, dirZ * speed, 10, h);
        this.moveEnemy(e, e.vx, e.vz, h);
      }
    } else if (e.state === "windup") {
      e.stateT -= h;
      this.moveEnemy(e, dirX * 0.6, dirZ * 0.6, h);
      if (e.stateT <= 0) {
        const ex = e.x;
        const ez = e.z;
        this.killEnemy(e, false, true);
        this.crawlerExplode(ex, ez, false);
      }
    }
  }

  private updateWisp(e: EnemyState, h: number): void {
    const def = ENEMIES.wisp;
    const { dist, dirX, dirZ, toYaw } = this.facePlayer(e, h, 7);
    const speed = this.speedOf(e);
    e.attackCd = Math.max(0, e.attackCd - h);

    if (e.state === "move") {
      e.strafeT -= h;
      if (e.strafeT <= 0) {
        e.strafeDir *= -1;
        e.strafeT = 2.2 + this.rng() * 2.2;
      }
      const radial = dist > def.prefMax ? 1 : dist < def.prefMin ? -1 : 0;
      let tx = radial * dirX + -dirZ * e.strafeDir;
      let tz = radial * dirZ + dirX * e.strafeDir;
      const tl = Math.hypot(tx, tz) || 1;
      tx = (tx / tl) * speed;
      tz = (tz / tl) * speed;
      e.vx = damp(e.vx, tx, 6, h);
      e.vz = damp(e.vz, tz, 6, h);
      const bx = e.x;
      const bz = e.z;
      this.moveEnemy(e, e.vx, e.vz, h, this.flyColliders);
      if (Math.hypot(e.x - bx, e.z - bz) < 0.3 * speed * h) {
        e.strafeDir *= -1;
        e.strafeT = 1.6 + this.rng();
      }
      const los = !segmentBlocked(e.x, e.z, this.player.x, this.player.z, this.sightColliders);
      if (los && dist < 15 && e.attackCd <= 0) {
        this.setState(e, "aim", def.aimTime);
        e.vx = 0;
        e.vz = 0;
      }
    } else if (e.state === "aim") {
      e.stateT -= h;
      e.yaw += angleDelta(e.yaw, toYaw) * Math.min(1, h * 6);
      if (e.stateT <= 0) {
        this.wispShoot(e);
        this.setState(e, "move", 0);
        e.attackCd = def.cooldown * (e.elite ? 0.75 : 1);
      }
    } else {
      e.stateT -= h;
      this.moveEnemy(e, dirX * 0.4, dirZ * 0.4, h, this.flyColliders);
      if (e.stateT <= 0) this.setState(e, "move", 0);
    }
  }

  private wispShoot(e: EnemyState): void {
    const def = ENEMIES.wisp;
    const p = this.player;
    const ox = e.x;
    const oy = e.y + 0.05;
    const oz = e.z;
    let dx = p.x - ox;
    let dy = p.y + 1.0 - oy;
    let dz = p.z - oz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    const yawJit = (this.rng() - 0.5) * 0.06;
    const cs = Math.cos(yawJit);
    const sn = Math.sin(yawJit);
    const jx = dx * cs - dz * sn;
    const jz = dx * sn + dz * cs;
    const speed = def.projectileSpeed;
    this.projectiles.push({
      id: this.nextId++,
      x: ox,
      y: oy,
      z: oz,
      vx: jx * speed,
      vy: dy * speed,
      vz: jz * speed,
      dmg: this.dmgOf(e),
      life: 4,
      homing: false,
      turnRate: 0,
      radius: 0.14,
      color: 0xc9a8ff,
    });
    this.tracers.push({ x1: ox, y1: oy, z1: oz, x2: ox + jx * 1.4, y2: oy + dy * 1.4, z2: oz + jz * 1.4, t: 0, life: 0.05, enemy: true, color: 0xc9a8ff });
    this.events.push({ type: "enemyShoot" });
  }

  private updateGunner(e: EnemyState, h: number): void {
    const def = ENEMIES.gunner;
    const { dist, dirX, dirZ, toYaw } = this.facePlayer(e, h, 7);
    const rightX = Math.cos(e.yaw);
    const rightZ = -Math.sin(e.yaw);
    const los = !segmentBlocked(e.x, e.z, this.player.x, this.player.z, this.sightColliders);
    const speed = this.speedOf(e);
    e.attackCd = Math.max(0, e.attackCd - h);

    if (e.state === "move") {
      e.strafeT -= h;
      if (e.strafeT <= 0) {
        e.strafeDir *= -1;
        e.strafeT = 1.6 + this.rng() * 1.8;
      }
      let mvx = 0;
      let mvz = 0;
      if (!los || dist > def.prefMax) {
        mvx = dirX * speed;
        mvz = dirZ * speed;
      } else if (dist < def.prefMin) {
        mvx = -dirX * speed * 0.9;
        mvz = -dirZ * speed * 0.9;
      } else {
        mvx = rightX * e.strafeDir * 2.0;
        mvz = rightZ * e.strafeDir * 2.0;
      }
      const beforeX = e.x;
      const beforeZ = e.z;
      e.vx = damp(e.vx, mvx, 9, h);
      e.vz = damp(e.vz, mvz, 9, h);
      this.moveEnemy(e, e.vx, e.vz, h);
      const wantMove = Math.hypot(mvx, mvz) > 0.1;
      const moved = Math.hypot(e.x - beforeX, e.z - beforeZ);
      if (wantMove && moved < Math.hypot(mvx, mvz) * h * 0.25) {
        e.strafeDir *= -1;
        e.strafeT = 1.2 + this.rng();
      }
      if (los && dist < 18 && e.attackCd <= 0) {
        this.setState(e, "aim", def.aimTime);
      }
    } else if (e.state === "aim") {
      e.stateT -= h;
      e.yaw += angleDelta(e.yaw, toYaw) * Math.min(1, h * 5);
      this.moveEnemy(e, rightX * e.strafeDir * 0.45, rightZ * e.strafeDir * 0.45, h);
      if (e.stateT <= 0) {
        this.setState(e, "burst", 0);
        e.burstLeft = def.burst;
        e.burstT = 0;
      }
    } else if (e.state === "burst") {
      e.burstT -= h;
      if (e.burstT <= 0) {
        this.gunnerShoot(e);
        e.burstLeft -= 1;
        e.burstT = def.burstInterval;
        if (e.burstLeft <= 0) {
          this.setState(e, "move", 0);
          e.attackCd = def.cooldown * (e.elite ? 0.8 : 1);
        }
      }
    } else {
      e.stateT -= h;
      if (e.stateT <= 0) this.setState(e, "move", 0);
    }
  }

  private gunnerShoot(e: EnemyState): void {
    const def = ENEMIES.gunner;
    const p = this.player;
    const fx = -Math.sin(e.yaw);
    const fz = -Math.cos(e.yaw);
    const ox = e.x + fx * 0.55;
    const oy = 1.38;
    const oz = e.z + fz * 0.55;
    let dx = p.x - ox;
    let dy = p.y + 1.05 - oy;
    let dz = p.z - oz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    const yawJit = (this.rng() - 0.5) * 0.1;
    const cs = Math.cos(yawJit);
    const sn = Math.sin(yawJit);
    const jx = dx * cs - dz * sn;
    const jz = dx * sn + dz * cs;
    const speed = def.projectileSpeed;
    this.projectiles.push({
      id: this.nextId++,
      x: ox,
      y: oy,
      z: oz,
      vx: jx * speed,
      vy: dy * speed,
      vz: jz * speed,
      dmg: this.dmgOf(e),
      life: 4,
      homing: false,
      turnRate: 0,
      radius: RULES.bulletRadius,
      color: 0xffb454,
    });
    this.tracers.push({ x1: ox, y1: oy, z1: oz, x2: ox + jx * 1.6, y2: oy + dy * 1.6, z2: oz + jz * 1.6, t: 0, life: 0.05, enemy: true, color: 0xffb454 });
    this.spawnSparks(ox, oy, oz, jx * 0.6, 0.1, jz * 0.6, 0xffb454, 3, 2);
    this.events.push({ type: "enemyShoot" });
  }

  // ----------------------------------------------------------- Boss 1: 哨兵 ---

  private updateBoss(e: EnemyState, h: number): void {
    const def = ENEMIES.sentinel;
    const { dist, dirX, dirZ, toYaw } = this.facePlayer(e, h, 2.4);
    const phaseSpd = e.phase2 ? 1.35 : 1;

    if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
      e.phase2 = true;
      this.events.push({ type: "bossPhase" });
      this.spawnSparks(e.x, e.y + 2.2, e.z, 0, 0.8, 0, 0xff5f3a, 26, 5.2);
      this.spawnEnemy("wisp", false, e.x - 2.8, e.z + 1.5);
      this.spawnEnemy("wisp", false, e.x + 2.8, e.z + 1.5);
      this.spawnEnemy("crawler", false, e.x, e.z + 3.2);
    }

    const rightX = Math.cos(e.yaw);
    const rightZ = -Math.sin(e.yaw);

    switch (e.state) {
      case "move": {
        e.attackCd = Math.max(0, e.attackCd - h);
        let mvx = 0;
        let mvz = 0;
        if (dist > def.prefMax + 1.5) {
          mvx = dirX * def.speed * phaseSpd;
          mvz = dirZ * def.speed * phaseSpd;
        } else if (dist < def.prefMin - 1.5) {
          mvx = -dirX * def.speed * 0.6;
          mvz = -dirZ * def.speed * 0.6;
        } else {
          mvx = rightX * e.strafeDir * 1.1;
          mvz = rightZ * e.strafeDir * 1.1;
        }
        e.vx = damp(e.vx, mvx, 5, h);
        e.vz = damp(e.vz, mvz, 5, h);
        this.moveEnemy(e, e.vx, e.vz, h);
        if (e.attackCd <= 0) {
          const pattern: EnemyState["state"][] = e.phase2 ? ["aim", "windup", "cast", "aim", "windup"] : ["aim", "windup", "cast"];
          const next = pattern[e.attackIdx % pattern.length];
          e.attackIdx += 1;
          if (next === "aim") this.setState(e, "aim", def.aimTime * (e.phase2 ? 0.8 : 1));
          else if (next === "windup") this.setState(e, "windup", def.windup * (e.phase2 ? 0.8 : 1));
          else this.setState(e, "cast", 0.55);
        }
        break;
      }
      case "aim":
        e.stateT -= h;
        e.yaw += angleDelta(e.yaw, toYaw) * Math.min(1, h * 4);
        if (e.stateT <= 0) {
          this.setState(e, "burst", 0);
          e.burstLeft = e.phase2 ? 18 : 14;
          e.burstT = 0;
        }
        break;
      case "burst":
        e.burstT -= h;
        if (e.burstT <= 0) {
          this.bossGatling(e);
          e.burstLeft -= 1;
          e.burstT = def.burstInterval;
          if (e.burstLeft <= 0) this.setState(e, "recover", def.recover);
        }
        break;
      case "cast":
        e.stateT -= h;
        if (e.stateT <= 0) {
          this.bossMissiles(e, e.phase2 ? 6 : 4);
          this.setState(e, "recover", def.recover);
        }
        break;
      case "windup":
        e.stateT -= h;
        if (e.stateT <= 0) {
          if (dist < 5.4) this.damagePlayer(this.dmgOf(e), e.x, e.z);
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            this.spawnSparks(e.x + Math.cos(a) * 2.2, 0.5, e.z + Math.sin(a) * 2.2, Math.cos(a) * 0.8, 0.5, Math.sin(a) * 0.8, 0xffb454, 2, 3.6);
          }
          this.events.push({ type: "explode" });
          this.setState(e, "recover", 1.0);
        }
        break;
      case "recover":
        e.stateT -= h;
        if (e.stateT <= 0) {
          this.setState(e, "move", 0);
          e.attackCd = def.cooldown * (e.phase2 ? 0.6 : 1);
        }
        break;
      default:
        this.setState(e, "move", 0);
        break;
    }
  }

  private bossGatling(e: EnemyState): void {
    const def = ENEMIES.sentinel;
    const p = this.player;
    const fx = -Math.sin(e.yaw);
    const fz = -Math.cos(e.yaw);
    const rx = Math.cos(e.yaw);
    const rz = -Math.sin(e.yaw);
    const ox = e.x + fx * 1.3 + rx * 0.9;
    const oy = 2.5;
    const oz = e.z + fz * 1.3 + rz * 0.9;
    let dx = p.x - ox;
    let dy = p.y + 1.0 - oy;
    let dz = p.z - oz;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl;
    dy /= dl;
    dz /= dl;
    const yawJit = (this.rng() - 0.5) * 0.2;
    const cs = Math.cos(yawJit);
    const sn = Math.sin(yawJit);
    const jx = dx * cs - dz * sn;
    const jz = dx * sn + dz * cs;
    const speed = def.projectileSpeed;
    this.projectiles.push({
      id: this.nextId++,
      x: ox,
      y: oy,
      z: oz,
      vx: jx * speed,
      vy: dy * speed,
      vz: jz * speed,
      dmg: (e.phase2 ? 10 : 9) * this.dmgScale(),
      life: 4,
      homing: false,
      turnRate: 0,
      radius: RULES.bulletRadius,
      color: 0xffb454,
    });
    this.tracers.push({ x1: ox, y1: oy, z1: oz, x2: ox + jx * 1.5, y2: oy + dy * 1.5, z2: oz + jz * 1.5, t: 0, life: 0.05, enemy: true, color: 0xffb454 });
    this.spawnSparks(ox, oy, oz, jx * 0.6, 0.1, jz * 0.6, 0xffb454, 3, 2.2);
    this.events.push({ type: "enemyShoot" });
  }

  private bossMissiles(e: EnemyState, count: number): void {
    const p = this.player;
    const fx = -Math.sin(e.yaw);
    const fz = -Math.cos(e.yaw);
    const rx = Math.cos(e.yaw);
    const rz = -Math.sin(e.yaw);
    for (let i = 0; i < count; i++) {
      const side = (i % 2 === 0 ? -1 : 1) * (0.9 + Math.floor(i / 2) * 0.35);
      const ox = e.x + rx * side - fx * 0.4;
      const oy = 3.4 - (i % 3) * 0.25;
      const oz = e.z + rz * side - fz * 0.4;
      let dx = p.x - ox;
      let dy = p.y + 1.0 - oy;
      let dz = p.z - oz;
      const dl = Math.hypot(dx, dy, dz) || 1;
      dx /= dl;
      dy /= dl;
      dz /= dl;
      const spreadAngle = (i - (count - 1) / 2) * 0.22;
      const cs = Math.cos(spreadAngle);
      const sn = Math.sin(spreadAngle);
      let vx = (dx * cs - dz * sn) * 8.5;
      let vz = (dx * sn + dz * cs) * 8.5;
      let vy = 7.5;
      const vl = Math.hypot(vx, vy, vz) || 1;
      const spd = 8.8;
      vx = (vx / vl) * spd;
      vy = (vy / vl) * spd;
      vz = (vz / vl) * spd;
      this.projectiles.push({
        id: this.nextId++,
        x: ox,
        y: oy,
        z: oz,
        vx,
        vy,
        vz,
        dmg: 14 * this.dmgScale(),
        life: 5,
        homing: true,
        turnRate: 2.1,
        radius: 0.3,
        color: 0xff5f6d,
      });
      this.spawnSparks(ox, oy, oz, 0, 0.4, 0, 0xffb454, 4, 2.6);
    }
    this.events.push({ type: "enemyShoot" });
  }

  // --------------------------------------------------------- Boss 2: 收割者 ---

  private updateReaper(e: EnemyState, h: number): void {
    const def = ENEMIES.reaper;
    const { dist, dirX, dirZ, toYaw } = this.facePlayer(e, h, 6);
    const phaseSpd = e.phase2 ? 1.25 : 1;

    if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
      e.phase2 = true;
      this.events.push({ type: "bossPhase" });
      this.spawnSparks(e.x, e.y + 1.6, e.z, 0, 0.8, 0, 0xff7a3a, 26, 5.4);
    }

    switch (e.state) {
      case "move": {
        e.attackCd = Math.max(0, e.attackCd - h);
        if (dist > def.prefMax) {
          e.vx = damp(e.vx, dirX * def.speed * phaseSpd, 8, h);
          e.vz = damp(e.vz, dirZ * def.speed * phaseSpd, 8, h);
        } else {
          e.vx = damp(e.vx, 0, 8, h);
          e.vz = damp(e.vz, 0, 8, h);
        }
        this.moveEnemy(e, e.vx, e.vz, h);
        if (e.attackCd <= 0) {
          const pattern: EnemyState["state"][] = e.phase2 ? ["aim", "windup", "cast", "aim", "windup"] : ["aim", "windup"];
          const next = pattern[e.attackIdx % pattern.length];
          e.attackIdx += 1;
          if (next === "aim") this.setState(e, "aim", def.aimTime * (e.phase2 ? 0.8 : 1));
          else if (next === "windup") this.setState(e, "windup", def.windup * (e.phase2 ? 0.8 : 1));
          else this.setState(e, "cast", 0.55);
        }
        break;
      }
      case "aim": // 瞬影突刺蓄力
        e.stateT -= h;
        e.yaw += angleDelta(e.yaw, toYaw) * Math.min(1, h * 6);
        if (e.stateT <= 0) {
          this.reaperDash(e);
          this.setState(e, "recover", def.recover * (e.phase2 ? 0.7 : 1));
        }
        break;
      case "windup": // 旋风斩
        e.stateT -= h;
        if (e.stateT <= 0) {
          if (dist < 4.6) this.damagePlayer(this.dmgOf(e) * (e.phase2 ? 1.15 : 1), e.x, e.z);
          for (let i = 0; i < 14; i++) {
            const a = (i / 14) * Math.PI * 2;
            this.spawnSparks(e.x + Math.cos(a) * 2.0, 0.7, e.z + Math.sin(a) * 2.0, Math.cos(a) * 0.9, 0.4, Math.sin(a) * 0.9, 0xff8a3a, 2, 4.0);
          }
          this.events.push({ type: "explode" });
          this.setState(e, "recover", def.recover + 0.15);
        }
        break;
      case "cast": // 召唤自爆虫
        e.stateT -= h;
        if (e.stateT <= 0) {
          this.spawnEnemy("crawler", false, e.x - 1.8, e.z + 1.6);
          this.spawnEnemy("crawler", false, e.x + 1.8, e.z + 1.6);
          this.spawnSparks(e.x, 1.2, e.z, 0, 0.6, 0, 0xff8a3a, 14, 4.2);
          this.setState(e, "recover", def.recover);
        }
        break;
      case "recover":
        e.stateT -= h;
        e.vx = damp(e.vx, 0, 10, h);
        e.vz = damp(e.vz, 0, 10, h);
        this.moveEnemy(e, e.vx, e.vz, h);
        if (e.stateT <= 0) {
          this.setState(e, "move", 0);
          e.attackCd = def.cooldown * (e.phase2 ? 0.6 : 1);
        }
        break;
      default:
        this.setState(e, "move", 0);
        break;
    }
  }

  /** 收割者沿朝向瞬影突刺：路径 1.7m 内的玩家受伤，Boss 传送到终点。 */
  private reaperDash(e: EnemyState): void {
    const p = this.player;
    const fx = -Math.sin(e.yaw);
    const fz = -Math.cos(e.yaw);
    const startX = e.x;
    const startZ = e.z;
    const hitC = raycastColliders(startX, 1.2, startZ, fx, 0, fz, 9, this.colliders);
    const dashLen = hitC ? Math.max(1.5, hitC.t - 1.0) : 9;
    const tx = startX + fx * dashLen;
    const tz = startZ + fz * dashLen;
    const px = p.x - startX;
    const pz = p.z - startZ;
    const proj = clamp(px * fx + pz * fz, 0, dashLen);
    const cx = startX + fx * proj;
    const cz = startZ + fz * proj;
    if (proj > 0.3 && Math.hypot(p.x - cx, p.z - cz) < 1.8) {
      this.damagePlayer(this.dmgOf(e) * (e.phase2 ? 1.2 : 1), startX, startZ);
    }
    const [nx, nz] = resolveCircle(tx, tz, ENEMIES.reaper.radius, this.colliders);
    e.x = nx;
    e.z = nz;
    this.tracers.push({ x1: startX, y1: 1.4, z1: startZ, x2: nx, y2: 1.4, z2: nz, t: 0, life: 0.22, enemy: true, color: 0xff8a3a });
    for (let i = 0; i < 6; i++) {
      const k = i / 5;
      this.spawnSparks(startX + (nx - startX) * k, 0.8, startZ + (nz - startZ) * k, 0, 0.4, 0, 0xff8a3a, 4, 3.2);
    }
    this.events.push({ type: "dash" });
  }

  // --------------------------------------------------------- Boss 3: 主脑 ---

  private updateCore(e: EnemyState, h: number): void {
    const def = ENEMIES.core;
    const { dist, dirX, dirZ } = this.facePlayer(e, h, 1.4);
    const phaseSpd = e.phase2 ? 1.3 : 1;

    if (!e.phase2 && e.hp <= e.maxHp * 0.5) {
      e.phase2 = true;
      this.events.push({ type: "bossPhase" });
      this.spawnSparks(e.x, e.y + 2.0, e.z, 0, 0.8, 0, 0xc9a8ff, 30, 5.4);
    }

    switch (e.state) {
      case "move": {
        e.attackCd = Math.max(0, e.attackCd - h);
        const mv = dist > def.prefMax + 1 ? 1 : dist < 5 ? -0.6 : 0;
        e.vx = damp(e.vx, dirX * def.speed * phaseSpd * mv, 4, h);
        e.vz = damp(e.vz, dirZ * def.speed * phaseSpd * mv, 4, h);
        this.moveEnemy(e, e.vx, e.vz, h);
        if (e.attackCd <= 0) {
          const pattern: EnemyState["state"][] = e.phase2 ? ["aim", "windup", "cast", "aim", "windup", "aim"] : ["aim", "windup", "aim", "cast"];
          const next = pattern[e.attackIdx % pattern.length];
          e.attackIdx += 1;
          if (next === "aim") this.setState(e, "aim", def.aimTime);
          else if (next === "windup") this.setState(e, "windup", def.aimTime);
          else this.setState(e, "cast", 0.6);
        }
        break;
      }
      case "aim": // 环形弹幕蓄力
        e.stateT -= h;
        if (e.stateT <= 0) {
          this.setState(e, "burst", 0);
          e.burstLeft = e.phase2 ? 3 : 2;
          e.burstT = 0;
        }
        break;
      case "burst":
        e.burstT -= h;
        if (e.burstT <= 0) {
          this.coreRing(e);
          e.burstLeft -= 1;
          e.burstT = def.burstInterval;
          if (e.burstLeft <= 0) this.setState(e, "recover", def.recover);
        }
        break;
      case "windup": // 追踪光球
        e.stateT -= h;
        if (e.stateT <= 0) {
          this.coreHoming(e, e.phase2 ? 6 : 4);
          this.setState(e, "recover", def.recover);
        }
        break;
      case "cast": // 召唤浮游炮（场上最多 4 只）
        e.stateT -= h;
        if (e.stateT <= 0) {
          const wisps = this.enemies.filter((en) => en.type === "wisp" && !en.dead).length;
          const n = Math.min(2, Math.max(0, 4 - wisps));
          for (let i = 0; i < n; i++) this.spawnEnemy("wisp", false, e.x + (i === 0 ? -2.6 : 2.6), e.z + 1.8);
          this.spawnSparks(e.x, 1.6, e.z, 0, 0.6, 0, 0xc9a8ff, 14, 4.2);
          this.setState(e, "recover", def.recover);
        }
        break;
      case "recover":
        e.stateT -= h;
        if (e.stateT <= 0) {
          this.setState(e, "move", 0);
          e.attackCd = def.cooldown * (e.phase2 ? 0.65 : 1);
        }
        break;
      default:
        this.setState(e, "move", 0);
        break;
    }
  }

  private coreRing(e: EnemyState): void {
    const def = ENEMIES.core;
    const count = e.phase2 ? 16 : 12;
    const offset = e.attackIdx * 0.23 + e.burstLeft * 0.17;
    const speed = def.projectileSpeed;
    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2;
      this.projectiles.push({
        id: this.nextId++,
        x: e.x + Math.cos(a) * 1.2,
        y: 2.0,
        z: e.z + Math.sin(a) * 1.2,
        vx: Math.cos(a) * speed,
        vy: -0.55,
        vz: Math.sin(a) * speed,
        dmg: this.dmgOf(e),
        life: 3.6,
        homing: false,
        turnRate: 0,
        radius: 0.15,
        color: 0xc9a8ff,
      });
    }
    this.spawnSparks(e.x, 2.0, e.z, 0, 0.3, 0, 0xc9a8ff, 10, 4);
    this.events.push({ type: "enemyShoot" });
  }

  private coreHoming(e: EnemyState, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + this.rng() * 0.6;
      const ox = e.x + Math.cos(a) * 1.4;
      const oz = e.z + Math.sin(a) * 1.4;
      const spd = 6.5;
      this.projectiles.push({
        id: this.nextId++,
        x: ox,
        y: 2.0,
        z: oz,
        vx: Math.cos(a) * spd,
        vy: 1.2,
        vz: Math.sin(a) * spd,
        dmg: 12 * this.dmgScale(),
        life: 5.5,
        homing: true,
        turnRate: 1.55,
        radius: 0.26,
        color: 0xff5f6d,
      });
      this.spawnSparks(ox, 2.0, oz, 0, 0.4, 0, 0xff8a3a, 4, 2.6);
    }
    this.events.push({ type: "enemyShoot" });
  }

  // ----------------------------------------------------------- 弹道 / 碰撞 ---

  private updateProjectiles(h: number): void {
    const p = this.player;
    const kept: Projectile[] = [];
    for (const pr of this.projectiles) {
      if (pr.homing) {
        const spd = Math.hypot(pr.vx, pr.vy, pr.vz) || 1;
        let dx = pr.vx / spd;
        let dy = pr.vy / spd;
        let dz = pr.vz / spd;
        let tx = p.x - pr.x;
        let ty = p.y + 1.0 - pr.y;
        let tz = p.z - pr.z;
        const tl = Math.hypot(tx, ty, tz) || 1;
        tx /= tl;
        ty /= tl;
        tz /= tl;
        const dot = clamp(dx * tx + dy * ty + dz * tz, -1, 1);
        const ang = Math.acos(dot);
        if (ang > 1e-4) {
          const t = Math.min(1, (pr.turnRate * h) / ang);
          const s = Math.sin(ang) || 1;
          const ka = Math.sin((1 - t) * ang) / s;
          const kb = Math.sin(t * ang) / s;
          dx = dx * ka + tx * kb;
          dy = dy * ka + ty * kb;
          dz = dz * ka + tz * kb;
          const nl = Math.hypot(dx, dy, dz) || 1;
          dx /= nl;
          dy /= nl;
          dz /= nl;
          pr.vx = dx * spd;
          pr.vy = dy * spd;
          pr.vz = dz * spd;
        }
      }
      const spd = Math.hypot(pr.vx, pr.vy, pr.vz) || 1;
      const step = spd * h;
      const hit = raycastColliders(pr.x, pr.y, pr.z, pr.vx / spd, pr.vy / spd, pr.vz / spd, step, this.colliders);
      if (hit) {
        const t = hit.t;
        this.spawnSparks(pr.x + (pr.vx / spd) * t, pr.y + (pr.vy / spd) * t, pr.z + (pr.vz / spd) * t, -pr.vx / spd, 0.3, -pr.vz / spd, pr.color, pr.homing ? 9 : 4, pr.homing ? 3.4 : 2);
        if (pr.homing) this.events.push({ type: "explode" });
        continue;
      }
      pr.x += pr.vx * h;
      pr.y += pr.vy * h;
      pr.z += pr.vz * h;
      pr.life -= h;
      if (pr.life <= 0) continue;

      const dxp = pr.x - p.x;
      const dzp = pr.z - p.z;
      const rr = PLAYER.radius + pr.radius;
      if (pr.y > p.y + 0.05 && pr.y < p.y + PLAYER.height + 0.05 && dxp * dxp + dzp * dzp < rr * rr) {
        if (this.damagePlayer(pr.dmg, pr.x, pr.z)) {
          this.spawnSparks(pr.x, pr.y, pr.z, -pr.vx / spd, 0.3, -pr.vz / spd, pr.color, pr.homing ? 10 : 5, pr.homing ? 3.6 : 2.2);
          if (pr.homing) this.events.push({ type: "explode" });
          continue;
        }
        // 无敌帧（冲刺）穿过子弹
      }
      kept.push(pr);
    }
    this.projectiles = kept;
  }

  private separate(): void {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.type === "wisp" || ENEMIES[a.type].boss) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.type === "wisp" || ENEMIES[b.type].boss) continue;
        const min = ENEMIES[a.type].radius + ENEMIES[b.type].radius;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d >= min) continue;
        if (d < 1e-4) {
          dx = this.rng() - 0.5;
          dz = this.rng() - 0.5;
          d = Math.hypot(dx, dz) || 1;
        }
        const push = (min - d) / 2;
        const ux = dx / d;
        const uz = dz / d;
        [a.x, a.z] = resolveCircle(a.x - ux * push, a.z - uz * push, ENEMIES[a.type].radius, this.colliders);
        [b.x, b.z] = resolveCircle(b.x + ux * push, b.z + uz * push, ENEMIES[b.type].radius, this.colliders);
      }
    }
  }

  // ------------------------------------------------------------- 粒子 ---

  spawnSparks(x: number, y: number, z: number, nx: number, ny: number, nz: number, color: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= RULES.particleMax) this.particles.shift();
      const rx = this.rng() * 2 - 1;
      const ry = this.rng() * 2 - 1;
      const rz = this.rng() * 2 - 1;
      const s = speed * (0.3 + this.rng() * 0.7);
      const life = 0.14 + this.rng() * 0.24;
      this.particles.push({
        x,
        y,
        z,
        vx: nx * s + rx * speed * 0.7,
        vy: ny * s + ry * speed * 0.55 + speed * 0.25,
        vz: nz * s + rz * speed * 0.7,
        life,
        maxLife: life,
        size: 0.011 + this.rng() * 0.014,
        color,
        gravity: 9,
      });
    }
  }

  // ----------------------------------------------------------- 调试 / QA ---

  debugKillAll(): void {
    for (const e of this.enemies) {
      if (!e.dead) this.killEnemy(e, false);
    }
  }

  debugSpawn(type: EnemyType, x = 0, z = 3.4, elite = false): EnemyState {
    return this.spawnEnemy(type, elite, x, z);
  }
}

function rollRarityMeta(rarity: Rarity): number {
  // 避免把 config 里的对象表拖进引擎热路径的闭包，直接查表
  return RARITY_MULT[rarity];
}

const RARITY_MULT: Record<Rarity, number> = { common: 1, rare: 1.08, epic: 1.16, legendary: 1.25 };

const CHIP_LABEL: Record<ChipId, string> = {
  hollow_point: "强化弹头",
  weak_spots: "弱点分析",
  trigger: "快速扳机",
  extended_mag: "扩容弹匣",
  fast_hands: "快速换弹",
  adrenaline: "肾上腺素",
  phase_dash: "相位冲刺",
  nanoweave: "纳米装甲",
  vampiric: "击杀回血",
  volatile: "爆裂核心",
  glass_cannon: "玻璃大炮",
  light_step: "轻装",
};

export const engine = new GameEngine();
