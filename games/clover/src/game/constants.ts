/** 物理与玩法常量（tile = 1 m，固定 60 Hz 步进；数值来自 platformer skill 的手感目标表）。 */
export const TICK = 1 / 60;

/** 满跳高度约 3.5 tile（0.37 s 到顶点），松开跳键切断上升速度得到约 30% 的小跳 */
export const JUMP_V = 18.0;
export const G_RISE = 48.5;
export const G_FALL = 87.3; // 1.8 × rise
export const MAX_FALL = 26;
export const JUMP_CUT = 0.45;
export const APEX_HANG = 0.75; // 按住跳键且 |vy| < 0.25·JUMP_V 时重力减弱（顶点滞空）
export const APEX_THRESHOLD = JUMP_V * 0.25;

export const WALK_SPEED = 5.5;
export const RUN_SPEED = 9.5;
export const GROUND_ACCEL = 70;
export const AIR_ACCEL = 45.5; // 0.65 × ground
export const FRICTION = 55;
export const AIR_DRAG = 3;

/** 以整 tick 计的宽限窗口：0.10 s → 6 tick，0.12 s → 7 tick */
export const COYOTE_TICKS = 6;
export const BUFFER_TICKS = 7;

export const STOMP_BOUNCE = 11.5;
export const STOMP_BOUNCE_HELD = 14.5;
export const SHELL_SPEED = 9.5;
export const SPRING_V = 27.5; // 弹起约 7.8 m：从草地 (4) 能越过 6 m 高台顶面并落回台面（走 / 跑都能上去）

export const SMALL_W = 0.66;
export const SMALL_H = 0.9;
export const BIG_W = 0.78;
export const BIG_H = 1.5;

export const INVULN_TIME = 1.8;
export const STAR_TIME = 9.0;
export const LEVEL_TIME = 300;

export const ENEMY = {
  sprout: { w: 0.82, h: 0.78, speed: 1.8, score: 100 },
  shellbug: { w: 0.92, h: 0.72, speed: 1.5, score: 100 },
  flutter: { w: 0.9, h: 0.7, speed: 1.0, score: 100 },
  spiky: { w: 0.8, h: 0.8, speed: 1.3, score: 0 },
} as const;

/** 方块编码（实心集合：1,2,3,4,5,6,7,8） */
export const T_EMPTY = 0;
export const T_GRASS = 1;
export const T_DIRT = 2;
export const T_BRICK = 3;
export const T_HARD = 4;
export const T_QUESTION = 5;
export const T_USED = 6;
export const T_PLATFORM = 7;
export const T_PIPE = 8;

export function isSolidTile(t: number): boolean {
  return t !== T_EMPTY;
}
