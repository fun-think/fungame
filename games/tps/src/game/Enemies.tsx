import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameStore } from "../store/gameStore";
import {
  ARENA_HALF,
  findPath,
  hasClearWalk,
  hasLineOfSight,
  pointInObstacles,
  resolveCircleAgainstObstacles,
  SPAWN_POINTS,
  type NavPoint,
} from "./arenaData";
import { combat, type EnemyRuntime, type EnemyType } from "./combat";
import { spawnEffect } from "./effects";
import { sfx } from "./audio";
import { createAvatarController, Mannequin, VARIANT_SCALE, type AvatarController } from "./Mannequin";
import { rumble } from "./rumble";
import { spawnPickup } from "./pickups";

const GRUNT_MELEE = ["Melee_Unarmed_Punch", "Melee_Unarmed_Kick", "Melee_Unarmed_Smash"];
const WALK_VARIANTS = ["Walking_A", "Walking_B", "Walking_C"];
const RUN_VARIANTS = ["Running_A", "Running_B"];
const SHOOT_CLIPS: Record<EnemyType, string> = {
  grunt: "",
  gunner: "Ranged_2H_Shoot",
  archer: "Ranged_Bow_Release",
  mage: "Ranged_Magic_Shoot",
};
const SPAWN_CLIPS: Record<EnemyType, string> = {
  grunt: "",
  gunner: "Spawn_Ground",
  archer: "Spawn_Air",
  mage: "Skeletons_Awaken_Floor",
};
const SPAWN_GATE: Record<EnemyType, number> = { grunt: 0.6, gunner: 0.6, archer: 1, mage: 1.2 };
const PROJECTILE_COLORS: Record<EnemyType, string> = {
  grunt: "#ffb03a",
  gunner: "#ffb03a",
  archer: "#6effc2",
  mage: "#c58bff",
};
const PROJECTILE_SPEED: Record<EnemyType, number> = { grunt: 20, gunner: 20, archer: 27, mage: 14 };
const TINTS: Record<EnemyType, string> = {
  grunt: "#ff3b6b",
  gunner: "#ff9d3a",
  archer: "#4dffc3",
  mage: "#c58bff",
};

interface EnemyDef {
  speed: number;
  hp: number;
  damage: number;
  cooldown: number;
  radius: number;
  score: number;
  meleeRange: number;
  keepRange: number;
}

const DEFS: Record<EnemyType, EnemyDef> = {
  grunt: { speed: 3.5, hp: 30, damage: 7, cooldown: 1.15, radius: 0.5, score: 100, meleeRange: 1.9, keepRange: 0 },
  gunner: { speed: 2.6, hp: 45, damage: 8, cooldown: 1.9, radius: 0.5, score: 150, meleeRange: 0, keepRange: 11 },
  archer: { speed: 2.4, hp: 35, damage: 9, cooldown: 2.2, radius: 0.5, score: 180, meleeRange: 0, keepRange: 14 },
  mage: { speed: 2.2, hp: 60, damage: 13, cooldown: 2.8, radius: 0.5, score: 220, meleeRange: 0, keepRange: 12 },
};

interface EnemyState extends EnemyRuntime {
  pos: THREE.Vector3;
  yaw: number;
  hp: number;
  spawnT: number;
  walkPhase: number;
  attackCd: number;
  deathT: number;
  removed: boolean;
  stunT: number;
  meleeIndex: number;
  dodgeCd: number;
  dodgeT: number;
  dodgeX: number;
  dodgeZ: number;
  avatar: AvatarController;
  /** 寻路：绕墙、穿门用的路点队列 */
  path: NavPoint[];
  pathIndex: number;
  repathT: number;
  pathTargetX: number;
  pathTargetZ: number;
}

/** 返回敌人下一步要去的路点；能直接走到玩家时返回 null（走直线） */
function nextWaypoint(enemy: EnemyState, px: number, pz: number, dt: number): NavPoint | null {
  if (hasClearWalk(enemy.pos.x, enemy.pos.z, px, pz, 0.4)) {
    enemy.path = [];
    enemy.pathIndex = 0;
    return null;
  }
  enemy.repathT -= dt;
  const targetMoved = Math.hypot(px - enemy.pathTargetX, pz - enemy.pathTargetZ);
  if (enemy.path.length === 0 || enemy.repathT <= 0 || targetMoved > 1.6) {
    enemy.path = findPath(enemy.pos.x, enemy.pos.z, px, pz);
    enemy.pathIndex = 0;
    enemy.repathT = 0.7 + Math.random() * 0.4;
    enemy.pathTargetX = px;
    enemy.pathTargetZ = pz;
  }
  while (enemy.pathIndex < enemy.path.length - 1) {
    const wp = enemy.path[enemy.pathIndex];
    if (Math.hypot(wp.x - enemy.pos.x, wp.z - enemy.pos.z) < 0.65) enemy.pathIndex += 1;
    else break;
  }
  return enemy.path[enemy.pathIndex] ?? null;
}

interface Projectile {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  mesh: THREE.Mesh;
  damage: number;
}

let nextEnemyId = 1;

export function Enemies() {
  const [list, setList] = useState<EnemyState[]>([]);
  const listRef = useRef<EnemyState[]>([]);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    listRef.current = list;
  }, [list]);

  const projectileRef = useRef<Projectile[]>([]);
  const projectileGeo = useMemo(() => new THREE.SphereGeometry(0.17, 8, 8), []);
  const projectileMats = useMemo(
    () => ({
      gunner: new THREE.MeshBasicMaterial({ color: PROJECTILE_COLORS.gunner, toneMapped: false }),
      archer: new THREE.MeshBasicMaterial({ color: PROJECTILE_COLORS.archer, toneMapped: false }),
      mage: new THREE.MeshBasicMaterial({ color: PROJECTILE_COLORS.mage, toneMapped: false }),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      for (const projectile of projectileRef.current) scene.remove(projectile.mesh);
      projectileRef.current = [];
      projectileGeo.dispose();
      for (const material of Object.values(projectileMats)) material.dispose();
    };
  }, [scene, projectileGeo, projectileMats]);

  const waveNum = useRef(0);
  const queue = useRef<EnemyType[]>([]);
  const spawnTimer = useRef(0);
  const waveTimer = useRef(0);
  const betweenWaves = useRef(false);
  const started = useRef(false);
  const lastLeft = useRef(-1);

  const startWave = (wave: number) => {
    waveNum.current = wave;
    queue.current = buildWave(wave);
    spawnTimer.current = 0;
    betweenWaves.current = false;
    const store = useGameStore.getState();
    store.setWave(wave);
    store.setBanner(`WAVE ${wave}`);
    sfx.wave();
  };

  const spawnEnemy = (type: EnemyType) => {
    const player = combat.playerPos;
    let spawnX = 0;
    let spawnZ = -22;
    let bestDistance = -1;
    for (let i = 0; i < 6; i += 1) {
      const point = SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
      const x = point[0] + (Math.random() - 0.5) * 3;
      const z = point[1] + (Math.random() - 0.5) * 3;
      const distance = Math.hypot(x - player.x, z - player.z);
      if (distance > bestDistance) {
        bestDistance = distance;
        spawnX = x;
        spawnZ = z;
      }
    }
    const state = createEnemy(type, spawnX, spawnZ);
    if (SPAWN_CLIPS[type]) {
      state.avatar.oneShot = SPAWN_CLIPS[type];
      state.avatar.oneShotId += 1;
    }
    if (type === "archer") state.pos.y = 6;
    combat.enemies.set(state.id, state);
    const point = new THREE.Vector3(spawnX, 1, spawnZ);
    spawnEffect("death", point, point, TINTS[type], 0.45);
    setList((previous) => [...previous, state]);
  };

  const fireProjectile = (from: THREE.Vector3, damage: number, type: EnemyType) => {
    const target = combat.playerChest
      .clone()
      .add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 1.8,
          (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 1.8,
        ),
      );
    const direction = target.sub(from);
    if (direction.lengthSq() < 0.001) return;
    direction.normalize();

    const material = type === "archer" ? projectileMats.archer : type === "mage" ? projectileMats.mage : projectileMats.gunner;
    const mesh = new THREE.Mesh(projectileGeo, material);
    mesh.position.copy(from);
    mesh.scale.setScalar(type === "mage" ? 1.9 : type === "archer" ? 0.8 : 1);
    // 抛射物不参与 ecctrl 跟随相机的防穿墙射线检测
    mesh.userData.camExcludeCollision = true;
    scene.add(mesh);
    projectileRef.current.push({
      pos: from.clone(),
      vel: direction.multiplyScalar(PROJECTILE_SPEED[type]),
      life: 2.6,
      mesh,
      damage,
    });
    spawnEffect("muzzle", from, from, PROJECTILE_COLORS[type], 0.12);
  };

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const store = useGameStore.getState();

    if (!started.current) {
      if (store.phase !== "playing") return;
      started.current = true;
      startWave(1);
    }

    if (store.phase !== "playing") return;

    if (betweenWaves.current) {
      waveTimer.current -= dt;
      if (waveTimer.current <= 0) {
        startWave(waveNum.current + 1);
      }
    }

    if (queue.current.length > 0) {
      spawnTimer.current -= dt;
      if (spawnTimer.current <= 0) {
        spawnTimer.current = 0.55;
        const type = queue.current.shift();
        if (type) spawnEnemy(type);
      }
    }

    const enemies = listRef.current;
    let aliveCount = 0;
    let removedAny = false;

    for (const enemy of enemies) {
      if (enemy.removed) continue;
      const group = enemy.group;
      enemy.avatar.flash = Math.max(0, enemy.avatar.flash - dt * 5);

      if (!enemy.alive) {
        enemy.deathT += dt;
        if (enemy.deathT > 2.2) {
          enemy.removed = true;
          removedAny = true;
          combat.enemies.delete(enemy.id);
        }
        continue;
      }

      aliveCount += 1;
      enemy.spawnT += dt;
      if (enemy.type === "archer" && enemy.spawnT < 1) {
        enemy.pos.y = 6 * Math.max(0, 1 - enemy.spawnT);
      }
      const def = DEFS[enemy.type];
      const dx = combat.playerPos.x - enemy.pos.x;
      const dz = combat.playerPos.z - enemy.pos.z;
      const distance = Math.hypot(dx, dz) || 0.0001;
      const dirX = dx / distance;
      const dirZ = dz / distance;

      const moveTowardPlayer = (speed: number): void => {
        const waypoint = nextWaypoint(enemy, combat.playerPos.x, combat.playerPos.z, dt);
        let mx = dirX;
        let mz = dirZ;
        if (waypoint) {
          const wx = waypoint.x - enemy.pos.x;
          const wz = waypoint.z - enemy.pos.z;
          const wd = Math.hypot(wx, wz) || 1;
          mx = wx / wd;
          mz = wz / wd;
        }
        enemy.pos.x += mx * speed * dt;
        enemy.pos.z += mz * speed * dt;
      };

      enemy.attackCd -= dt;
      let moving = false;

      if (enemy.spawnT < SPAWN_GATE[enemy.type]) {
        // 出场动画期间保持原地
      } else if (enemy.stunT > 0) {
        enemy.stunT -= dt;
      } else if (enemy.type === "grunt") {
        enemy.dodgeCd -= dt;
        if (enemy.dodgeT > 0) {
          enemy.dodgeT -= dt;
          enemy.pos.x += enemy.dodgeX * 6 * dt;
          enemy.pos.z += enemy.dodgeZ * 6 * dt;
          moving = true;
        } else if (
          enemy.dodgeCd <= 0 &&
          distance > 3 &&
          distance < 12 &&
          Math.random() < dt * 0.5
        ) {
          enemy.dodgeCd = 2.4;
          enemy.dodgeT = 0.28;
          const side = Math.random() < 0.5 ? -1 : 1;
          enemy.dodgeX = -dirZ * side;
          enemy.dodgeZ = dirX * side;
          enemy.avatar.oneShot = side > 0 ? "Dodge_Right" : "Dodge_Left";
          enemy.avatar.oneShotId += 1;
        } else if (distance > def.meleeRange || combat.playerPos.y > 1.2) {
          // 玩家在二楼时近战够不到，只会贴近到楼梯下方
          moveTowardPlayer(def.speed);
          moving = true;
        } else if (enemy.attackCd <= 0) {
          enemy.attackCd = def.cooldown;
          enemy.avatar.oneShot = GRUNT_MELEE[enemy.meleeIndex % GRUNT_MELEE.length];
          enemy.meleeIndex += 1;
          enemy.avatar.oneShotId += 1;
          const blocking = combat.blocking;
          useGameStore.getState().damage(blocking ? Math.ceil(def.damage * 0.25) : def.damage);
          if (blocking) combat.blockHitId += 1;
          sfx.hurt();
          combat.shake = Math.min(0.4, combat.shake + 0.16);
          rumble(150, 0.55, 0.8);
          spawnEffect("impact", combat.playerChest, combat.playerChest, "#ff3355", 0.25);
        }
      } else {
        const los = hasLineOfSight(enemy.pos.x, enemy.pos.z, combat.playerPos.x, combat.playerPos.z);
        if (distance > def.keepRange || !los) {
          // 隔着墙 / 距离太远：沿 A* 路点绕过门洞与掩体接近玩家
          moveTowardPlayer(def.speed);
          moving = true;
        } else if (distance < def.keepRange - 3.5) {
          enemy.pos.x -= dirX * def.speed * 0.85 * dt;
          enemy.pos.z -= dirZ * def.speed * 0.85 * dt;
          moving = true;
        } else {
          enemy.pos.x += -dirZ * def.speed * 0.55 * dt;
          enemy.pos.z += dirX * def.speed * 0.55 * dt;
          moving = true;
        }
        if (enemy.attackCd <= 0 && distance < 26 && los) {
          enemy.attackCd = def.cooldown;
          enemy.avatar.oneShot = SHOOT_CLIPS[enemy.type];
          enemy.avatar.oneShotId += 1;
          fireProjectile(new THREE.Vector3(enemy.pos.x, 1.25, enemy.pos.z), def.damage, enemy.type);
          sfx.enemyShoot();
        }
      }

      enemy.yaw = Math.atan2(-dirX, -dirZ);

      for (const other of enemies) {
        if (other === enemy || !other.alive) continue;
        const ox = enemy.pos.x - other.pos.x;
        const oz = enemy.pos.z - other.pos.z;
        const distanceSq = ox * ox + oz * oz;
        const minDistance = 1.15;
        if (distanceSq > 0.0001 && distanceSq < minDistance * minDistance) {
          const d = Math.sqrt(distanceSq);
          const push = ((minDistance - d) / d) * 0.5;
          enemy.pos.x += ox * push;
          enemy.pos.z += oz * push;
        }
      }

      const resolved = resolveCircleAgainstObstacles(enemy.pos.x, enemy.pos.z, def.radius);
      enemy.pos.x = THREE.MathUtils.clamp(resolved.x, -ARENA_HALF + 1.6, ARENA_HALF - 1.6);
      enemy.pos.z = THREE.MathUtils.clamp(resolved.z, -ARENA_HALF + 1.6, ARENA_HALF - 1.6);
      enemy.walkPhase += dt * (moving ? def.speed * 2.4 : 1.6);
      enemy.avatar.state = moving ? (def.speed < 3 ? "walk" : "run") : "idle";
      enemy.avatar.timeScale = moving ? Math.min(1.6, def.speed / 3) : 1;

      if (group) {
        const spawnScale = Math.min(1, enemy.spawnT / 0.45);
        const eased = 1 - Math.pow(1 - spawnScale, 3);
        const bob = Math.sin(enemy.walkPhase * 2) * (moving ? 0.045 : 0.02);
        group.position.set(enemy.pos.x, enemy.pos.y + bob, enemy.pos.z);
        group.rotation.y += shortAngle(group.rotation.y, enemy.yaw) * Math.min(1, dt * 9);
        group.scale.setScalar(eased);
      }
    }

    if (removedAny) {
      setList((previous) => previous.filter((enemy) => !enemy.removed));
    }

    const left = aliveCount + queue.current.length;
    if (left !== lastLeft.current) {
      lastLeft.current = left;
      useGameStore.getState().setEnemiesLeft(left);
    }

    if (!betweenWaves.current && aliveCount === 0 && queue.current.length === 0) {
      betweenWaves.current = true;
      waveTimer.current = 2.6;
      useGameStore.getState().addScore(150 * Math.max(1, waveNum.current));
      useGameStore.getState().heal(12);
      useGameStore.getState().setBanner("WAVE CLEAR");
      sfx.wave();
    }

    const chest = combat.playerChest;
    for (let i = projectileRef.current.length - 1; i >= 0; i -= 1) {
      const projectile = projectileRef.current[i];
      projectile.life -= dt;
      projectile.pos.addScaledVector(projectile.vel, dt);
      projectile.mesh.position.copy(projectile.pos);

      const hitPlayer = projectile.pos.distanceToSquared(chest) < 0.85 * 0.85;
      const hitWorld = projectile.pos.y < 0.06 || pointInObstacles(projectile.pos.x, projectile.pos.y, projectile.pos.z);

      if (hitPlayer) {
        const blocking = combat.blocking;
        useGameStore
          .getState()
          .damage(blocking ? Math.ceil(projectile.damage * 0.25) : projectile.damage);
        if (blocking) combat.blockHitId += 1;
        sfx.hurt();
        combat.shake = Math.min(0.4, combat.shake + 0.18);
        rumble(160, 0.6, 0.85);
        spawnEffect("explosion", projectile.pos, projectile.pos, "#ff5a3d", 0.45);
      } else if (hitWorld) {
        spawnEffect("impact", projectile.pos, projectile.pos, "#ffb03a", 0.2);
      }

      if (hitPlayer || hitWorld || projectile.life <= 0) {
        scene.remove(projectile.mesh);
        projectileRef.current.splice(i, 1);
      }
    }
  });

  return (
    <group userData={{ camExcludeCollision: true }}>
      {list.map((enemy) => (
        <EnemyView key={enemy.id} state={enemy} />
      ))}
    </group>
  );
}

function EnemyView({ state }: { state: EnemyState }) {
  const controller = useMemo(() => ({ current: state.avatar }), [state.avatar]);
  const medium = state.type !== "grunt";

  return (
    <group
      ref={(group) => {
        state.group = group;
      }}
      position={[state.pos.x, state.pos.y, state.pos.z]}
      userData={{ enemyId: state.id, camExcludeCollision: true }}
    >
      <Mannequin
        variant={state.type === "grunt" ? "brute" : state.type}
        rig={medium ? "medium" : "large"}
        controller={controller}
        tint={TINTS[state.type]}
        scale={medium ? 0.82 * VARIANT_SCALE[state.type === "grunt" ? "brute" : state.type] : 0.5}
      />
    </group>
  );
}

function createEnemy(type: EnemyType, x: number, z: number): EnemyState {
  const def = DEFS[type];
  const avatar = createAvatarController();
  if (type === "grunt") {
    avatar.clips.idle = Math.random() < 0.4 ? "Idle_B" : "Idle_A";
  } else if (type === "archer") {
    avatar.clips.idle = Math.random() < 0.5 ? "Ranged_Bow_Idle" : "Ranged_Bow_Aiming_Idle";
    avatar.clips.walk = WALK_VARIANTS[Math.floor(Math.random() * WALK_VARIANTS.length)];
    avatar.clips.run = "Running_HoldingBow";
  } else if (type === "mage") {
    avatar.clips.idle = "Ranged_Magic_Spellcasting";
    avatar.clips.walk = WALK_VARIANTS[Math.floor(Math.random() * WALK_VARIANTS.length)];
    avatar.clips.run = RUN_VARIANTS[Math.floor(Math.random() * RUN_VARIANTS.length)];
  } else {
    avatar.clips.walk = WALK_VARIANTS[1 + Math.floor(Math.random() * 2)];
    avatar.clips.run = RUN_VARIANTS[Math.floor(Math.random() * RUN_VARIANTS.length)];
  }
  if (type !== "grunt") {
    avatar.clips.dead = Math.random() < 0.5 ? "Death_B" : "Death_A";
  }

  const state: EnemyState = {
    id: nextEnemyId,
    type,
    alive: true,
    group: null,
    pos: new THREE.Vector3(x, 0, z),
    yaw: 0,
    hp: def.hp,
    spawnT: 0,
    walkPhase: Math.random() * Math.PI * 2,
    attackCd: 0.8 + Math.random(),
    deathT: 0,
    removed: false,
    stunT: 0,
    meleeIndex: 0,
    dodgeCd: 1.6 + Math.random(),
    dodgeT: 0,
    dodgeX: 0,
    dodgeZ: 0,
    avatar,
    path: [],
    pathIndex: 0,
    repathT: 0,
    pathTargetX: x,
    pathTargetZ: z,
    takeDamage: () => {},
  };
  nextEnemyId += 1;

  state.takeDamage = (damage, point, headshot) => {
    if (!state.alive) return;
    state.hp -= damage;
    const dx = state.pos.x - combat.playerPos.x;
    const dz = state.pos.z - combat.playerPos.z;
    const distance = Math.hypot(dx, dz) || 1;
    const push = headshot ? 0.42 : 0.26;
    state.pos.x += (dx / distance) * push;
    state.pos.z += (dz / distance) * push;
    state.avatar.flash = 1;
    state.stunT = headshot ? 0.22 : 0.14;
    if (state.hp <= 0) {
      state.alive = false;
      state.deathT = 0;
      state.avatar.state = "dead";
      const store = useGameStore.getState();
      store.addKill(def.score + (headshot ? 50 : 0));
      sfx.enemyDeath();
      spawnEffect("death", point, point, TINTS[state.type], 0.55);
      if (Math.random() < 0.5) {
        spawnPickup(Math.random() < 0.4 ? "health" : "ammo", new THREE.Vector3(state.pos.x, 0.5, state.pos.z));
      }
    } else {
      state.avatar.oneShot = state.type !== "grunt" && Math.random() < 0.5 ? "Hit_B" : "Hit_A";
      state.avatar.oneShotId += 1;
    }
  };

  return state;
}

function buildWave(wave: number): EnemyType[] {
  const total = Math.min(3 + wave * 2, 16);
  const mages = wave < 5 ? 0 : Math.min(1 + Math.floor((wave - 5) / 3), 2);
  const archers = wave < 3 ? 0 : Math.min(1 + Math.floor((wave - 3) / 2), 3);
  const gunners = wave < 2 ? 0 : Math.min(1 + Math.floor(wave / 2), Math.ceil(total / 3));
  const grunts = Math.max(1, total - gunners - archers - mages);
  const types: EnemyType[] = [];
  for (let i = 0; i < grunts; i += 1) types.push("grunt");
  for (let i = 0; i < gunners; i += 1) types.push("gunner");
  for (let i = 0; i < archers; i += 1) types.push("archer");
  for (let i = 0; i < mages; i += 1) types.push("mage");
  for (let i = types.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = types[i];
    types[i] = types[j];
    types[j] = temp;
  }
  return types;
}

function shortAngle(from: number, to: number) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}
