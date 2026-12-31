import { Suspense, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  CARDS,
  COLS,
  LAWN_RIGHT,
  LEVELS,
  MOWER_X,
  ROWS,
  SPAWN_X,
  ZOMBIES,
  laneX,
  laneZ,
  plantRadius,
  zombieRadius,
} from "./config";
import { audio } from "./audio";
import { i18n } from "./i18n";
import { Effects, EXPLOSION_LIFE } from "./Effects";
import { CardThumbnails } from "./CardThumbnails";
import { Lawn } from "./Lawn";
import { Plants } from "./Plants";
import { Scenery } from "./Scenery";
import { Zombies } from "./Zombies";
import { newId, useGameStore } from "./store";
import type { PlantEntity, ZombieEntity } from "./types";

interface WaveRuntime {
  phase: "prepare" | "active";
  index: number;
  timer: number;
  startedAt: number;
  queue: { at: number; type: string }[];
  lastRows: number[];
}

interface Runtime {
  time: number;
  skyTimer: number;
  uiTimer: number;
  /** 场上僵尸偶尔发出的低吼间隔计时 */
  groanTimer: number;
  wave: WaveRuntime;
}

const makeRuntime = (): Runtime => ({
  time: 0,
  skyTimer: 6,
  uiTimer: 0,
  groanTimer: 4.5,
  wave: { phase: "prepare", index: 0, timer: 5, startedAt: 0, queue: [], lastRows: [] },
});

const GROANS = ["groan1", "groan2", "groan3"] as const;

/** 当前关卡的波次表。关卡在 start() 时就写进 store 了，这里直接读 */
const levelWaves = () => LEVELS[useGameStore.getState().level]?.waves ?? [];

function CameraRig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const fov = THREE.MathUtils.degToRad(40);
    const target = new THREE.Vector3(-1.4, 0.4, 2.6);
    const width = aspect < 1 ? 22 : 28;
    const distance = Math.max(
      17 / (2 * Math.tan(fov / 2)),
      width / (2 * Math.tan(fov / 2) * aspect)
    );
    camera.position.set(target.x, distance * 0.68, target.z + distance * 0.73);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  return null;
}

function Lights() {
  return (
    <>
      <hemisphereLight args={["#d9efff", "#4e7a2c", 0.9]} />
      <ambientLight intensity={0.3} />
      <directionalLight
        castShadow
        position={[-10, 20, 12]}
        intensity={2.4}
        color="#fff6dc"
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-26}
        shadow-camera-right={26}
        shadow-camera-top={26}
        shadow-camera-bottom={-26}
        shadow-camera-near={1}
        shadow-camera-far={70}
        shadow-bias={-0.0005}
      />
      <directionalLight position={[14, 10, 8]} intensity={0.5} color="#cfe4ff" />
    </>
  );
}

export function Game() {
  const runId = useGameStore((state) => state.runId);
  const runtime = useRef<Runtime>(makeRuntime());
  const lastRun = useRef(runId);

  if (lastRun.current !== runId) {
    lastRun.current = runId;
    runtime.current = makeRuntime();
  }

  const spawnZombie = (type: string) => {
    const def = ZOMBIES[type];
    if (!def) return;
    const rt = runtime.current;
    const rows = rt.wave.lastRows;
    let row = Math.floor(Math.random() * ROWS);
    if (rows.length >= 2 && rows[0] === row && rows[1] === row) {
      row = (row + 1 + Math.floor(Math.random() * (ROWS - 1))) % ROWS;
    }
    rows.unshift(row);
    if (rows.length > 2) rows.pop();

    const store = useGameStore.getState();
    const radius = zombieRadius(def.height);
    // 落点避开同排已有的僵尸/植物，避免从天而降时直接叠在别人身上（落地后仍有碰撞兜底）
    const isFree = (x: number) => {
      for (const plant of store.plants) {
        if (plant.row !== row || plant.hp <= 0) continue;
        if (Math.abs(x - plant.x) < plantRadius(CARDS[plant.defId]) + radius + 0.08) return false;
      }
      for (const other of store.zombies) {
        if (other.row !== row || other.state === "dead") continue;
        const otherRadius = zombieRadius(ZOMBIES[other.defId]?.height ?? 1.6);
        if (Math.abs(x - other.x) < otherRadius + radius + 0.08) return false;
      }
      return true;
    };
    const baseX = LAWN_RIGHT - Math.random() * 2; // 8.8 ~ 10.8
    let dropX = THREE.MathUtils.clamp(baseX, 9.3, 11.4);
    for (const offset of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4]) {
      const candidate = THREE.MathUtils.clamp(baseX + offset, 9.3, 11.4);
      if (isFree(candidate)) {
        dropX = candidate;
        break;
      }
    }

    const groan = GROANS[Math.floor(Math.random() * GROANS.length)];
    audio.sfx(groan, { rate: 0.86 + Math.random() * 0.28, gain: 0.8 });

    store.addZombie({
      id: newId(),
      defId: type,
      row,
      // 从天而降：落点在草坪最右一列附近（相机视野内），能完整看到下落到落地的过程
      x: dropX,
      z: laneZ(row),
      hp: def.hp,
      maxHp: def.hp,
      state: "fall",
      targetId: null,
      attackTimer: 0,
      deadTimer: 0,
      flash: 0,
      fallY: 11 + Math.random() * 1.5,
      fallSpeed: 0,
    });
  };

  // 仅 ?debug=1 时暴露的调试钩子：用于自动化 QA 批量摆放僵尸 / 查看状态
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("debug")) return;
    const api = {
      state: () => useGameStore.getState(),
      start: (level: number) => useGameStore.getState().start(level),
      spawn: (type: string, row = 2, x = 0, state: ZombieEntity["state"] = "walk") => {
        const def = ZOMBIES[type];
        if (!def) return false;
        useGameStore.getState().addZombie({
          id: newId(),
          defId: type,
          row,
          x,
          z: laneZ(row),
          hp: def.hp,
          maxHp: def.hp,
          state,
          targetId: null,
          attackTimer: 0,
          deadTimer: 0,
          flash: 0,
          fallY: 0,
          fallSpeed: 0,
        });
        return true;
      },
    };
    (window as unknown as { __zombie?: typeof api }).__zombie = api;
    return () => {
      delete (window as unknown as { __zombie?: typeof api }).__zombie;
    };
  }, []);

  const beginWave = () => {
    const rt = runtime.current;
    const waves = levelWaves();
    const def = waves[rt.wave.index];
    const store = useGameStore.getState();
    if (!def) {
      store.setVictory();
      return;
    }
    const number = rt.wave.index + 1;
    rt.wave.index = number;
    rt.wave.phase = "active";
    rt.wave.startedAt = rt.time;
    rt.wave.queue = def.zombies.map((type, index) => ({
      at: ((index + 0.5) * def.duration) / def.zombies.length,
      type,
    }));
    store.setWave(number);
    audio.sfx("wave");
    if (number === waves.length) audio.duck(1.4, 0.12);
    store.announce(
      number === waves.length
        ? i18n.t("announce.finalWave", { n: number })
        : i18n.t("announce.wave", { n: number })
    );
  };

  useFrame((_, rawDelta) => {
    const store = useGameStore.getState();
    if (store.status !== "playing") return;
    const dt = Math.min(rawDelta, 0.05);
    const rt = runtime.current;
    rt.time += dt;

    rt.skyTimer -= dt;
    if (rt.skyTimer <= 0) {
      rt.skyTimer = 8.5;
      const row = Math.floor(Math.random() * ROWS);
      const col = Math.floor(Math.random() * COLS);
      store.addSun({
        id: newId(),
        x: laneX(col) + (Math.random() - 0.5) * 1.1,
        y: 10.5,
        z: laneZ(row) + (Math.random() - 0.5) * 1.1,
        targetY: 0.42,
        value: 25,
        life: 15,
      });
    }

    if (rt.wave.phase === "prepare") {
      rt.wave.timer -= dt;
      if (rt.wave.timer <= 0) beginWave();
    } else {
      while (rt.wave.queue.length > 0 && rt.wave.queue[0].at <= rt.time - rt.wave.startedAt) {
        const next = rt.wave.queue.shift()!;
        spawnZombie(next.type);
      }
    }

    updatePlants(dt);
    updateProjectiles(dt);
    if (updateZombies(dt)) return;
    updateMowers(dt);
    updateSuns(dt);
    updateExplosions(dt);

    // 偶尔让场上的一只僵尸低吼一声，增加氛围
    rt.groanTimer -= dt;
    if (rt.groanTimer <= 0) {
      rt.groanTimer = 3.6 + Math.random() * 4.2;
      if (finalAliveZombies().length > 0) {
        const groan = GROANS[Math.floor(Math.random() * GROANS.length)];
        audio.sfx(groan, { rate: 0.8 + Math.random() * 0.3, gain: 0.42 });
      }
    }

    const finalStore = useGameStore.getState();
    if (
      rt.wave.phase === "active" &&
      rt.wave.queue.length === 0 &&
      !finalStore.zombies.some((zombie) => zombie.state !== "dead")
    ) {
      if (rt.wave.index >= levelWaves().length) {
        finalStore.setVictory();
      } else {
        rt.wave.phase = "prepare";
        rt.wave.timer = 6;
        finalStore.announce(i18n.t("announce.waveCleared", { n: rt.wave.index }));
      }
    }

    rt.uiTimer += dt;
    if (rt.uiTimer >= 0.1) {
      rt.uiTimer = 0;
      useGameStore.getState().tick(rt.time);
    }
  });

  return (
    <>
      <color attach="background" args={["#a7dbff"]} />
      <fog attach="fog" args={["#b6e3ff", 48, 120]} />
      <CameraRig />
      <Lights />
      <Suspense fallback={null}>
        <CardThumbnails />
        <Scenery />
        <Lawn />
        <Plants />
        <Zombies />
        <Effects />
      </Suspense>
    </>
  );
}

function finalAliveZombies(): ZombieEntity[] {
  return useGameStore.getState().zombies.filter((zombie) => zombie.state === "walk");
}

/** 铁甲 / 巨力 / 巨兽挨打时是金属撞击声，其余是皮肉命中声 */
const ARMORED_ZOMBIES = new Set(["armored", "brute", "titan"]);

/** 在僵尸所在位置生成一团爆炸特效，体型越大爆炸越大 */
function explodeZombie(zombie: ZombieEntity) {
  const height = ZOMBIES[zombie.defId]?.height ?? 1.6;
  audio.sfx("explode", {
    rate: Math.max(0.72, 1.18 - height * 0.13),
    gain: 0.72 + Math.min(0.36, height * 0.09),
  });
  useGameStore
    .getState()
    .spawnExplosion(zombie.x, height * 0.5, zombie.z, 0.75 + height * 0.4);
}

/** 统一入口：扣血、闪白，血量归零时直接炸掉 */
function damageZombie(zombie: ZombieEntity, damage: number) {
  zombie.hp -= damage;
  zombie.flash = 0.15;
  const height = ZOMBIES[zombie.defId]?.height ?? 1.6;
  audio.sfx(ARMORED_ZOMBIES.has(zombie.defId) ? "hit_armor" : "hit", {
    rate: Math.max(0.78, 1.12 - height * 0.1) + Math.random() * 0.06,
  });
  if (zombie.hp <= 0 && zombie.state !== "dead") {
    zombie.state = "dead";
    zombie.deadTimer = 0;
    explodeZombie(zombie);
  }
}

/** 炮塔开火音效 */
function fireSfx(defId: string) {
  switch (defId) {
    case "gatling":
      audio.sfx("shoot_bolt", { rate: 0.94 + Math.random() * 0.12 });
      break;
    case "tank":
      audio.sfx("shoot_shell", { rate: 0.8 });
      break;
    case "cannon":
      audio.sfx("shoot_shell", { rate: 1.05 });
      break;
    case "laser":
      audio.sfx("shoot_laser", { rate: 0.96 + Math.random() * 0.08 });
      break;
    case "rocket":
      audio.sfx("shoot_rocket");
      break;
    case "omni":
      audio.sfx("omni");
      break;
    default:
      break;
  }
}

function updatePlants(dt: number) {
  const store = useGameStore.getState();
  for (const plant of store.plants) {
    const def = CARDS[plant.defId];
    if (!def) continue;
    plant.recoil = Math.max(0, plant.recoil - dt);
    if (def.role === "producer") {
      plant.produceTimer -= dt;
      if (plant.produceTimer <= 0) {
        plant.produceTimer = def.sunRate ?? 7;
        store.addSun({
          id: newId(),
          x: plant.x + (Math.random() - 0.5) * 0.4,
          y: def.height * 0.75,
          z: plant.z + (Math.random() - 0.5) * 0.4,
          targetY: 0.42,
          value: 25,
          life: 15,
        });
      }
    } else if (def.role === "turret") {
      plant.fireTimer = Math.max(0, plant.fireTimer - dt);
      if (plant.fireTimer <= 0) {
        // 全能塔跨行索敌，其余炮塔只打自己这一行右侧的僵尸；还在天上往下掉的打不到
        const target = def.allLanes
          ? store.zombies.reduce<ZombieEntity | undefined>((best, zombie) => {
              if (zombie.state === "dead" || zombie.state === "fall" || zombie.x <= plant.x) {
                return best;
              }
              return !best || zombie.x < best.x ? zombie : best;
            }, undefined)
          : store.zombies.find(
              (zombie) =>
                zombie.row === plant.row &&
                zombie.state !== "dead" &&
                zombie.state !== "fall" &&
                zombie.x > plant.x + 0.5
            );
        if (target) {
          plant.fireTimer = def.fireRate ?? 1;
          plant.recoil = 0.22;
          fireSfx(def.id);
          if (def.allLanes) {
            // 直接命中，不发射子弹
            damageZombie(target, def.damage ?? 20);
          } else {
            store.addProjectile({
              id: newId(),
              row: plant.row,
              x: plant.x + 1.05,
              y: 0.95,
              z: plant.z,
              damage: def.damage ?? 20,
              speed: def.projectileSpeed ?? 12,
              bulletKind: def.bulletKind ?? "bolt",
              scale: def.bulletScale ?? 0.5,
              splash: def.splash ?? 0,
            });
          }
        }
      }
    }
  }
}

function updateProjectiles(dt: number) {
  const store = useGameStore.getState();
  const gone: number[] = [];
  for (const shot of store.projectiles) {
    shot.x += shot.speed * dt;
    const reach = 0.45 + shot.scale * 0.5;
    const nearby = store.zombies.filter(
      (zombie) =>
        zombie.state !== "dead" &&
        zombie.state !== "fall" &&
        zombie.row === shot.row &&
        Math.abs(zombie.x - shot.x) <= reach
    );
    if (nearby.length > 0) {
      // 爆点取「最先命中的那只」而不是子弹当前坐标：子弹是在 reach 距离外判定命中的，若拿 shot.x 当圆心，配置的 splash 会白扔一个 reach，实测间距 0.
      const hit = nearby.reduce((best, zombie) =>
        Math.abs(zombie.x - shot.x) < Math.abs(best.x - shot.x) ? zombie : best
      );
      const victims =
        shot.splash > 0
          ? store.zombies.filter(
              (zombie) =>
                zombie.state !== "dead" &&
                zombie.state !== "fall" &&
                zombie.row === shot.row &&
                Math.abs(zombie.x - hit.x) <= shot.splash
            )
          : [hit];
      for (const zombie of victims) {
        damageZombie(zombie, shot.damage);
      }
      gone.push(shot.id);
      continue;
    }
    if (shot.x > SPAWN_X + 2.5) gone.push(shot.id);
  }
  store.removeProjectiles(gone);
}

function updateZombies(dt: number) {
  const store = useGameStore.getState();
  const gone: number[] = [];

  for (const zombie of store.zombies) {
    if (zombie.state === "dead") {
      // 死亡瞬间已经由爆炸特效接管，实体很快移除
      zombie.deadTimer += dt;
      if (zombie.deadTimer > 0.08) gone.push(zombie.id);
      continue;
    }
    if (zombie.state === "fall") {
      // 从天而降：自由落体直到落地，期间不移动、不攻击、不可被选中
      zombie.fallSpeed += 30 * dt;
      zombie.fallY -= zombie.fallSpeed * dt;
      if (zombie.fallY <= 0) {
        zombie.fallY = 0;
        zombie.fallSpeed = 0;
        zombie.state = "walk";
        const h = ZOMBIES[zombie.defId]?.height ?? 1.6;
        audio.sfx("land", { rate: Math.max(0.7, 1.15 - h * 0.12), gain: 0.55 + Math.min(0.4, h * 0.12) });
      }
      continue;
    }
    const def = ZOMBIES[zombie.defId];
    if (!def) continue;
    zombie.flash = Math.max(0, zombie.flash - dt);

    // 与植物/炮塔的碰撞：找同排、在身前且已经接触（或重叠）的最近一株
    const radius = zombieRadius(def.height);
    let target: PlantEntity | undefined;
    for (const plant of store.plants) {
      if (plant.hp <= 0 || plant.row !== zombie.row) continue;
      const pRadius = plantRadius(CARDS[plant.defId]);
      if (zombie.x < plant.x - pRadius - radius) continue; // 已经越过的植物不再参与
      if (zombie.x - radius <= plant.x + pRadius + 0.02) {
        if (!target || plant.x > target.x) target = plant;
      }
    }

    if (target) {
      // 顶到植物/炮塔后不允许再往里挤，贴着碰撞边界停下啃咬
      zombie.x = Math.max(zombie.x, target.x + plantRadius(CARDS[target.defId]) + radius);
      if (zombie.state !== "attack") zombie.attackTimer = 0;
      zombie.state = "attack";
      zombie.targetId = target.id;
      zombie.attackTimer -= dt;
      if (zombie.attackTimer <= 0) {
        target.hp -= def.damage;
        target.recoil = 0.3;
        zombie.attackTimer = def.attackRate;
        audio.sfx("chomp", {
          rate: Math.max(0.72, 1.16 - def.height * 0.12) + Math.random() * 0.06,
          gain: 0.9,
        });
        if (target.hp <= 0) {
          store.removePlant(target.id);
          audio.sfx("plant_die");
        }
      }
    } else {
      zombie.state = "walk";
      zombie.targetId = null;
      zombie.attackTimer = 0;
      zombie.x -= def.speed * dt;

      // 本帧移动后若挤进某株植物/炮塔，拉回它右侧的碰撞边界
      for (const plant of store.plants) {
        if (plant.hp <= 0 || plant.row !== zombie.row) continue;
        const pRadius = plantRadius(CARDS[plant.defId]);
        const stopX = plant.x + pRadius + radius;
        if (zombie.x < stopX && zombie.x > plant.x - pRadius - radius) zombie.x = stopX;
      }

      if (zombie.x <= MOWER_X + 0.75) {
        const mowers = useGameStore.getState().mowers;
        const idle = mowers.find((mower) => mower.row === zombie.row && mower.state === "idle");
        const running = mowers.some(
          (mower) => mower.row === zombie.row && mower.state === "running"
        );
        if (idle) {
          store.activateMower(idle.id);
        } else if (!running) {
          store.setDefeat();
          return true;
        }
      }
    }
  }

  // 僵尸之间的碰撞：同排按 x 从前往后排序，后面的僵尸被前面的挡住，不能穿模重叠
  const lanes = new Map<number, ZombieEntity[]>();
  for (const zombie of store.zombies) {
    if (zombie.state === "dead" || !ZOMBIES[zombie.defId]) continue;
    const list = lanes.get(zombie.row);
    if (list) list.push(zombie);
    else lanes.set(zombie.row, [zombie]);
  }
  for (const list of lanes.values()) {
    list.sort((a, b) => a.x - b.x);
    for (let i = 1; i < list.length; i += 1) {
      const front = list[i - 1];
      const back = list[i];
      const minX =
        front.x +
        zombieRadius(ZOMBIES[front.defId]?.height ?? 1.6) +
        zombieRadius(ZOMBIES[back.defId]?.height ?? 1.6);
      if (back.x < minX) back.x = minX;
    }
  }

  store.removeZombies(gone);
  return false;
}

function updateMowers(dt: number) {
  const store = useGameStore.getState();
  for (const mower of store.mowers) {
    if (mower.state !== "running") continue;
    mower.x += 16 * dt;
    const victims = store.zombies.filter(
      (zombie) =>
        zombie.row === mower.row &&
        zombie.state !== "dead" &&
        zombie.state !== "fall" &&
        zombie.x > mower.x - 2.6 &&
        zombie.x < mower.x + 1.4
    );
    if (victims.length > 0) {
      for (const zombie of victims) explodeZombie(zombie);
      store.removeZombies(victims.map((zombie) => zombie.id));
    }
    if (mower.x > SPAWN_X + 3) store.removeMower(mower.id);
  }
}

function updateSuns(dt: number) {
  const store = useGameStore.getState();
  const expired: number[] = [];

  const obstacles = [
    ...store.plants.map((plant) => {
      const def = CARDS[plant.defId];
      return {
        x: plant.x,
        z: plant.z,
        radius: def?.role === "turret" ? 0.8 : 0.6,
        top: (def?.height ?? 1) + 0.15,
      };
    }),
    ...store.zombies
      .filter((zombie) => zombie.state !== "dead" && zombie.state !== "fall")
      .map((zombie) => ({
        x: zombie.x,
        z: zombie.z,
        radius: 0.5,
        top: (ZOMBIES[zombie.defId]?.height ?? 1.6) + 0.15,
      })),
  ];

  for (const sun of store.suns) {
    let floor = 0.42;
    for (const obstacle of obstacles) {
      const dx = sun.x - obstacle.x;
      const dz = sun.z - obstacle.z;
      const dist = Math.hypot(dx, dz);
      const minDist = obstacle.radius + 0.3;
      if (dist >= minDist) continue;
      if (sun.y > obstacle.top - 0.06) {
        floor = Math.max(floor, obstacle.top);
      } else {
        const nx = dist > 0.001 ? dx / dist : 1;
        const nz = dist > 0.001 ? dz / dist : 0;
        sun.x = obstacle.x + nx * minDist;
        sun.z = obstacle.z + nz * minDist;
      }
    }
    sun.targetY = floor;

    if (sun.y > sun.targetY) {
      sun.y = Math.max(sun.targetY, sun.y - 2.4 * dt);
    } else {
      sun.life -= dt;
    }
    if (sun.life <= 0) expired.push(sun.id);
  }
  store.removeSuns(expired);
}

function updateExplosions(dt: number) {
  const store = useGameStore.getState();
  const gone: number[] = [];
  for (const explosion of store.explosions) {
    explosion.age += dt;
    if (explosion.age >= EXPLOSION_LIFE) gone.push(explosion.id);
  }
  store.removeExplosions(gone);
}
