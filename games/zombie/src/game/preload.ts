import { useGLTF } from "@react-three/drei";
import { CARDS, SCENERY, ZOMBIES } from "./config";

for (const def of Object.values(CARDS)) {
  useGLTF.preload(def.model);
  if (def.bullet) useGLTF.preload(def.bullet);
}
for (const def of Object.values(ZOMBIES)) useGLTF.preload(def.model);

const scenery = [
  SCENERY.sun,
  SCENERY.mower,
  SCENERY.house,
  SCENERY.fence,
  SCENERY.tree1,
  SCENERY.tree2,
  SCENERY.rock1,
  SCENERY.rock2,
  SCENERY.rock3,
  SCENERY.cone,
  SCENERY.bucket,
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
