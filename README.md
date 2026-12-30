# FunGame

<p align="center">
  <b>A collection of 18 playable 3D games in one arcade shell — built with React 19, Three.js and Tauri 2.</b><br/>
  18 款可直接游玩的 3D 游戏合集，一套开源的游戏大厅壳子。
</p>

<p align="center">
  <a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="LICENSE"><img src="docs/images/badges/license-mit.svg" alt="License: MIT" /></a>
  <img src="docs/images/badges/react-19.svg" alt="React 19" />
  <img src="docs/images/badges/tauri-2.svg" alt="Tauri 2" />
  <img src="docs/images/badges/threejs.svg" alt="Three.js" />
  <img src="docs/images/badges/typescript-7.svg" alt="TypeScript 7" />
  <img src="docs/images/badges/pnpm-10.svg" alt="pnpm 10" />
  <img src="docs/images/badges/prs-welcome.svg" alt="PRs welcome" />
</p>

<p align="center">
  <img src="docs/images/lobby.jpg" alt="FunGame lobby — 18 playable 3D games in one arcade shell" width="100%" />
</p>

---

## Why FunGame?

- **18 finished 3D games, not demos.** Arcade, puzzle, tower defense, platformers, rhythm, board games, water-park runner, a first/third-person sci-fi shooter, a 3D arcade fighter and a 2.5D top-down horde-slayer — each is a self-contained Vite + Three.js app wired into one shell.
- **One shell, many surfaces.** The same codebase runs as a **Web page**, a **Windows desktop app** (Tauri 2) and a **mobile-friendly** responsive web app, with keyboard + mouse + touch + gamepad support.
- **Real game platform features.** Accounts, coins wallet, daily leaderboards, cloud saves, rewarded ads (pluggable provider), invite/share rewards, score posters, favorites and per-game best scores are all implemented.
- **Bilingual out of the box.** Full Simplified Chinese / English UI, localized game metadata, posters and share texts — switch languages live in the header or Settings.
- **Zero-backend by default.** Ships with a complete Mock service layer (localStorage / Tauri Store) so `pnpm dev` works offline; flip one env var to use the included Rust `axum + SQLite` server.
- **Open and MIT licensed.** Fork it, swap the games, keep the shell, or ship your own arcade.

## Screenshots

Real in-game captures — 14 of the 18 games. The lobby is up top.

| | | |
| :---: | :---: | :---: |
| <img src="docs/images/plant-defense.jpg" alt="Plant Defense gameplay" width="260" /><br/><sub><b>Plant Defense</b> · Lawn tower defense</sub> | <img src="docs/images/xiangqi.jpg" alt="Chu He Han Jie 3D Chinese Chess gameplay" width="260" /><br/><sub><b>Chu He Han Jie</b> · 3D Chinese chess</sub> | <img src="docs/images/slingshot-birds.jpg" alt="Slingshot Birds 3D gameplay" width="260" /><br/><sub><b>Slingshot Birds 3D</b> · Slingshot physics</sub> |
| <img src="docs/images/fruit-slice.jpg" alt="Fruit Slice 3D gameplay" width="260" /><br/><sub><b>Fruit Slice 3D</b> · 3D fruit slicing</sub> | <img src="docs/images/roll-and-roll.jpg" alt="3D Roll &amp; Roll gameplay" width="260" /><br/><sub><b>3D Roll &amp; Roll</b> · Marble platformer</sub> | <img src="docs/images/wingdash-3d.jpg" alt="WINGDASH 3D gameplay" width="260" /><br/><sub><b>WINGDASH 3D</b> · Low-poly flyer</sub> |
| <img src="docs/images/clover.jpg" alt="Clover Quest gameplay" width="260" /><br/><sub><b>Clover Quest</b> · 3D cartoon platformer</sub> | <img src="docs/images/mole.jpg" alt="Whack-a-Mole 3D gameplay" width="260" /><br/><sub><b>Whack-a-Mole 3D</b> · 3D cartoon whack-a-mole</sub> | <img src="docs/images/rhythm.jpg" alt="Rhythm Planet 3D gameplay" width="260" /><br/><sub><b>Rhythm Planet 3D</b> · 3D cosmic concert rhythm</sub> |
| <img src="docs/images/relic.jpg" alt="Relic Link 3D gameplay" width="260" /><br/><sub><b>Relic Link 3D</b> · 3D Chinese treasure link puzzle</sub> | <img src="docs/images/splash.jpg" alt="Splash Rush 3D gameplay" width="260" /><br/><sub><b>Splash Rush 3D</b> · 3D tropical water-park slide runner</sub> | <img src="docs/images/rift.jpg" alt="Rift Raid 3D gameplay" width="260" /><br/><sub><b>Rift Raid 3D</b> · First/third-person sci-fi shooter</sub> |
| <img src="docs/images/topdown.jpg" alt="Mowstar 3D gameplay" width="260" /><br/><sub><b>Mowstar 3D</b> · 2.5D top-down horde-slayer</sub> | <img src="docs/images/fighter.jpg" alt="Blaze &amp; Thunder 3D gameplay" width="260" /><br/><sub><b>Blaze &amp; Thunder 3D</b> · 3D arcade fighter</sub> | |

## Games

| # | Game | Genre | Input | Scoring |
| - | ---- | ----- | ----- | ------- |
| 1 | **3D Roll & Roll** — physics marble platformer | Arcade | KB / Mouse / Gamepad | Coins |
| 2 | **Slingshot Birds 3D** — slingshot physics destruction | Arcade | Mouse / Touch | High score |
| 3 | **WINGDASH 3D** — low-poly one-button flyer | Arcade | Keyboard / Mouse / Touch | High score |
| 4 | **Fruit Slice 3D** — 3D fruit slicing with combos | Arcade | Mouse / Touch | High score |
| 5 | **Jump Jump 3D** — charge and leap with perfect combos | Arcade | Keyboard / Mouse / Touch | High score |
| 6 | **Tidy Home · 3D Triple Match** — tidy up stacked rooms by matching triples | Puzzle | Mouse / Touch | High score |
| 7 | **3D Snake** — the classic, reborn in 3D | Arcade | Keyboard / Mouse | High score |
| 8 | **CUBEFALL · 3D Block Drop** — fixed-perspective 3D block stacking | Puzzle | Keyboard / Touch | High score |
| 9 | **Plant Defense** — 9×5 lawn tower defense, 4 levels | Action | Mouse / Keyboard | Levels cleared |
| 10 | **Chu He Han Jie · 3D Chinese Chess** — moonlit pavilion xiangqi vs AI or local 2P | Board | Keyboard / Mouse / Touch | Casual (unranked) |
| 11 | **Clover Quest** — 3D cartoon side-scrolling platformer across three stages | Action | KB / Gamepad / Touch | High score |
| 12 | **Whack-a-Mole 3D** — 60-second 3D cartoon whack-a-mole with combos, golden moles, helmet moles and Star Frenzy | Arcade | Mouse / KB / Gamepad / Touch | High score |
| 13 | **Rhythm Planet 3D** — 4-lane cosmic concert rhythm game: tap, hold, slide chains and Star accents across three original songs and six charts | Arcade | KB / Mouse / Gamepad / Touch | High score |
| 14 | **Relic Link 3D** — 3D Chinese treasure link puzzle: connect matching relics with a ribbon of at most two turns (around the outer jade walkway if needed) across three timed pavilions | Puzzle | Mouse / KB / Gamepad / Touch | High score |
| 15 | **Splash Rush 3D** — 3D tropical water-park slide runner: gravity-driven runs down a winding descending flume with buoys, rings, barricades, starfish combo multipliers (up to ×3) and lucky ducks | Arcade | KB / Mouse / Gamepad / Touch | High score |
| 16 | **Rift Raid 3D** — first/third-person sci-fi roguelike shooter: three floors × six branching rooms (combat / elite / supply / shop / event / rest / boss), pick-one-of-three chip builds, rarity + affix weapons, alloy shop, three two-phase bosses (Sentinel, Reaper, Rift Core), three difficulty tiers, permanent core upgrades and ad revive | Shooter | KB / Mouse / Gamepad / Touch | High score |
| 17 | **Mowstar 3D** — 2.5D top-down horde-slayer: pilot a star mower with four auto-firing weapons (orbit blades / star bolts / nova pulse / meteor rain), dash through the swarm, unleash a charged Star Burst, pick one of three upgrades every level and face the Glutton King and its Eclipse form across a four-minute run with up to a ×5 combo multiplier | Action | KB / Mouse / Gamepad / Touch | High score |
| 18 | **Blaze & Thunder 3D** — 3D arcade fighter: Ling Yan the Blazing Fist faces Cang Lei the Thunder Step — chain lights, heavies and kicks and cancel into fireballs, invincible rising dragon uppercuts, sweeping lows and jump kicks, then spend a full gauge on a cinematic Super Art barrage; three AI tiers or local 2P, gamepad and touch in a best-of-three showdown | Action | KB / Mouse / Gamepad / Touch | High score |

Every game also ships a cover, two screenshots and a how-to-play card inside the app.

## Features

| Area | What you get |
| ---- | ------------ |
| **Lobby** | Featured hero carousel, continue playing, category shortcuts, editor's picks, trending top 5, events center |
| **Library** | Full-text search (titles, subtitles, tags, categories), category and input filters, sort by heat / rating, shareable URL state |
| **Game detail** | Screenshots, scoring rules, input & orientation badges, personal best, global rank, top 5, related games, favorites |
| **Play shell** | Sandboxed iframe host, loading & timeout fallback, pause / restart / mute / fullscreen bar, landscape hint, SDK bridge (score, game over, save, ads, share, error) |
| **Results** | New-record detection, leaderboard submission, base coin reward, rewarded-ad coin doubling, poster export (1080×1440), share dialog |
| **Rankings** | Daily / weekly / all-time boards, personal rank card, top 10, "my rank" divider when outside top 10 |
| **Profile** | Identity & account binding (simulated), invite code, coin balance, rewarded-ad counter, invites, coin history, cloud saves, favorites |
| **Growth loop** | Rewarded ads (pluggable `AdProvider` + mock presenter), invite codes with mutual coin rewards, share links carrying `?invite=` and auto-binding |
| **i18n** | 简体中文 / English, instant switch, persisted in settings, localized metadata / posters / share copy / dates |
| **Platform** | Web and Tauri 2 desktop adapters (storage, filesystem image save, clipboard, system share, fullscreen, platform info) |

## Tech Stack

| Layer | Technology |
| ----- | ---------- |
| Host UI | React 19, Mantine 9, @tabler/icons-react, React Router 7, zustand |
| 3D games | Three.js (WebGL), vanilla TypeScript + Vite per game, custom physics / gameplay |
| Desktop | Tauri 2 (Rust), native storage & image saving |
| Backend (optional) | Rust, axum 0.8, rusqlite (SQLite), tower-http CORS |
| Tooling | pnpm 10 workspace, TypeScript 7, Vite 8, Playwright (cover & screenshot capture) |
| Design | Blender-crafted 3D assets in select titles, procedural low-poly worlds in others |

## Quick Start

**Requirements:** Node.js 20+, pnpm 10+, and optionally Rust (stable) for the desktop app / backend.

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Start the web host (http://localhost:1420)
pnpm dev
```

Open <http://localhost:1420> and pick a game. Data is stored locally (Mock mode) by default.

> **开发预览无需先编译游戏**：`pnpm dev` 下大厅会把 `/__dev/<gameId>/` 按需代理到对应游戏的 Vite 开发服务器（端口 5300+，首次打开某款游戏时懒启动），改完游戏代码直接刷新即可看到效果并享 HMR，无需执行 `pnpm build:games`。只有生产构建（`pnpm build:web` / `pnpm tauri:build`）才需要 `build:games`。
>
> **移动端预览**：dev server 已监听 `0.0.0.0`，手机与电脑在同一局域网时，浏览器打开 `http://<电脑局域网IP>:1420` 即可体验；触屏设备会自动显示虚拟摇杆与动作按键（桌面端可加 `?touch=1` 强制显示调试）。

### Desktop app (Tauri 2)

```bash
pnpm tauri:dev      # development window
pnpm tauri:build    # production Windows installer
```

### Web production build

```bash
pnpm build:web      # build:games + build:shell
pnpm preview
```

### Optional HTTP backend

```bash
pnpm server:dev     # starts apps/server (axum + SQLite)
```

Then start the client in HTTP mode:

```bash
# PowerShell
$env:VITE_SERVICE_MODE="http"; $env:VITE_API_BASE_URL="http://localhost:8787"; pnpm dev
```

```bash
# bash
VITE_SERVICE_MODE=http VITE_API_BASE_URL=http://localhost:8787 pnpm dev
```

### Other useful scripts

| Command | Description |
| ------- | ----------- |
| `pnpm dev:game <id>` | Run a single game in isolation for fast iteration |
| `pnpm build:game <id>` | Build only one game into the host |
| `pnpm typecheck` | Type-check the host app |
| `pnpm shots` | Capture game covers and in-game screenshots with Playwright |

## Project Structure

```
fungame/
├─ apps/
│  ├─ client/               # Host shell: React 19 + Mantine 9 + Vite + Tauri 2
│  │  ├─ src/
│  │  │  ├─ pages/          # Lobby, Library, Detail, Play, Rankings, Profile, Settings
│  │  │  ├─ components/     # AppLayout, GameCard, ResultModal, ShareModal, PosterModal, AdModal
│  │  │  ├─ i18n/           # zh/en dictionaries, typed t(), locale persistence
│  │  │  ├─ store/          # zustand app & dialog stores
│  │  │  └─ lib/            # services bootstrap, formatters
│  │  ├─ public/            # covers, screenshots, built games (git-ignored)
│  │  └─ src-tauri/         # Tauri 2 Rust shell
│  └─ server/               # Optional axum + SQLite backend
├─ games/                   # 18 standalone Three.js games (one Vite app each)
├─ packages/
│  ├─ game-registry/        # Game metadata, categories, scores, en translations, helpers
│  ├─ game-sdk/             # Host ↔ game postMessage bridge (init, pause, mute, score, gameOver, save, ad, share)
│  ├─ platform/             # Platform adapter (Web / Tauri)
│  ├─ services/             # Auth, wallet, leaderboard, progress, saves, ads, share, poster (Mock + HTTP)
│  └─ shared-types/         # Shared types, defaults, categories, locale
├─ docs/images/             # README screenshots & badges
├─ scripts/                 # Build-all-games, single-game dev, capture covers/screenshots
└─ package.json             # Workspace scripts
```

## How Games Plug In

Each folder under `games/` is a normal Vite app that loads the shared SDK:

1. Add a metadata entry in [`packages/game-registry/src/index.ts`](packages/game-registry/src/index.ts) (id, title, categories, tags, input, orientation, scoring, cover, screenshots, controls, how-to-play).
2. Add its English copy in [`packages/game-registry/src/locales.ts`](packages/game-registry/src/locales.ts).
3. Create `games/<id>/` with `index.html`, `src/main.ts` and `vite.config.ts` using `defineGameConfig("<id>")` from `@fungame/game-sdk/vite`.
4. Use the SDK to report score / game over / state / save data and to listen for init (mute, quality) and pause/resume commands.
5. Run `pnpm dev:game <id>`, then `pnpm build:game <id>` to embed it into the host.

The host owns all platform concerns (coins, leaderboards, saves, ads, sharing, localization); games only need to speak the small postMessage protocol.

## Internationalization

- Dictionaries live in [`apps/client/src/i18n/messages.ts`](apps/client/src/i18n/messages.ts); `en` is type-checked against the exact key set of `zh`.
- `useT()` returns `t(key, vars)` and the active locale; `useGames()` / `useGame(id)` return localized metadata.
- A compact `中 / EN` switch sits in the header (desktop) and a full selector in **Settings → Language**; the choice persists in `AppSettings.locale` and is auto-detected from the browser on first launch.
- Game metadata, scoring units, the 1080×1440 poster renderer, share copy, mock wallet/invite messages and time formatting are all locale-aware.

## Roadmap

- [ ] Real rewarded-ad SDK providers (Android / Web / desktop)
- [ ] Cloud account login (email / OAuth) on top of the existing identity model
- [ ] Gamepad glyph hints and remapping UI
- [ ] More community games + a `create-fungame-game` scaffold
- [ ] Replay / ghost runs and weekly tournaments

## Contributing

Contributions are welcome — new games, bug fixes, translations, accessibility and performance improvements alike.

1. Fork the repo and create a branch: `git checkout -b feat/my-feature`.
2. Keep changes focused; run `pnpm typecheck` and `pnpm build:web` before pushing.
3. Follow the existing code style (TypeScript strict, functional React components, Mantine components for UI, no custom CSS files unless necessary).
4. Open a pull request describing what changed and how to verify it. Screenshots or short clips help a lot for visual changes.

If you find a bug or have an idea, open an [issue](https://github.com/fun-think/fungame/issues) first — feedback is the fastest way to make the project better.

## Star History

Live chart: [star-history.com/#fun-think/fungame](https://star-history.com/#fun-think/fungame&Date)

## License

[MIT](LICENSE) © 2026 FunGame Contributors

If FunGame made you smile, consider giving it a star — it helps more players find the arcade.
