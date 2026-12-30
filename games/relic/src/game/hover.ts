/** 当前悬停 / 键盘光标所在格（鼠标、触屏、键盘、手柄共用一份）。 */
export type NavMode = "pointer" | "cursor";

export const nav: { r: number; c: number; mode: NavMode } = {
  r: -1,
  c: -1,
  mode: "pointer",
};

export function setPointerHover(r: number, c: number): void {
  if (r < 0) {
    if (nav.mode === "pointer") {
      nav.r = -1;
      nav.c = -1;
    }
    return;
  }
  nav.mode = "pointer";
  nav.r = r;
  nav.c = c;
}

export function clearPointerHover(): void {
  if (nav.mode === "pointer") {
    nav.r = -1;
    nav.c = -1;
  }
}

/** 方向键 / 手柄移动光标；首次从指针切换时光标从当前悬停格（或棋盘中心）开始。 */
export function moveCursor(dr: number, dc: number, rows: number, cols: number): void {
  if (nav.r < 0 || nav.r >= rows || nav.c < 0 || nav.c >= cols) {
    nav.r = Math.floor(rows / 2);
    nav.c = Math.floor(cols / 2);
  }
  nav.mode = "cursor";
  nav.r = Math.max(0, Math.min(rows - 1, nav.r + dr));
  nav.c = Math.max(0, Math.min(cols - 1, nav.c + dc));
}

export function setCursor(r: number, c: number, rows: number, cols: number): void {
  nav.mode = "cursor";
  nav.r = Math.max(0, Math.min(rows - 1, r));
  nav.c = Math.max(0, Math.min(cols - 1, c));
}

export function hoveredCell(rows: number, cols: number): { r: number; c: number } | null {
  if (nav.r < 0 || nav.c < 0 || nav.r >= rows || nav.c >= cols) return null;
  return { r: nav.r, c: nav.c };
}
