import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";

const clientDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(clientDir, "../..");

/**
 * 开发模式游戏直连：
 * 大厅 dev server 把 /__dev/<gameId>/ 代理到对应游戏的 Vite 开发服务器（按需懒启动），
 * 这样改完游戏代码直接刷新即可预览，无需每次执行 build:games 重新编译产物。
 */
const GAME_DEV_PORT_BASE = 5300;

/** 从游戏注册表解析「游戏 id → games 目录名」映射（部分游戏 id 与目录名不同，如 game3 → cube3d） */
function resolveGameEntries(): Array<{ id: string; dir: string }> {
  const gamesRoot = path.join(repoRoot, "games");
  const fallback = fs
    .readdirSync(gamesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((dir) => ({ id: dir, dir }));
  try {
    const registryFile = path.join(repoRoot, "packages", "game-registry", "src", "index.ts");
    const source = fs.readFileSync(registryFile, "utf8");
    const pattern = /\bid:\s*"([^"]+)"[\s\S]*?\bentry:\s*"games\/([^/"]+)\//g;
    const found: Array<{ id: string; dir: string }> = [];
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source)) !== null) {
      const [, id, dir] = match;
      if (fs.existsSync(path.join(gamesRoot, dir, "vite.config.ts"))) found.push({ id, dir });
    }
    return found.length > 0 ? found : fallback;
  } catch {
    return fallback;
  }
}

const games = resolveGameEntries();
const gamePort = (index: number) => GAME_DEV_PORT_BASE + index;
const gameBase = (id: string) => `/__dev/${id}/`;

/** 探测游戏开发服务器是否已经就绪 */
function probeGameServer(port: number, base: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}${base}`, (res) => {
      res.resume();
      resolve((res.statusCode ?? 0) > 0 && (res.statusCode ?? 0) < 500);
    });
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
    req.on("error", () => resolve(false));
  });
}

/** 结束子进程及其派生进程（Windows 下 vite 会再拉起 esbuild） */
function killProcessTree(child: ChildProcess) {
  if (child.exitCode !== null || child.pid === undefined) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else {
    child.kill("SIGTERM");
  }
}

function devGamePreviewPlugin(): Plugin {
  const children = new Map<string, ChildProcess>();
  const ready = new Set<string>();
  const starting = new Map<string, Promise<void>>();

  const startGameServer = (game: { id: string; dir: string }): Promise<void> => {
    const { id, dir } = game;
    const pending = starting.get(id);
    if (pending) return pending;

    const task = (async () => {
      const index = games.findIndex((item) => item.id === id);
      const port = gamePort(index);
      const base = gameBase(id);
      // 端口上已经有存活的同名开发服务器（比如上一次没退干净）则直接复用
      if (await probeGameServer(port, base)) return;

      const gameDir = path.join(repoRoot, "games", dir);
      const viteBin = path.join(gameDir, "node_modules", "vite", "bin", "vite.js");
      if (!fs.existsSync(viteBin)) {
        throw new Error(`找不到 ${viteBin}，请先在仓库根目录执行 pnpm install`);
      }
      const child = spawn(
        process.execPath,
        [viteBin, "--host", "--port", String(port), "--strictPort", "--base", base],
        {
          cwd: gameDir,
          stdio: ["ignore", "pipe", "pipe"],
          env: { ...process.env, FORCE_COLOR: "0" },
        },
      );
      children.set(id, child);
      let stderr = "";
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
        if (stderr.length > 4000) stderr = stderr.slice(-4000);
      });
      child.on("exit", (code) => {
        children.delete(id);
        ready.delete(id);
        if (code !== 0 && code !== null) {
          console.warn(`[dev-games] ${id} 开发服务器已退出（code=${code}）\n${stderr}`);
        }
      });
      console.log(`[dev-games] 启动《${id}》开发服务器：http://127.0.0.1:${port}${base}`);

      const deadline = Date.now() + 60000;
      while (Date.now() < deadline) {
        if (child.exitCode !== null) {
          throw new Error(`进程提前退出（code=${child.exitCode}）\n${stderr}`);
        }
        if (await probeGameServer(port, base)) return;
        await new Promise((resolve) => setTimeout(resolve, 150));
      }
      killProcessTree(child);
      throw new Error("等待启动超时");
    })();

    starting.set(id, task);
    void task.finally(() => starting.delete(id));
    return task;
  };

  const disposeAll = () => {
    for (const child of children.values()) killProcessTree(child);
    children.clear();
    ready.clear();
  };

  return {
    name: "fungame-dev-game-preview",
    apply: "serve",
    configureServer(server) {
      // 前置中间件：代理之前先把对应游戏的 dev server 拉起来
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "";
        const match = /^\/__dev\/([^/?#]+)/.exec(url);
        const id = match?.[1];
        const game = games.find((item) => item.id === id);
        if (!game) {
          next();
          return;
        }
        if (ready.has(game.id)) {
          next();
          return;
        }
        startGameServer(game)
          .then(() => {
            ready.add(game.id);
            next();
          })
          .catch((err: unknown) => {
            const message = err instanceof Error ? err.message : String(err);
            console.error(`[dev-games] ${id} 启动失败：${message}`);
            res.statusCode = 502;
            res.setHeader("content-type", "text/plain; charset=utf-8");
            res.end(`[dev-games] 游戏 ${id} 开发服务器启动失败：\n${message}`);
          });
      });

      const close = () => disposeAll();
      server.httpServer?.once("close", close);
      process.once("exit", close);
      process.once("SIGINT", () => {
        close();
        process.exit(0);
      });
    },
  };
}

/** 为每个游戏生成 /__dev/<id> → 游戏 dev server 的反向代理（含 HMR WebSocket） */
const devProxy: Record<string, ProxyOptions> = Object.fromEntries(
  games.map((game, index) => [
    `/__dev/${game.id}`,
    {
      target: `http://127.0.0.1:${gamePort(index)}`,
      changeOrigin: true,
      ws: true,
    } satisfies ProxyOptions,
  ]),
);

export default defineConfig({
  base: "./",
  plugins: [react(), devGamePreviewPlugin()],
  server: {
    port: 1420,
    strictPort: true,
    host: "0.0.0.0",
    proxy: devProxy,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 2500,
  },
});
