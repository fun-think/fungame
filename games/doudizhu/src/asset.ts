/** 将 public 下的绝对路径转为相对 base 的地址（支持子路径部署，如 /games/doudizhu/） */
export function asset(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}${path.replace(/^\//, "")}`;
}
