/** 关卡方块渲染：静态地形（草皮 / 泥土 / 石砖 / 水管 / 木板）实例化绘制；砖块、问号砖、空砖按引擎状态动态更新（顶砖弹跳 / 打碎 / 变空）。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  T_BRICK,
  T_DIRT,
  T_GRASS,
  T_HARD,
  T_PIPE,
  T_PLATFORM,
  T_QUESTION,
  T_USED,
} from "../game/constants";
import { getEngine } from "../game/session";
import type { LevelDef } from "../game/levels";
import { makePipeTexture, makePlankTexture, makeQuestionTexture, makeUsedTexture } from "./canvasTextures";
import { useLevelTextures } from "./materials";

type Cell = [number, number];

function StaticTiles({ cells, geometry, material }: { cells: Cell[]; geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const mat = new THREE.Matrix4();
    for (let i = 0; i < cells.length; i++) {
      mat.makeTranslation(cells[i][0] + 0.5, cells[i][1] + 0.5, 0);
      m.setMatrixAt(i, mat);
    }
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [cells]);
  if (cells.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, cells.length]} castShadow receiveShadow frustumCulled={false} />;
}

interface DynamicDef {
  cells: Cell[];
}

/** 砖块 / 问号砖 / 空砖：每帧对照引擎 tile 状态与顶砖计时器更新实例矩阵 */
function DynamicBlocks({ bricks, questions, brickTex }: { bricks: DynamicDef; questions: DynamicDef; brickTex: THREE.Texture }) {
  const brickRef = useRef<THREE.InstancedMesh>(null);
  const qRef = useRef<THREE.InstancedMesh>(null);
  const usedRef = useRef<THREE.InstancedMesh>(null);
  const brickMat = useMemo(() => new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.82, metalness: 0.02 }), [brickTex]);
  const qMat = useMemo(() => {
    const map = makeQuestionTexture();
    return new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0.15, emissive: new THREE.Color("#ffb62e"), emissiveMap: map, emissiveIntensity: 0.22 });
  }, []);
  const usedMat = useMemo(() => new THREE.MeshStandardMaterial({ map: makeUsedTexture(), roughness: 0.72, metalness: 0.1 }), []);
  useLayoutEffect(
    () => () => {
      brickMat.dispose();
      qMat.dispose();
      usedMat.dispose();
    },
    [brickMat, qMat, usedMat],
  );
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const cache = useRef({
    brick: new Map<number, { off: number; hidden: boolean }>(),
    q: new Map<number, { off: number; used: boolean }>(),
    used: new Map<number, boolean>(),
    mat: new THREE.Matrix4(),
  });

  useFrame(() => {
    const e = getEngine();
    const bm = brickRef.current;
    const qm = qRef.current;
    const um = usedRef.current;
    if (!e || !bm || !qm || !um) return;
    const c = cache.current;
    const m = c.mat;
    const W = e.level.width;

    // bricks
    for (let i = 0; i < bricks.cells.length; i++) {
      const [x, j] = bricks.cells[i];
      const idx = j * W + x;
      let st = c.brick.get(idx);
      if (!st) {
        st = { off: 0, hidden: false };
        c.brick.set(idx, st);
      }
      const tile = e.tileAt(x, j);
      const hidden = tile !== T_BRICK;
      const bump = e.bumps.get(idx) ?? 0;
      const off = bump > 0 ? Math.sin((1 - bump / 0.2) * Math.PI) * 0.2 : 0;
      if (hidden !== st.hidden || Math.abs(off - st.off) > 0.001) {
        st.hidden = hidden;
        st.off = off;
        if (hidden) m.makeScale(0, 0, 0);
        else m.makeTranslation(x + 0.5, j + 0.5 + off, 0);
        bm.setMatrixAt(i, m);
        bm.instanceMatrix.needsUpdate = true;
      }
    }
    // question + used
    for (let i = 0; i < questions.cells.length; i++) {
      const [x, j] = questions.cells[i];
      const idx = j * W + x;
      let qs = c.q.get(idx);
      if (!qs) {
        qs = { off: 0, used: false };
        c.q.set(idx, qs);
      }
      const tile = e.tileAt(x, j);
      const used = tile === T_USED;
      const bump = e.bumps.get(idx) ?? 0;
      const off = bump > 0 ? Math.sin((1 - bump / 0.24) * Math.PI) * 0.24 : 0;
      if (used !== qs.used || Math.abs(off - qs.off) > 0.001) {
        qs.used = used;
        qs.off = off;
        if (used) m.makeScale(0, 0, 0);
        else m.makeTranslation(x + 0.5, j + 0.5 + off, 0);
        qm.setMatrixAt(i, m);
        qm.instanceMatrix.needsUpdate = true;
      }
      const prevUsed = c.used.get(idx) ?? false;
      if (used !== prevUsed) {
        c.used.set(idx, used);
        if (used) m.makeTranslation(x + 0.5, j + 0.5 + off, 0);
        else m.makeScale(0, 0, 0);
        um.setMatrixAt(i, m);
        um.instanceMatrix.needsUpdate = true;
      } else if (used && Math.abs(off - qs.off) > 0.001) {
        // 空砖也会随顶砖动画轻微抬起（off 已更新，重写一次）
        m.makeTranslation(x + 0.5, j + 0.5 + off, 0);
        um.setMatrixAt(i, m);
        um.instanceMatrix.needsUpdate = true;
      }
    }
  });

  useLayoutEffect(() => {
    const bm = brickRef.current;
    const qm = qRef.current;
    if (bm) {
      const m = new THREE.Matrix4();
      bricks.cells.forEach(([x, j], i) => {
        m.makeTranslation(x + 0.5, j + 0.5, 0);
        bm.setMatrixAt(i, m);
      });
      bm.instanceMatrix.needsUpdate = true;
      bm.computeBoundingSphere();
      cache.current.brick.clear();
    }
    if (qm) {
      const m = new THREE.Matrix4();
      questions.cells.forEach(([x, j], i) => {
        m.makeTranslation(x + 0.5, j + 0.5, 0);
        qm.setMatrixAt(i, m);
      });
      qm.instanceMatrix.needsUpdate = true;
      qm.computeBoundingSphere();
      cache.current.q.clear();
      cache.current.used.clear();
    }
  }, [bricks, questions]);

  return (
    <>
      {bricks.cells.length > 0 ? <instancedMesh ref={brickRef} args={[box, brickMat, bricks.cells.length]} castShadow receiveShadow frustumCulled={false} /> : null}
      {questions.cells.length > 0 ? (
        <>
          <instancedMesh ref={qRef} args={[box, qMat, questions.cells.length]} castShadow receiveShadow frustumCulled={false} />
          <instancedMesh ref={usedRef} args={[box, usedMat, questions.cells.length]} castShadow receiveShadow frustumCulled={false} />
        </>
      ) : null}
    </>
  );
}

export function LevelView({ level }: { level: LevelDef }) {
  const tex = useLevelTextures();
  const pipeTex = useMemo(() => makePipeTexture(), []);
  const plankTex = useMemo(() => makePlankTexture(), []);
  const mats = useMemo(() => {
    const dirt = new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 0.92, metalness: 0.0 });
    const grass = new THREE.MeshStandardMaterial({ map: tex.grass, roughness: 0.86, metalness: 0.0 });
    const stone = new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.78, metalness: 0.04 });
    const pipe = new THREE.MeshStandardMaterial({ map: pipeTex, roughness: 0.32, metalness: 0.25 });
    const plank = new THREE.MeshStandardMaterial({ map: plankTex, roughness: 0.7, metalness: 0.02 });
    return { dirt, grass, stone, pipe, plank };
  }, [tex, pipeTex, plankTex]);

  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  useEffect(
    () => () => {
      Object.values(mats).forEach((x) => x.dispose());
      pipeTex.dispose();
      plankTex.dispose();
      box.dispose();
    },
    [mats, pipeTex, plankTex, box],
  );
  const cells = useMemo(() => {
    const grass: Cell[] = [];
    const dirt: Cell[] = [];
    const hard: Cell[] = [];
    const pipe: Cell[] = [];
    const plat: Cell[] = [];
    const bricks: Cell[] = [];
    const questions: Cell[] = [];
    const { width, height, tiles } = level;
    for (let j = 0; j < height; j++) {
      for (let x = 0; x < width; x++) {
        const t = tiles[j * width + x];
        if (t === T_GRASS) grass.push([x, j]);
        else if (t === T_DIRT) dirt.push([x, j]);
        else if (t === T_HARD) hard.push([x, j]);
        else if (t === T_PIPE) pipe.push([x, j]);
        else if (t === T_PLATFORM) plat.push([x, j]);
        else if (t === T_BRICK) bricks.push([x, j]);
        else if (t === T_QUESTION) questions.push([x, j]);
      }
    }
    return { grass, dirt, hard, pipe, plat, bricks, questions };
  }, [level]);

  const grassMats = useMemo(() => [mats.dirt, mats.dirt, mats.grass, mats.dirt, mats.dirt, mats.dirt], [mats]);
  const brickDef = useMemo(() => ({ cells: cells.bricks }), [cells]);
  const qDef = useMemo(() => ({ cells: cells.questions }), [cells]);

  return (
    <group>
      <StaticTiles cells={cells.grass} geometry={box} material={grassMats} />
      <StaticTiles cells={cells.dirt} geometry={box} material={mats.dirt} />
      <StaticTiles cells={cells.hard} geometry={box} material={mats.stone} />
      <StaticTiles cells={cells.pipe} geometry={box} material={mats.pipe} />
      <StaticTiles cells={cells.plat} geometry={box} material={mats.plank} />
      <DynamicBlocks bricks={brickDef} questions={qDef} brickTex={tex.brick} />
    </group>
  );
}

