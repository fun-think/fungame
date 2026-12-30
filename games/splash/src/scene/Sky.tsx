/** 天空幕布：ComfyUI 热带晴空全景贴在巨型圆柱内壁上，每帧跟随相机（弯道下坡时世界会一路下降，天空始终罩在镜头周围）。 */
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { TEX } from "./assets";

/** 圆柱中心相对相机高度：与旧版「相机 y≈4.35、圆柱 y=42」保持一致 → 42 − 4.35 */
const SKY_LIFT = 37.65;

export function Sky() {
  const sky = useTexture(TEX.sky);
  const ref = useRef<THREE.Mesh>(null);
  useMemo(() => {
    sky.colorSpace = THREE.SRGBColorSpace;
    sky.wrapS = THREE.RepeatWrapping;
    sky.wrapT = THREE.ClampToEdgeWrapping;
    // 圆柱从内向外看时 U 方向相反：水平翻转让画面左右与挂画一致
    sky.repeat.set(-1, 1.0);
    sky.offset.set(1, 0.18);
    sky.anisotropy = 4;
    sky.needsUpdate = true;
  }, [sky]);

  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const c = state.camera.position;
    m.position.set(c.x, c.y + SKY_LIFT, c.z);
  });

  return (
    <mesh ref={ref} position={[0, 42, 0]} renderOrder={-10} frustumCulled={false}>
      <cylinderGeometry args={[250, 250, 190, 48, 1, true, Math.PI * 0.25, Math.PI * 1.5]} />
      <meshBasicMaterial map={sky} side={THREE.BackSide} fog={false} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}
