import { Model, MODELS } from "../game/assets";

type Placement = { pos: [number, number, number]; scale: number; rot?: number };
type ModelPlacement = Placement & { path: string };

const CLOUDS: { pos: [number, number, number]; scale: number; path: string }[] = [
  { pos: [-8, 21, -18], scale: 2.2, path: MODELS.cloud1 },
  { pos: [12, 26, -26], scale: 3, path: MODELS.cloud2 },
  { pos: [30, 19, 15], scale: 2.4, path: MODELS.cloud3 },
  { pos: [52, 24, -22], scale: 3.2, path: MODELS.cloud1 },
  { pos: [74, 20, 9], scale: 2.4, path: MODELS.cloud2 },
  { pos: [94, 27, -18], scale: 3.4, path: MODELS.cloud3 },
  { pos: [22, 16, -32], scale: 2.2, path: MODELS.cloud2 },
];

const TREES: Placement[] = [
  { pos: [-3.3, 0, -3.3], scale: 0.5, rot: 0.4 },
  { pos: [3.3, 0, -3.3], scale: 0.46, rot: 1.2 },
  { pos: [-3.3, 0, 3.3], scale: 0.52, rot: 2.1 },
  { pos: [16.2, 0, 3.5], scale: 0.4, rot: 0.7 },
  { pos: [39.4, 4, -6], scale: 0.42, rot: 1.8 },
  { pos: [60.6, 3, -9.4], scale: 0.48, rot: 2.6 },
];

const BUSHES: Placement[] = [
  { pos: [2.6, 0, 3.1], scale: 0.55, rot: 0.3 },
  { pos: [21.2, 0, 3.4], scale: 0.45, rot: 1.1 },
  { pos: [14.6, 4, -7.6], scale: 0.42, rot: 2.2 },
  { pos: [35.2, 4, -6.2], scale: 0.45, rot: 0.9 },
  { pos: [56.2, 3, -8.8], scale: 0.42, rot: 1.6 },
  { pos: [82, 10, -8.4], scale: 0.4, rot: 2.4 },
];

const ROCKS: Placement[] = [
  { pos: [3.5, 0, 0.9], scale: 0.8, rot: 0.5 },
  { pos: [22.8, 0, -3.6], scale: 0.55, rot: 1.4 },
  { pos: [34.2, 4, -11.8], scale: 0.55, rot: 2.7 },
  { pos: [57.4, 3, -9.2], scale: 0.6, rot: 0.8 },
];

const PLANTS: Placement[] = [
  { pos: [55.2, 3, -3.1], scale: 0.75, rot: 0.2 },
  { pos: [86.2, 10, -7.6], scale: 0.7, rot: 1.5 },
  { pos: [18.4, 4, -4.4], scale: 0.6, rot: 2.2 },
];

const TUFT_Y = -1;

const TUFTS: [number, number, number, number][] = [
  [-1.2, 0, 1.8, 1.4],
  [1.4, 0, -2.2, 1.2],
  [2.4, 0, 2.4, 1],
  [-2.6, 0, 0.4, 1.3],
  [17.2, 0, -2.4, 1.2],
  [21.4, 0, 1.2, 1.1],
  [36.2, 4, -8.2, 1.3],
  [38.6, 4, -7.2, 1.1],
  [55.8, 3, -4.2, 1.2],
  [59.4, 3, -2.6, 1.3],
  [83, 10, -7.2, 1.2],
];

const ISLETS: Placement[] = [
  { pos: [31, -1.5, 10], scale: 1, rot: 0.4 },
  { pos: [46, -0.5, 5], scale: 0.85, rot: 1.5 },
  { pos: [68, 1, -18], scale: 1.1, rot: 2.3 },
  { pos: [8, 3, -18], scale: 0.9, rot: 0.8 },
];

/** 远处残桥：纯背景装饰，不参与碰撞 */
const RUINS: ModelPlacement[] = [
  { pos: [40.5, -0.6, -16], scale: 1, rot: 0.1, path: MODELS.bridge },
  { pos: [43.4, -1.1, -16.6], scale: 1, rot: -0.15, path: MODELS.bridge },
  { pos: [46.6, -1.8, -17.4], scale: 1, rot: 0.25, path: MODELS.bridgeSmall },
];

const FENCES: Placement[] = [
  { pos: [-2.2, 0, -4.3], scale: 1 },
  { pos: [0.8, 0, -4.3], scale: 1 },
  { pos: [17.4, 0, 3.8], scale: 1 },
  { pos: [19.6, 0, 3.8], scale: 1 },
  { pos: [21.8, 0, 3.8], scale: 1 },
  { pos: [81.4, 10, -8.8], scale: 1 },
  { pos: [83.4, 10, -8.8], scale: 1 },
];

const FENCE_POSTS: Placement[] = [
  { pos: [-4.1, 0, -4.3], scale: 1 },
  { pos: [3.3, 0, -4.3], scale: 1 },
  { pos: [23.2, 0, 3.8], scale: 1 },
];

const FENCE_CORNERS: Placement[] = [
  { pos: [-4.4, 0, -4.3], scale: 1, rot: Math.PI / 2 },
  { pos: [4.3, 0, -4.3], scale: 1, rot: -Math.PI / 2 },
  { pos: [85.2, 10, -8.8], scale: 1, rot: -Math.PI / 2 },
];

/** 混合小道具：管道、箭头、方块、果实、小台阶 */
const PROPS: ModelPlacement[] = [
  { pos: [54.9, 3.7, -9.8], scale: 0.7, path: MODELS.pipe },
  { pos: [61.2, 3.7, -2.8], scale: 0.7, rot: Math.PI, path: MODELS.pipe90 },
  { pos: [5.2, 0.02, 0], scale: 1, rot: Math.PI / 2, path: MODELS.arrow },
  { pos: [16.4, 0.02, 2.8], scale: 1, rot: Math.PI / 2, path: MODELS.arrow },
  { pos: [34.2, 4.02, -9], scale: 1, rot: Math.PI / 2, path: MODELS.arrow },
  { pos: [56.4, 3.02, -6], scale: 1, rot: Math.PI / 2, path: MODELS.arrow },
  { pos: [19.4, 6.2, -7.6], scale: 0.8, rot: 0.4, path: MODELS.question },
  { pos: [16.2, 1, 3.2], scale: 1, rot: 0.2, path: MODELS.crate },
  { pos: [16.2, 3.05, 3.2], scale: 0.85, rot: -0.3, path: MODELS.crate },
  { pos: [40.6, 5, -6.4], scale: 0.9, rot: 0.5, path: MODELS.brick },
  { pos: [80.4, 10.95, -9.1], scale: 0.55, rot: 0.3, path: MODELS.spikeCube },
  { pos: [33.4, 5.6, -9.6], scale: 0.7, rot: 0.4, path: MODELS.block },
  { pos: [3.6, 0.7, -2.6], scale: 0.7, rot: 0.6, path: MODELS.dirtCube },
  { pos: [21.9, 0.8, 3.2], scale: 0.8, rot: -0.4, path: MODELS.grassCube },
  { pos: [21.6, 0.4, 1.9], scale: 1, rot: 1.1, path: MODELS.fruit },
  { pos: [37.4, 4.35, -8.2], scale: 1.2, rot: 0.3, path: MODELS.fruit },
  { pos: [36.6, 4.02, -10.6], scale: 1.4, rot: 0.7, path: MODELS.plantSmall },
  { pos: [57.2, 3.02, -3.4], scale: 1.3, rot: 1.9, path: MODELS.plantSmall },
  { pos: [86.4, 10, -3], scale: 0.9, rot: -Math.PI / 2, path: MODELS.stairs },
];

/** 带自己的贴地偏移（模型原点高于底面）的草簇 */
const TUFTS23: [number, number, number, number, string][] = [
  [2.2, 0, -2.2, 1.2, MODELS.grass2],
  [16, 0, -1.4, 1.1, MODELS.grass3],
  [23.8, 0, 2.2, 1.2, MODELS.grass2],
  [37, 4, -9.8, 1.2, MODELS.grass3],
  [58.6, 3, -7.2, 1.1, MODELS.grass2],
  [83.4, 10, -5.2, 1.2, MODELS.grass3],
];

const ISLETS_FAR: ModelPlacement[] = [
  { pos: [40, -3, 6], scale: 0.9, rot: 0.3, path: MODELS.rockPlatform1 },
  { pos: [62, -4, -16], scale: 0.8, rot: 1.6, path: MODELS.rockPlatform2 },
  { pos: [12, -5, -14], scale: 0.85, rot: 2.4, path: MODELS.rockPlatform3 },
  { pos: [78, 0, -22], scale: 0.9, rot: 0.9, path: MODELS.rockPlatformLarge },
  { pos: [46, 2, -20], scale: 1.1, rot: 1.2, path: MODELS.rockTall },
];

const BUSHES_FRUIT: Placement[] = [
  { pos: [23.4, 0, -2.6], scale: 0.45, rot: 0.8 },
  { pos: [59.4, 3, -2.2], scale: 0.4, rot: 2.1 },
];

const TREES_FRUIT: Placement[] = [
  { pos: [56.6, 3, -10.4], scale: 0.42, rot: 1.4 },
  { pos: [82.6, 10, -7.8], scale: 0.38, rot: 2.8 },
];

const ROCKS2: Placement[] = [
  { pos: [16.4, 0, -2.6], scale: 0.7, rot: 1.9 },
  { pos: [42.2, 4, -7.4], scale: 0.6, rot: 0.4 },
];

function Groups({ list, path }: { list: Placement[]; path: string }) {
  return (
    <>
      {list.map((item, i) => (
        <Model key={i} path={path} position={item.pos} scale={item.scale} rotation={[0, item.rot ?? 0, 0]} />
      ))}
    </>
  );
}

function Pieces({ list }: { list: ModelPlacement[] }) {
  return (
    <>
      {list.map((item, i) => (
        <Model key={i} path={item.path} position={item.pos} scale={item.scale} rotation={[0, item.rot ?? 0, 0]} />
      ))}
    </>
  );
}

export function Decorations() {
  return (
    <>
      {CLOUDS.map((cloud, i) => (
        <Model key={`cloud-${i}`} path={cloud.path} position={cloud.pos} scale={cloud.scale} />
      ))}
      <Groups list={TREES} path={MODELS.tree} />
      <Groups list={BUSHES} path={MODELS.bush} />
      <Groups list={ROCKS} path={MODELS.rock1} />
      <Groups list={PLANTS} path={MODELS.plantLarge} />
      <Groups list={ISLETS} path={MODELS.rockPlatform} />
      <Groups list={FENCES} path={MODELS.fenceMid} />
      <Groups list={FENCE_POSTS} path={MODELS.fence} />
      <Groups list={FENCE_CORNERS} path={MODELS.fenceCorner} />
      <Groups list={BUSHES_FRUIT} path={MODELS.bushFruit} />
      <Groups list={TREES_FRUIT} path={MODELS.treeFruit} />
      <Groups list={ROCKS2} path={MODELS.rock2} />
      <Pieces list={RUINS} />
      <Pieces list={PROPS} />
      <Pieces list={ISLETS_FAR} />
      {TUFTS.map(([x, y, z, s], i) => (
        <Model key={`tuft-${i}`} path={MODELS.grass1} position={[x, y + TUFT_Y, z]} scale={s} />
      ))}
      {TUFTS23.map(([x, y, z, s, path], i) => (
        <Model key={`tuft23-${i}`} path={path} position={[x, y - 0.94, z]} scale={s} />
      ))}
      <Model path={MODELS.chest} position={[19.4, 4, -7.6]} scale={0.8} rotation={[0, -0.6, 0]} />
      <Model path={MODELS.tower} position={[88.5, 11.2, -6]} scale={0.9} rotation={[0, -0.5, 0]} />
    </>
  );
}
