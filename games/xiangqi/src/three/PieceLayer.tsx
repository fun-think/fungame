/** 棋子层：由 store.board 渲染 32 枚 ComfyUI Trellis2 棋子。 */
import type { ThreeEvent } from "@react-three/fiber";
import { useFrame } from "@react-three/fiber";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useGame, type FxKind } from "../game/store.ts";
import { BOARD_Y, isFlippedView, squareToBoard } from "./layout.ts";
import { PieceModel } from "./pieceModels.tsx";
import { useQuality } from "./QualityContext.tsx";

const MOVE_FX: ReadonlySet<FxKind> = new Set(["move", "capture", "check", "win", "lose", "draw"]);
const FLY_DURATION = 0.34;

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

interface PieceProps {
  sqIndex: number;
  piece: number;
  flipped: boolean;
  animFrom: number | null;
  spawn: boolean;
  spawnDelay: number;
  selected: boolean;
  interactive: boolean;
}

interface AnimState {
  mode: "fly" | "spawn" | "snap";
  t: number;
  delay: number;
  from: THREE.Vector3;
  dist: number;
  tiltX: number;
  tiltZ: number;
}

const Piece = memo(function Piece({
  sqIndex,
  piece,
  flipped,
  animFrom,
  spawn,
  spawnDelay,
  selected,
  interactive,
}: PieceProps) {
  const group = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const active = hovered && interactive;

  const [tx, tz] = squareToBoard(sqIndex, flipped);
  const target = useMemo(() => new THREE.Vector3(tx, BOARD_Y, tz), [tx, tz]);

  const anim = useRef<AnimState>({
    mode: "snap",
    t: 0,
    delay: spawnDelay,
    from: target.clone(),
    dist: 0,
    tiltX: 0,
    tiltZ: 0,
  });
  const initialized = useRef(false);
  if (!initialized.current) {
    initialized.current = true;
    const a = anim.current;
    if (animFrom !== null) {
      const [fx, fz] = squareToBoard(animFrom, flipped);
      a.mode = "fly";
      a.t = 0;
      a.from.set(fx, BOARD_Y, fz);
      const dx = tx - fx;
      const dz = tz - fz;
      a.dist = Math.hypot(dx, dz);
      a.tiltX = dz >= 0 ? 0.14 : -0.14;
      a.tiltZ = dx >= 0 ? -0.14 : 0.14;
    } else if (spawn) {
      a.mode = "spawn";
      a.t = 0;
    }
  }

  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const a = anim.current;
    if (a.mode === "fly") {
      g.position.copy(a.from);
    } else if (a.mode === "spawn") {
      g.position.set(target.x, BOARD_Y + 0.9, target.z);
      g.scale.setScalar(0.001);
    } else {
      g.position.copy(target);
    }
    // 只在挂载时同步一次初始位置，之后全部由 useFrame 驱动
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!active) return;
    document.body.style.cursor = "pointer";
    return () => {
      document.body.style.cursor = "";
    };
  }, [active]);

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    const a = anim.current;

    if (a.mode === "fly") {
      a.t = Math.min(1, a.t + dt / FLY_DURATION);
      const e = easeInOutCubic(a.t);
      const s = Math.sin(Math.PI * e);
      g.position.lerpVectors(a.from, target, e);
      g.position.y = BOARD_Y + s * (0.3 + a.dist * 0.04);
      g.rotation.x = s * a.tiltX;
      g.rotation.z = s * a.tiltZ;
      g.scale.setScalar(1 + s * 0.055);
      if (a.t >= 1) {
        a.mode = "snap";
        g.position.copy(target);
        g.rotation.set(0, 0, 0);
        g.scale.setScalar(1);
      }
      return;
    }

    if (a.mode === "spawn") {
      a.t += dt;
      const raw = (a.t - a.delay) / 0.4;
      if (raw < 0) {
        g.visible = false;
        return;
      }
      g.visible = true;
      const k = Math.min(1, raw);
      const ease = 1 - Math.pow(1 - k, 3);
      g.position.set(target.x, BOARD_Y + (1 - ease) * 0.85, target.z);
      g.scale.setScalar(0.62 + 0.38 * ease + Math.sin(k * Math.PI) * 0.05);
      if (k >= 1) {
        a.mode = "snap";
        g.position.copy(target);
        g.scale.setScalar(1);
      }
      return;
    }

    // 静置：选中抬起 + 轻微呼吸，悬停微抬
    const t = state.clock.elapsedTime;
    const lift = (selected ? 0.17 + Math.sin(t * 3.1) * 0.012 : 0) + (active ? 0.05 : 0);
    const y = THREE.MathUtils.damp(g.position.y, BOARD_Y + lift, 14, dt);
    g.position.x = target.x;
    g.position.z = target.z;
    g.position.y = y;
  });

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
  };
  const onOut = () => setHovered(false);
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return; // 拖动视角时不误触落子
    useGame.getState().selectSquare(sqIndex);
  };

  return (
    <group
      ref={group}
      onPointerOver={onOver}
      onPointerOut={onOut}
      onClick={onClick}
    >
      <PieceModel piece={piece} />
    </group>
  );
});

export default function Pieces() {
  const board = useGame((s) => s.board);
  const mode = useGame((s) => s.mode);
  const playerSide = useGame((s) => s.playerSide);
  const turn = useGame((s) => s.turn);
  const aiThinking = useGame((s) => s.aiThinking);
  const phase = useGame((s) => s.phase);
  const selected = useGame((s) => s.selected);
  const fx = useGame((s) => s.fx);
  const lastMove = useGame((s) => s.lastMove);
  const gameId = useGame((s) => s.gameId);
  const instant = useQuality().kind === "software";

  const flipped = isFlippedView(mode, playerSide);
  const humanTurn =
    phase === "playing" && (mode === "local" || (turn === playerSide && !aiThinking));
  const moving =
    lastMove !== null &&
    fx.from === lastMove.from &&
    fx.to === lastMove.to &&
    MOVE_FX.has(fx.kind);
  const spawn = !instant && fx.kind === "start";

  const nodes = [];
  for (let i = 0; i < 90; i++) {
    const p = board[i];
    if (p === 0) continue;
    const x = i % 9;
    const y = Math.floor(i / 9);
    nodes.push(
      <Piece
        key={`${gameId}:${i}`}
        sqIndex={i}
        piece={p}
        flipped={flipped}
        animFrom={!instant && moving && lastMove && lastMove.to === i ? lastMove.from : null}
        spawn={spawn}
        spawnDelay={spawn ? ((x + y) % 10) * 0.035 : 0}
        selected={selected === i}
        interactive={humanTurn && p > 0 === (turn === 1)}
      />,
    );
  }
  return <group name="pieces">{nodes}</group>;
}
