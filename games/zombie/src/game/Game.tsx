import { Suspense, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import {
  CARDS,
  COLS,
  LEVELS,
  MOWER_X,
  ROWS,
  SPAWN_X,
  ZOMBIES,
  laneX,
  laneZ,
} from "./config";
import { Effects } from "./Effects";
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
  wave: WaveRuntime;
}

const makeRuntime = (): Runtime => ({
  time: 0,
  skyTimer: 6,
  uiTimer: 0,
  wave: { phase: "prepare", index: 0, timer: 5, startedAt: 0, queue: [], lastRows: [] },
});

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

    useGameStore.getState().addZombie({
      id: newId(),
      defId: type,
      row,
      x: SPAWN_X + Math.random() * 1.8,
      z: laneZ(row),
      hp: def.hp,
      maxHp: def.hp,
      state: "walk",
      targetId: null,
      attackTimer: 0,
      deadTimer: 0,
      flash: 0,
    });
  };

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
    store.announce(
      number === waves.length ? `第 ${number} 波来袭，最后一波！` : `第 ${number} 波来袭！`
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
        finalStore.announce(`第 ${rt.wave.index} 波已清除`);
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

/** 统一入口：扣血、闪白、进入死亡状态，避免几处各写一遍 */
function damageZombie(zombie: ZombieEntity, damage: number) {
  zombie.hp -= damage;
  zombie.flash = 0.15;
  if (zombie.hp <= 0 && zombie.state !== "dead") {
    zombie.state = "dead";
    zombie.deadTimer = 0;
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
        // 全能塔跨行索敌，其余炮塔只打自己这一行右侧的僵尸
        const target = def.allLanes
          ? store.zombies.reduce<ZombieEntity | undefined>((best, zombie) => {
              if (zombie.state === "dead" || zombie.x <= plant.x) return best;
              return !best || zombie.x < best.x ? zombie : best;
            }, undefined)
          : store.zombies.find(
              (zombie) =>
                zombie.row === plant.row && zombie.state !== "dead" && zombie.x > plant.x + 0.5
            );
        if (target) {
          plant.fireTimer = def.fireRate ?? 1;
          plant.recoil = 0.22;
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
        zombie.row === shot.row &&
        Math.abs(zombie.x - shot.x) <= reach
    );
    if (nearby.length > 0) {
      // 爆点取「最先命中的那只」而不是子弹当前坐标：子弹是在 reach 距离外判定命中的，
      // 若拿 shot.x 当圆心，配置的 splash 会白扔一个 reach，实测间距 0.9 的两只僵尸都炸不到。
      const hit = nearby.reduce((best, zombie) =>
        Math.abs(zombie.x - shot.x) < Math.abs(best.x - shot.x) ? zombie : best
      );
      const victims =
        shot.splash > 0
          ? store.zombies.filter(
              (zombie) =>
                zombie.state !== "dead" &&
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
      zombie.deadTimer += dt;
      if (zombie.deadTimer > 1.35) gone.push(zombie.id);
      continue;
    }
    const def = ZOMBIES[zombie.defId];
    if (!def) continue;
    zombie.flash = Math.max(0, zombie.flash - dt);

    let target: PlantEntity | undefined;
    for (const plant of store.plants) {
      if (
        plant.hp > 0 &&
        plant.row === zombie.row &&
        zombie.x <= plant.x + 0.95 &&
        zombie.x >= plant.x - 0.6
      ) {
        target = plant;
        break;
      }
    }

    if (target) {
      if (zombie.state !== "attack") zombie.attackTimer = 0;
      zombie.state = "attack";
      zombie.targetId = target.id;
      zombie.attackTimer -= dt;
      if (zombie.attackTimer <= 0) {
        target.hp -= def.damage;
        target.recoil = 0.3;
        zombie.attackTimer = def.attackRate;
        if (target.hp <= 0) store.removePlant(target.id);
      }
    } else {
      zombie.state = "walk";
      zombie.targetId = null;
      zombie.attackTimer = 0;
      zombie.x -= def.speed * dt;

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

  store.removeZombies(gone);
  return false;
}

function updateMowers(dt: number) {
  const store = useGameStore.getState();
  for (const mower of store.mowers) {
    if (mower.state !== "running") continue;
    mower.x += 16 * dt;
    const kills = store.zombies
      .filter(
        (zombie) =>
          zombie.row === mower.row &&
          zombie.state !== "dead" &&
          zombie.x > mower.x - 2.6 &&
          zombie.x < mower.x + 1.4
      )
      .map((zombie) => zombie.id);
    if (kills.length > 0) store.removeZombies(kills);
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
      .filter((zombie) => zombie.state !== "dead")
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
