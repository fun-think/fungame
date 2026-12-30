/** 灯光与环境反射：左上暖色主光（投影）+ 右下冷色月光轮廓光 + 两盏纸灯笼的橙色点光 + 本地 Lightformer 反射。 */
import { Environment, Lightformer } from "@react-three/drei";
import { useCheapMaterial } from "./QualityContext.tsx";

export default function Lights({ shadowMapSize = 2048 }: { shadowMapSize?: number }) {
  const cheap = useCheapMaterial();
  if (cheap) {
    // 软件渲染：Lambert 材质 + 两盏方向光 + 半球光，无点光 / 聚光 / 环境反射
    return (
      <>
        <hemisphereLight args={["#a9b6d8", "#3a2418", 1.05]} />
        <directionalLight position={[-6.6, 13.6, 7.6]} intensity={2.3} color="#ffd6a2" />
        <directionalLight position={[8.5, 9.5, -8.5]} intensity={0.75} color="#88a8ff" />
      </>
    );
  }
  return (
    <>
      <hemisphereLight args={["#8ea2d4", "#2c1810", 0.48]} />

      {/* 主光：暖色，负责棋子与木框的立体感与阴影 */}
      <directionalLight
        position={[-6.6, 13.6, 7.6]}
        intensity={2.25}
        color="#ffd6a2"
        castShadow
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-left={-9.5}
        shadow-camera-right={9.5}
        shadow-camera-top={9.5}
        shadow-camera-bottom={-9.5}
        shadow-camera-near={2}
        shadow-camera-far={38}
        shadow-bias={-0.00035}
        shadow-normalBias={0.028}
      />

      {/* 冷色轮廓：从右后勾出深色棋子的边缘 */}
      <directionalLight position={[8.5, 9.5, -8.5]} intensity={1.0} color="#88a8ff" />

      {/* 顶部聚光：棋盘中央的柔和光池 */}
      <spotLight
        position={[0, 15.5, 3.4]}
        angle={0.62}
        penumbra={0.95}
        intensity={125}
        distance={36}
        decay={2}
        color="#ffe2bd"
      />

      {/* 纸灯笼的暖橙点光 */}
      <pointLight position={[8.4, 2.3, -2.5]} intensity={24} distance={15} decay={2} color="#ff9c4e" />
      <pointLight position={[-8.15, 2.2, 0.85]} intensity={26} distance={17} decay={2} color="#ff9c4e" />

      {/* 本地 Lightformer 环境反射（不拉远端 HDR） */}
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.4} color="#ffd6ad" position={[-6, 8, 4]} scale={[8, 4, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.4} color="#8aa8ff" position={[7, 6, -6]} scale={[6, 5, 1]} target={[0, 0, 0]} />
        <Lightformer form="ring" intensity={1.3} color="#ffb46e" position={[0, 3.5, 9]} scale={[5, 5, 1]} target={[0, 4, 0]} />
        <Lightformer form="rect" intensity={0.45} color="#5d6c8c" position={[0, 11, 0]} rotation-x={Math.PI / 2} scale={[18, 14, 1]} />
      </Environment>
    </>
  );
}
