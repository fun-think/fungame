import { useMemo } from "react";
import { Color, type Mesh, type MeshStandardMaterial } from "three";
import { asset } from "../asset";
import { useModel } from "./GltfModel";

// 蓝色羽毛 + 与羽毛同色的眉毛，和红色粗眉鸟的形象拉开距离
const FEATHER_COLOR = new Color("#3aa7f0");
const WING_COLOR = new Color("#1f74c4");

export function BirdMesh() {
  const model = useModel(asset("/models/bird.glb"), true);
  useMemo(() => {
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      const material = mesh.material as MeshStandardMaterial;
      if (material.name === "MAT_Bird_Feather" || material.name === "MAT_Bird_Brow") {
        material.color.copy(FEATHER_COLOR);
      } else if (material.name === "MAT_Bird_Wing") {
        material.color.copy(WING_COLOR);
      }
    });
  }, [model]);
  return <primitive object={model} rotation={[0, Math.PI / 2, 0]} />;
}
