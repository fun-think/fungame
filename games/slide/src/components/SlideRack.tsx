import { useMemo } from "react";
import { Quaternion, Vector3 } from "three";
import type { Rack } from "../game/track";
import { buildRailGeometries, buildTrussTubes, buildTroughGeometry } from "../render/rackGeometry";
import { getMetalMaterial, getRailMaterial, getSlideMaterial, makeGlowMaterial } from "../render/materials";
import { makeBadgeTexture } from "../render/textures";
import { InstancedTubes } from "./InstancedTubes";

const Z_AXIS = new Vector3(0, 0, 1);

export function SlideRack({ rack }: { rack: Rack }) {
  const trough = useMemo(() => buildTroughGeometry(rack), [rack]);
  const rails = useMemo(() => buildRailGeometries(rack), [rack]);
  const truss = useMemo(() => buildTrussTubes(rack), [rack]);
  const badge = useMemo(
    () =>
      makeBadgeTexture(String(rack.index + 1), rack.index % 2 === 0 ? "#ffd21f" : "#5fe6ff"),
    [rack.index],
  );
  const slideMaterial = getSlideMaterial();
  const railMaterial = getRailMaterial();
  const metalMaterial = getMetalMaterial();
  const lipGlow = useMemo(() => makeGlowMaterial("#8ff4ff", 0.85), []);
  const archMaterial = useMemo(() => makeGlowMaterial("#ffd21f", 0.55), []);
  const whiteGlow = useMemo(() => makeGlowMaterial("#ffffff", 0.4), []);

  const entryFrame = rack.frames[0];
  const archCenter = useMemo(() => {
    const v = rack.entry.clone().addScaledVector(entryFrame.u, rack.halfWidth + 1.15);
    return v;
  }, [rack, entryFrame]);

  const archQuat = useMemo(
    () => new Quaternion().setFromUnitVectors(Z_AXIS, rack.entryDir),
    [rack.entryDir],
  );
  const lipQuat = useMemo(
    () => new Quaternion().setFromUnitVectors(Z_AXIS, rack.exitDir),
    [rack.exitDir],
  );
  const lipPos = useMemo(
    () => rack.exit.clone().addScaledVector(rack.frames[rack.frames.length - 1].u, 0.08),
    [rack],
  );
  const badgePos = useMemo(
    () => rack.entry.clone().addScaledVector(entryFrame.u, rack.halfWidth + 4.6),
    [rack, entryFrame],
  );

  return (
    <group>
      <mesh geometry={trough} material={slideMaterial} />
      {rails.map((geometry, index) => (
        <mesh key={index} geometry={geometry} material={railMaterial} />
      ))}
      <InstancedTubes tubes={truss} material={metalMaterial} radialSegments={5} />

      {/* inflatable entry arch */}
      <mesh position={archCenter} quaternion={archQuat} material={railMaterial}>
        <torusGeometry args={[rack.halfWidth + 1.15, 0.36, 10, 42]} />
      </mesh>
      <mesh position={archCenter} quaternion={archQuat} material={archMaterial}>
        <torusGeometry args={[rack.halfWidth + 1.45, 0.09, 6, 42]} />
      </mesh>

      {/* launch lip */}
      <mesh position={lipPos} quaternion={lipQuat} material={lipGlow}>
        <torusGeometry args={[rack.halfWidth + 0.12, 0.14, 8, 36]} />
      </mesh>
      <mesh position={lipPos} quaternion={lipQuat} material={whiteGlow}>
        <torusGeometry args={[rack.halfWidth + 0.5, 0.05, 6, 36]} />
      </mesh>

      <sprite position={badgePos} scale={[3.4, 3.4, 1]}>
        <spriteMaterial map={badge} transparent depthTest depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}
