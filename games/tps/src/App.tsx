import { Canvas, useLoader, useThree } from "@react-three/fiber";
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo } from "react";
import { Physics } from "@react-three/rapier";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { asset } from "./asset";
import { GameWorld } from "./game/GameWorld";
import { HUD } from "./ui/HUD";
import { useGameStore } from "./store/gameStore";

/**
 * r3f-mcp 场景桥接（仅调试）：地址栏加 ?mcp=1 时加载 MCPProvider 并连接本地 r3f-mcp-server（ws://localhost:3333），
 * 让 AI 工具可以读取 / 修改运行中的 R3F 场景。按需动态加载，正式包不受影响；
 * 同时开启 preserveDrawingBuffer，供 MCP 的 screenshot 工具抓取画布。
 */
const mcpEnabled =
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("mcp") === "1";
const LazyMCPProvider = mcpEnabled
  ? lazy(async () => {
      const { MCPProvider } = await import("r3f-mcp");
      return { default: MCPProvider };
    })
  : null;

export default function App() {
  const phase = useGameStore((state) => state.phase);

  useEffect(() => {
    const onPointerLockChange = () => {
      const store = useGameStore.getState();
      if (!document.pointerLockElement && store.phase === "playing") {
        store.pause();
      }
    };
    document.addEventListener("pointerlockchange", onPointerLockChange);
    return () => document.removeEventListener("pointerlockchange", onPointerLockChange);
  }, []);

  const scene = (
    <>
      <NightSky />
      <Physics gravity={[0, -26, 0]} paused={phase !== "playing"}>
        <GameWorld />
      </Physics>
    </>
  );

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 62, near: 0.1, far: 360, position: [0, 5, 18] }}
        gl={{ antialias: true, powerPreference: "high-performance", preserveDrawingBuffer: mcpEnabled }}
      >
        <fog attach="fog" args={["#0b111b", 34, 96]} />
        <Suspense fallback={null}>
          {LazyMCPProvider ? <LazyMCPProvider port={3333}>{scene}</LazyMCPProvider> : scene}
        </Suspense>
        <EffectComposer>
          <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.3} intensity={0.55} />
          <Vignette eskil={false} offset={0.28} darkness={0.66} />
        </EffectComposer>
      </Canvas>
      <HUD />
    </div>
  );
}

const MOON_POSITION: [number, number, number] = [-62, 64, -102];
const SKY_RADIUS = 150;
const SKY_THETA_MAX = Math.PI / 2 + 0.1; // 上半球再多铺到地平线下约 6°

/**
 * 写实月夜星空：NASA SVS "Deep Star Maps 2020" 8K 全天星图的银河弥散底图重投影成上半球穹顶贴图，
 * 叠加 ComfyUI 生成的月面贴图与屏幕空间锐利星点（StarField）。贴图只保留平滑的银河，不含密集星表图层
 * （星表几万颗 1px 小星重采样到穹顶后会变成又密又糊的噪点）。贴图在 public/sky/，由 .comfy-work/tps_nightsky_hd.py 生成：
 * night_sky_hd.jpg 8192×2048（桌面），night_sky.jpg 4096×1024（纹理上限 4096 的移动端回退）。
 */
function pickSkyTextureUrl(gl: THREE.WebGLRenderer): string {
  const coarse = typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
  const hd = gl.capabilities.maxTextureSize >= 8192 && !coarse;
  return asset(hd ? "/sky/night_sky_hd.jpg" : "/sky/night_sky.jpg");
}

/** 上半球夜空穹顶：自定义 UV 让 360°×90° 的整张贴图铺满高度（行 0 = 天顶，最底行 = 地平线下约 6°） */
function buildSkyDomeGeometry(radius: number, thetaMax: number): THREE.SphereGeometry {
  const geometry = new THREE.SphereGeometry(radius, 72, 32, 0, Math.PI * 2, 0, thetaMax);
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    const theta = Math.acos(Math.max(-1, Math.min(1, position.getY(i) / radius)));
    uv.setY(i, 1 - theta / thetaMax);
  }
  uv.needsUpdate = true;
  return geometry;
}

function NightSky() {
  const gl = useThree((state) => state.gl);
  const skyUrl = useMemo(() => pickSkyTextureUrl(gl), [gl]);
  const skyTexture = useLoader(THREE.TextureLoader, skyUrl);
  const moonTexture = useLoader(THREE.TextureLoader, asset("/sky/moon.png"));
  const glowTexture = useMemo(createGlowTexture, []);
  const skyGeometry = useMemo(() => buildSkyDomeGeometry(SKY_RADIUS, SKY_THETA_MAX), []);

  // 用 layout effect 在首次上传 GPU 之前设好采样参数，避免 8K 贴图上传两次
  useLayoutEffect(() => {
    skyTexture.colorSpace = THREE.SRGBColorSpace;
    skyTexture.wrapS = THREE.RepeatWrapping;
    skyTexture.wrapT = THREE.ClampToEdgeWrapping;
    skyTexture.minFilter = THREE.LinearMipmapLinearFilter;
    skyTexture.magFilter = THREE.LinearFilter;
    skyTexture.anisotropy = Math.min(16, gl.capabilities.getMaxAnisotropy());
    skyTexture.needsUpdate = true;
    moonTexture.colorSpace = THREE.SRGBColorSpace;
    moonTexture.minFilter = THREE.LinearMipmapLinearFilter;
    moonTexture.anisotropy = 4;
    moonTexture.needsUpdate = true;
  }, [skyTexture, moonTexture, gl]);

  if (!glowTexture) return null;

  return (
    <group userData={{ camExcludeCollision: true }}>
      {/* 夜空穹顶：上半球，贴图从头顶（天顶）一直铺到地平线 */}
      <mesh renderOrder={-100} geometry={skyGeometry}>
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          fog={false}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>

      <StarField />

      {/* 满月：真实月面照片（圆形透明贴图）+ 柔和光晕 */}
      <sprite position={MOON_POSITION} scale={[13, 13, 1]}>
        <spriteMaterial map={moonTexture} transparent alphaTest={0.01} depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
      <sprite
        position={[MOON_POSITION[0] * 1.02, MOON_POSITION[1] * 1.02, MOON_POSITION[2] * 1.02]}
        scale={[44, 44, 1]}
      >
        <spriteMaterial
          map={glowTexture}
          transparent
          opacity={0.95}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          fog={false}
          toneMapped={false}
        />
      </sprite>
    </group>
  );
}

const STAR_VERTEX = `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const STAR_FRAGMENT = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // 紧致亮核 + 很淡的光晕：按屏幕像素绘制的点精灵，不受贴图分辨率影响，任何分辨率下都清晰锐利
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 16.0);
    float halo = exp(-d * d * 3.5) * 0.14;
    gl_FragColor = vec4(vColor, vAlpha * clamp(core + halo, 0.0, 1.0));
  }
`;

function StarField() {
  const dpr = useThree((state) => state.gl.getPixelRatio());
  const geometry = useMemo(createStarGeometry, []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uPixelRatio: { value: 1 } },
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(() => {
    material.uniforms.uPixelRatio.value = dpr;
  }, [material, dpr]);

  return <points geometry={geometry} material={material} renderOrder={-90} />;
}

function createGlowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, "rgba(214,228,255,0.62)");
  glow.addColorStop(0.2, "rgba(180,204,255,0.24)");
  glow.addColorStop(0.48, "rgba(136,172,255,0.07)");
  glow.addColorStop(1, "rgba(120,160,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** 银河带在游戏穹顶坐标里的平面法线（等于 tps_nightsky_hd.py 里 build_rotation 的 n_t；银拱是过天顶与银心方向的竖直大圆） */
const GALACTIC_NORMAL = new THREE.Vector3(-0.89101, 0, 0.45399);

/**
 * 写实星空点精灵：约 1500 颗星铺满上半球（肉眼可见数量级），沿银河带聚集（带内密度约为带外 5 倍）；
 * 亮度按幂律分布——绝大多数是暗弱细小的小点，少数是醒目的亮星；色温以白 / 蓝白为主，夹杂少量暖色。
 * 用屏幕空间点精灵绘制，星星始终是一两像素的锐利亮点，不会像贴图那样发糊。
 */
function createStarGeometry() {
  const count = 1500;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  let seed = 90210;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  let i = 0;
  let guard = 0;
  while (i < count && guard < count * 40) {
    guard += 1;
    // 上半球均匀采样（高度 y 均匀即球面面积均匀）
    const height = 0.03 + rand() * 0.97;
    const theta = rand() * Math.PI * 2;
    const ring = Math.sqrt(Math.max(0, 1 - height * height));
    const dx = Math.cos(theta) * ring;
    const dy = height;
    const dz = Math.sin(theta) * ring;
    // 沿银河平面聚集：离银道面越近越密
    const lat = Math.asin(
      Math.max(-1, Math.min(1, dx * GALACTIC_NORMAL.x + dy * GALACTIC_NORMAL.y + dz * GALACTIC_NORMAL.z)),
    );
    const weight = 0.2 + 0.8 * Math.exp(-(lat * lat) / (2 * 0.2 * 0.2));
    if (rand() > weight) continue;

    const distance = 130 + rand() * 8;
    positions[i * 3] = dx * distance;
    positions[i * 3 + 1] = dy * distance;
    positions[i * 3 + 2] = dz * distance;

    // 亮度：幂律分布，多数暗弱、少数明亮
    const bright = Math.pow(rand(), 5);
    const shade = 0.86 + rand() * 0.14;
    const type = rand();
    if (type < 0.1) {
      // 暖色（K 型）
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 0.84;
      colors[i * 3 + 2] = shade * 0.68;
    } else if (type < 0.35) {
      // 蓝白（B/A 型）
      colors[i * 3] = shade * 0.78;
      colors[i * 3 + 1] = shade * 0.87;
      colors[i * 3 + 2] = shade;
    } else if (type < 0.5) {
      // 暖白（F/G 型）
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 0.93;
      colors[i * 3 + 2] = shade * 0.84;
    } else {
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 0.97;
      colors[i * 3 + 2] = shade * 0.93;
    }

    sizes[i] = 1.0 + bright * 2.6; // 设备像素（dpr=1 时约 1.0–3.6px，随 uPixelRatio 缩放）
    alphas[i] = 0.3 + Math.min(1, bright * 3.2) * 0.7;
    i += 1;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  geometry.setDrawRange(0, i);
  return geometry;
}
