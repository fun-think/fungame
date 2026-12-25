#!/usr/bin/env node
/**
 * 为 22 个游戏生成封面与截图（基于构建产物 apps/client/public/games/<id>/）：
 *   apps/client/public/covers/<id>.jpg          1280x720 封面（初始画面）
 *   apps/client/public/screenshots/<id>-1.jpg   菜单 / 初始画面
 *   apps/client/public/screenshots/<id>-2.jpg   进入游玩后的画面
 *
 * 用法：
 *   node scripts/capture-covers.mjs                       # 全部（已存在则跳过）
 *   node scripts/capture-covers.mjs --only bird,tetris
 *   node scripts/capture-covers.mjs --force               # 覆盖已存在
 *   node scripts/capture-covers.mjs --base http://127.0.0.1:4173
 *
 * 依赖：playwright-core + 本机 Edge（无需下载浏览器）。需先执行 pnpm build:games。
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicRoot = path.join(repoRoot, "apps", "client", "public");
const outCovers = path.join(publicRoot, "covers");
const outShots = path.join(publicRoot, "screenshots");

const argv = process.argv.slice(2);
const getFlag = (name) => {
  const idx = argv.indexOf(name);
  return idx >= 0 ? argv[idx + 1] : undefined;
};
const only = getFlag("--only")
  ?.split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const force = argv.includes("--force");
const externalBase = getFlag("--base");

// 每个游戏的等待时长（毫秒，初始画面）与进入游玩的动作
const TUNING = {
  horror: { wait: 9000 },
  zombie: { wait: 11000 },
  fps: { wait: 9000 },
  tps: { wait: 9000 },
  topdown: { wait: 8000 },
  platformer: { wait: 8000 },
  bird: { wait: 8000 },
  racing: { wait: 8000 },
  football: { wait: 8000 },
  slide: { wait: 7000 },
  flappy: { wait: 8000, playWait: 1400 },
  fruit: { wait: 7000, playWait: 120 },
  poker: { wait: 7000 },
};

const EDGE_CANDIDATES = [
  process.env.EDGE_PATH,
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

function findEdge() {
  for (const candidate of EDGE_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("未找到 Microsoft Edge，请通过 EDGE_PATH 指定浏览器路径");
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".hdr": "application/octet-stream",
  ".exr": "application/octet-stream",
  ".ktx2": "image/ktx2",
  ".wasm": "application/wasm",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
};

function startStaticServer(root) {
  const server = http.createServer((req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
      let target = path.join(root, pathname.replace(/^\/+/, ""));
      if (!target.startsWith(root)) {
        res.writeHead(403).end();
        return;
      }
      let stat = fs.existsSync(target) ? fs.statSync(target) : null;
      if (stat?.isDirectory()) {
        target = path.join(target, "index.html");
        stat = fs.existsSync(target) ? fs.statSync(target) : null;
      }
      if (!stat) {
        res.writeHead(404).end("not found");
        return;
      }
      res.writeHead(200, {
        "content-type": MIME[path.extname(target).toLowerCase()] ?? "application/octet-stream",
        "cache-control": "no-store",
        "access-control-allow-origin": "*",
      });
      fs.createReadStream(target).pipe(res);
    } catch (err) {
      res.writeHead(500).end(String(err));
    }
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

/** 默认的「进入游戏」动作：点中心 + Enter + Space，尽量覆盖不同启动方式 */
async function defaultPlay(page) {
  await page.mouse.click(640, 400).catch(() => {});
  await page.waitForTimeout(500);
  await page.keyboard.press("Enter").catch(() => {});
  await page.waitForTimeout(500);
  await page.keyboard.press("Space").catch(() => {});
}

const ACTIONS = {
  // 牌类：开局点在桌面中央，避免误触加注
  poker: async (page) => {
    await page.mouse.click(640, 420).catch(() => {});
  },
  // 扑翼：只点一下画面起飞，截飞行中的画面而不是撞地后的结算
  flappy: async (page) => {
    await page.mouse.click(640, 360).catch(() => {});
    await page.waitForTimeout(450);
    await page.keyboard.press("Space").catch(() => {});
  },
  // 切水果：开局后划一刀切中空中的水果，尽快截图，避免拖到炸弹/漏果
  fruit: async (page) => {
    await page
      .getByRole("button", { name: /开始游戏/ })
      .click()
      .catch(() => {});
    await page.waitForTimeout(1300);
    await page.mouse.move(320, 440, { steps: 4 });
    await page.mouse.down();
    await page.mouse.move(1000, 280, { steps: 18 });
    await page.mouse.up();
    await page.waitForTimeout(160);
    await page.mouse.move(320, 260, { steps: 4 });
    await page.mouse.down();
    await page.mouse.move(1000, 430, { steps: 18 });
    await page.mouse.up();
  },
  // 塔防：先点「开始游戏」，用数字键选卡并在草坪上放两张，再等僵尸走进画面
  zombie: async (page) => {
    await page
      .getByRole("button", { name: /开始游戏/ })
      .click()
      .catch(() => {});
    await page.waitForTimeout(700);
    const placements = [
      { key: "1", x: 250, y: 315 },
      { key: "3", x: 430, y: 360 },
      { key: "1", x: 250, y: 430 },
    ];
    for (const placement of placements) {
      await page.keyboard.press(placement.key).catch(() => {});
      await page.waitForTimeout(250);
      await page.mouse.click(placement.x, placement.y).catch(() => {});
      await page.waitForTimeout(300);
    }
    // 软件渲染下游戏内时间走得比真实时间慢，多等一会儿让第一波僵尸走进草坪
    await page.waitForTimeout(26000);
  },
};

async function main() {
  fs.mkdirSync(outCovers, { recursive: true });
  fs.mkdirSync(outShots, { recursive: true });

  const gameDirs = fs
    .readdirSync(path.join(publicRoot, "games"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(publicRoot, "games", d.name, "index.html")))
    .map((d) => d.name)
    .sort();
  if (!gameDirs.length) {
    console.error("[shots] 未发现构建产物，请先执行 pnpm build:games");
    process.exit(1);
  }
  const targets = (only?.length ? only : gameDirs).filter((id) => {
    if (!gameDirs.includes(id)) {
      console.warn(`[shots] 跳过 ${id}：未找到构建产物 apps/client/public/games/${id}/index.html`);
      return false;
    }
    return true;
  });
  if (!targets.length) process.exit(0);

  let staticServer = null;
  let base = externalBase?.replace(/\/+$/, "");
  if (!base) {
    const started = await startStaticServer(publicRoot);
    staticServer = started.server;
    base = `http://127.0.0.1:${started.port}`;
    console.log(`[shots] 内置静态服务器：${base}`);
  }

  const browser = await chromium.launch({
    executablePath: findEdge(),
    headless: true,
    args: [
      "--enable-unsafe-swiftshader",
      "--use-angle=swiftshader",
      "--disable-gpu-sandbox",
      "--autoplay-policy=no-user-gesture-required",
      "--mute-audio",
      "--hide-scrollbars",
    ],
  });

  const failed = [];
  const done = [];
  for (const id of targets) {
    const coverPath = path.join(outCovers, `${id}.jpg`);
    const shot1Path = path.join(outShots, `${id}-1.jpg`);
    const shot2Path = path.join(outShots, `${id}-2.jpg`);
    if (!force && fs.existsSync(coverPath) && fs.existsSync(shot1Path) && fs.existsSync(shot2Path)) {
      console.log(`[shots] ⏭ ${id} 已存在，跳过`);
      continue;
    }

    const tuning = TUNING[id] ?? {};
    const errors = [];
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      locale: "zh-CN",
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console: ${msg.text()}`);
    });
    page.on("requestfailed", (req) => {
      errors.push(`requestfailed: ${req.url()} ${req.failure()?.errorText ?? ""}`.trim());
    });

    const startedAt = Date.now();
    try {
      const url = `${base}/games/${id}/index.html`;
      await page.goto(url, { waitUntil: "load", timeout: 60000 });
      await page.waitForSelector("canvas", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(tuning.wait ?? 6000);

      await page.screenshot({ path: coverPath, type: "jpeg", quality: 82 });
      fs.copyFileSync(coverPath, shot1Path);

      const play = ACTIONS[id] ?? defaultPlay;
      await play(page);
      await page.waitForTimeout(tuning.playWait ?? 4500);
      await page.screenshot({ path: shot2Path, type: "jpeg", quality: 82 });

      done.push(id);
      const ms = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(`[shots] ✓ ${id} (${ms}s)${errors.length ? `  警告 ${errors.length} 条` : ""}`);
      for (const line of errors.slice(0, 6)) console.log(`         ${line.slice(0, 220)}`);
    } catch (err) {
      failed.push(id);
      console.error(`[shots] ✗ ${id}: ${err instanceof Error ? err.message : err}`);
      for (const line of errors.slice(0, 6)) console.log(`         ${line.slice(0, 220)}`);
    } finally {
      await context.close().catch(() => {});
    }
  }

  await browser.close();
  staticServer?.close();

  console.log(`\n[shots] 完成 ${done.length} 个${failed.length ? `，失败：${failed.join(", ")}` : ""}`);
  if (failed.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
