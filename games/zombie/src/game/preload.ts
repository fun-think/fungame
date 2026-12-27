import { useGLTF } from "@react-three/drei";
import { BULLET_MODELS, CARDS, PROP_MODELS, SCENERY, ZOMBIES } from "./config";

// 卡牌（盆栽植物 + 炮塔）、僵尸、子弹与道具都用 glTF 模型，开局前统一预加载
for (const def of Object.values(CARDS)) {
  if (def.model) useGLTF.preload(def.model);
}
for (const def of Object.values(ZOMBIES)) useGLTF.preload(def.model);
for (const url of Object.values(PROP_MODELS)) useGLTF.preload(url);
for (const url of Object.values(BULLET_MODELS)) useGLTF.preload(url);

const scenery = [
  SCENERY.house,
  SCENERY.fence,
  SCENERY.tree1,
  SCENERY.tree2,
  SCENERY.rock1,
  SCENERY.rock2,
  SCENERY.rock3,
  SCENERY.mailbox,
  SCENERY.doormat,
  SCENERY.boots,
  SCENERY.package,
  SCENERY.grass,
  SCENERY.grass2,
  SCENERY.grass3,
  SCENERY.grass4,
  SCENERY.balloon,
  SCENERY.cactusA,
  SCENERY.cactusC,
  SCENERY.zzplantSmall,
];
for (const url of scenery) useGLTF.preload(url);
