/** 棋盘上的平面提示：选中光环、合法落点 / 吃子标记、上一步起止点标记。 */
import type { ThreeEvent } from "@react-three/fiber";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useGame } from "../game/store.ts";
import type { Move } from "../game/types.ts";
import { BOARD_Y, isFlippedView, squareToBoard } from "./layout.ts";
import { KIND_BY_TYPE, PIECE_META } from "./pieceModels.tsx";

const MARK_Y = BOARD_Y + 0.008;

function pressTarget(e: ThreeEvent<MouseEvent>, to: number): void {
  e.stopPropagation();
  if (e.delta > 6) return;
  useGame.getState().selectSquare(to);
}

/** 可落子空位：金白圆点 + 扩散环 */
function MoveDot({ to, flipped }: { to: number; flipped: boolean }) {
  const [x, z] = squareToBoard(to, flipped);
  const pulse = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#ffe3a6"),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#ffd37a"),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => { mat.dispose(); ringMat.dispose(); }, [mat, ringMat]);
  useFrame(({ clock }) => {
    if (!pulse.current) return;
    const k = 1 + 0.22 * Math.sin(clock.elapsedTime * 3.4 + to);
    pulse.current.scale.setScalar(k);
  });
  return (
    <group position={[x, MARK_Y, z]}>
      <mesh rotation-x={-Math.PI / 2} material={mat} renderOrder={2}>
        <circleGeometry args={[0.095, 24]} />
      </mesh>
      <mesh ref={pulse} rotation-x={-Math.PI / 2} material={ringMat} renderOrder={2}>
        <ringGeometry args={[0.15, 0.185, 32]} />
      </mesh>
      {/* 扩大触控范围 */}
      <mesh
        rotation-x={-Math.PI / 2}
        position-y={0.004}
        onClick={(e) => pressTarget(e, to)}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
        }}
      >
        <circleGeometry args={[0.36, 20]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** 可吃子位：朱红警示环 + 四角括标 + 目标棋子上方的悬浮准星 */
function CaptureRing({ to, piece, flipped }: { to: number; piece: number; flipped: boolean }) {
  const [x, z] = squareToBoard(to, flipped);
  const grp = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Group>(null);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#ff5b3d"),
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  const meta = PIECE_META[KIND_BY_TYPE[Math.abs(piece)]];
  const floatY = BOARD_Y + meta.height + 0.26;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (grp.current) grp.current.scale.setScalar(1 + 0.04 * Math.sin(t * 4.2 + to));
    if (beacon.current) {
      beacon.current.position.y = floatY + Math.sin(t * 3.6 + to) * 0.045;
      beacon.current.rotation.y = t * 1.6;
    }
  });
  return (
    <>
      <group position={[x, MARK_Y, z]}>
        <group ref={grp}>
          <mesh rotation-x={-Math.PI / 2} material={mat} renderOrder={3}>
            <ringGeometry args={[0.435, 0.515, 40]} />
          </mesh>
          {[0, 1, 2, 3].map((i) => {
            const a = (i * Math.PI) / 2 + Math.PI / 4;
            return (
              <mesh
                key={i}
                rotation-x={-Math.PI / 2}
                rotation-z={a + Math.PI / 2}
                position={[Math.cos(a) * 0.565, 0.002, Math.sin(a) * 0.565]}
                material={mat}
                renderOrder={3}
              >
                <planeGeometry args={[0.06, 0.16]} />
              </mesh>
            );
          })}
        </group>
        <mesh
          rotation-x={-Math.PI / 2}
          position-y={0.006}
          onClick={(e) => pressTarget(e, to)}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "";
          }}
        >
          <circleGeometry args={[0.54, 24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>
      {/* 目标棋子上方的悬浮朱红菱形准星，避免被棋子本体遮挡 */}
      <group ref={beacon} position={[x, floatY, z]}>
        <mesh material={mat} rotation-y={Math.PI / 4} rotation-x={Math.PI / 4} renderOrder={6}>
          <octahedronGeometry args={[0.1, 0]} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} material={mat} renderOrder={6}>
          <ringGeometry args={[0.17, 0.2, 28]} />
        </mesh>
      </group>
    </>
  );
}

/** 落点平环（上一步 / 选中） */
function FlatRing({
  sqIndex,
  flipped,
  inner,
  outer,
  color,
  opacity,
  pulse = false,
}: {
  sqIndex: number;
  flipped: boolean;
  inner: number;
  outer: number;
  color: string;
  opacity: number;
  pulse?: boolean;
}) {
  const [x, z] = squareToBoard(sqIndex, flipped);
  const ref = useRef<THREE.Mesh>(null);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color),
        transparent: true,
        opacity,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    [color, opacity],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    if (!pulse || !ref.current) return;
    ref.current.scale.setScalar(1 + 0.05 * Math.sin(clock.elapsedTime * 3.2));
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position={[x, MARK_Y, z]} material={mat} renderOrder={1}>
      <ringGeometry args={[inner, outer, 44]} />
    </mesh>
  );
}

export default function Markers() {
  const selected = useGame((s) => s.selected);
  const legal = useGame((s) => s.legal);
  const board = useGame((s) => s.board);
  const lastMove = useGame((s) => s.lastMove);
  const mode = useGame((s) => s.mode);
  const playerSide = useGame((s) => s.playerSide);
  const phase = useGame((s) => s.phase);
  const flipped = isFlippedView(mode, playerSide);

  const targets: Move[] = selected === null ? [] : legal.filter((m) => m.from === selected);

  return (
    <group name="markers">
      {phase !== "menu" && lastMove ? (
        <>
          <FlatRing sqIndex={lastMove.from} flipped={flipped} inner={0.36} outer={0.4} color="#ffd58a" opacity={0.24} />
          <FlatRing
            sqIndex={lastMove.to}
            flipped={flipped}
            inner={0.37}
            outer={0.42}
            color={lastMove.captured ? "#ff8a5c" : "#ffd58a"}
            opacity={0.46}
          />
        </>
      ) : null}
      {selected !== null ? (
        <FlatRing sqIndex={selected} flipped={flipped} inner={0.39} outer={0.475} color="#ffd27a" opacity={0.85} pulse />
      ) : null}
      {targets.map((m) =>
        board[m.to] === 0 ? (
          <MoveDot key={`${m.from}-${m.to}`} to={m.to} flipped={flipped} />
        ) : (
          <CaptureRing
            key={`${m.from}-${m.to}`}
            to={m.to}
            piece={board[m.to]}
            flipped={flipped}
          />
        ),
      )}
    </group>
  );
}
