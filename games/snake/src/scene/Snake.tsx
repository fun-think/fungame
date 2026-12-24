import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BODY_HEIGHT, BODY_SIZE, BODY_Y, toWorld } from "../game/constants";
import { clock, useGame } from "../game/store";
import { createHeadGeometry } from "./head";

/** 深色五官用的颜色 */
const INK = "#123a2a";

/** 蛇身从头到尾的颜色渐变 */
function colorAt(i: number, n: number): string {
  const t = n <= 1 ? 0 : i / (n - 1);
  return `hsl(${152 - t * 34}, ${70 - t * 22}%, ${60 - t * 26}%)`;
}

/** 蛇头:圆润的扁头,正面(局部 +z)长着眼睛、鼻子和嘴巴 */
function SnakeHead() {
  const group = useRef<THREE.Group>(null);

  const geometry = useMemo(() => createHeadGeometry(), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;

    const { cells, prevCells, dir } = useGame.getState();
    const cur = cells[0];
    const prev = prevCells[0] ?? cur;
    const t = clock.progress;
    g.position.set(
      toWorld(prev.x + (cur.x - prev.x) * t),
      0,
      toWorld(prev.z + (cur.z - prev.z) * t),
    );

    // 脸朝本地 +z,转到当前行进方向;转身时走最短弧
    const target = Math.atan2(dir.x, dir.z);
    const turn = ((target - g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    g.rotation.y += turn * Math.min(1, delta * 12);
  });

  return (
    <group ref={group}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial color="#3ddc97" roughness={0.42} metalness={0.08} />
      </mesh>

      {/* 眼睛:眼白 + 瞳孔,顶在前额两侧 */}
      {[0.19, -0.19].map((x) => (
        <group key={x} position={[x, 0.42, 0.4]}>
          <mesh castShadow>
            <sphereGeometry args={[0.12, 20, 20]} />
            <meshStandardMaterial color="#ffffff" roughness={0.22} />
          </mesh>
          <mesh position={[0, 0.015, 0.082]}>
            <sphereGeometry args={[0.068, 16, 16]} />
            <meshStandardMaterial color="#0d1524" roughness={0.15} metalness={0.3} />
          </mesh>
        </group>
      ))}

      {/* 鼻子:吻部上两个鼻孔 */}
      {[0.055, -0.055].map((x) => (
        <mesh key={x} position={[x, 0.42, 0.55]}>
          <sphereGeometry args={[0.03, 12, 12]} />
          <meshStandardMaterial color={INK} roughness={0.55} />
        </mesh>
      ))}

      {/* 嘴巴:吻部前端一段向下弯的圆弧,凑成微笑 */}
      <mesh position={[0, 0.35, 0.63]} rotation={[0, 0, -Math.PI * 0.85]}>
        <torusGeometry args={[0.12, 0.024, 8, 28, Math.PI * 0.7]} />
        <meshStandardMaterial color={INK} roughness={0.55} />
      </mesh>
    </group>
  );
}

/** 蛇身:一节节卡通长方体,位置逐帧在格子间插值 */
function SnakeBody() {
  const segments = useGame((s) => s.cells);
  const count = segments.length;
  const body = useRef<THREE.Group>(null);

  const geometry = useMemo(
    () => new RoundedBoxGeometry(BODY_SIZE, BODY_HEIGHT, BODY_SIZE, 5, 0.21),
    [],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(() => {
    const g = body.current;
    if (!g) return;
    const { cells, prevCells } = useGame.getState();
    const t = clock.progress;

    for (let i = 1; i < cells.length; i++) {
      const mesh = g.children[i - 1];
      const cur = cells[i];
      if (!mesh || !cur) break;
      const prev = prevCells[i] ?? cur;
      mesh.position.set(
        toWorld(prev.x + (cur.x - prev.x) * t),
        BODY_Y,
        toWorld(prev.z + (cur.z - prev.z) * t),
      );
    }
  });

  return (
    <group ref={body}>
      {segments.slice(1).map((cell, i) => (
        <mesh
          key={i + 1}
          geometry={geometry}
          position={[toWorld(cell.x), BODY_Y, toWorld(cell.z)]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={colorAt(i + 1, count)}
            roughness={0.38}
            metalness={0.12}
          />
        </mesh>
      ))}
    </group>
  );
}

/** 蛇:正方体身子 + 带五官的方块蛇头 */
export function Snake() {
  return (
    <>
      <SnakeHead />
      <SnakeBody />
    </>
  );
}
