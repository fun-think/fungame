import { asset } from "../asset";
import { useClip, useModel } from "./GltfModel";

const BIRD_URL = asset("/models/bird.glb");

/** 小鸟模型自带骨骼与 flap 扇翅动画；模型朝 +Z，转 90° 后朝 +X（发射方向） */
export function BirdMesh({ speed = 1.15 }: { speed?: number }) {
  const model = useModel(BIRD_URL);
  useClip(model, BIRD_URL, "flap", speed);
  return <primitive object={model} rotation={[0, Math.PI / 2, 0]} />;
}
