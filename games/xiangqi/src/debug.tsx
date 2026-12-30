/** 仅 ?debug=1 时安装的 QA 钩子：把 3D 交叉点投影到屏幕坐标、快速摆局与渲染统计，供 Playwright 探针使用。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { audio } from "./game/audio.ts";
import { getStatus, positionKey } from "./game/engine.ts";
import { useGame } from "./game/store.ts";
import { BOARD_Y, isFlippedView, squareToBoard } from "./three/layout.ts";
import type { Difficulty, Mode, Side } from "./game/types.ts";

interface DebugApi {
  store: typeof useGame;
  getState: () => ReturnType<typeof useGame.getState>;
  camera?: THREE.Camera;
  gl?: THREE.WebGLRenderer;
  scene?: THREE.Scene;
  projectSquare: (sq: number, lift?: number) => { x: number; y: number; visible: boolean } | null;
  loadPosition: (
    pieces: [number, number, number][],
    turn?: Side,
    opts?: { mode?: Mode; difficulty?: Difficulty; playerSide?: Side },
  ) => void;
  frame?: { calls: number; triangles: number; points: number; lines: number; fps: number; programs: number };
  audioInfo: () => { unlocked: boolean; muted: boolean; bgm: boolean; buffers: number };
  info: () => Record<string, unknown>;
}

export function QaHooks() {
  const { camera, gl, scene } = useThree();
  const acc = useRef({ frames: 0, t0: 0, fps: 0 });

  useEffect(() => {
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [gl]);

  // 默认优先级 0：在 EffectComposer（priority 1）或自动渲染之前读取上一帧累计的 draw call / 三角形数并清零
  useFrame((state) => {
    const api = (window as unknown as { __xiangqi?: DebugApi }).__xiangqi;
    if (api) {
      api.camera = camera;
      api.gl = gl;
      api.scene = scene;
      const a = acc.current;
      a.frames++;
      const now = state.clock.elapsedTime;
      if (!a.t0) a.t0 = now;
      if (now - a.t0 >= 1) {
        a.fps = a.frames / (now - a.t0);
        a.frames = 0;
        a.t0 = now;
      }
      api.frame = {
        calls: gl.info.render.calls,
        triangles: gl.info.render.triangles,
        points: gl.info.render.points,
        lines: gl.info.render.lines,
        programs: gl.info.programs?.length ?? 0,
        fps: Math.round(a.fps * 10) / 10,
      };
    }
    gl.info.reset();
  });
  return null;
}

export function installDebug(): void {
  if (typeof window === "undefined") return;
  const api: DebugApi = {
    store: useGame,
    getState: () => useGame.getState(),
    projectSquare(sq, lift = 0.18) {
      const cam = api.camera;
      const canvas = api.gl?.domElement;
      const state = useGame.getState();
      if (!cam || !canvas) return null;
      const flipped = isFlippedView(state.mode, state.playerSide);
      const [x, z] = squareToBoard(sq, flipped);
      const v = new THREE.Vector3(x, BOARD_Y + lift, z).project(cam);
      const rect = canvas.getBoundingClientRect();
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
        visible: v.z > -1 && v.z < 1 && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1,
      };
    },
    loadPosition(pieces, turn = 1, opts = {}) {
      const board = new Int8Array(90);
      for (const [x, y, piece] of pieces) board[y * 9 + x] = piece;
      const status = getStatus(board, turn);
      const prev = useGame.getState();
      const key = positionKey(board, turn);
      useGame.setState({
        phase: "playing",
        mode: opts.mode ?? "local",
        difficulty: opts.difficulty ?? "normal",
        playerSide: opts.playerSide ?? 1,
        board,
        turn,
        selected: null,
        legal: status.moves,
        history: [],
        capturedByRed: [],
        capturedByBlack: [],
        inCheck: status.inCheck,
        aiThinking: false,
        hint: null,
        hintLoading: false,
        hintsLeft: 3,
        lastMove: null,
        result: null,
        noProgress: 0,
        repetition: { [key]: 1 },
        elapsedMs: 0,
        turnStartedAt: Date.now(),
        moveCount: 0,
        fx: { id: Date.now(), kind: "start" },
        gameId: prev.gameId + 1,
        eventSeq: prev.eventSeq + 1,
      });
    },
    audioInfo() {
      return {
        unlocked: audio.isUnlocked(),
        muted: audio.isMuted(),
        bgm: audio.isBgmPlaying(),
        buffers: audio.buffersLoaded(),
      };
    },
    info() {
      const s = useGame.getState();
      const info = api.gl?.info;
      return {
        phase: s.phase,
        mode: s.mode,
        difficulty: s.difficulty,
        playerSide: s.playerSide,
        turn: s.turn,
        selected: s.selected,
        legalCount: s.legal.length,
        historyLen: s.history.length,
        inCheck: s.inCheck,
        aiThinking: s.aiThinking,
        result: s.result,
        hintsLeft: s.hintsLeft,
        lastMove: s.lastMove,
        fx: { id: s.fx.id, kind: s.fx.kind },
        calls: api.frame?.calls ?? -1,
        triangles: api.frame?.triangles ?? -1,
        fps: api.frame?.fps ?? 0,
        programs: api.frame?.programs ?? 0,
        geometries: info?.memory.geometries ?? -1,
        textures: info?.memory.textures ?? -1,
        elapsedMs: s.elapsedMs,
        board: Array.from(s.board),
        camera: api.camera ? api.camera.position.toArray().map((n) => Math.round(n * 100) / 100) : null,
      };
    },
  };
  (window as unknown as { __xiangqi?: DebugApi }).__xiangqi = api;
}
