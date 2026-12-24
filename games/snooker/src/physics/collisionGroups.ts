// Rapier 碰撞分组：用「落袋后取消与台面/库边的碰撞」实现真实开孔，
// 台面本身保持整块实体，既不会有穿模缝隙，也不需要 trimesh。
// 高位 16 bit 是归属组，低位 16 bit 是过滤掩码。

export const GROUP_BALL = 1 << 0;
export const GROUP_BED = 1 << 1;
export const GROUP_CUSHION = 1 << 2;
export const GROUP_CUP = 1 << 3;

const groups = (membership: number, filter: number): number =>
  ((membership << 16) | filter) >>> 0;

/** 台面上的球：与球、台面、库边、袋井都碰撞 */
export const BALL_GROUPS = groups(
  GROUP_BALL,
  GROUP_BALL | GROUP_BED | GROUP_CUSHION | GROUP_CUP,
);

/** 已落袋的球：只与其它球和袋井碰撞，直接穿过台面落井 */
export const POCKETED_BALL_GROUPS = groups(GROUP_BALL, GROUP_BALL | GROUP_CUP);

export const BED_GROUPS = groups(GROUP_BED, GROUP_BALL);
export const CUSHION_GROUPS = groups(GROUP_CUSHION, GROUP_BALL);
export const CUP_GROUPS = groups(GROUP_CUP, GROUP_BALL);
