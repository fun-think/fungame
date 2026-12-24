import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";

const here = path.dirname(fileURLToPath(import.meta.url));
/** 仓库根目录：packages/game-sdk → ../.. */
const repoRoot = path.resolve(here, "../..");

/**
 * 游戏统一 Vite 预设：
 * - base 使用相对路径，构建产物可被趣游盒子以 iframe 子路径加载
 * - 产物直接落到 shell 的 public/games/<id>/，由 build:games 脚本批量触发
 * - 保留 vitest 的 node 环境配置
 *
 * 注意：本文件必须保持为纯 ESM JavaScript。
 * Vite 加载配置文件时会把工作区包视为外部依赖交给 Node 原生加载，
 * 因此不能导出 .ts 源码。
 */
export function defineGameConfig(gameId, options = {}) {
  const outDir = options.outDir ?? path.resolve(repoRoot, "apps/client/public/games", gameId);
  return {
    base: options.base ?? "./",
    plugins: [react()],
    build: {
      outDir,
      emptyOutDir: true,
      target: "es2022",
      chunkSizeWarningLimit: options.chunkSizeWarningLimit ?? 2000,
    },
    test: {
      environment: "node",
      include: options.testInclude ?? ["src/**/*.{test,spec}.{ts,tsx,js,jsx}"],
    },
  };
}

export { repoRoot };
