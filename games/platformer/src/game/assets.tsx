import { Clone, useGLTF } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";

const BASE = import.meta.env.BASE_URL || "/";
const MECH = `${BASE}Level and Mechanics/glTF/`;

export const MODELS = {
  grass: `${BASE}Modular Platforms/Single Cube/glTF/Cube_Grass_Single.gltf`,
  dirt: `${BASE}Modular Platforms/Single Cube/glTF/Cube_Dirt_Single.gltf`,
  brick: `${BASE}Cubes/glTF/Cube_Bricks.gltf`,
  crate: `${BASE}Cubes/glTF/Cube_Crate.gltf`,
  block: `${BASE}Cubes/glTF/Cube_Default.gltf`,
  question: `${BASE}Cubes/glTF/Cube_Question.gltf`,
  spikeCube: `${BASE}Cubes/glTF/Cube_Spikes.gltf`,
  dirtCube: `${BASE}Cubes/glTF/Cube_Dirt_Single.gltf`,
  grassCube: `${BASE}Cubes/glTF/Cube_Grass_Single.gltf`,
  character: `${BASE}Character/glTF/Character.gltf`,
  coin: `${BASE}Powerups and Pickups/glTF/Coin.gltf`,
  gemBlue: `${BASE}Powerups and Pickups/glTF/Gem_Blue.gltf`,
  gemGreen: `${BASE}Powerups and Pickups/glTF/Gem_Green.gltf`,
  gemPink: `${BASE}Powerups and Pickups/glTF/Gem_Pink.gltf`,
  heart: `${BASE}Powerups and Pickups/glTF/Heart.gltf`,
  heartHalf: `${BASE}Powerups and Pickups/glTF/Heart_Half.gltf`,
  key: `${BASE}Powerups and Pickups/glTF/Key.gltf`,
  star: `${BASE}Powerups and Pickups/glTF/Star.gltf`,
  thunder: `${BASE}Powerups and Pickups/glTF/Thunder.gltf`,
  bee: `${BASE}Enemies/glTF/Bee.gltf`,
  crab: `${BASE}Enemies/glTF/Crab.gltf`,
  skull: `${BASE}Enemies/glTF/Skull.gltf`,
  flag: `${MECH}Goal_Flag.gltf`,
  bouncer: `${MECH}Bouncer.gltf`,
  saw: `${MECH}Hazard_Saw.gltf`,
  spikeTrap: `${MECH}Hazard_SpikeTrap.gltf`,
  spikes: `${MECH}Spikes.gltf`,
  cannon: `${MECH}Cannon.gltf`,
  cannonball: `${MECH}Cannonball.gltf`,
  bomb: `${MECH}Bomb.gltf`,
  spikyBall: `${MECH}SpikyBall.gltf`,
  chest: `${MECH}Chest.gltf`,
  bridge: `${MECH}Bridge_Modular.gltf`,
  bridgeSmall: `${MECH}Bridge_Small.gltf`,
  stairs: `${MECH}Stairs_Small.gltf`,
  tower: `${MECH}Tower.gltf`,
  fence: `${MECH}Fence_1.gltf`,
  fenceCorner: `${MECH}Fence_Corner.gltf`,
  fenceMid: `${MECH}Fence_Middle.gltf`,
  door: `${MECH}Door.gltf`,
  lever: `${MECH}Lever.gltf`,
  pipe: `${MECH}Pipe_Straight.gltf`,
  pipe90: `${MECH}Pipe_90.gltf`,
  arrow: `${MECH}Arrow.gltf`,
  plantLarge: `${MECH}Plant_Large.gltf`,
  plantSmall: `${MECH}Plant_Small.gltf`,
  tree: `${BASE}Nature/glTF/Tree.gltf`,
  treeFruit: `${BASE}Nature/glTF/Tree_Fruit.gltf`,
  bush: `${BASE}Nature/glTF/Bush.gltf`,
  bushFruit: `${BASE}Nature/glTF/Bush_Fruit.gltf`,
  fruit: `${BASE}Nature/glTF/Fruit.gltf`,
  rock1: `${BASE}Nature/glTF/Rock_1.gltf`,
  rock2: `${BASE}Nature/glTF/Rock_2.gltf`,
  grass1: `${BASE}Nature/glTF/Grass_1.gltf`,
  grass2: `${BASE}Nature/glTF/Grass_2.gltf`,
  grass3: `${BASE}Nature/glTF/Grass_3.gltf`,
  cloud1: `${BASE}Nature/glTF/Cloud_1.gltf`,
  cloud2: `${BASE}Nature/glTF/Cloud_2.gltf`,
  cloud3: `${BASE}Nature/glTF/Cloud_3.gltf`,
  rockPlatform: `${BASE}Nature/glTF/RockPlatforms_Medium.gltf`,
  rockPlatform1: `${BASE}Nature/glTF/RockPlatforms_1.gltf`,
  rockPlatform2: `${BASE}Nature/glTF/RockPlatforms_2.gltf`,
  rockPlatform3: `${BASE}Nature/glTF/RockPlatforms_3.gltf`,
  rockPlatformLarge: `${BASE}Nature/glTF/RockPlatforms_Large.gltf`,
  rockTall: `${BASE}Nature/glTF/RockPlatform_Tall.gltf`,
  exclaim: `${BASE}Cubes/glTF/Cube_Exclamation.gltf`,
} as const;

/** 0-9 数字模型，索引即数字本身 */
export const NUMBERS = Array.from({ length: 10 }, (_, i) => `${MECH}Numbers_${i}.gltf`);

export function preloadAll(): void {
  for (const path of Object.values(MODELS)) useGLTF.preload(path);
  for (const path of NUMBERS) useGLTF.preload(path);
}

type ModelProps = { path: string } & Omit<ThreeElements["group"], "ref" | "children">;

/** 统一模型入口：克隆、开启阴影，静态模型与骨骼模型都适用 */
export function Model({ path, ...props }: ModelProps) {
  const { scene } = useGLTF(path);
  return <Clone object={scene} castShadow receiveShadow {...props} />;
}
