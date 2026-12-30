/** 舞台乐队：四名动物乐手站在四色台阶上，跟随节拍摇摆，命中对应轨道时弹跳，星拍与 FEVER 全员跃起。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { LANE_COLORS } from "../game/constants";
import { getEngine, getSongTime, lanePulse, starPulse } from "../game/session";
import { MODELS, TintedModel, type ModelName } from "./assets";
import { BAND_X, BAND_Z, RISER_H, RISER_R } from "./layout";
import { tiled, useGameTextures } from "./materials";

const BAND: { key: ModelName; yaw: number; scale: number }[] = [
  { key: "drummer", yaw: 0.12, scale: 1.14 },
  { key: "bassist", yaw: 0.05, scale: 1.18 },
  { key: "keytarist", yaw: -0.05, scale: 1.14 },
  { key: "guitarist", yaw: -0.12, scale: 1.18 },
];

function Risers() {
  const tex = useGameTextures();
  const metalMap = useMemo(() => tiled(tex.metal, 4, 1), [tex]);
  const floorMap = useMemo(() => tiled(tex.floor, 1.4, 1.4), [tex]);
  const cols = useMemo(() => LANE_COLORS.map((c) => new THREE.Color(c)), []);
  return (
    <group>
      {BAND_X.map((x, l) => (
        <group key={l} position={[x, 0, BAND_Z]}>
          <mesh position={[0, RISER_H / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[RISER_R, RISER_R * 1.06, RISER_H, 40]} />
            <meshStandardMaterial map={metalMap} color="#8e88c4" roughness={0.34} metalness={0.65} />
          </mesh>
          <mesh position={[0, RISER_H + 0.002, 0]} rotation-x={-Math.PI / 2} receiveShadow>
            <circleGeometry args={[RISER_R * 0.99, 40]} />
            <meshStandardMaterial map={floorMap} color="#b9b2ea" roughness={0.3} metalness={0.45} />
          </mesh>
          {/* 台阶边缘的轨道色灯环 */}
          <mesh position={[0, RISER_H + 0.02, 0]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[RISER_R * 0.99, 0.035, 8, 48]} />
            <meshBasicMaterial color={cols[l].clone().multiplyScalar(2.2)} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Performer({ lane }: { lane: number }) {
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.PointLight>(null);
  const info = BAND[lane];
  const color = useMemo(() => new THREE.Color(LANE_COLORS[lane]), [lane]);
  const base = useMemo(() => new THREE.Color(LANE_COLORS[lane]), [lane]);

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const clock = state.clock.elapsedTime;
    const nowSec = performance.now() / 1000;
    const e = getEngine();
    const songT = getSongTime();
    const bpm = e?.chart.bpm ?? 120;
    const beat = e ? (songT * bpm) / 60 : clock * 1.4;
    const bounce = Math.abs(Math.sin(Math.PI * beat));
    const fever = !!e && e.feverActive;
    const down = !!e && e.lanesDown[lane];

    // 命中弹跳
    const hitDt = nowSec - lanePulse[lane];
    const hit = hitDt >= 0 && hitDt < 0.24 ? 1 - hitDt / 0.24 : 0;
    const hitWave = Math.sin(Math.PI * hit);
    // 星拍：四人依次跃起
    const starDt = nowSec - starPulse.at;
    const starDelay = lane * 0.045;
    const starK = starDt - starDelay;
    const star = starK >= 0 && starK < 0.55 ? 1 - starK / 0.55 : 0;
    const starWave = Math.sin(Math.PI * star);

    const bobY = bounce * (fever ? 0.11 : 0.075);
    const y = RISER_H + bobY + hitWave * 0.2 + starWave * 0.42;
    g.position.set(BAND_X[lane], y, BAND_Z);
    g.rotation.y = info.yaw + (fever ? Math.sin(beat * Math.PI * 0.5 + lane) * 0.22 : 0);
    g.rotation.z = Math.sin(beat * Math.PI * 0.5 + lane * 1.2) * (fever ? 0.085 : 0.045);
    g.rotation.x = (down ? 0.1 : 0) - hitWave * 0.2 - starWave * 0.12;
    const squash = 1 + 0.045 * (bounce - 0.5) * (fever ? 1.6 : 1) + hitWave * 0.1 + starWave * 0.12;
    g.scale.set(info.scale / Math.sqrt(squash), info.scale * squash, info.scale / Math.sqrt(squash));

    if (light.current) {
      const intensity = 11 + hitWave * 30 + (fever ? 14 : 0) + bounce * 5;
      light.current.intensity = intensity;
      light.current.color.copy(base);
    }
    void songT;
  });

  return (
    <>
      <group ref={group} position={[BAND_X[lane], RISER_H, BAND_Z]} rotation-y={info.yaw}>
        <TintedModel path={MODELS[info.key]} emissive={0.15} emissiveColor="#ffffff" metalness={0.1} roughness={0.44} />
      </group>
      <pointLight ref={light} position={[BAND_X[lane], 2.7, BAND_Z + 1.0]} color={color} intensity={11} distance={7} decay={2} />
    </>
  );
}

export function Band() {
  return (
    <group>
      <Risers />
      {[0, 1, 2, 3].map((l) => (
        <Performer key={l} lane={l} />
      ))}
    </group>
  );
}
