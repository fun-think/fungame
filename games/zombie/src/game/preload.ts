import { useGLTF } from "@react-three/drei";
import { PLANTS, SCENERY } from "./config";

// 只有生产类植物用的是外部盆栽模型；炮塔、僵尸、子弹、太阳与割草机都是程序化模型
for (const def of Object.values(PLANTS)) {
  if (def.model) useGLTF.preload(def.model);
}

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
