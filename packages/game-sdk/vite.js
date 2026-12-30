import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";

const here = path.dirname(fileURLToPath(import.meta.url));
/** 仓库根目录：packages/game-sdk → ../.. */
const repoRoot = path.resolve(here, "../..");

/** 游戏统一 Vite 预设 */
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
