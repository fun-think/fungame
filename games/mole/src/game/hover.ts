/** 当前瞄准的地洞（鼠标 / 触屏射线拾取或键盘 / 手柄光标都会写这里，场景与输入共用）。 */
export const hover = {
  slot: -1,
  /** true = 由指针拾取驱动，false = 键盘 / 手柄网格光标驱动 */
  pointer: false,
};

export function setHover(slot: number, pointer: boolean): void {
  hover.slot = slot;
  hover.pointer = pointer;
}

/** 键盘 / 手柄：在九宫格上移动光标 */
export function moveHover(dx: number, dz: number): void {
  const cur = hover.slot < 0 ? 4 : hover.slot;
  const col = Math.min(2, Math.max(0, (cur % 3) + dx));
  const row = Math.min(2, Math.max(0, Math.floor(cur / 3) + dz));
  hover.slot = row * 3 + col;
  hover.pointer = false;
}
