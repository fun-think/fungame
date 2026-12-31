# FunGame

<p align="center">
  <b>20 finished, store-ready 3D games in one open arcade shell — built with React 19, Three.js and Tauri 2.</b><br/>
  20 款完整可玩的 3D 游戏合集，一套开源的游戏大厅壳子。
</p>

<p align="center">
  🌐 <b>Play online:</b> <a href="https://fun-think.github.io/fungame/"><b>https://fun-think.github.io/fungame/</b></a>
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
  <img src="docs/images/lobby-en.jpg" alt="FunGame lobby — 20 playable 3D games in one arcade shell" width="100%" />
</p>

---

## Why FunGame?

- **20 finished 3D games, not demos.** Arcade, puzzle, tower defense, platformers, rhythm, board games, water-park runner, a 3D arcade fighter, a 2.5D top-down horde-slayer, an anti-gravity kart grand prix and a first-person island-liberation shooter — each is a self-contained Vite + Three.js app wired into one shell.
- **One shell, many surfaces.** The same codebase runs as a **Web page**, a **Windows desktop app** (Tauri 2) and a **mobile-friendly** responsive web app, with keyboard + mouse + touch + gamepad support.
- **Real game platform features.** Accounts, coins wallet, daily leaderboards, cloud saves, rewarded ads (pluggable provider), invite/share rewards, score posters, favorites and per-game best scores are all implemented.
- **Bilingual end to end.** The host UI, game metadata, store covers, posters, share copy and **the in-game UI of all 20 games** are localized in Simplified Chinese and English, and switch live from the header or Settings.
- **Zero-backend by default.** Ships with a complete Mock service layer (localStorage / Tauri Store) so `pnpm dev` works offline; flip one env var to use the included Rust `axum + SQLite` server.
- **Open and MIT licensed.** Fork it, swap the games, keep the shell, or ship your own arcade.

## Store Covers

Every game ships a professionally composed store cover (1536×960) in both Simplified Chinese (`covers/<id>.jpg`) and English (`covers/<id>.en.jpg`), plus a text-free hero banner (`covers/<id>.hero.jpg`) used on the lobby and detail pages.

| | | | |
| :---: | :---: | :---: | :---: |
| <img src="docs/images/games/3dball.en.jpg" alt="Roll &amp; Roll cover" width="200" /><br/><sub><b>Roll &amp; Roll</b> · 3D physics marble adventure</sub> | <img src="docs/images/games/bird.en.jpg" alt="Slingshot Birds cover" width="200" /><br/><sub><b>Slingshot Birds</b> · 3D physics destruction</sub> | <img src="docs/images/games/flappy.en.jpg" alt="Wingdash cover" width="200" /><br/><sub><b>Wingdash</b> · Low-poly 3D arcade flyer</sub> | <img src="docs/images/games/fruit.en.jpg" alt="Fruit Slice cover" width="200" /><br/><sub><b>Fruit Slice</b> · 3D slicing arcade</sub> |
| <img src="docs/images/games/jumper.en.jpg" alt="Leap Blocks cover" width="200" /><br/><sub><b>Leap Blocks</b> · 3D charge-and-hop arcade</sub> | <img src="docs/images/games/match3.en.jpg" alt="Tidy Home cover" width="200" /><br/><sub><b>Tidy Home</b> · 3D tidy-up match-3</sub> | <img src="docs/images/games/snake.en.jpg" alt="Snake 3D cover" width="200" /><br/><sub><b>Snake 3D</b> · Classic arcade reborn</sub> | <img src="docs/images/games/tetris.en.jpg" alt="Cubefall cover" width="200" /><br/><sub><b>Cubefall</b> · 3D block-stacking puzzle</sub> |
| <img src="docs/images/games/zombie.en.jpg" alt="Plant Defense cover" width="200" /><br/><sub><b>Plant Defense</b> · 3D lawn tower defense</sub> | <img src="docs/images/games/xiangqi.en.jpg" alt="Chu He Han Jie cover" width="200" /><br/><sub><b>Chu He Han Jie</b> · 3D Chinese chess</sub> | <img src="docs/images/games/clover.en.jpg" alt="Clover Quest cover" width="200" /><br/><sub><b>Clover Quest</b> · 3D cartoon platform adventure</sub> | <img src="docs/images/games/mole.en.jpg" alt="Whack-a-Mole cover" width="200" /><br/><sub><b>Whack-a-Mole</b> · 3D cartoon whack-a-mole</sub> |
| <img src="docs/images/games/rhythm.en.jpg" alt="Rhythm Planet cover" width="200" /><br/><sub><b>Rhythm Planet</b> · 3D cosmic concert rhythm</sub> | <img src="docs/images/games/relic.en.jpg" alt="Relic Link cover" width="200" /><br/><sub><b>Relic Link</b> · 3D Chinese treasure link puzzle</sub> | <img src="docs/images/games/splash.en.jpg" alt="Splash Rush cover" width="200" /><br/><sub><b>Splash Rush</b> · 3D water-park slide runner</sub> | <img src="docs/images/games/island.en.jpg" alt="Island Hero cover" width="200" /><br/><sub><b>Island Hero</b> · 3D first-person island liberation shooter</sub> |
| <img src="docs/images/games/topdown.en.jpg" alt="Mowstar cover" width="200" /><br/><sub><b>Mowstar</b> · 2.5D top-down horde-slayer</sub> | <img src="docs/images/games/fighter.en.jpg" alt="Blaze &amp; Thunder cover" width="200" /><br/><sub><b>Blaze &amp; Thunder</b> · 3D arcade fighting</sub> | <img src="docs/images/games/doudizhu.en.jpg" alt="Teahouse Dou Dizhu cover" width="200" /><br/><sub><b>Teahouse Dou Dizhu</b> · 3D classic card table</sub> | <img src="docs/images/games/kart.en.jpg" alt="Cosmic Kart GP cover" width="200" /><br/><sub><b>Cosmic Kart GP</b> · 3D anti-gravity kart grand prix</sub> |

<p align="center">
  <img src="docs/images/library-en.jpg" alt="Game library — localized covers and metadata" width="49%" />
  <img src="docs/images/detail-en.jpg" alt="Game detail page — hero banner, stats and leaderboard" width="49%" />
</p>
<p align="center"><sub>Game Library and Game Detail pages in English — the same shell in Simplified Chinese swaps to localized covers, titles and UI.</sub></p>

## Games

| # | Game | Genre | Input | Scoring |
| - | ---- | ----- | ----- | ------- |
| 1 | **Roll & Roll** — 3D physics marble adventure: roll, jump and boost across floating tracks to collect coins | Arcade | KB / Mouse / Gamepad | Coins |
| 2 | **Slingshot Birds** — 3D physics destruction: pull the slingshot and topple the pigs' fortresses | Arcade | Mouse / Touch | High score |
| 3 | **Wingdash** — low-poly 3D arcade flyer: one-button flap through the pipe gaps | Arcade | Keyboard / Mouse / Touch | High score |
| 4 | **Fruit Slice** — 3D slicing arcade: swipe through flying fruit and chain combos | Arcade | Mouse / Touch | High score |
| 5 | **Leap Blocks** — 3D charge-and-hop arcade: hold to charge, hop across blocks and land perfect combos | Arcade | Keyboard / Mouse / Touch | High score |
| 6 | **Tidy Home** — 3D tidy-up match-3: sort stacked rooms layer by layer by matching triples | Puzzle | Mouse / Touch | High score |
| 7 | **Snake 3D** — classic arcade reborn: the timeless snake game on a 3D board | Arcade | Keyboard / Mouse | High score |
| 8 | **Cubefall** — 3D block-stacking puzzle: fixed-perspective falling blocks, line clears and levels | Puzzle | Keyboard / Touch | High score |
| 9 | **Plant Defense** — 3D lawn tower defense: 9×5 lawn, 4 levels, 15 plant & tower cards (9 sun producers, 6 turrets) against 9 zombie types | Action | Mouse / Keyboard | Levels cleared |
| 10 | **Chu He Han Jie** — 3D Chinese chess: moonlit pavilion xiangqi vs three AI tiers or local 2P | Board | Keyboard / Mouse / Touch | Casual (unranked) |
| 11 | **Clover Quest** — 3D cartoon platform adventure across three stages: Clover Slope, Sunset Gully and Lantern Hill | Action | KB / Gamepad / Touch | High score |
| 12 | **Whack-a-Mole** — 3D cartoon whack-a-mole: 60-second sprint with combos, golden moles, helmet moles and Star Frenzy | Arcade | Mouse / KB / Gamepad / Touch | High score |
| 13 | **Rhythm Planet** — 3D cosmic concert rhythm game: 4-lane tap, hold, slide chains and Star accents across three original songs and six charts | Arcade | KB / Mouse / Gamepad / Touch | High score |
| 14 | **Relic Link** — 3D Chinese treasure link puzzle: connect matching relics with a ribbon of at most two turns (around the outer jade walkway if needed) across three timed pavilions | Puzzle | Mouse / KB / Gamepad / Touch | High score |
| 15 | **Splash Rush** — 3D water-park slide runner: gravity-driven runs down a winding descending flume with buoys, rings, barricades, starfish combo multipliers (up to ×3) and lucky ducks | Arcade | KB / Mouse / Gamepad / Touch | High score |
| 16 | **Mowstar** — 2.5D top-down horde-slayer: pilot a star mower with four auto-firing weapons (orbit blades / star bolts / nova pulse / meteor rain), dash through the swarm, unleash a charged Star Burst, pick one of three upgrades every level and face the Glutton King and its Eclipse form across a four-minute run with up to a ×5 combo multiplier | Action | KB / Mouse / Gamepad / Touch | High score |
| 17 | **Blaze & Thunder** — 3D arcade fighting: Ling Yan the Blazing Fist faces Cang Lei the Thunder Step — chain lights, heavies and kicks and cancel into fireballs, invincible rising dragon uppercuts, sweeping lows and jump kicks, then spend a full gauge on a cinematic Super Art barrage; three AI tiers or local 2P, gamepad and touch in a best-of-three showdown | Action | KB / Mouse / Gamepad / Touch | High score |
| 18 | **Teahouse Dou Dizhu** — 3D classic card table: a 3D teahouse Dou Dizhu table — bid for landlord, claim the three bottom cards and play the full rule set (straights, consecutive pairs, airplanes, four-with-two, bombs, rocket) against two AI rivals across three skill tiers, with hints, auto-play and multipliers for bombs, spring and anti-spring | Board | Mouse / KB / Touch | Best single-round bean win |
| 19 | **Cosmic Kart GP** — 3D anti-gravity kart grand prix: 16 themed circuits across four cups, eight animal racers, nine rank-weighted items, blue / orange / purple drift mini-turbos, glider ramps and 360° air tricks, anti-gravity hover zones with spin boosts, 50 / 100 / 150cc classes, single races and four-race point grand prixs | Racing | KB / Gamepad / Touch | Star points |
| 20 | **Island Hero** — 3D first-person island liberation shooter: scout and tag guards with binoculars, sneak through tall grass or charge in, free four Blackfin outposts (Coral Cove, Mangrove Sawmill, Seawatch Lighthouse, Ironfin Keep), blow up chain-reacting barrels, set grass slopes ablaze with molotovs, silence or survive the alarm reinforcements, pick one of three perks on every level-up and defeat Warlord Ironfin; three difficulties and high-score rankings | Shooters | Keyboard / Mouse / Gamepad / Touch | Higher score |

Every game also ships a localized store cover (`covers/<id>.jpg` + `covers/<id>.en.jpg`), a text-free hero banner, two in-game screenshots and a how-to-play card inside the app.

## Features

| Area | What you get |
| ---- | ------------ |
| **Lobby** | Featured hero carousel with text-free key art, continue playing, category shortcuts, editor's picks, trending top 5, events center |
| **Library** | Full-text search (titles, subtitles, tags, categories), category and input filters, sort by heat / rating, shareable URL state |
| **Game detail** | Hero banner, screenshots, scoring rules, input & orientation badges, personal best, global rank, top 5, related games, favorites |
| **Play shell** | Sandboxed iframe host, loading & timeout fallback, pause / restart / mute / fullscreen bar, landscape hint, SDK bridge (score, game over, save, ads, share, error) |
| **Results** | New-record detection, leaderboard submission, base coin reward, rewarded-ad coin doubling, poster export (1080×1440), share dialog |
| **Rankings** | Daily / weekly / all-time boards, personal rank card, top 10, "my rank" divider when outside top 10 |
| **Profile** | Identity & account binding (simulated), invite code, coin balance, rewarded-ad counter, invites, coin history, cloud saves, favorites |
| **Growth loop** | Rewarded ads (pluggable `AdProvider` + mock presenter), invite codes with mutual coin rewards, share links carrying `?invite=` and auto-binding |
| **i18n** | 简体中文 / English across the host UI, metadata, localized covers, posters, share copy, dates **and the in-game UI of every game**, with live language switching and persisted settings |
| **Platform** | Web and Tauri 2 desktop adapters (storage, filesystem image save, clipboard, system share, fullscreen, platform info) |

## Tech Stack

| Layer | Technology |
| ----- | ---------- |
| Host UI | React 19, Mantine 9, @tabler/icons-react, React Router 7, zustand |
| 3D games | Three.js (WebGL), React Three Fiber, vanilla TypeScript + Vite per game, custom physics / gameplay |
| Desktop | Tauri 2 (Rust), native storage & image saving |
| Backend (optional) | Rust, axum 0.8, rusqlite (SQLite), tower-http CORS |
| Tooling | pnpm 10 workspace, TypeScript 7, Vite 8, Playwright (screenshot capture), Vitest |
| Art & audio | ComfyUI (Z-Image key art, ACE-Step music, synthesized SFX), Blender-crafted 3D assets, procedural low-poly worlds |

## Quick Start

**Play online:** <https://fun-think.github.io/fungame/> — every push to `main` is built and deployed to GitHub Pages by GitHub Actions.

**Requirements:** Node.js 20+, pnpm 10+, and optionally Rust (stable) for the desktop app / backend.

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Start the web host (http://localhost:1420)
pnpm dev
```

Open <http://localhost:1420> and pick a game. Data is stored locally (Mock mode) by default.

> **No need to build games for dev preview:** under `pnpm dev` the shell lazily proxies `/__dev/<gameId>/` to that game's own Vite dev server (port 5300+, started on demand), so edits inside a game show up instantly with HMR — no `pnpm build:games` required. Only production builds (`pnpm build:web` / `pnpm tauri:build`) need `build:games`.
>
> **Mobile preview:** the dev server listens on `0.0.0.0`; open `http://<your-LAN-IP>:1420` on a phone in the same Wi-Fi network. Touch devices show the virtual stick and action buttons automatically (append `?touch=1` on desktop to force them for debugging).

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
$env:VITE_SERVICES_MODE="http"; $env:VITE_API_BASE="http://localhost:8787"; pnpm dev
```

```bash
# bash
VITE_SERVICES_MODE=http VITE_API_BASE=http://localhost:8787 pnpm dev
```

### Other useful scripts

| Command | Description |
| ------- | ----------- |
| `pnpm dev:game <id>` | Run a single game in isolation for fast iteration |
| `pnpm build:game <id>` | Build only one game into the host |
| `pnpm typecheck` | Type-check the host app |
| `pnpm --filter @fungame/game-<id> typecheck` | Type-check a single game |
| `pnpm --filter @fungame/game-<id> test` | Run a game's Vitest suite |
| `pnpm shots` | Capture in-game screenshots with Playwright (covers are designed key art, not screenshots) |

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
│  │  │  └─ lib/            # services bootstrap, formatters, asset URLs
│  │  ├─ public/            # covers (<id>.jpg / <id>.en.jpg / <id>.hero.jpg), screenshots, built games (git-ignored)
│  │  └─ src-tauri/         # Tauri 2 Rust shell
│  └─ server/               # Optional axum + SQLite backend
├─ games/                   # 20 standalone Three.js games (one Vite app each)
├─ packages/
│  ├─ game-registry/        # Game metadata, categories, scores, en translations, localizeGameMeta
│  ├─ game-sdk/             # Host ↔ game bridge (init, pause, mute, locale, score, gameOver, save, ad, share) + createGameI18n
│  ├─ platform/             # Platform adapter (Web / Tauri)
│  ├─ services/             # Auth, wallet, leaderboard, progress, saves, ads, share, poster (Mock + HTTP)
│  └─ shared-types/         # Shared types, defaults, categories, locale
├─ docs/images/             # README screenshots, localized game covers & badges
├─ scripts/                 # Build-all-games, single-game dev, in-game screenshot capture
└─ package.json             # Workspace scripts
```

## How Games Plug In

Each folder under `games/` is a normal Vite app that loads the shared SDK:

1. Add a metadata entry in [`packages/game-registry/src/index.ts`](packages/game-registry/src/index.ts) (id, title, subtitle, categories, tags, input, orientation, scoring, cover, screenshots, controls, how-to-play).
2. Add its English copy in [`packages/game-registry/src/locales.ts`](packages/game-registry/src/locales.ts) — `localizeGameMeta` also swaps `cover` to `covers/<id>.en.jpg`.
3. Create `games/<id>/` with `index.html`, `src/main.tsx` and `vite.config.ts` using `defineGameConfig("<id>")` from `@fungame/game-sdk/vite`.
4. Use the SDK to report score / game over / state / save data and to listen for `init` (mute, quality, locale), `setLocale` and pause/resume commands.
5. Add `src/game/i18n.ts` with `createGameI18n({ zh, en })` from `@fungame/game-sdk` and a `useT()` hook, then drive all in-game copy through `t("key")`.
6. Run `pnpm dev:game <id>`, then `pnpm build:game <id>` to embed it into the host.

The host owns all platform concerns (coins, leaderboards, saves, ads, sharing, localization); games only need to speak the small postMessage protocol.

## Internationalization

- Dictionaries live in [`apps/client/src/i18n/messages.ts`](apps/client/src/i18n/messages.ts); `en` is type-checked against the exact key set of `zh`.
- `useT()` returns `t(key, vars)` and the active locale; `useGames()` / `useGame(id)` return localized metadata.
- A compact `中 / EN` switch sits in the header (desktop) and a full selector in **Settings → Language**; the choice persists in `AppSettings.locale` and is auto-detected from the browser on first launch.
- Game metadata, scoring units, the 1080×1440 poster renderer, share copy, mock wallet/invite messages, time formatting and the store covers are all locale-aware.
- **In-game UI:** every game keeps a `src/game/i18n.ts` dictionary built with `createGameI18n({ zh, en })` from [`@fungame/game-sdk`](packages/game-sdk/src/i18n.ts). The host passes `locale` in the `init` command (`settings.locale`) and pushes `{ type: "setLocale", locale }` on every live switch, so menus, HUDs, overlays, item names and announcements all change language without reloading. Standalone dev builds accept `?locale=zh|en`.
- **Localized covers:** `covers/<id>.jpg` holds the Simplified Chinese cover and `covers/<id>.en.jpg` the English one; `localizeGameMeta` swaps them for English, while `covers/<id>.hero.jpg` (text-free key art) powers the lobby and detail hero banners in both languages.

## About & Keywords

**FunGame** is an MIT-licensed, open-source 3D game collection and arcade shell: 20 complete, store-ready browser games — arcade, puzzle, tower defense, platformer, rhythm, board and card games, a 3D fighter, anti-gravity kart racing, a top-down horde-slayer and a first-person island-liberation shooter — each a standalone Vite + Three.js app wired into one React 19 + Mantine lobby and packaged with Tauri 2 for Windows desktop and mobile-friendly Web. The shell ships accounts, a coins wallet, leaderboards, cloud saves, rewarded ads, shareable score posters, favorites and live Simplified Chinese / English localization (including in-game UI and store covers). It runs with zero backend out of the box and can switch to the bundled Rust axum + SQLite server with one env var.

**English keywords**: 3D games, browser games, HTML5 games, web games, open-source game, game collection, arcade, mini games, game launcher, Three.js, React Three Fiber, React, TypeScript, Vite, Tauri 2, WebGL, WebGPU, Rust, cross-platform, bilingual, first-person shooter, tower defense, rhythm game, fighting game, kart racing, board games, match-3, puzzle, horde survival, indie games, MIT license.

**中文关键词**：3D 游戏合集 · 开源游戏 · 网页游戏 · 浏览器游戏 · HTML5 游戏 · 在线小游戏 · 游戏大厅 · 游戏盒子 · React Three Fiber · Three.js · React 19 · TypeScript · Vite · Tauri 2 · WebGL · WebGPU · Rust · 跨平台 · 中英双语 · 第一人称射击 · 塔防 · 音游 · 格斗 · 竞速 · 棋牌 · 三消 · 益智解谜 · 割草 · 独立游戏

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
