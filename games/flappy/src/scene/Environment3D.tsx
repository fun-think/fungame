import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { CFG } from "../game/constants";
import { mulberry32 } from "../game/rng";
import type { SceneRefs } from "./refs";
import { SkyDome } from "./SkyDome";
import { Backdrop } from "./Backdrop";

/** 太阳方向：左后上方，给水管和小鸟侧面轮廓光。 */
export const SUN_DIR = new THREE.Vector3(-0.62, 0.45, -0.55).normalize();
export const LIGHT_POS: [number, number, number] = [
  SUN_DIR.x * 34,
  SUN_DIR.y * 34,
  SUN_DIR.z * 34,
];

/** 地平线 / 雾色：两者必须一致，否则远山与天空交界处会有色带。 */
export const FOG_COLOR = "#d8ecf6";
/** 天顶色 */
export const SKY_TOP = "#2f86c9";
/** 太阳色 */
export const SUN_COLOR = "#fff3cf";
/** 地面方向的雾色（比地平线略暖，模拟地表反光） */
export const SKY_BELOW = "#c9dcc9";
/** 地面草皮格子的世界边长，贴图滚动按它换算 offset。 */
export const GROUND_TILE = 8;
/** 地面要一直铺到雾的尽头之外，否则地平线会露出「世界边缘」。 */
export const GROUND_SIZE: [number, number] = [700, 520];

/** 无外部图片：用 canvas 画一张草地棋盘格当贴图。 */
function makeGrassTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#7cc94f";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "#6fbb45";
    ctx.fillRect(0, 0, size / 2, size / 2);
    ctx.fillRect(size / 2, size / 2, size / 2, size / 2);
    // 草叶噪点，避免纯色块过于塑料
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(20,60,10,0.08)";
      ctx.fillRect(x, y, 1.6, 1.6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(GROUND_SIZE[0] / GROUND_TILE, GROUND_SIZE[1] / GROUND_TILE);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

interface Scatter {
  x: number;
  y: number;
  z: number;
  s: number;
  t: number;
}

function scatter(seed: number, n: number, box: {
  span: number;
  y: [number, number];
  z: [number, number];
  s: [number, number];
}): Scatter[] {
  const rng = mulberry32(seed);
  const out: Scatter[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      x: -box.span / 2 + (i + rng() * 0.8) * (box.span / n),
      y: box.y[0] + rng() * (box.y[1] - box.y[0]),
      z: box.z[0] + rng() * (box.z[1] - box.z[0]),
      s: box.s[0] + rng() * (box.s[1] - box.s[0]),
      t: rng() * Math.PI * 2,
    });
  }
  return out;
}

/** 天空、光照、地面与所有视差背景层。 */
export function Environment3D({ refs }: { refs: SceneRefs }) {
  const grass = useMemo(makeGrassTexture, []);
  useEffect(() => {
    refs.groundTex = grass;
    return () => {
      refs.groundTex = null;
      grass.dispose();
    };
  }, [grass, refs]);

  const bushes = useMemo(
    () =>
      scatter(44, 14, {
        span: 110,
        y: [0, 0.3],
        z: [-9, -3],
        s: [0.6, 1.5],
      }),
    [],
  );

  return (
    <>
      <SkyDome
        top={SKY_TOP}
        horizon={FOG_COLOR}
        below={SKY_BELOW}
        sunDir={[SUN_DIR.x, SUN_DIR.y, SUN_DIR.z]}
        sunColor={SUN_COLOR}
      />

      <hemisphereLight args={["#cfe9ff", "#6f9a5e", 0.9]} />
      <directionalLight
        position={LIGHT_POS}
        intensity={2.5}
        color="#fff4d6"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={34}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
      />
      {/* 来自相机方向的补光，避免背光面死黑 */}
      <directionalLight position={[7, 6, 16]} intensity={0.55} color="#eaf6ff" />

      {/* 地面：中心大幅后移，让远端完全没入雾中，不露世界边缘 */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, CFG.groundY, -200]}
        receiveShadow
      >
        <planeGeometry args={[GROUND_SIZE[0], GROUND_SIZE[1], 1, 1]} />
        <meshStandardMaterial map={grass} roughness={0.95} />
      </mesh>

      {/* 视差背景：三层贴图平面（远山 / 中景 / 近林），替代原来的 3D 山丘与装饰水管 */}
      <Backdrop refs={refs} />

      {/* 灌木与石头 */}
      <group ref={(el) => { refs.bushes = el; }}>
        {bushes.map((b, i) =>
          i % 3 === 2 ? (
            <mesh
              key={i}
              position={[b.x, b.y + b.s * 0.18, b.z]}
              rotation={[b.t, b.t * 1.7, 0]}
              scale={[b.s * 0.8, b.s * 0.6, b.s * 0.8]}
              userData={{ parallax: 0.88, span: 110 }}
              castShadow
            >
              <dodecahedronGeometry args={[0.5, 0]} />
              <meshStandardMaterial color="#9aa7a0" roughness={1} flatShading />
            </mesh>
          ) : (
            <group
              key={i}
              position={[b.x, b.y, b.z]}
              scale={[b.s, b.s, b.s]}
              userData={{ parallax: 0.88, span: 110 }}
            >
              <mesh position={[0, 0.42, 0]} castShadow>
                <icosahedronGeometry args={[0.55, 0]} />
                <meshStandardMaterial color="#3f8f4c" roughness={0.95} flatShading />
              </mesh>
              <mesh position={[0.42, 0.26, 0.18]} castShadow>
                <icosahedronGeometry args={[0.32, 0]} />
                <meshStandardMaterial color="#4a9c55" roughness={0.95} flatShading />
              </mesh>
            </group>
          ),
        )}
      </group>
    </>
  );
}
