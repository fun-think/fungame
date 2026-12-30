/** 四轨音阶：舞台上的发光轨道板、轨道分隔线、节拍线、四色接收器与键位标签。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { HIGHWAY_LEN, HIGHWAY_Y, HIGHWAY_Z0, LANE_COLORS, LANE_KEYS, LANES, RECEPTOR_Z, SPEED } from "../game/constants";
import { getChart, getEngine, getSongTime } from "../game/session";
import { useGameStore } from "../game/store";
import { makeGlowTexture, makeKeyLabel } from "./canvasTextures";
import { HIGHWAY_HALF, LANE_X, NOTE_Y } from "./layout";
import { tiled, useGameTextures } from "./materials";

const MID_Z = (RECEPTOR_Z + HIGHWAY_Z0) / 2;

function Board() {
  const tex = useGameTextures();
  const floorMap = useMemo(() => tiled(tex.floor, 2, 3.6), [tex]);
  const rimMap = useMemo(() => tiled(tex.metal, 8, 1), [tex]);
  return (
    <group>
      {/* 轨道地板 */}
      <mesh position={[0, HIGHWAY_Y, MID_Z]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[HIGHWAY_HALF * 2 + 0.5, HIGHWAY_LEN]} />
        <meshStandardMaterial map={floorMap} color="#b8b2e6" roughness={0.32} metalness={0.45} />
      </mesh>
      {/* 两侧金属护栏 */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (HIGHWAY_HALF + 0.34), HIGHWAY_Y - 0.02, MID_Z]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.26, 0.34, HIGHWAY_LEN]} />
            <meshStandardMaterial map={rimMap} color="#9a96c8" roughness={0.38} metalness={0.6} />
          </mesh>
          <mesh position={[s * -0.02, 0.2, 0]}>
            <boxGeometry args={[0.07, 0.06, HIGHWAY_LEN - 0.1]} />
            <meshBasicMaterial color={new THREE.Color(s < 0 ? "#35e0ff" : "#ff5fd2").multiplyScalar(2.2)} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* 远端门楣 */}
      <mesh position={[0, HIGHWAY_Y + 0.02, HIGHWAY_Z0 - 0.12]}>
        <boxGeometry args={[HIGHWAY_HALF * 2 + 0.94, 0.3, 0.22]} />
        <meshStandardMaterial color="#1a1136" roughness={0.3} metalness={0.7} />
      </mesh>
      {LANE_COLORS.map((c, l) => (
        <mesh key={l} position={[LANE_X[l], HIGHWAY_Y + 0.2, HIGHWAY_Z0 - 0.12]}>
          <boxGeometry args={[0.56, 0.07, 0.08]} />
          <meshBasicMaterial color={new THREE.Color(c).multiplyScalar(2.4)} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function LaneStrips() {
  return (
    <group position={[0, HIGHWAY_Y + 0.016, MID_Z]}>
      {/* 轨道之间的细分隔线 */}
      {[-1.5, -0.5, 0.5, 1.5].map((k) => (
        <mesh key={k} position={[k * 1.08, 0, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.025, HIGHWAY_LEN - 0.2]} />
          <meshBasicMaterial color="#7f78d8" transparent opacity={0.5} toneMapped={false} />
        </mesh>
      ))}
      {/* 每条轨道中心的一缕柔光（随距离淡出） */}
      {LANE_COLORS.map((c, l) => (
        <mesh key={l} position={[LANE_X[l], 0.002, 0]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.0, HIGHWAY_LEN - 0.3]} />
          <meshBasicMaterial color={new THREE.Color(c).multiplyScalar(0.36)} transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

function BeatLines() {
  const ref = useRef<THREE.InstancedMesh>(null);
  const N = 16;
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  useFrame((state) => {
    const mesh = ref.current;
    if (!mesh) return;
    const chart = getChart();
    const engine = getEngine();
    const beat = 60 / (chart?.bpm ?? 120);
    const speed = SPEED[useGameStore.getState().difficulty];
    const now = engine ? getSongTime() : state.clock.elapsedTime * 2.2;
    const firstBeat = Math.ceil((now - (RECEPTOR_Z - HIGHWAY_Z0) / speed) / beat);
    let n = 0;
    for (let k = firstBeat; k < firstBeat + N; k++) {
      const z = RECEPTOR_Z - (k * beat - now) * speed;
      if (z < HIGHWAY_Z0 + 0.05 || z > RECEPTOR_Z + 0.02) continue;
      const fade = THREE.MathUtils.clamp(1 - (RECEPTOR_Z - z) / (RECEPTOR_Z - HIGHWAY_Z0), 0, 1);
      dummy.position.set(0, HIGHWAY_Y + 0.03, z);
      dummy.scale.set(HIGHWAY_HALF * 2 - 0.16, 0.028 + 0.03 * fade, 1);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      const strong = k % 4 === 0 ? 1.0 : 0.45;
      col.setRGB(0.62 * strong * (0.4 + fade), 0.5 * strong * (0.4 + fade), 1.0 * strong * (0.5 + fade));
      mesh.setColorAt(n, col);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false} renderOrder={1}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

const PAD_GEO = new RoundedBoxGeometry(0.94, 0.15, 0.64, 3, 0.06);
const RING_GEO = new THREE.RingGeometry(0.3, 0.42, 36);

function Receptors() {
  const padRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const glow = useMemo(() => makeGlowTexture(), []);
  const labels = useMemo(
    () => LANE_KEYS.map((k, i) => makeKeyLabel(k, LANE_COLORS[i])),
    [],
  );
  useEffect(() => () => {
    glow.dispose();
    labels.forEach((t) => t.dispose());
  }, [glow, labels]);
  const baseColors = useMemo(() => LANE_COLORS.map((c) => new THREE.Color(c)), []);
  const tmp = useMemo(() => new THREE.Color(), []);
  useFrame((state) => {
    const e = getEngine();
    const t = state.clock.elapsedTime;
    for (let l = 0; l < LANES; l++) {
      const pad = padRefs.current[l];
      const ring = ringRefs.current[l];
      if (!pad || !ring) continue;
      const down = !!e && e.lanesDown[l];
      const breathe = 0.82 + 0.12 * Math.sin(t * 2.4 + l * 1.1);
      const k = down ? 2.6 : breathe;
      tmp.copy(baseColors[l]).multiplyScalar(k);
      (pad.material as THREE.MeshBasicMaterial).color.copy(tmp);
      pad.scale.set(down ? 1.06 : 1, 1, down ? 1.06 : 1);
      const rm = ring.material as THREE.MeshBasicMaterial;
      rm.color.copy(tmp);
      rm.opacity = down ? 0.95 : 0.5;
      ring.scale.setScalar(down ? 1.12 : 1.0);
    }
  });
  return (
    <group>
      {LANE_COLORS.map((_c, l) => (
        <group key={l} position={[LANE_X[l], HIGHWAY_Y + 0.1, RECEPTOR_Z]}>
          <mesh ref={(m) => { padRefs.current[l] = m; }} geometry={PAD_GEO} castShadow>
            <meshBasicMaterial color={baseColors[l]} toneMapped={false} />
          </mesh>
          <mesh ref={(m) => { ringRefs.current[l] = m; }} geometry={RING_GEO} position={[0, 0.085, 0]} rotation-x={-Math.PI / 2}>
            <meshBasicMaterial color={baseColors[l]} transparent opacity={0.6} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* 接收器下方的柔光 */}
          <mesh position={[0, 0.06, 0]} rotation-x={-Math.PI / 2} scale={[2.6, 1.7, 1]}>
            <planeGeometry args={[1, 1]} />
            <meshBasicMaterial map={glow} color={baseColors[l]} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          {/* 键位标签 */}
          <sprite position={[0, 0.2, 0.62]} scale={[0.34, 0.34, 1]}>
            <spriteMaterial map={labels[l]} transparent depthWrite={false} toneMapped={false} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

/** 星拍按钮对应的轨道中心标记（3D 提示圈） */
function StarPadMark() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    const m = ref.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    const mat = m.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.35 + 0.25 * Math.sin(t * 3.0);
    m.rotation.z = t * 0.6;
  });
  return (
    <mesh ref={ref} position={[0, HIGHWAY_Y + 0.035, RECEPTOR_Z - 0.15]} rotation-x={-Math.PI / 2}>
      <ringGeometry args={[0.14, 0.2, 5, 1]} />
      <meshBasicMaterial color={new THREE.Color("#ffd24a").multiplyScalar(2.0)} transparent opacity={0.5} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function Highway() {
  return (
    <group>
      <Board />
      <LaneStrips />
      <BeatLines />
      <Receptors />
      <StarPadMark />
    </group>
  );
}

export const NOTE_HEIGHT = HIGHWAY_Y + NOTE_Y;
