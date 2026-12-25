#!/usr/bin/env node
/**
 * 批量构建 games/* 到 apps/client/public/games/<id>/。
 * 用法：
 *   node scripts/build-games.mjs                      # 构建全部
 *   node scripts/build-games.mjs --only snake,tetris  # 只构建指定游戏
 *   node scripts/build-games.mjs --concurrency 3      # 并发数（默认 3）
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const gamesRoot = path.join(repoRoot, "games");
const outRoot = path.join(repoRoot, "apps", "client", "public", "games");

const argv = process.argv.slice(2);
function getFlag(name) {
  const idx = argv.indexOf(name);
  return idx >= 0 ? argv[idx + 1] : undefined;
}
const only = getFlag("--only")
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const concurrency = Math.max(1, Number(getFlag("--concurrency") ?? 3));

const available = fs
  .readdirSync(gamesRoot, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(gamesRoot, d.name, "package.json")))
  .map((d) => d.name)
  .sort();

const targets = only?.length ? only : available;
for (const id of targets) {
  if (!available.includes(id)) {
    console.error(`[build-games] 未知游戏：${id}`);
    process.exit(1);
  }
}

function runBuild(id) {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const gameDir = path.join(gamesRoot, id);
    // 跳过 tsc，仅执行 vite build；类型检查由各包 typecheck 单独保证
    // 注意：参数必须分开传入，Linux/macOS 上 spawn 不经过 shell，拼成一整条命令会 ENOENT
    const child = spawn("pnpm", ["--dir", gameDir, "exec", "vite", "build"], {
      cwd: repoRoot,
      shell: process.platform === "win32",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, FORCE_COLOR: "0" },
    });
    let output = "";
    child.stdout.on("data", (d) => (output += d.toString()));
    child.stderr.on("data", (d) => (output += d.toString()));
    child.on("close", (code) => {
      const outDir = path.join(outRoot, id);
      const ok = code === 0 && fs.existsSync(path.join(outDir, "index.html"));
      resolve({ id, ok, code, ms: Date.now() - startedAt, output });
    });
  });
}

const results = [];
let cursor = 0;

async function worker() {
  while (cursor < targets.length) {
    const id = targets[cursor++];
    console.log(`[build-games] ▶ ${id}`);
    const res = await runBuild(id);
    results.push(res);
    if (res.ok) {
      console.log(`[build-games] ✓ ${id} (${(res.ms / 1000).toFixed(1)}s)`);
    } else {
      console.error(`[build-games] ✗ ${id} 构建失败（exit ${res.code}）`);
      console.error(res.output.split("\n").slice(-40).join("\n"));
    }
  }
}

const t0 = Date.now();
console.log(`[build-games] 构建 ${targets.length} 个游戏，并发 ${concurrency}`);
await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));

const failed = results.filter((r) => !r.ok);
console.log(`\n[build-games] 完成：${results.length - failed.length}/${results.length} 成功，用时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);
if (failed.length) {
  console.error(`[build-games] 失败列表：${failed.map((f) => f.id).join(", ")}`);
  process.exit(1);
}
