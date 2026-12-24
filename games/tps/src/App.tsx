import { Canvas, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo } from "react";
import { Physics } from "@react-three/rapier";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { GameWorld } from "./game/GameWorld";
import { HUD } from "./ui/HUD";
import { useGameStore } from "./store/gameStore";

export default function App() {
  const phase = useGameStore((state) => state.phase);
  const runId = useGameStore((state) => state.runId);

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

  return (
    <div className="app">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 62, near: 0.1, far: 180, position: [0, 5, 18] }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <fog attach="fog" args={["#0c1e33", 34, 92]} />
        <Suspense fallback={null}>
          <NightSky />
          <Physics gravity={[0, -26, 0]} paused={phase !== "playing"}>
            <GameWorld key={runId} />
          </Physics>
        </Suspense>
        <EffectComposer>
          <Bloom mipmapBlur luminanceThreshold={0.85} luminanceSmoothing={0.25} intensity={0.8} />
          <Vignette eskil={false} offset={0.28} darkness={0.72} />
        </EffectComposer>
      </Canvas>
      <HUD />
    </div>
  );
}

const MOON_POSITION: [number, number, number] = [-62, 64, -102];

function NightSky() {
  const skyTexture = useMemo(createSkyTexture, []);
  const moonTexture = useMemo(createMoonTexture, []);
  const glowTexture = useMemo(createGlowTexture, []);

  if (!skyTexture || !moonTexture || !glowTexture) return null;

  return (
    <group>
      <mesh renderOrder={-100}>
        <sphereGeometry args={[150, 32, 16]} />
        <meshBasicMaterial
          map={skyTexture}
          side={THREE.BackSide}
          fog={false}
          toneMapped={false}
          depthWrite={false}
        />
      </mesh>

      <StarField />

      <mesh position={MOON_POSITION} rotation-y={1.1}>
        <sphereGeometry args={[5, 48, 48]} />
        <meshStandardMaterial
          map={moonTexture}
          emissiveMap={moonTexture}
          emissive="#ffffff"
          emissiveIntensity={0.92}
          color="#12151c"
          roughness={1}
          metalness={0}
          fog={false}
        />
      </mesh>

      <sprite position={[MOON_POSITION[0] * 1.03, MOON_POSITION[1] * 1.03, MOON_POSITION[2] * 1.03]} scale={[28, 28, 1]}>
        <spriteMaterial
          map={glowTexture}
          transparent
          opacity={0.9}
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
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = smoothstep(0.5, 0.0, d);
    float core = smoothstep(0.2, 0.0, d);
    float intensity = glow * glow * 0.65 + core * 0.75;
    gl_FragColor = vec4(vColor, vAlpha * intensity);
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

  return <points geometry={geometry} material={material} renderOrder={-40} />;
}

function createSkyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, "#010206");
  gradient.addColorStop(0.28, "#02060f");
  gradient.addColorStop(0.42, "#061226");
  gradient.addColorStop(0.49, "#0d2340");
  gradient.addColorStop(0.525, "#173a60");
  gradient.addColorStop(0.56, "#0a1a2e");
  gradient.addColorStop(0.7, "#050c17");
  gradient.addColorStop(1, "#02040a");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const dither = Math.floor(Math.random() * 5) - 2;
    data[i] = Math.max(0, Math.min(255, data[i] + dither));
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + dither));
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + dither));
  }
  ctx.putImageData(image, 0, 0);

  const result = new THREE.CanvasTexture(canvas);
  result.colorSpace = THREE.SRGBColorSpace;
  result.minFilter = THREE.LinearFilter;
  return result;
}

function createMoonTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  let seed = 20261115;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };

  ctx.fillStyle = "#cfd4da";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 26; i += 1) {
    const x = rand() * canvas.width;
    const y = canvas.height * (0.18 + rand() * 0.64);
    const radius = 26 + rand() * 90;
    const maria = ctx.createRadialGradient(x, y, 0, x, y, radius);
    maria.addColorStop(0, "rgba(120,129,143,0.4)");
    maria.addColorStop(0.6, "rgba(128,137,150,0.2)");
    maria.addColorStop(1, "rgba(128,137,150,0)");
    ctx.fillStyle = maria;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * (0.55 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < 220; i += 1) {
    const x = rand() * canvas.width;
    const y = rand() * canvas.height;
    const radius = 1.6 + rand() * 9;
    const rim = ctx.createRadialGradient(x, y, radius * 0.55, x, y, radius);
    rim.addColorStop(0, "rgba(255,255,255,0)");
    rim.addColorStop(0.7, "rgba(240,244,250,0.28)");
    rim.addColorStop(1, "rgba(150,158,170,0.42)");
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(96,104,116,0.26)";
    ctx.beginPath();
    ctx.arc(x + radius * 0.12, y + radius * 0.12, radius * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createGlowTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, "rgba(206,226,255,0.5)");
  glow.addColorStop(0.26, "rgba(170,200,255,0.18)");
  glow.addColorStop(0.6, "rgba(130,170,255,0.05)");
  glow.addColorStop(1, "rgba(120,160,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createStarGeometry() {
  const count = 2600;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const alphas = new Float32Array(count);
  let seed = 90210;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const gauss = () => (rand() + rand() + rand() + rand() - 2) / 1.2;

  const normal = new THREE.Vector3(0.72, 0.22, 0.66).normalize();
  const helper = new THREE.Vector3(0, 1, 0);
  const bandU = new THREE.Vector3().crossVectors(normal, helper).normalize();
  const bandV = new THREE.Vector3().crossVectors(normal, bandU).normalize();
  const direction = new THREE.Vector3();

  for (let i = 0; i < count; i += 1) {
    if (rand() < 0.34) {
      const angle = rand() * Math.PI * 2;
      const spread = gauss() * 0.1;
      direction
        .copy(bandU)
        .multiplyScalar(Math.cos(angle))
        .addScaledVector(bandV, Math.sin(angle))
        .addScaledVector(normal, spread)
        .normalize();
    } else {
      const theta = rand() * Math.PI * 2;
      const height = 0.03 + rand() * 0.97;
      const ring = Math.sqrt(Math.max(0, 1 - height * height));
      direction.set(Math.cos(theta) * ring, height, Math.sin(theta) * ring);
    }

    const distance = 136 + rand() * 8;
    positions[i * 3] = direction.x * distance;
    positions[i * 3 + 1] = direction.y * distance;
    positions[i * 3 + 2] = direction.z * distance;

    const shade = 0.85 + rand() * 0.15;
    const type = rand();
    if (type < 0.12) {
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 0.87;
      colors[i * 3 + 2] = shade * 0.72;
    } else if (type < 0.32) {
      colors[i * 3] = shade * 0.76;
      colors[i * 3 + 1] = shade * 0.87;
      colors[i * 3 + 2] = shade;
    } else {
      colors[i * 3] = shade;
      colors[i * 3 + 1] = shade * 0.98;
      colors[i * 3 + 2] = shade * 0.95;
    }

    sizes[i] = 1.1 + Math.pow(rand(), 6) * 4.4;
    alphas[i] = 0.22 + Math.pow(rand(), 2) * 0.78;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  return geometry;
}
