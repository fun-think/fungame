import type { GameMeta } from "@fungame/shared-types";

/** 单款游戏的英文文案覆盖（缺省字段回退中文元数据） */
export interface GameTranslation {
  title: string;
  subtitle: string;
  tags: string[];
  description: string;
  howToPlay: string;
  /** 计分单位（英文），例如 pts / s / Goals */
  unit?: string;
}

/** 18 款游戏的英文元数据，键为 GameMeta.id */
export const GAME_EN: Record<string, GameTranslation> = {
  "3dball": {
    title: "3D Roll & Roll",
    subtitle: "Physics ball adventure",
    tags: ["3D", "Physics", "Platformer", "Gamepad"],
    description:
      "Roll and bounce a physics marble across floating platforms and traps, grab coins and race to the goal — one slip and it's a long way down.",
    howToPlay:
      "WASD / arrow keys to roll, Space to jump, Shift to boost, drag the mouse to orbit the camera; gamepad supported. Collect coins, keep your balance and don't fall off.",
    unit: "Coins",
  },
  bird: {
    title: "Slingshot Birds 3D",
    subtitle: "Slingshot physics",
    tags: ["Physics", "Slingshot", "Levels"],
    description:
      "Slingshot physics in 3D: drag to aim, release to launch and topple wood, stone and glass forts with a limited flock of birds. 3 levels of real physics collapse and chain-reaction scoring.",
    howToPlay:
      "Hold a bird and drag back to set angle and power, then release to launch. Break blocks for +500, pop pigs for +5000, and each unused bird is worth +10000.",
    unit: "pts",
  },
  clover: {
    title: "Clover Quest",
    subtitle: "3D cartoon side-scrolling action adventure",
    tags: ["3D", "Platformer", "Side-scroller", "Adventure", "Cartoon", "Touch"],
    description:
      "Guide Pip, a little green-hooded adventurer, across three stages of Windbell Meadow — Clover Slope, Sunset Gully and Lantern Hill. Run, jump, stomp sproutlings and kick shellbugs, bump ? blocks, munch star apples to grow, shake the star bell for invincibility and raise the checkered flag.",
    howToPlay:
      "A / D or arrows to move, Space / W / ↑ to jump (hold for a higher jump), Shift to run. Stomp enemies from above, bump a shellbug's shell to send it sliding through other enemies (never stomp a spiky), bump ? blocks for coins and power-ups and bounce on springs to reach high ledges. Esc / P pause, M mute; gamepad and touch supported.",
    unit: "pts",
  },  flappy: {
    title: "WINGDASH 3D",
    subtitle: "Low-poly flyer",
    tags: ["3D", "Arcade", "Reflex"],
    description:
      "Low-poly 3D flyer: flap through the pipes as the pace picks up — hit a pipe or the ground and the run is over.",
    howToPlay: "Click / tap / Space / Up to flap and score through pipe gaps. P / Esc to pause, R to restart.",
    unit: "pts",
  },
  fruit: {
    title: "Fruit Slice 3D",
    subtitle: "Slice & combo",
    tags: ["3D", "Slice", "Reflex"],
    description:
      "3D fruit slicing: swing the mouse or finger to slice flying fruit, chain combos for bonus points, and watch out for bombs.",
    howToPlay:
      "Hold and swipe with the mouse / finger to slash fruit. Missing fruit or hitting a bomb costs a life — three lives and you're out.",
    unit: "pts",
  },
  jumper: {
    title: "Jump Jump 3D",
    subtitle: "Hold, charge, leap",
    tags: ["3D", "Casual", "Combo"],
    description:
      "3D jump-jump: hold to charge, release to leap. Land dead-center for a perfect combo multiplier, and mind the gaps.",
    howToPlay:
      "Hold mouse / touch / Space to charge and release to jump. Landing on the exact center scores a Perfect and builds a combo.",
    unit: "pts",
  },
  match3: {
    title: "Tidy Home · 3D Triple Match",
    subtitle: "3D room tidying match-3",
    tags: ["3D", "Tidying", "Match 3", "Casual"],
    description:
      "The bedroom, kitchen and living room are a mess! Tap the topmost items to drop them into a 7-slot tray, and collect three of a kind to tidy them away. Stacked items must be uncovered before you can grab them. Tidy all three rooms to win.",
    howToPlay:
      "Tap an uncovered item to drop it into the tray; three matching items clear automatically and score points. Chain clears within 5 seconds to raise the combo multiplier (up to ×5). A full 7-slot tray with no match ends the run. Clear the bedroom, kitchen and living room in order — Esc pauses, M mutes.",
    unit: "pts",
  },
  mole: {
    title: "WHACK-A-MOLE 3D",
    subtitle: "3D cartoon whack-a-mole",
    tags: ["3D", "Whack-a-Mole", "Arcade", "Reflex", "Touch"],
    description:
      "Grab the star mallet and guard the nine-hole garden bed: bonk moles the moment they pop up, chase crown-wearing golden moles for bonus time, knock the steel helmet off armored moles and never touch a fuse-lit bomb. Chain bonks for ×2 / ×3 / ×4 multipliers, charge the Star Frenzy for six seconds of auto-bonking and post the highest score in 60 seconds.",
    howToPlay:
      "Move the mouse over a hole to aim and left-click to swing (tap a hole on touch). Q W E / A S D / Z X C or number keys 1–9 bonk a specific hole directly; arrow keys move the cursor and Space swings. Press F / right-click / the HUD button when the star meter is full to trigger Star Frenzy. Esc / P pause, M mute; gamepad supported (stick or d-pad aim, A swing, X frenzy, Start pause).",
    unit: "pts",
  },
  rhythm: {
    title: "Rhythm Planet 3D",
    subtitle: "3D cosmic concert rhythm game",
    tags: ["3D", "Rhythm", "Music", "Arcade", "Touch", "Gamepad"],
    description:
      "Lead a chibi animal band on a neon orbital stage in a 60-second space concert. Notes fall down four instrument lanes — tap, hold the long beams and sweep through diamond slide chains, and hit the Star accent on phrase downbeats. Build combo and energy to trigger an 8-second FEVER that doubles every point. Three original songs, six charts across Normal and Hard, ranks from S+ to D.",
    howToPlay:
      "D F J K hit the four lanes (drums / bass / keytar / guitar); hold long notes until the beam ends; press each lane in order along diamond slide chains; press Space on Star accents. On touch or mouse, tap and drag across the lane zones or use the Star button. Esc / P pause, M mute; gamepad A B X Y lanes, LB / RB Star, Start pause. If energy drops to zero the show ends; results rank by accuracy from S+ to D.",
    unit: "pts",
  },  relic: {
    title: "Relic Link 3D",
    subtitle: "3D Chinese treasure link puzzle",
    tags: ["3D", "Link Puzzle", "Onet", "Puzzle", "Casual", "Touch", "Gamepad"],
    description:
      "A moonlit treasure pavilion, a jade-inlaid rosewood board and ten 3D relics. Pick two identical relics and connect them with a glowing ribbon of at most two turns — the link may even run along the jade walkway outside the board. Clear three pavilions against the clock with combo multipliers, hints and shuffles, and chase the S-rank Grand Connoisseur title.",
    howToPlay:
      "Click or tap two matching relics; arrow keys or gamepad move the cursor and Enter / Space / A selects. H or the HUD button reveals a valid pair, S reshuffles the remaining relics, Esc / P pauses, M mutes. Links may turn at most twice and can travel around the outside jade walkway. Consecutive clears within 5 seconds raise the multiplier up to ×3. Clear all three pavilions before time runs out.",
    unit: "pts",
  },
  rift: {
    title: "Rift Raid 3D",
    subtitle: "First/third-person roguelike shooter",
    tags: ["3D", "Shooter", "Roguelike", "FPS", "TPS", "Sci-Fi", "Boss", "Build"],
    description:
      "A sci-fi roguelike shooter with instant first/third-person switching: fight through three floors of six branching rooms each — combat, elite, supply, shop, event, rest and a boss. Pick one of three chips after every fight to shape your build, buy weapons, chips and repairs with alloy, and collect weapons rolled with rarity (common / rare / epic / legendary) and affixes (rapid, piercing, explosive rounds, vampiric rounds and more). Five enemy types (six with their bosses) are skinned 19-bone skeletal rigs with Idle / Move / attack / Death animation clips, leading up to three two-phase bosses — the Sentinel mech, the Reaper and the Rift Core — with three difficulty tiers, permanent core upgrades and an ad revive.",
    howToPlay:
      "WASD to move, mouse to look, left click to fire, right click to aim, R to reload, Shift to dash (with i-frames), Space to jump, Q / wheel to switch weapons, E to pick up or buy at pedestals, V to switch FPS/TPS at any time, 1/2/3 to pick chips or event options, Enter to descend to the next floor, Esc / P pause, M mute. Gamepad: left stick move, right stick look, RT fire, LT aim, A jump, B dash, X reload, Y switch weapon, RB interact, LB toggle view, Start pause, D-pad to pick chips and events. On touch devices a virtual joystick and action buttons appear automatically. Headshots deal double damage and bonus score. Walk into a portal to choose the next room; spend alloy in shops; earn cores at the end of a run for permanent upgrades and higher difficulties. Defeat can be reversed once per run with a rewarded ad.",
    unit: "pts",
  },
  snake: {
    title: "3D Snake",
    subtitle: "The classic reborn",
    tags: ["3D", "Classic", "Casual"],
    description:
      "Classic snake in 3D: guide a chunky cartoon snake across an angled board, eating fruit to grow longer. Hitting a wall or yourself ends the run.",
    howToPlay:
      "Arrows / WASD to move, Space / Enter to start or pause, P / Esc to pause, drag the mouse to orbit the camera. Each fruit is worth 1 point and speeds you up.",
    unit: "pts",
  },
  splash: {
    title: "Splash Rush 3D",
    subtitle: "3D tropical water-park slide runner",
    tags: ["3D", "Runner", "Endless", "Water Park", "Touch", "Gamepad"],
    description:
      "Ride a surfboard as a penguin down a rainbow water-park flume! Three-lane endless sliding down a winding, descending slide: gravity speeds you up on steep drops and slows you on gentle ramps. Switch lanes around red-and-white buoys, jump over spinning rings and striped barricades, grab golden starfish to stack combo multipliers and catch sunglass-wearing lucky ducks to restore a heart. Push past 18 / 22.5 / 28 m/s into the Rapids, Wild Waves and Maelstrom speed tiers.",
    howToPlay:
      "Left / Right or A / D switch lanes, Space / Up / W jumps (press in the air to buffer a landing jump). Mouse click or touch tap / up-swipe jumps, drag or swipe left / right changes lanes. Hitting a buoy, ring or barricade costs one heart; three hearts end the run, with 1.5 s of invulnerability after each hit. Starfish combo tiers at 3 / 6 / 10 / 15 raise the multiplier to ×1.5 / ×2 / ×2.5 / ×3 and drop after 2.8 s without a starfish. Esc / P pause, M mute; gamepad stick / d-pad lanes, A jump, Start pause.",
    unit: "pts",
  },
  tetris: {
    title: "CUBEFALL · 3D Block Drop",
    subtitle: "3D block stacking",
    tags: ["3D", "Block Drop", "Classic", "Touch"],
    description:
      "Block stacking on a fixed-perspective 3D board: move, rotate, hold and hard drop. Clear lines to level up and speed up, then chase the high score.",
    howToPlay:
      "Left / Right to move, Up / X to rotate clockwise, Z / Ctrl to rotate counter-clockwise, Down to soft drop, Space to hard drop, C / Shift to hold, P / Esc to pause, R to restart; touch buttons supported.",
    unit: "pts",
  },
  topdown: {
    title: "Mowstar 3D",
    subtitle: "2.5D top-down horde-slayer",
    tags: ["3D", "Horde", "Roguelite", "Action", "Stress-relief", "Boss", "Gamepad", "Touch"],
    description:
      "A 2.5D top-down horde-slayer set in a twilight meadow: pilot a star mower with four fully automatic weapons — orbiting saw blades, homing star bolts, a ground nova pulse and meteor rain. Dash through the swarm, charge and unleash a screen-clearing Star Burst, pick one of three upgrades every level to build your loadout, and face the crowned Glutton King and its Eclipse form across a four-minute run with up to a ×5 combo multiplier.",
    howToPlay:
      "WASD / arrow keys to move — all weapons fire automatically. Space / Shift / right click to dash (i-frames, damages and knocks back enemies), E / F / Q to unleash a fully charged Star Burst, 1 / 2 / 3 or click a card to pick an upgrade on level-up, Esc / P pause, M mute. Gamepad: left stick move, A Star Burst, B dash, Start pause. On touch devices a virtual joystick plus dash and Star Burst buttons appear automatically.",
    unit: "pts",
  },
  fighter: {
    title: "Blaze & Thunder 3D",
    subtitle: "3D arcade fighting",
    tags: ["3D", "Fighting", "Arcade", "Versus", "Super Arts", "Local 2P", "AI", "Gamepad", "Touch"],
    description:
      "A 3D arcade fighter on a sunset harbor rooftop: Ling Yan the Blazing Fist faces Cang Lei the Thunder Step. Chain lights, heavies and kicks, cancel into specials — fireballs, invincible rising dragon uppercuts, sweeping lows and flying jump kicks — then spend a full gauge on a cinematic Super Art barrage. Lows must be crouch-blocked, jump-ins must be stand-blocked, and fireballs can clash; fight three AI tiers or a friend on one keyboard, gamepad or touch in a best-of-three showdown.",
    howToPlay:
      "A / D move, W jump, S crouch, J / K / L light / heavy / kick (while crouching: low jab / rising launcher / sweep), Space fireball (25 meter), U dragon uppercut (25 meter, invincible startup), I Super Art (100 meter), Shift or hold back to guard (crouch-guard blocks lows). Double-tap a direction to dash. Light hits can be canceled into heavy / kick and then into specials or Super. Esc / P pause, M mute. Local 2P: arrows + Numpad 1 / 2 / 3 attacks, 5 fireball, 4 uppercut, 6 Super, 0 guard; gamepad and touch controls are supported.",
    unit: "pts",
  },
  xiangqi: {
    title: "CHU HE HAN JIE · 3D Chinese Chess",
    subtitle: "3D Chinese chess vs AI",
    tags: ["3D", "Chinese Chess", "AI", "2P", "Touch"],
    description:
      "Chinese chess (xiangqi) in a moonlit pavilion: a rosewood table, huanghuali board and hand-carved wooden pieces. Play three AI strengths or share the screen with a friend — take red or black, undo, use three hints per game and enjoy full xiangqi rules.",
    howToPlay:
      "Tap one of your pieces, then a golden move marker (captures show a crimson beacon). Right-drag to orbit and wheel to zoom; U undo, H hint, C reset camera, Esc pause. Touch supported.",
  },
  zombie: {
    title: "Plant Defense",
    subtitle: "3D lawn tower defense",
    tags: ["3D", "Tower Defense", "Strategy", "Levels"],
    description:
      "3D lawn tower defense: collect sun, deploy plants and turrets, and hold the 9×5 lawn against wave after wave of zombies across 4 levels.",
    howToPlay:
      "Click a card and a lawn tile to plant, click sun to collect, number keys 1-9 to pick a card, Space to pause, Esc to cancel. Don't let the zombies reach your house.",
    unit: "Levels",
  },
};

/** 将游戏元数据转换为指定语言的展示副本（不修改原始注册表） */
export function localizeGameMeta(meta: GameMeta, locale: "zh" | "en"): GameMeta {
  if (locale !== "en") return meta;
  const tr = GAME_EN[meta.id];
  if (!tr) return meta;
  return {
    ...meta,
    title: tr.title,
    subtitle: tr.subtitle,
    tags: tr.tags,
    description: tr.description,
    howToPlay: tr.howToPlay,
    scoring: {
      ...meta.scoring,
      unit: tr.unit ?? meta.scoring.unit,
    },
  };
}

/** 计分单位的英文映射（用于未本地化完整元数据时单独取单位） */
export function getEnglishUnit(meta: GameMeta): string | undefined {
  return GAME_EN[meta.id]?.unit ?? meta.scoring.unit;
}
