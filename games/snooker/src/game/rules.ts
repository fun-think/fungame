// 8 球回合结算，纯函数：输入局面 + 本杆事实，输出回合归属与胜负。

import type { Group } from "./config.ts";

export type PlayerIndex = 0 | 1;

export const OTHER = (p: PlayerIndex): PlayerIndex => (p === 0 ? 1 : 0);

export interface RuleState {
  /** 累计已落袋的号码（不含本杆） */
  pocketed: number[];
  groups: [Group | null, Group | null];
  /** 本杆为开球 */
  isBreak: boolean;
  /** 台面尚未分组（球局开放） */
  open: boolean;
}

export interface ShotFacts {
  /** 母球首次碰到的球，null 表示空杆 */
  firstContact: number | null;
  /** 本杆落袋的号码（含 0 号母球） */
  pocketed: number[];
  /** 母球碰球之后是否有过落袋或碰库 */
  railOrPot: boolean;
}

export interface ShotResult {
  shooter: PlayerIndex;
  /** 击球方是否继续击球 */
  continuation: boolean;
  foul: boolean;
  ballInHand: boolean;
  /** 需要重摆球局 */
  rerack: boolean;
  groups: [Group | null, Group | null];
  open: boolean;
  /** 结算后的累计落袋集合 */
  pocketed: number[];
  gameOver: boolean;
  winner: PlayerIndex | null;
  message: string;
}

export const groupOf = (id: number | null): Group | null =>
  id === null
    ? null
    : id >= 1 && id <= 7
      ? "solids"
      : id >= 9 && id <= 15
        ? "stripes"
        : null;

const opposite = (g: Group): Group => (g === "solids" ? "stripes" : "solids");

const countGroup = (ids: number[], g: Group): number =>
  ids.filter((id) => groupOf(id) === g).length;

export function playerName(p: PlayerIndex): string {
  return p === 0 ? "P1" : "P2";
}

/**
 * 判定一杆结束后的局面。
 * 简化口径（常见线台规则）：
 * - 开球进任意球即可继续，但球局保持开放；开球一杆未进或落 8 号则重摆换手
 * - 开球后第一杆合法进球决定分组
 * - 8 号只能在本方打完之后击打，提前落袋判负
 */
export function resolveShot(
  shooter: PlayerIndex,
  state: RuleState,
  shot: ShotFacts,
): ShotResult {
  const opponent = OTHER(shooter);
  const potted = shot.pocketed.filter((id) => id !== 0);
  const scratch = shot.pocketed.includes(0);
  const groups: [Group | null, Group | null] = [state.groups[0], state.groups[1]];

  /** 未落袋的常规杆用累计集合原样返回；落袋的杆并入本杆结果 */
  const keep = (over: Partial<ShotResult>): ShotResult => ({
    shooter,
    continuation: false,
    foul: false,
    ballInHand: false,
    rerack: false,
    groups,
    open: state.open,
    pocketed: state.pocketed,
    gameOver: false,
    winner: null,
    message: "",
    ...over,
  });
  const banked = (over: Partial<ShotResult>): ShotResult =>
    keep({ pocketed: [...state.pocketed, ...potted], ...over });

  const ownRemaining = (g: Group): number => 7 - countGroup(state.pocketed, g);

  if (shot.firstContact === null) {
    return keep({ foul: true, ballInHand: true, message: "空杆犯规，对手自由球" });
  }

  const shooterGroup = groups[shooter];

  // 8 号优先于其它判定：非合法时机落袋直接判负，开球落 8 只重摆
  const eight = potted.includes(8);

  if (eight && state.isBreak) {
    return keep({ rerack: true, message: "开球落 8 号，重摆换手" });
  }

  if (eight) {
    const cleared = shooterGroup !== null && ownRemaining(shooterGroup) === 0;
    const win = cleared && shot.firstContact === 8 && !scratch;
    return banked({
      gameOver: true,
      winner: win ? shooter : opponent,
      message: win
        ? `8 号入袋，${playerName(shooter)} 获胜`
        : `8 号提前落袋，${playerName(opponent)} 获胜`,
    });
  }

  // 球局开放时先碰 8 号
  if (state.open && shot.firstContact === 8) {
    return banked({
      foul: true,
      ballInHand: true,
      message: "球局开放时先碰 8 号，犯规",
    });
  }

  // 已分组时先碰的必须是本方剩余的球；本方打完则必须先碰 8 号
  if (!state.open && shooterGroup) {
    const remaining = ownRemaining(shooterGroup);
    const first = shot.firstContact;
    const legal = remaining === 0 ? first === 8 : groupOf(first) === shooterGroup;
    if (!legal) {
      return banked({
        foul: true,
        ballInHand: true,
        message:
          remaining === 0
            ? `该打 8 号却先碰了 ${first} 号，犯规`
            : `先碰了对方的球（${first} 号），犯规`,
      });
    }
  }

  if (scratch) {
    return banked({ foul: true, ballInHand: true, message: "母球落袋，对手自由球" });
  }

  if (!shot.railOrPot) {
    return banked({
      foul: true,
      ballInHand: true,
      message: "碰球后无落袋且未碰库，犯规",
    });
  }

  if (state.isBreak) {
    if (potted.length === 0) return keep({ rerack: true, message: "开球未进球，重摆换手" });
    return banked({ continuation: true, message: "开球进球，继续击球（球局开放）" });
  }

  // 球局开放：本杆第一颗进球决定分组
  if (state.open) {
    const group = groupOf(potted[0] ?? null);
    if (potted.length > 0 && group) {
      const next: [Group | null, Group | null] =
        shooter === 0 ? [group, opposite(group)] : [opposite(group), group];
      return keep({
        pocketed: [...state.pocketed, ...potted],
        groups: next,
        open: false,
        continuation: true,
        message: `球局确定：${playerName(shooter)} 打${group === "solids" ? "全色" : "花色"}`,
      });
    }
    return keep({ message: "未进球，换手" });
  }

  const pottedOwn = potted.filter((id) => groupOf(id) === shooterGroup);
  if (pottedOwn.length > 0) {
    return banked({ continuation: true, message: `${playerName(shooter)} 继续` });
  }
  return banked({
    message: potted.length > 0 ? "只进了对方的球，换手" : "未进球，换手",
  });
}
