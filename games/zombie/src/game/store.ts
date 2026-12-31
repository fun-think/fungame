import { create } from "zustand";
import { audio } from "./audio";
import { i18n } from "./i18n";
import { CARDS, LEVELS, MOWER_X, ROWS, START_SUN, laneX, laneZ } from "./config";
import type {
  Cell,
  ExplosionEntity,
  FlyingSun,
  GameStatus,
  MowerEntity,
  PlantEntity,
  ProjectileEntity,
  SunEntity,
  ZombieEntity,
} from "./types";

let idSeq = 1;
export const newId = () => idSeq++;

const createMowers = (): MowerEntity[] =>
  Array.from({ length: ROWS }, (_, row) => ({ id: newId(), row, x: MOWER_X, state: "idle" }));

interface GameStore {
  status: GameStatus;
  runId: number;
  /** 当前关卡索引 */
  level: number;
  /** 已经解锁到的最大关卡索引（通关后 +1） */
  maxLevel: number;
  sun: number;
  selected: string | null;
  gameTime: number;
  wave: number;
  zombiesAlive: number;
  plants: PlantEntity[];
  zombies: ZombieEntity[];
  projectiles: ProjectileEntity[];
  suns: SunEntity[];
  flights: FlyingSun[];
  mowers: MowerEntity[];
  explosions: ExplosionEntity[];
  cooldowns: Record<string, number>;
  hovered: Cell | null;
  announcement: { text: string; at: number } | null;
  start: (level?: number) => void;
  /** 从存档恢复关卡进度（关卡下拉与菜单继续进度） */
  restoreProgress: (level: number, maxLevel: number) => void;
  pause: () => void;
  resume: () => void;
  select: (id: string | null) => void;
  setHovered: (cell: Cell | null) => void;
  placePlant: (row: number, col: number) => void;
  collectSun: (id: number, screen?: { x: number; y: number }) => void;
  finishFlight: (id: number) => void;
  addZombie: (zombie: ZombieEntity) => void;
  removeZombies: (ids: number[]) => void;
  spawnExplosion: (x: number, y: number, z: number, size: number) => void;
  removeExplosions: (ids: number[]) => void;
  removePlant: (id: number) => void;
  addProjectile: (projectile: ProjectileEntity) => void;
  removeProjectiles: (ids: number[]) => void;
  addSun: (sun: SunEntity) => void;
  removeSuns: (ids: number[]) => void;
  activateMower: (id: number) => void;
  removeMower: (id: number) => void;
  setVictory: () => void;
  setDefeat: () => void;
  setWave: (wave: number) => void;
  tick: (time: number) => void;
  announce: (text: string) => void;
}

export const useGameStore = create<GameStore>((set, get) => ({
  status: "menu",
  runId: 0,
  level: 0,
  maxLevel: 0,
  sun: START_SUN,
  selected: null,
  gameTime: 0,
  wave: 0,
  zombiesAlive: 0,
  plants: [],
  zombies: [],
  projectiles: [],
  suns: [],
  flights: [],
  mowers: createMowers(),
  explosions: [],
  cooldowns: {},
  hovered: null,
  announcement: null,

  start: (level) => {
    const index = level ?? get().level;
    const def = LEVELS[index];
    audio.sfx("ui");
    set({
      status: "playing",
      runId: get().runId + 1,
      level: index,
      sun: def?.startSun ?? START_SUN,
      selected: null,
      gameTime: 0,
      wave: 0,
      zombiesAlive: 0,
      plants: [],
      zombies: [],
      projectiles: [],
      suns: [],
      flights: [],
      mowers: createMowers(),
      explosions: [],
      cooldowns: {},
      hovered: null,
      announcement: {
        text: def
          ? i18n.t("announce.levelStart", { n: index + 1, name: i18n.t(`level.${index}`) })
          : i18n.t("announce.ready"),
        at: 0,
      },
    });
  },

  restoreProgress: (level, maxLevel) => {
    const max = Math.max(0, Math.min(Math.floor(maxLevel), LEVELS.length - 1));
    const cur = Math.max(0, Math.min(Math.floor(level), max));
    set({ maxLevel: max, level: cur });
  },

  pause: () => {
    if (get().status !== "playing") return;
    audio.sfx("ui");
    set({ status: "paused" });
  },

  resume: () => {
    if (get().status !== "paused") return;
    audio.sfx("ui");
    set({ status: "playing" });
  },

  select: (id) => {
    audio.sfx(id ? "select" : "ui");
    set({ selected: id });
  },

  setHovered: (cell) => set({ hovered: cell }),

  placePlant: (row, col) => {
    const state = get();
    if (state.status !== "playing" || !state.selected) return;
    const def = CARDS[state.selected];
    if (!def) return;
    if (state.sun < def.cost) {
      audio.sfx("deny");
      return;
    }
    if ((state.cooldowns[def.id] ?? 0) > state.gameTime) {
      audio.sfx("deny");
      return;
    }
    if (state.plants.some((plant) => plant.row === row && plant.col === col)) {
      audio.sfx("deny");
      return;
    }

    audio.sfx("plant");
    const plant: PlantEntity = {
      id: newId(),
      defId: def.id,
      row,
      col,
      x: laneX(col),
      z: laneZ(row),
      hp: def.hp,
      maxHp: def.hp,
      fireTimer: 0,
      produceTimer: 4,
      recoil: 0,
      sway: Math.random() * Math.PI * 2,
    };

    set({
      sun: state.sun - def.cost,
      plants: [...state.plants, plant],
      cooldowns: { ...state.cooldowns, [def.id]: state.gameTime + def.cooldown },
      selected: null,
    });
  },

  collectSun: (id, screen) => {
    const state = get();
    const sun = state.suns.find((item) => item.id === id);
    if (!sun) return;
    audio.sfx("sun");
    if (!screen) {
      set({ sun: state.sun + sun.value, suns: state.suns.filter((item) => item.id !== id) });
      return;
    }
    set({
      suns: state.suns.filter((item) => item.id !== id),
      flights: [...state.flights, { id: newId(), value: sun.value, x: screen.x, y: screen.y }],
    });
  },

  finishFlight: (id) => {
    const state = get();
    const flight = state.flights.find((item) => item.id === id);
    if (!flight) return;
    set({
      sun: state.sun + flight.value,
      flights: state.flights.filter((item) => item.id !== id),
    });
  },

  addZombie: (zombie) => set((state) => ({ zombies: [...state.zombies, zombie] })),

  removeZombies: (ids) => {
    if (ids.length === 0) return;
    const dead = new Set(ids);
    set((state) => ({ zombies: state.zombies.filter((zombie) => !dead.has(zombie.id)) }));
  },

  spawnExplosion: (x, y, z, size) =>
    set((state) => ({
      explosions: [...state.explosions, { id: newId(), x, y, z, size, age: 0 }],
    })),

  removeExplosions: (ids) => {
    if (ids.length === 0) return;
    const dead = new Set(ids);
    set((state) => ({
      explosions: state.explosions.filter((explosion) => !dead.has(explosion.id)),
    }));
  },

  removePlant: (id) => set((state) => ({ plants: state.plants.filter((plant) => plant.id !== id) })),

  addProjectile: (projectile) =>
    set((state) => ({ projectiles: [...state.projectiles, projectile] })),

  removeProjectiles: (ids) => {
    if (ids.length === 0) return;
    const dead = new Set(ids);
    set((state) => ({ projectiles: state.projectiles.filter((item) => !dead.has(item.id)) }));
  },

  addSun: (sun) => set((state) => ({ suns: [...state.suns, sun] })),

  removeSuns: (ids) => {
    if (ids.length === 0) return;
    const dead = new Set(ids);
    set((state) => ({ suns: state.suns.filter((item) => !dead.has(item.id)) }));
  },

  activateMower: (id) => {
    audio.sfx("mower");
    set((state) => ({
      mowers: state.mowers.map((mower) => (mower.id === id ? { ...mower, state: "running" } : mower)),
    }));
  },

  removeMower: (id) => set((state) => ({ mowers: state.mowers.filter((mower) => mower.id !== id) })),

  setVictory: () => {
    audio.sfx("victory");
    audio.duck(2.2, 0.07);
    set((state) => ({
      status: "won",
      // 通关即解锁下一关
      maxLevel: Math.max(state.maxLevel, Math.min(state.level + 1, LEVELS.length - 1)),
    }));
  },

  setDefeat: () => {
    audio.sfx("defeat");
    audio.duck(2, 0.07);
    set({ status: "lost" });
  },

  setWave: (wave) => set({ wave }),

  tick: (time) => {
    const zombiesAlive = get().zombies.filter((zombie) => zombie.state !== "dead").length;
    set({ gameTime: time, zombiesAlive });
  },

  announce: (text) => set({ announcement: { text, at: get().gameTime } }),
}));
