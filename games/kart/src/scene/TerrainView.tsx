/** 地形渲染：起伏丘陵 + 主题顶点色 + 湖泊 / 熔岩湖水面与岸边浪环。 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ThemeDef } from "../game/types";
import type { TrackRuntime } from "../game/spline";
import { buildTerrain, terrainMaterial, waterMaterial, terrainCfg } from "./terrain";

export function TerrainView({ tr, theme }: { tr: TrackRuntime; theme: ThemeDef }) {
  const built = useMemo(() => buildTerrain(tr, theme), [tr, theme]);
  const mat = useMemo(() => terrainMaterial(theme), [theme]);
  const wmat = useMemo(() => waterMaterial(theme), [theme]);
  const foamMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.34, depthWrite: false, toneMapped: false }),
    [],
  );
  const waterGeo = useMemo(() => new THREE.CircleGeometry(1, 48), []);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.9, 1.0, 48), []);
  const cfg = terrainCfg(theme);

  useEffect(
    () => () => {
      built.geometry.dispose();
      mat.dispose();
      wmat.dispose();
      foamMat.dispose();
      waterGeo.dispose();
      ringGeo.dispose();
    },
    [built, mat, wmat, foamMat, waterGeo, ringGeo],
  );

  return (
    <group>
      <mesh geometry={built.geometry} material={mat} receiveShadow frustumCulled={false} />
      {built.lakes.map((l, i) => (
        <group key={i} position={[l.x, built.waterLevel + 0.015, l.z]}>
          <mesh geometry={waterGeo} material={wmat} rotation={[-Math.PI / 2, 0, 0]} scale={[l.rx * 1.04, l.rz * 1.04, 1]} />
          {!cfg.lakeEmissive ? (
            <mesh geometry={ringGeo} material={foamMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} scale={[l.rx * 1.12, l.rz * 1.12, 1]} />
          ) : null}
        </group>
      ))}
    </group>
  );
}

export default TerrainView;
