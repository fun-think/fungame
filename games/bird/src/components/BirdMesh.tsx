import { asset } from "../asset";
import { useModel } from "./GltfModel";

export function BirdMesh() {
  const model = useModel(asset("/models/bird.glb"));
  return <primitive object={model} rotation={[0, Math.PI / 2, 0]} />;
}
