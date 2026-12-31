/** 赛道视图：路面、路缘、护栏、护坡、反重力覆盖层、加速带、跳台、起点龙门与特色拱门。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { trackName, useT } from "../game/i18n";
import type { ThemeDef } from "../game/types";
import { makeFrame, sampleFrame, trackPoint, type TrackRuntime } from "../game/spline";
import {
  getAntiTexture,
  getBoostTexture,
  getCheckerTexture,
  getRampTexture,
  getRoadTexture,
  getSignTexture,
} from "./canvasTextures";
import {
  buildAntiEdgeGeometry,
  buildAntiRoadGeometry,
  buildCurb,
  buildEdgeLinesGeometry,
  buildRampGeometries,
  buildRoadGeometry,
  buildShoulderGeometry,
  buildSkirtGeometry,
  buildWalls,
} from "./trackGeometry";

interface GateCfg {
  pos: [number, number, number];
  yaw: number;
  gap: number;
  title: string;
  sub: string;
  bg: string;
  bg2: string;
  fg: string;
  kind: "start" | "anti" | "glider" | "trick";
}

function orientAt(tr: TrackRuntime, dist: number, lat: number, yOff: number): { pos: [number, number, number]; yaw: number } {
  const fs = makeFrame();
  sampleFrame(tr, dist, fs);
  const v = trackPoint(tr, dist, lat, yOff, new THREE.Vector3());
  return { pos: [v.x, v.y, v.z], yaw: Math.atan2(fs.tx, fs.tz) };
}

export function TrackView({ tr, theme }: { tr: TrackRuntime; theme: ThemeDef }) {
  const { locale, t } = useT();
  const boostTex = useMemo(() => getBoostTexture(), []);
  const antiTex = useMemo(() => getAntiTexture(), []);

  const geo = useMemo(() => {
    const road = buildRoadGeometry(tr, theme);
    const edges = buildEdgeLinesGeometry(tr);
    const curbs = buildCurb(tr, theme);
    const shoulder = buildShoulderGeometry(tr, theme);
    const walls = buildWalls(tr, theme);
    const skirt = buildSkirtGeometry(tr, theme);
    const antiRoads = tr.anti.map((z) => buildAntiRoadGeometry(tr, z.startFrac, z.endFrac));
    const antiEdges = tr.anti.map((z) => buildAntiEdgeGeometry(tr, z.startFrac, z.endFrac));
    const rampW = (tr.halfWidth - 0.45) * 2;
    const ramps = tr.ramps.map((r) => ({ ...r, ...buildRampGeometries(rampW, r.length, 0.92) }));
    return { road, edges, curbs, shoulder, walls, skirt, antiRoads, antiEdges, ramps };
  }, [tr, theme]);

  const mats = useMemo(() => {
    const roadTex = getRoadTexture(theme);
    roadTex.repeat.set(1, 1);
    const road = theme.rainbow
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2, envMapIntensity: 0.8 })
      : new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.82 - theme.roadShine * 0.4, metalness: 0.04 + theme.roadShine * 0.2, envMapIntensity: 0.55 });
    const edge = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.6, emissive: "#ffffff", emissiveIntensity: 0.08 });
    const curb = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.02 });
    const shoulder = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.12, side: THREE.DoubleSide });
    const skirt = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });
    const anti = new THREE.MeshBasicMaterial({
      map: antiTex, transparent: true, opacity: theme.rainbow ? 0.9 : 0.95, blending: theme.rainbow ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    const antiEdge = new THREE.MeshBasicMaterial({ color: "#6ff5ff", toneMapped: false });
    const antiEdge2 = new THREE.MeshBasicMaterial({ color: "#ff7ae0", toneMapped: false });
    const boost = new THREE.MeshBasicMaterial({ map: boostTex, transparent: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const rampTrick = new THREE.MeshBasicMaterial({ map: getRampTexture(false), toneMapped: false });
    const rampGlider = new THREE.MeshBasicMaterial({ map: getRampTexture(true), toneMapped: false });
    const rampSide = new THREE.MeshStandardMaterial({ color: theme.accent2, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide, emissive: new THREE.Color(theme.accent2), emissiveIntensity: 0.25 });
    const checker = getCheckerTexture().clone();
    checker.needsUpdate = true;
    checker.repeat.set(4.5, 2);
    const startLine = new THREE.MeshBasicMaterial({ map: checker, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const checkerPillar = getCheckerTexture().clone();
    checkerPillar.needsUpdate = true;
    checkerPillar.repeat.set(1, 5);
    const pillarChecker = new THREE.MeshStandardMaterial({ map: checkerPillar, roughness: 0.6 });
    const archDark = new THREE.MeshStandardMaterial({ color: "#151a38", roughness: 0.5, metalness: 0.4 });
    const archGlowA = new THREE.MeshBasicMaterial({ color: "#6ff5ff", toneMapped: false });
    const archGlowB = new THREE.MeshBasicMaterial({ color: theme.accent2, toneMapped: false });
    const archGlowC = new THREE.MeshBasicMaterial({ color: "#ffb02e", toneMapped: false });
    return { road, edge, curb, shoulder, wall, skirt, anti, antiEdge, antiEdge2, boost, rampTrick, rampGlider, rampSide, startLine, pillarChecker, archDark, archGlowA, archGlowB, archGlowC };
  }, [theme, antiTex, boostTex]);

  const gates = useMemo<GateCfg[]>(() => {
    const out: GateCfg[] = [];
    const gap = tr.maxLat + 0.55;
    const start = orientAt(tr, 0.25, 0, 0);
    out.push({
      ...start, gap, kind: "start",
      title: trackName(tr.def.id, tr.def.name), sub: t("gate.startSub"),
      bg: "#101a44", bg2: theme.curbA, fg: "#ffffff",
    });
    for (const z of tr.anti) {
      const d = z.startS - 4.5;
      if (d < 6) continue;
      const o = orientAt(tr, d, 0, 0);
      out.push({
        ...o, gap: gap - 0.2, kind: "anti",
        title: t("gate.anti"), sub: t("gate.antiSub"),
        bg: "#081a5e", bg2: "#3a1e8a", fg: "#8ff6ff",
      });
    }
    for (const r of tr.ramps) {
      const o = orientAt(tr, r.s + 2.2, 0, 0);
      out.push({
        ...o, gap: gap - 0.1, kind: r.glider ? "glider" : "trick",
        title: r.glider ? t("gate.glider") : t("gate.trick"),
        sub: r.glider ? t("gate.gliderSub") : t("gate.trickSub"),
        bg: r.glider ? "#082a6e" : "#7a2a12", bg2: r.glider ? "#1b6fd6" : "#e07a1f", fg: r.glider ? "#a8f8ff" : "#ffe27a",
      });
    }
    return out;
  }, [tr, theme, locale, t]);

  const pads = useMemo(
    () => tr.boosts.map((b) => ({ ...orientAt(tr, b.s + 2.0, b.x, 0.05), id: b.id })),
    [tr],
  );
  const ramps = useMemo(
    () => tr.ramps.map((r, i) => ({ ...orientAt(tr, r.s, 0, 0.025), i, glider: r.glider })),
    [tr],
  );
  const gridMarks = useMemo(() => {
    const arr: { pos: [number, number, number]; yaw: number }[] = [];
    for (let slot = 0; slot < 8; slot++) {
      const row = Math.floor(slot / 2);
      const col = slot % 2;
      const d = -4.2 - row * 4.6 - col * 1.7 + 1.4;
      const x = col === 0 ? 1.75 : -1.75;
      arr.push(orientAt(tr, d, x, 0.03));
    }
    return arr;
  }, [tr]);
  const startLine = useMemo(() => orientAt(tr, 0.42, 0, 0.032), [tr]);

  useEffect(
    () => () => {
      geo.road.dispose();
      geo.edges.dispose();
      geo.curbs.dispose();
      geo.shoulder.dispose();
      geo.walls.inner.dispose();
      geo.walls.caps.dispose();
      geo.skirt.dispose();
      geo.antiRoads.forEach((g) => g.dispose());
      geo.antiEdges.forEach((g) => g.dispose());
      geo.ramps.forEach((r) => {
        r.top.dispose();
        r.sides.dispose();
      });
    },
    [geo],
  );
  useEffect(
    () => () => {
      Object.values(mats).forEach((m) => {
        if (m && typeof (m as THREE.Material).dispose === "function") (m as THREE.Material).dispose();
      });
    },
    [mats],
  );

  const boostRef = useRef(boostTex);
  const antiRef = useRef(antiTex);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    boostRef.current.offset.y = (boostRef.current.offset.y - dt * 2.2) % 1;
    antiRef.current.offset.y = (antiRef.current.offset.y - dt * 0.55) % 1;
  });

  return (
    <group>
      {/* 路面与路缘 */}
      <mesh geometry={geo.road} material={mats.road} receiveShadow />
      <mesh geometry={geo.edges} material={mats.edge} />
      <mesh geometry={geo.curbs} material={mats.curb} receiveShadow />
      <mesh geometry={geo.shoulder} material={mats.shoulder} receiveShadow />
      <mesh geometry={geo.walls.inner} material={mats.wall} castShadow receiveShadow />
      <mesh geometry={geo.walls.caps} material={mats.wall} castShadow />
      <mesh geometry={geo.skirt} material={mats.skirt} receiveShadow />

      {/* 反重力覆盖层与霓虹边条 */}
      {geo.antiRoads.map((g, i) => (
        <mesh key={`ar${i}`} geometry={g} material={mats.anti} renderOrder={2} />
      ))}
      {geo.antiEdges.map((g, i) => (
        <mesh key={`ae${i}`} geometry={g} material={i % 2 === 0 ? mats.antiEdge : mats.antiEdge2} />
      ))}

      {/* 加速带 */}
      {pads.map((p) => (
        <group key={`pad${p.id}`} position={p.pos} rotation={[0, p.yaw, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.boost} renderOrder={1}>
            <planeGeometry args={[3.4, 4.9]} />
          </mesh>
        </group>
      ))}

      {/* 跳台 */}
      {ramps.map((r) => {
        const rg = geo.ramps[r.i];
        return (
          <group key={`ramp${r.i}`} position={r.pos} rotation={[0, r.yaw, 0]}>
            <mesh geometry={rg.top} material={r.glider ? mats.rampGlider : mats.rampTrick} />
            <mesh geometry={rg.sides} material={mats.rampSide} castShadow />
          </group>
        );
      })}

      {/* 起跑格线与黑白格起点线 */}
      {gridMarks.map((m, i) => (
        <group key={`grid${i}`} position={m.pos} rotation={[0, m.yaw, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
            <planeGeometry args={[2.0, 0.2]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.62} toneMapped={false} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <group position={startLine.pos} rotation={[0, startLine.yaw, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.startLine}>
          <planeGeometry args={[tr.halfWidth * 2 - 0.7, 2.1]} />
        </mesh>
      </group>

      {/* 拱门：起点龙门 / 反重力 / 跳台 */}
      {gates.map((g, i) => {
        const H = 5.8;
        const beamY = H + 0.75;
        const beamW = g.gap * 2 + 1.0;
        const signW = Math.min(beamW - 0.8, 15);
        const pillarMat = g.kind === "start" ? mats.pillarChecker : g.kind === "anti" ? mats.archGlowA : g.kind === "glider" ? mats.archGlowA : mats.archGlowC;
        const beamMat = g.kind === "start" ? mats.archDark : g.kind === "anti" ? mats.archGlowB : mats.archDark;
        const tex = getSignTexture(g.title, g.sub, g.bg, g.fg, g.bg2);
        return (
          <group key={`gate${i}`} position={g.pos} rotation={[0, g.yaw, 0]}>
            <mesh position={[-g.gap - 0.3, H / 2, 0]} material={pillarMat} castShadow>
              <boxGeometry args={[0.55, H + 1.4, 0.55]} />
            </mesh>
            <mesh position={[g.gap + 0.3, H / 2, 0]} material={pillarMat} castShadow>
              <boxGeometry args={[0.55, H + 1.4, 0.55]} />
            </mesh>
            <mesh position={[0, beamY, 0]} material={beamMat} castShadow>
              <boxGeometry args={[beamW, 2.0, 0.55]} />
            </mesh>
            {/* 朝向来车方向（-Z）与反方向各一张，保证文字正向可读 */}
            <mesh position={[0, beamY, -0.3]} rotation={[0, Math.PI, 0]}>
              <planeGeometry args={[signW, signW * 0.1875]} />
              <meshBasicMaterial map={tex} toneMapped={false} />
            </mesh>
            <mesh position={[0, beamY, 0.3]}>
              <planeGeometry args={[signW, signW * 0.1875]} />
              <meshBasicMaterial map={tex} toneMapped={false} />
            </mesh>
            {/* 顶部小旗 / 灯 */}
            {[-1, 1].map((s) => (
              <mesh key={s} position={[s * (g.gap + 0.3), H + 1.75, 0]}>
                <sphereGeometry args={[0.24, 10, 8]} />
                <meshBasicMaterial color={g.kind === "trick" ? "#ffd23f" : "#6ff5ff"} toneMapped={false} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

export default TrackView;
