#!/usr/bin/env node
/** 采集全部游戏的实机截图（基于构建产物 apps/client/public/games/<id>/）：apps/client/public/screenshots/<id>-1.jpg（初始画面）与 <id>-2.jpg（游玩画面）。封面 covers/<id>.jpg 为独立设计的商店风格主视觉，不由此脚本生成。 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicRoot = path.join(repoRoot, "apps", "client", "public");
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
  zombie: { wait: 11000, query: "debug=1" },
  bird: { wait: 8000 },
  flappy: { wait: 8000, playWait: 1400 },
  fruit: { wait: 7000, playWait: 120 },
  match3: { wait: 5000, playWait: 1800 },
  xiangqi: { wait: 7000, playWait: 1200 },
  clover: { wait: 9000, playWait: 0 },
  mole: { wait: 9000, playWait: 0 },
  rhythm: { wait: 9000, playWait: 0 },
  relic: { wait: 10000, playWait: 0, query: "debug=1" },
  splash: { wait: 9000, playWait: 0, query: "debug=1" },
  topdown: { wait: 9000, playWait: 3500, query: "debug=1&post=0" },
  fighter: { wait: 9000, playWait: 250, query: "debug=1&post=0&low=1" },
  doudizhu: { wait: 5200, playWait: 2000, query: "debug=1" },
  kart: { wait: 4200, playWait: 2400, query: "debug=1" },
  island: { wait: 9000, playWait: 650, query: "debug=1" },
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
  // 归位小屋：开始整理后按通关序列拿 5 件（先凑一组三消，再放 2 件同类在托盘里）
  match3: async (page) => {
    await page
      .getByRole("button", { name: /开始整理/ })
      .click()
      .catch(() => {});
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      const m = window.__match3;
      if (!m) return;
      const sol = m.state().level.solution;
      let picked = 0;
      for (const id of sol) {
        const out = m.pick(id);
        if (out && out.ok) picked++;
        if (picked >= 5) break;
      }
    });
  },
  // 四叶草奇旅：点「开始冒险」，等开场卡播完，按住 Shift+D 起跑并起跳，截下问号砖前的跃起瞬间
  clover: async (page) => {
    await page.locator(".cta").click().catch(() => {});
    await page.waitForTimeout(2800);
    await page.keyboard.down("KeyD");
    await page.keyboard.down("ShiftLeft");
    await page.waitForTimeout(420);
    // 软件渲染只有 1–2 fps（单帧游戏时间上限 0.12 s）：按住跳键不放，让截图落在跃起途中
    await page.keyboard.down("Space");
    await page.waitForTimeout(1500);
    await page.keyboard.up("KeyD");
    await page.keyboard.up("ShiftLeft");
  },
  // 锤锤地鼠：点「开始敲地鼠」，软件渲染帧率极低（单帧游戏时间上限 0.12 s），多等一会儿让地鼠出洞再截图
  mole: async (page) => {
    await page.locator(".cta").click().catch(() => {});
    await page.waitForTimeout(14000);
  },
  // 节奏星球：点「开始演出」，等 1.75 s 倒计时结束；按 120 BPM 晨星序曲（普通）开头的真实音符时刻 K/J/F/D/D 敲下四轨，截取连击与 PERFECT 画面
  rhythm: async (page) => {
    await page.locator(".cta").click().catch(() => {});
    await page.waitForTimeout(1750);
    const t0 = Date.now();
    const sleepUntil = async (ms) => { const d = ms - (Date.now() - t0); if (d > 0) await page.waitForTimeout(d); };
    // 谱面开头：4.0 s K(lane3) · 4.5 s J(lane2) · 5.0 s F(lane1) · 5.5 s D(lane0) · 6.0 s D(lane0)
    for (const [t, k] of [[4000, "KeyK"], [4500, "KeyJ"], [5000, "KeyF"], [5500, "KeyD"], [6000, "KeyD"]]) {
      await sleepUntil(t - 25);
      await page.keyboard.down(k).catch(() => {});
      await page.waitForTimeout(35);
      await page.keyboard.up(k).catch(() => {});
    }
    await sleepUntil(6150);
  },
  // 琳琅宝阁：点「开始鉴宝」，等棋子落位后消除 3 对建立连击，再用一次提示让青蓝光带与两枚高亮珍宝同框
  relic: async (page) => {
    await page.locator(".cta").click().catch(() => {});
    await page.waitForTimeout(5200);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.__relic?.solveOne?.()).catch(() => {});
      await page.waitForTimeout(1500);
    }
    await page.evaluate(() => window.__relic?.hint?.()).catch(() => {});
    await page.waitForTimeout(140);
  },
  // 浪花滑道：点「开始俯冲」，让调试机器人真实跑一段滑道（软件渲染帧率低，单帧游戏时间有上限），等海星连击起来、前方有障碍时截图
  splash: async (page) => {
    await page.locator(".cta").click().catch(() => {});
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__splash?.start?.(20261229, true)).catch(() => {});
    const t0 = Date.now();
    while (Date.now() - t0 < 75000) {
      const s = await page.evaluate(() => window.__splash?.info?.()).catch(() => null);
      if (s && s.phase === "playing" && s.combo >= 3 && s.distance >= 45 && s.engine.obstacles.length > 0) break;
      await page.waitForTimeout(350);
    }
    await page.waitForTimeout(250);
  },
  // 茶馆斗地主：菜单截图作封面；用调试探针摆出一局中盘（玩家手牌 14 张、已选出可压的牌）
  doudizhu: async (page) => {
    await page
      .waitForFunction(() => !!window.__doudizhu?.demoPlay, null, { timeout: 15000 })
      .catch(() => {});
    await page.evaluate(() => window.__doudizhu?.demoPlay?.()).catch(() => {});
    await page.waitForTimeout(1800);
  },
  // 星环飞车：封面为 ComfyUI 主视觉菜单；进入单场竞速并快进到彩虹之路中段（反重力区 + 彩虹拱门）截图
  kart: async (page) => {
    await page.waitForFunction(() => !!window.__kart?.demo, null, { timeout: 20000 }).catch(() => {});
    await page.evaluate(() => window.__kart?.demo?.("rainbow-road", 150, "unicorn", 15.5)).catch(() => {});
  },
  // 中国象棋：点「开始对弈」，按 H 呼出锦囊金箭，截取棋局与提示
  xiangqi: async (page) => {
    await page
      .getByRole("button", { name: /开始对弈/ })
      .click()
      .catch(() => {});
    await page.waitForTimeout(2000);
    await page.keyboard.press("h").catch(() => {});
    await page.waitForTimeout(900);
  },
  // 星野大割草：点「开始割草」，调试快进 40 秒形成敌潮与特效，关掉自动弹出的升级卡后截图
  topdown: async (page) => {
    await page.locator(".cta").click().catch(() => {});
    await page
      .waitForFunction(() => window.__topdown?.store.getState().phase === "playing", null, { timeout: 30000 })
      .catch(() => {});
    await page.waitForTimeout(800);
    await page.evaluate(() => window.__topdown?.skip(40)).catch(() => {});
    await page.waitForTimeout(250);
    for (let i = 0; i < 6; i++) {
      const open = await page.evaluate(() => window.__topdown?.store.getState().levelUpOpen).catch(() => false);
      if (!open) break;
      await page.locator(".pick-card").first().click().catch(() => {});
      await page.waitForTimeout(220);
    }
  },  fighter: async (page) => {
    await page.locator(".cta").first().click().catch(() => {});
    await page.waitForFunction(() => window.__fighter?.phase() === "playing", null, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => {
      const f = window.__fighter;
      if (!f) return;
      f.skipIntro();
      f.setAiPaused(true);
      f.setPos(-0.55, 0.7);
      f.meter(0, 100);
      f.freeze(true);
      f.store.getState().patch({ banner: null, flash: null });
      f.startMove(0, "super");
      f.step(22);
    }).catch(() => {});
  },
  // 荒岛英雄：点「开始登岛」，传送到珊瑚湾哨站外举枪瞄向据点并按住开火，截取枪口火光 / 曳光与警报交火的画面
  island: async (page) => {
    await page.locator(".btn-start").click().catch(() => {});
    await page
      .waitForFunction(() => window.__island?.store.getState().phase === "playing", null, { timeout: 30000 })
      .catch(() => {});
    await page.waitForTimeout(1400);
    await page.evaluate(() => {
      const z = window.__island;
      if (!z) return;
      const e = z.engine();
      z.tp(49, 52);
      const dx = 59 - e.player.x;
      const dz = 43 - e.player.z;
      z.look(Math.atan2(-dx, -dz), -0.035);
    });
    await page.waitForTimeout(3600);
    await page.evaluate(() => {
      const z = window.__island;
      if (z) z.input.fire = true;
    });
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
    // 软件渲染下游戏内时间走得比真实时间慢，用 ?debug=1 的调试钩子直接把僵尸摆到草坪上拍展示图
    await page.evaluate(() => {
      const api = window.__zombie;
      if (!api) return;
      const spots = [
        ["walker", 0, 4.4],
        ["crawler", 1, 3.0],
        ["bruiser", 2, 5.2],
        ["walker", 2, 2.2],
        ["crawler", 3, 4.2],
        ["walker", 4, 3.4],
        ["crawler", 4, 5.8],
        ["bruiser", 4, 1.6],
      ];
      for (const [type, row, x] of spots) api.spawn(type, row, x, "walk");
    });
    await page.waitForTimeout(6000);
  },
};

async function main() {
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
    const shot1Path = path.join(outShots, `${id}-1.jpg`);
    const shot2Path = path.join(outShots, `${id}-2.jpg`);
    if (!force && fs.existsSync(shot1Path) && fs.existsSync(shot2Path)) {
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
      const url = `${base}/games/${id}/index.html${tuning.query ? `?${tuning.query}` : ""}`;
      await page.goto(url, { waitUntil: "load", timeout: 60000 });
      await page.waitForSelector("canvas", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(tuning.wait ?? 6000);

      await page.screenshot({ path: shot1Path, type: "jpeg", quality: 82, timeout: 90000 });

      const play = ACTIONS[id] ?? defaultPlay;
      await play(page);
      await page.waitForTimeout(tuning.playWait ?? 4500);
      await page.screenshot({ path: shot2Path, type: "jpeg", quality: 82, timeout: 90000 });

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
