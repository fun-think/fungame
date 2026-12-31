/** 所有车手：玩家 + 7 位 AI，以及玩家头顶的倒三角指示标。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { CHAR_BY_ID } from "../game/data";
import type { RaceEngine } from "../game/engine";
import { makeFrame, sampleFrame, trackPoint, type TrackRuntime } from "../game/spline";
import { KartModel } from "./KartModel";

function PlayerMarker({ tr, engine }: { tr: TrackRuntime; engine: RaceEngine }) {
  const ref = useRef<THREE.Mesh>(null);
  const fs = useMemo(() => makeFrame(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const p = engine.racers[0];
    sampleFrame(tr, p.dist, fs);
    trackPoint(tr, p.dist, p.x, 3.1 + p.yOff + p.antiBlend * 0.25 + Math.sin(state.clock.elapsedTime * 4) * 0.08, v);
    m.position.copy(v);
    m.rotation.y = state.clock.elapsedTime * 1.6;
  });
  return (
    <mesh ref={ref} rotation={[Math.PI, 0, 0]}>
      <coneGeometry args={[0.22, 0.42, 4]} />
      <meshBasicMaterial color="#ffe27a" toneMapped={false} />
    </mesh>
  );
}

export function Racers({ tr, engine }: { tr: TrackRuntime; engine: RaceEngine }) {
  return (
    <group>
      {engine.racers.map((r) => {
        const ch = CHAR_BY_ID[r.charId];
        if (!ch) return null;
        return <KartModel key={r.id} racer={r} tr={tr} char={ch} />;
      })}
      <PlayerMarker tr={tr} engine={engine} />
    </group>
  );
}

export default Racers;
