/** 3D 反馈特效：提示箭头（锦囊）、被将警示环、吃子残影与金红火星。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { findKing } from "../game/engine.ts";
import { useGame, type FxEvent } from "../game/store.ts";
import type { Move } from "../game/types.ts";
import { BOARD_Y, isFlippedView, squareToBoard } from "./layout.ts";
import { PieceModel } from "./pieceModels.tsx";
import { getSoftDotTexture } from "./textures.ts";

/* ---------------- 提示箭头（锦囊） ---------------- */

function HintArrow({ hint, flipped }: { hint: Move; flipped: boolean }) {
  const [fx, fz] = squareToBoard(hint.from, flipped);
  const [tx, tz] = squareToBoard(hint.to, flipped);
  const beadRef = useRef<THREE.Mesh>(null);
  const tubeRef = useRef<THREE.Mesh>(null);
  const groupRef = useRef<THREE.Group>(null);
  const [gx, gz] = squareToBoard(hint.to, flipped);

  const { tubeGeo, curve, coneQuat } = useMemo(() => {
    const start = new THREE.Vector3(fx, BOARD_Y + 0.34, fz);
    const end = new THREE.Vector3(tx, BOARD_Y + 0.34, tz);
    const dist = start.distanceTo(end);
    const mid = start.clone().lerp(end, 0.5);
    mid.y += 0.62 + dist * 0.16;
    const c = new THREE.QuadraticBezierCurve3(start, mid, end);
    const geo = new THREE.TubeGeometry(c, 44, 0.032, 8, false);
    const tangent = c.getTangent(1).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
    return { tubeGeo: geo, curve: c, coneQuat: quat };
  }, [fx, fz, tx, tz]);

  useEffect(() => () => tubeGeo.dispose(), [tubeGeo]);

  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#ffd57a"),
        transparent: true,
        opacity: 0.82,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (beadRef.current) {
      const k = (t * 0.55) % 1;
      const p = curve.getPointAt(k);
      beadRef.current.position.copy(p);
      const s = 0.8 + 0.4 * Math.sin(k * Math.PI);
      beadRef.current.scale.setScalar(s);
    }
    if (tubeRef.current) {
      mat.opacity = 0.68 + 0.16 * Math.sin(t * 2.6);
    }
    if (groupRef.current) {
      groupRef.current.position.y = Math.sin(t * 2.2) * 0.025;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh ref={tubeRef} geometry={tubeGeo} material={mat} renderOrder={4} />
      <mesh position={[tx, BOARD_Y + 0.34, tz]} quaternion={coneQuat} material={mat} renderOrder={4}>
        <coneGeometry args={[0.115, 0.32, 14]} />
      </mesh>
      <mesh ref={beadRef} material={mat} renderOrder={5}>
        <sphereGeometry args={[0.065, 12, 10]} />
      </mesh>
      {/* 起点光环 */}
      <mesh rotation-x={-Math.PI / 2} position={[fx, BOARD_Y + 0.02, fz]} material={mat} renderOrder={4}>
        <ringGeometry args={[0.38, 0.42, 40]} />
      </mesh>
      {/* 目标点柔和光斑 */}
      <mesh rotation-x={-Math.PI / 2} position={[gx, BOARD_Y + 0.015, gz]} material={mat} renderOrder={3}>
        <ringGeometry args={[0.42, 0.47, 40]} />
      </mesh>
    </group>
  );
}

/* ---------------- 被将警示环 ---------------- */

function CheckPulse({ flipped }: { flipped: boolean }) {
  const board = useGame((s) => s.board);
  const turn = useGame((s) => s.turn);
  const inCheck = useGame((s) => s.inCheck);
  const phase = useGame((s) => s.phase);
  const spinRef = useRef<THREE.Group>(null);
  const kingSq = inCheck ? findKing(board, turn) : -1;

  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#ff4d36"),
        transparent: true,
        opacity: 0.86,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(({ clock }, delta) => {
    if (spinRef.current) {
      spinRef.current.rotation.z += delta * 1.15;
      const s = 1 + 0.05 * Math.sin(clock.elapsedTime * 5.2);
      spinRef.current.scale.setScalar(s);
    }
    mat.opacity = 0.68 + 0.22 * Math.sin(clock.elapsedTime * 5.4);
  });

  if (kingSq < 0 || phase === "menu") return null;
  const [x, z] = squareToBoard(kingSq, flipped);
  return (
    <group position={[x, BOARD_Y + 0.012, z]}>
      <mesh rotation-x={-Math.PI / 2} material={mat} renderOrder={3}>
        <ringGeometry args={[0.52, 0.575, 56]} />
      </mesh>
      <group ref={spinRef}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation-x={-Math.PI / 2} rotation-z={(i * Math.PI * 2) / 3} material={mat} renderOrder={4}>
            <ringGeometry args={[0.455, 0.51, 18, 1, 0, Math.PI * 0.42]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/* ---------------- 吃子残影 + 火星 ---------------- */

function SparkBurst({ x, z }: { x: number; z: number }) {
  const COUNT = 26;
  const pointsRef = useRef<THREE.Points>(null);
  const startRef = useRef<number | null>(null);
  const data = useMemo(() => {
    const rnd = (() => {
      let s = 9137;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
    })();
    const vel = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const pos = new Float32Array(COUNT * 3);
    const gold = new THREE.Color("#ffd680");
    const red = new THREE.Color("#ff6a3c");
    for (let i = 0; i < COUNT; i++) {
      const a = rnd() * Math.PI * 2;
      const sp = 0.9 + rnd() * 1.9;
      vel[i * 3] = Math.cos(a) * sp;
      vel[i * 3 + 1] = 0.9 + rnd() * 2.1;
      vel[i * 3 + 2] = Math.sin(a) * sp;
      pos[i * 3] = x;
      pos[i * 3 + 1] = BOARD_Y + 0.18;
      pos[i * 3 + 2] = z;
      const c = rnd() < 0.62 ? gold : red;
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    return { vel, colors, pos };
  }, [x, z]);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(data.colors, 3));
    return g;
  }, [data]);
  useEffect(() => () => geo.dispose(), [geo]);

  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: getSoftDotTexture(),
        size: 0.16,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame(({ clock }) => {
    if (startRef.current === null) startRef.current = clock.elapsedTime;
    const t = clock.elapsedTime - startRef.current;
    const attr = geo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < COUNT; i++) {
      attr.setX(i, x + data.vel[i * 3] * t);
      attr.setY(i, BOARD_Y + 0.18 + data.vel[i * 3 + 1] * t - 4.4 * t * t);
      attr.setZ(i, z + data.vel[i * 3 + 2] * t);
    }
    attr.needsUpdate = true;
    mat.opacity = Math.max(0, 1 - t / 0.62);
    if (pointsRef.current) pointsRef.current.visible = t < 0.66;
  });

  return <points ref={pointsRef} geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />;
}

function CaptureGhost({ fx, flipped }: { fx: FxEvent; flipped: boolean }) {
  const piece = fx.captured!;
  const to = fx.to!;
  const from = fx.from!;
  const [tx, tz] = squareToBoard(to, flipped);
  const [sx, sz] = squareToBoard(from, flipped);
  const groupRef = useRef<THREE.Group>(null);
  const startRef = useRef<number | null>(null);
  const dir = useMemo(() => {
    let dx = tx - sx;
    let dz = tz - sz;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    return { dx, dz };
  }, [tx, tz, sx, sz]);

  useFrame(({ clock }) => {
    const g = groupRef.current;
    if (!g) return;
    if (startRef.current === null) startRef.current = clock.elapsedTime;
    const t = Math.min(1, (clock.elapsedTime - startRef.current) / 0.62);
    const e = 1 - Math.pow(1 - t, 2.2);
    g.position.set(tx + dir.dx * 0.62 * e, BOARD_Y + 0.26 * Math.sin(Math.PI * Math.min(1, t * 1.15)) - 0.24 * t * t, tz + dir.dz * 0.62 * e);
    g.rotation.set(-dir.dz * 1.0 * e, t * 2.4, dir.dx * 1.0 * e);
    const s = Math.max(0.001, 1 - Math.pow(t, 1.5) * 0.96);
    g.scale.setScalar(s);
    g.visible = t < 1;
  });

  return (
    <>
      <group ref={groupRef} position={[tx, BOARD_Y, tz]}>
        <PieceModel piece={piece} />
      </group>
      <SparkBurst x={tx} z={tz} />
    </>
  );
}

/* ---------------- 汇总 ---------------- */

export default function Effects() {
  const hint = useGame((s) => s.hint);
  const phase = useGame((s) => s.phase);
  const fx = useGame((s) => s.fx);
  const mode = useGame((s) => s.mode);
  const playerSide = useGame((s) => s.playerSide);
  const flipped = isFlippedView(mode, playerSide);

  const showGhost = fx.captured !== undefined && fx.to !== undefined && fx.from !== undefined;

  return (
    <group name="effects">
      <CheckPulse flipped={flipped} />
      {hint && phase === "playing" ? <HintArrow hint={hint} flipped={flipped} /> : null}
      {showGhost ? <CaptureGhost key={fx.id} fx={fx} flipped={flipped} /> : null}
    </group>
  );
}
