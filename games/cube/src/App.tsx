import { memo, useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Canvas } from "@react-three/fiber";
import { ContactShadows, OrbitControls } from "@react-three/drei";
import CubeView, { type CubeHandle } from "./cube/CubeView";
import { setCubeRestartHandler, syncCube } from "./fungame";
import { FACES, generateScramble, invertMove, type Face, type Move } from "./cube/model";

const BEST_KEY = "cubefall.best";
const PLAY_MOVE_DURATION = 0.15;
const SCRAMBLE_MOVE_DURATION = 0.085;
const UNDO_MOVE_DURATION = 0.12;

const MOVE_PAD: Move[] = FACES.flatMap((face) => [
  { face, prime: false },
  { face, prime: true },
]);

type Phase = "idle" | "playing" | "solved";

function formatTime(ms: number): string {
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const centis = Math.floor((total % 1000) / 10);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(centis).padStart(2, "0")}`;
}

function moveLabel(move: Move): string {
  return `${move.face}${move.prime ? "′" : ""}`;
}

// 3D 场景与游戏面板解耦，避免计时器每秒刷新时重建魔方
const Scene = memo(function Scene({ cubeRef }: { cubeRef: RefObject<CubeHandle | null> }) {
  return (
    <>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={["#dfe6ff", "#0a0c14", 0.5]} />
      <directionalLight position={[6, 9, 6]} intensity={1.7} />
      <directionalLight position={[-7, 2, -6]} intensity={0.55} color="#7f93ff" />
      <directionalLight position={[0, -8, 4]} intensity={0.3} color="#ff9f6e" />
      <CubeView ref={cubeRef} />
      <ContactShadows position={[0, -2.5, 0]} scale={16} far={5} blur={2.6} opacity={0.55} color="#05070c" />
      <OrbitControls
        enablePan={false}
        minDistance={6}
        maxDistance={14}
        rotateSpeed={0.85}
        dampingFactor={0.09}
      />
    </>
  );
});

export default function App() {
  const cubeRef = useRef<CubeHandle | null>(null);
  const historyRef = useRef<Move[]>([]);
  const busyRef = useRef(false);
  const playingRef = useRef(false);
  const startedAtRef = useRef<number | null>(null);

  const [history, setHistory] = useState<Move[]>([]);
  const [moveCount, setMoveCount] = useState(0);
  const [timeMs, setTimeMs] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [busy, setBusy] = useState(false);
  const [bestMs, setBestMs] = useState<number | null>(() => {
    const raw = window.localStorage.getItem(BEST_KEY);
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  });

  const setMoves = (next: Move[]) => {
    historyRef.current = next;
    setHistory(next);
  };

  useEffect(() => {
    if (phase !== "playing") return;
    const timer = window.setInterval(() => {
      const start = startedAtRef.current;
      if (start !== null) setTimeMs(performance.now() - start);
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase]);

  // 向趣游盒子宿主同步状态：idle → 菜单，playing → 游玩中，solved → 结算（用时毫秒，越低越好）
  useEffect(() => {
    syncCube(phase, timeMs, { moves: moveCount });
  }, [phase, timeMs, moveCount]);

  const finish = useCallback(() => {
    const start = startedAtRef.current;
    const total = start === null ? 0 : performance.now() - start;
    playingRef.current = false;
    startedAtRef.current = null;
    historyRef.current = [];
    setHistory([]);
    setTimeMs(total);
    setPhase("solved");
    setBestMs((prev) => {
      if (prev !== null && prev <= total) return prev;
      window.localStorage.setItem(BEST_KEY, String(total));
      return total;
    });
  }, []);

  const doMove = useCallback(
    async (move: Move) => {
      const cube = cubeRef.current;
      if (!cube || busyRef.current) return;
      if (!playingRef.current) {
        startedAtRef.current = performance.now();
        playingRef.current = true;
        setPhase("playing");
        setTimeMs(0);
        setMoves([move]);
        setMoveCount(1);
      } else {
        setMoves([...historyRef.current, move]);
        setMoveCount((count) => count + 1);
      }
      await cube.play(move, PLAY_MOVE_DURATION);
      if (playingRef.current && cube.isSolved()) finish();
    },
    [finish],
  );

  const handleScramble = useCallback(async () => {
    const cube = cubeRef.current;
    if (!cube || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    playingRef.current = false;
    startedAtRef.current = null;
    setPhase("idle");
    setTimeMs(0);
    setMoveCount(0);
    await cube.reset();
    const sequence = generateScramble(20);
    setMoves(sequence);
    await cube.playMany(sequence, SCRAMBLE_MOVE_DURATION);
    busyRef.current = false;
    setBusy(false);
  }, []);

  // 响应趣游盒子宿主的“重新开始”指令
  useEffect(() => {
    setCubeRestartHandler(() => {
      void handleScramble();
    });
    return () => setCubeRestartHandler(null);
  }, [handleScramble]);

  const handleUndo = useCallback(async () => {
    const cube = cubeRef.current;
    if (!cube || busyRef.current) return;
    const last = historyRef.current[historyRef.current.length - 1];
    if (!last) return;
    setMoves(historyRef.current.slice(0, -1));
    setMoveCount((count) => Math.max(0, count - 1));
    await cube.play(invertMove(last), UNDO_MOVE_DURATION);
    if (playingRef.current && cube.isSolved()) finish();
  }, [finish]);

  const handleSolve = useCallback(async () => {
    const cube = cubeRef.current;
    if (!cube || busyRef.current) return;
    const sequence = [...historyRef.current].reverse().map(invertMove);
    if (sequence.length === 0) return;
    busyRef.current = true;
    setBusy(true);
    playingRef.current = false;
    startedAtRef.current = null;
    setPhase("idle");
    setTimeMs(0);
    setMoveCount(0);
    setMoves([]);
    await cube.playMany(sequence, UNDO_MOVE_DURATION);
    busyRef.current = false;
    setBusy(false);
  }, []);

  const handleReset = useCallback(async () => {
    const cube = cubeRef.current;
    if (!cube || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    playingRef.current = false;
    startedAtRef.current = null;
    setPhase("idle");
    setTimeMs(0);
    setMoveCount(0);
    setMoves([]);
    await cube.reset();
    busyRef.current = false;
    setBusy(false);
  }, []);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const face = event.key.toUpperCase() as Face;
      if (!FACES.includes(face)) return;
      event.preventDefault();
      void doMove({ face, prime: event.shiftKey });
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [doMove]);

  return (
    <div className="app">
      <Canvas
        className="scene"
        flat
        dpr={[1, 2]}
        camera={{ position: [4.8, 4.2, 6.2], fov: 40 }}
        gl={{ antialias: true, alpha: true }}
      >
        <Scene cubeRef={cubeRef} />
      </Canvas>

      <div className="vignette" />

      <header className="topbar">
        <div className="brand">
          <h1>CUBEFALL</h1>
          <p>3D 魔方 · 3×3×3</p>
        </div>
        <div className="stats">
          <div className="stat">
            <span>时间</span>
            <strong>{formatTime(timeMs)}</strong>
          </div>
          <div className="stat">
            <span>步数</span>
            <strong>{moveCount}</strong>
          </div>
          <div className="stat">
            <span>最佳</span>
            <strong>{bestMs === null ? "--:--" : formatTime(bestMs)}</strong>
          </div>
        </div>
      </header>

      {phase === "solved" && (
        <div className="win">
          <span className="win-label">复原成功</span>
          <strong>{formatTime(timeMs)}</strong>
          <span className="win-sub">{moveCount} 步</span>
        </div>
      )}

      <section className="controls">
        <div className="control-row">
          <button type="button" className="primary" onClick={handleScramble} disabled={busy}>
            打乱
          </button>
          <button type="button" onClick={handleUndo} disabled={busy || history.length === 0}>
            撤销
          </button>
          <button type="button" onClick={handleSolve} disabled={busy || history.length === 0}>
            一键还原
          </button>
          <button type="button" onClick={handleReset} disabled={busy}>
            重置
          </button>
        </div>
        <div className="move-pad">
          {MOVE_PAD.map((move) => (
            <button type="button" key={moveLabel(move)} onClick={() => void doMove(move)}>
              {moveLabel(move)}
            </button>
          ))}
        </div>
        <p className="hint">拖动旋转视角 · 滚轮缩放 · 键盘 U D L R F B 转动，按住 Shift 反向</p>
      </section>
    </div>
  );
}
