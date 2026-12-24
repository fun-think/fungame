import { useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";

const BASE = import.meta.env.BASE_URL;
const TABLE_URL = `${BASE}game-assets/models/table.glb`;

export function Lights() {
  return (
    <>
      <hemisphereLight args={[0x9fb6d8, 0x120a05, 0.7]} />
      <directionalLight
        position={[1.6, 5.2, 1.4]}
        intensity={2.2}
        color={0xfff1de}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.01}
        shadow-camera-left={-1.8}
        shadow-camera-right={1.8}
        shadow-camera-top={1.8}
        shadow-camera-bottom={-1.8}
        shadow-camera-near={1}
        shadow-camera-far={9}
      />
      <directionalLight position={[-2.4, 3.2, -1.8]} intensity={0.45} color={0x86a8ff} />
      <pointLight position={[0, 3.2, 0.2]} intensity={7} distance={6} decay={1.8} color={0xffdfae} />
    </>
  );
}

/** 用 RoomEnvironment 生成 PMREM，给铜环、牌面一点环境反射，不依赖网络 HDR。 */
export function EnvLight() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    let env: THREE.WebGLRenderTarget | null = null;
    void import("three/examples/jsm/environments/RoomEnvironment.js").then(({ RoomEnvironment }) => {
      env = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = env.texture;
      scene.environmentIntensity = 0.4;
    });
    return () => {
      env?.dispose();
      pmrem.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);
  return null;
}

export function TableModel() {
  const { scene } = useGLTF(TABLE_URL);
  useEffect(() => {
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = true;
      }
    });
  }, [scene]);
  return <primitive object={scene} />;
}

useGLTF.preload(TABLE_URL);
