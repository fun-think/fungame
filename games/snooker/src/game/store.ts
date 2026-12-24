// 游戏状态机（zustand）：只存离散状态，实时球位一律从物理注册表读，避免每帧重渲染。

import { create } from "zustand";
import { chooseShot, type AimShot, type Difficulty } from "./ai.ts";
import {
  BALL_R,
  CUE_START,
  FOOT_X,
  HEAD_X,
  RACK_APEX,
  TABLE,
  type Group,
  type Vec2,
} from "./config.ts";
import { cuePlacementValid } from "./geometry.ts";
import { rackPositions, type BallPlacement } from "./rack.ts";
import { OTHER, resolveShot, type PlayerIndex, type ShotFacts } from "./rules.ts";
import { ballPoses, cuePose, getBall, releaseBall } from "../physics/registry.ts";

export type Phase = "menu" | "aim" | "charging" | "shooting" | "ballInHand" | "over";
export type Mode = "local" | "ai";

export const cueXRange = (isBreak: boolean): readonly [number, number] => {
  const hx = TABLE.halfLength - BALL_R;
  return isBreak ? [-hx, HEAD_X] : [-hx, hx];
};

interface GameStore {
  phase: Phase;
  mode: Mode;
  difficulty: Difficulty;
  turn: PlayerIndex;
  /** 当前玩家是否为 AI 回合的思考中，仅用于 HUD 提示 */
  aiThinking: boolean;
  isBreak: boolean;
  open: boolean;
  groups: [Group | null, Group | null];
  pocketed: number[];
  wins: [number, number];
  /** 递增触发 Balls 重新挂载刚体（重摆球局） */
  rackVersion: number;
  placement: BallPlacement[];
  /** 母球需要被移回台面（洗袋或重摆） */
  cueNeedsReset: boolean;
  power: number;
  spin: Vec2;
  aimTarget: Vec2;
  placementValid: boolean;
  message: string;
  winner: PlayerIndex | null;

  startGame: (mode: Mode, difficulty: Difficulty) => void;
  toMenu: () => void;
  setPower: (power: number) => void;
  setSpin: (spin: Vec2) => void;
  setAimTarget: (target: Vec2) => void;
  beginCharge: () => void;
  cancelCharge: () => void;
  fire: () => void;
  placeCueAt: (target: Vec2) => void;
  confirmPlacement: () => void;
  endShot: (facts: ShotFacts) => void;
  clearCueReset: () => void;
  aiTurn: () => void;
}

let aiTimer: ReturnType<typeof setTimeout> | undefined;

type Setter = (partial: Partial<GameStore>) => void;

function scheduleAi(get: () => GameStore, set: Setter): void {
  if (aiTimer) clearTimeout(aiTimer);
  const s = get();
  if (s.mode !== "ai" || s.turn !== 1) {
    set({ aiThinking: false });
    return;
  }
  set({ aiThinking: true });
  aiTimer = setTimeout(() => get().aiTurn(), 900);
}

/** AI 自由球摆放：从库区向外扫一个合法点 */
function aiCueSpot(): Vec2 {
  const poses = ballPoses();
  const hx = TABLE.halfLength - BALL_R;
  for (let x = -hx; x <= hx; x += 0.05) {
    for (let z = -0.36; z <= 0.36; z += 0.05) {
      const p: Vec2 = { x, z };
      if (cuePlacementValid(p, poses, [-hx, hx])) return p;
    }
  }
  return { x: HEAD_X, z: 0 };
}

export const useGame = create<GameStore>((set, get) => ({
  phase: "menu",
  mode: "local",
  difficulty: "normal",
  turn: 0,
  aiThinking: false,
  isBreak: true,
  open: true,
  groups: [null, null],
  pocketed: [],
  wins: [0, 0],
  rackVersion: 0,
  placement: rackPositions(1),
  cueNeedsReset: false,
  power: 0.6,
  spin: { x: 0, z: 0 },
  aimTarget: { x: FOOT_X, z: 0 },
  placementValid: true,
  message: "",
  winner: null,

  startGame: (mode, difficulty) => {
    if (aiTimer) clearTimeout(aiTimer);
    const seed = Math.floor(Math.random() * 100000) + 1;
    set((s) => ({
      mode,
      difficulty,
      phase: "aim",
      turn: 0,
      aiThinking: false,
      isBreak: true,
      open: true,
      groups: [null, null],
      pocketed: [],
      wins: s.wins,
      rackVersion: s.rackVersion + 1,
      placement: rackPositions(seed),
      cueNeedsReset: true,
      power: 0.7,
      spin: { x: 0, z: 0 },
      aimTarget: { x: FOOT_X, z: 0 },
      placementValid: true,
      message: "P1 开球：移动鼠标瞄准，按住左键拖拽蓄力，松开出杆",
      winner: null,
    }));
  },

  toMenu: () => {
    if (aiTimer) clearTimeout(aiTimer);
    set({ phase: "menu", aiThinking: false, message: "" });
  },

  setPower: (power) => set({ power: Math.min(1, Math.max(0, power)) }),
  setSpin: (spin) => {
    const l = Math.hypot(spin.x, spin.z);
    const k = l > 0.7 ? 0.7 / l : 1;
    set({ spin: { x: spin.x * k, z: spin.z * k } });
  },

  setAimTarget: (target) => {
    if (get().phase !== "aim") return;
    set({ aimTarget: target });
  },

  beginCharge: () => {
    const s = get();
    if (s.phase !== "aim") return;
    if (s.mode === "ai" && s.turn === 1) return;
    set({ phase: "charging" });
  },

  cancelCharge: () => {
    if (get().phase === "charging") set({ phase: "aim" });
  },

  fire: () => {
    const s = get();
    if (s.phase !== "aim" && s.phase !== "charging") return;
    set({ phase: "shooting", aiThinking: false });
  },

  placeCueAt: (target) => {
    const body = getBall(0);
    if (!body) return;
    body.wakeUp();
    body.setTranslation({ x: target.x, y: BALL_R, z: target.z }, true);
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    // 先落回台面再恢复碰撞层，避免在袋井里就与实体台床重叠
    releaseBall(0);
    const valid = cuePlacementValid(target, ballPoses(), cueXRange(get().isBreak));
    if (valid !== get().placementValid) set({ placementValid: valid });
  },

  confirmPlacement: () => {
    const s = get();
    if (s.phase !== "ballInHand") return;
    const cue = cuePose();
    if (!cue) return;
    if (!cuePlacementValid({ x: cue.x, z: cue.z }, ballPoses(), cueXRange(s.isBreak))) {
      set({ message: "这里不能放球，选一个不压球不压袋的位置" });
      return;
    }
    set({ phase: "aim", message: "自由球已就位" });
  },

  endShot: (facts) => {
    const s = get();
    const res = resolveShot(
      s.turn,
      { pocketed: s.pocketed, groups: s.groups, isBreak: s.isBreak, open: s.open },
      facts,
    );
    const scratch = facts.pocketed.includes(0);
    const wins: [number, number] = [s.wins[0], s.wins[1]];
    if (res.gameOver && res.winner !== null) wins[res.winner] += 1;

    let placement = s.placement;
    let rackVersion = s.rackVersion;
    if (res.rerack) {
      placement = rackPositions(Math.floor(Math.random() * 100000) + 1);
      rackVersion += 1;
    }

    const phase: Phase = res.gameOver
      ? "over"
      : res.ballInHand
        ? "ballInHand"
        : "aim";

    set({
      phase,
      turn: res.continuation ? s.turn : OTHER(s.turn),
      groups: res.groups,
      open: res.open,
      pocketed: res.pocketed,
      wins,
      placement,
      rackVersion,
      isBreak: res.rerack,
      cueNeedsReset: (scratch || res.rerack) && !res.gameOver,
      power: 0.6,
      spin: { x: 0, z: 0 },
      placementValid: true,
      aiThinking: false,
      message: res.message,
      winner: res.winner,
    });

    if (phase === "over") {
      if (aiTimer) clearTimeout(aiTimer);
      return;
    }
    scheduleAi(get, set);
  },

  clearCueReset: () => set({ cueNeedsReset: false }),

  aiTurn: () => {
    const s = get();
    if (s.mode !== "ai" || s.turn !== 1) return;
    if (s.phase === "menu" || s.phase === "over" || s.phase === "shooting") return;
    if (s.phase === "ballInHand") {
      get().placeCueAt(aiCueSpot());
      set({ phase: "aim" });
    }
    const cue = cuePose();
    if (!cue) return;
    const shot: AimShot = s.isBreak
      ? { aim: { x: RACK_APEX.x - 0.02, z: (Math.random() - 0.5) * 0.012 }, power: 1, note: "开球" }
      : chooseShot(cue, ballPoses(), s.groups[1], s.difficulty);
    set({ aimTarget: shot.aim, power: shot.power, message: `AI ${shot.note}` });
    get().fire();
  },
}));

/** 开局后把母球放回开球点，供 Balls 在 cueNeedsReset 时调用 */
export function resetCueBody(): void {
  const body = getBall(0);
  if (!body) return;
  body.wakeUp();
  body.setTranslation({ x: CUE_START.x, y: BALL_R, z: CUE_START.z }, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  releaseBall(0);
}
