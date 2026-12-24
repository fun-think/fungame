#!/usr/bin/env node
/**
 * 单独启动某个游戏的 Vite 开发服务器（调试游戏本身用）。
 * 用法：node scripts/dev-game.mjs <gameId> [--port 5180]
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const gameId = args.find((a) => !a.startsWith("--"));
if (!gameId) {
  console.error("用法：node scripts/dev-game.mjs <gameId> [--port 5180]");
  const games = fs
    .readdirSync(path.join(repoRoot, "games"), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  console.error(`可选游戏：${games.join(", ")}`);
  process.exit(1);
}

const gameDir = path.join(repoRoot, "games", gameId);
if (!fs.existsSync(path.join(gameDir, "package.json"))) {
  console.error(`找不到游戏：${gameId}（${gameDir}）`);
  process.exit(1);
}

const portFlagIdx = args.indexOf("--port");
const port = portFlagIdx >= 0 ? args[portFlagIdx + 1] : "5180";

const shell = process.platform === "win32";
const child = spawn(
  `pnpm --dir "${gameDir}" exec vite --port ${port} --strictPort --host`,
  [],
  { stdio: "inherit", shell, cwd: repoRoot },
);

console.log(`\n[dev-game] 启动《${gameId}》开发服务器：http://localhost:${port}/\n`);
child.on("exit", (code) => process.exit(code ?? 0));
