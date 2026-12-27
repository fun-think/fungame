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

/** 22 款游戏的英文元数据，键为 GameMeta.id */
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
  cube: {
    title: "CUBEFALL · 3D Cube",
    subtitle: "3D twisty cube speedrun",
    tags: ["3D", "Twisty Puzzle", "Timed"],
    description:
      "Solve a scrambled 3×3 cube as fast as possible. Turn all six faces with the keyboard or on-screen buttons, and drag to orbit the camera.",
    howToPlay:
      "U / D / L / R / F / B to turn faces (hold Shift to reverse), or tap the on-screen buttons. After the scramble, solve it as fast as you can — lower time ranks higher.",
    unit: "s",
  },
  flappy: {
    title: "WINGDASH 3D",
    subtitle: "Low-poly flyer",
    tags: ["3D", "Arcade", "Reflex"],
    description:
      "Low-poly 3D flyer: flap through the pipes as the pace picks up — hit a pipe or the ground and the run is over.",
    howToPlay: "Click / tap / Space / Up to flap and score through pipe gaps. P / Esc to pause, R to restart.",
    unit: "pts",
  },
  football: {
    title: "NEON LEAGUE",
    subtitle: "Top-down 3D 5-a-side football",
    tags: ["3D", "Football", "Sports", "Competitive"],
    description:
      "Top-down 3D 5-a-side football: lead your squad against AI in two-minute neon league matches. Pass, charge shots and sprint into tackles.",
    howToPlay:
      "WASD / arrows to move, Space to charge a shot / tackle, E / J to pass, Shift to sprint, Esc to pause, Enter to kick off.",
    unit: "Goals",
  },
  fps: {
    title: "LAST SHIFT",
    subtitle: "First-person shooter",
    tags: ["3D", "FPS", "Waves", "Roguelike"],
    description:
      "First-person shooter in an industrial warehouse: use pistols, rifles and shotguns to hold off 10 waves of rogue machines, with bosses on waves 5 and 10. Keyboard, mouse and gamepad supported.",
    howToPlay:
      "WASD to move, mouse to aim and left-click to fire, right-click to aim down sights, R to reload, 1 / 2 / 3 to switch weapons, Shift to sprint, Space to jump, Esc to pause.",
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
  game3: {
    title: "CUBEFALL 3D Match-3",
    subtitle: "3D gem matching",
    tags: ["3D", "Match-3", "Levels", "Strategy"],
    description:
      "N×N×N 3D gem match-3: swap adjacent gems into a line to clear them and trigger cascades. 6 levels, move limits and star ratings.",
    howToPlay:
      "Drag or tap to swap gems; line up three or more of the same color to clear them. T to change depth, R to restart, Space for a hint — hit the target within the move limit.",
    unit: "pts",
  },
  horror: {
    title: "BLACKWOOD · B3 Quarantine",
    subtitle: "First-person horror escape",
    tags: ["3D", "Horror", "Puzzle", "First-Person"],
    description:
      "Abandoned underground facility B3: search the dark for 5 fuses to restore power, open the elevator and escape while dodging the creature roaming the corridors.",
    howToPlay:
      "WASD to move, mouse to look, Shift to sprint, C / Ctrl to crouch, F for flashlight, E to interact. Find all fuses, power up and ride the elevator out.",
    unit: "Fuses",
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
    title: "Push Blocks · 3D Match",
    subtitle: "Physics block pushing",
    tags: ["3D", "Physics", "Match", "Casual"],
    description:
      "Guide a little character across a 5×5 platform, shoving colored blocks together. Squeeze three or more of the same color into a line to clear them while new blocks keep spawning.",
    howToPlay:
      "WASD / arrows to move, Shift to speed up, Space to jump. Push blocks of the same color together to connect three or more and clear them for points.",
    unit: "pts",
  },
  platformer: {
    title: "Cloud Ruins · Cubefall",
    subtitle: "3D platform adventure",
    tags: ["3D", "Platformer", "Adventure", "Gamepad"],
    description:
      "Third-person 3D platform adventure: run and leap through cloud ruins, collect gems, pull levers and push open the goal gate. Double jump, dash and gamepad supported.",
    howToPlay:
      "WASD to move, Space to jump (double jump in the air), Shift to dash, drag mouse / wheel to adjust the camera, E to interact, Esc to pause.",
    unit: "Gems",
  },
  poker: {
    title: "3-Player Dou Dizhu · 3D Table",
    subtitle: "3D card table Dou Dizhu",
    tags: ["3D", "Poker", "AI", "Casual"],
    description:
      "Three-player Dou Dizhu on a top-down 3D table: bid for landlord, play your combos and count multipliers against two AI opponents. Blender-modeled table and cards rendered in real time.",
    howToPlay:
      "Click cards to select, Space to play, P / Esc to pass, H for a hint, R to restart. Beat two AI opponents — first to empty their hand wins.",
  },
  racing: {
    title: "Turbo Ring · 3D Racing",
    subtitle: "3-lap circuit racing",
    tags: ["3D", "Racing", "Time Attack", "Gamepad"],
    description:
      "Third-person 3D racing: go three laps around the circuit against two AI rivals. Nitro boosts, handbrake drifts — set your fastest lap.",
    howToPlay:
      "W / Up to accelerate, S / Down to brake, A / D to steer, Space for handbrake drift, Shift for nitro, Enter to start, R to restart; gamepad supported.",
    unit: "s",
  },
  runner: {
    title: "Neon Runner",
    subtitle: "Endless neon parkour",
    tags: ["3D", "Runner", "Endless", "Touch"],
    description:
      "Three-lane 3D endless runner: dodge through a neon city with lane changes, jumps and rolls. The farther you run and the more coins you grab, the higher your score.",
    howToPlay:
      "Left / Right or A D to change lanes, Space / Up to jump, Down to roll, Enter to start; swipe on touch screens.",
    unit: "pts",
  },
  slide: {
    title: "SKYSLIDE",
    subtitle: "Sky chute racing",
    tags: ["3D", "Slide", "Racing", "Scenery"],
    description:
      "Ride a glass ball down candy-colored chutes from the clouds. Launch off broken ramp ends, steer mid-air and drop into the groove of the next chute. 12 tracks.",
    howToPlay:
      "A / D to steer, Space to jump, W / S to dive or level out, Shift to tuck, C to switch camera, P to pause, R to restart; touch controls on mobile.",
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
  snooker: {
    title: "8-Ball Pool",
    subtitle: "3D pool duel",
    tags: ["3D", "Pool", "AI", "2 Players"],
    description:
      "American 8-ball on a fixed top-down 9-foot table: aim with the mouse and drag to charge your cue. Play against three AI difficulty levels or a friend locally.",
    howToPlay:
      "Move the mouse to aim, hold the left button and drag to charge, release to shoot, Esc to cancel. After a foul, click to place the cue ball.",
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
    title: "NEON HORDE",
    subtitle: "Top-down 3D bullet heaven",
    tags: ["3D", "Roguelike", "Bullet Heaven", "Touch"],
    description:
      "Roguelike horde survival on a neon wasteland: auto-fire, survive 5 minutes of ever-denser mechanical swarms, upgrade weapons and passive modules, and face timed bosses.",
    howToPlay:
      "WASD / arrows to move, auto attack, Space / Shift to dash, press 1 / 2 / 3 to pick upgrades on level-up, Esc to pause; virtual joystick on touch.",
    unit: "pts",
  },
  tps: {
    title: "DEAD ESTATE",
    subtitle: "3D third-person shooter",
    tags: ["3D", "TPS", "Shooter", "Waves"],
    description:
      "Third-person shooter in an abandoned detached villa at night: push in from the front porch, fight through the living room, kitchen, study and overgrown backyard against wave after wave of enemies with gun and melee, dodge, block, crouch and swap weapons.",
    howToPlay:
      "WASD to move, mouse to aim, left-click to fire, right-click to block, F for melee, V to dodge, C to crouch, 1 / 2 to swap weapons, Shift to sprint, Space to jump, R to reload, Esc to pause.",
    unit: "pts",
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
