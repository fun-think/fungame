/** 龙港擂台 · 黄昏霓虹港湾：3D 地台、朱红廊柱、灯笼串、远景背板、浮空火星与灯光 */
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ART, TEX } from "./assets";
import { texGlow } from "./textures";

export const LOW = typeof window !== "undefined" && (new URLSearchParams(window.location.search).has("low") || new URLSearchParams(window.location.search).has("post=0"));

function useBannerTexture(text: string, tone: "red" | "dark" = "red"): THREE.CanvasTexture {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 512;
    const ctx = c.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    if (tone === "red") { g.addColorStop(0, "#9e1a18"); g.addColorStop(0.5, "#c62a20"); g.addColorStop(1, "#7e1214"); }
    else { g.addColorStop(0, "#1d1b3f"); g.addColorStop(0.5, "#2a2860"); g.addColorStop(1, "#141230"); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 512);
    ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 10; ctx.strokeRect(12, 12, 232, 488);
    ctx.strokeStyle = "rgba(242,193,78,0.45)"; ctx.lineWidth = 3; ctx.strokeRect(28, 28, 200, 456);
    ctx.fillStyle = "#ffd76a";
    ctx.font = "bold 170px 'KaiTi', 'STKaiti', 'Kaiti SC', 'Microsoft YaHei', serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(255,190,60,0.8)"; ctx.shadowBlur = 18;
    ctx.fillText(text, 128, 262);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [text, tone]);
}

function Banner({ text, position, rotationY = 0, tone = "red", scale = 1 }: { text: string; position: [number, number, number]; rotationY?: number; tone?: "red" | "dark"; scale?: number }) {
  const tex = useBannerTexture(text, tone);
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <mesh position={[0, 0, 0]} castShadow>
        <planeGeometry args={[0.82, 1.72]} />
        <meshStandardMaterial map={tex} roughness={0.72} metalness={0.05} side={THREE.DoubleSide} emissive="#3a0a06" emissiveIntensity={0.25} />
      </mesh>
      {/* 上下横杆 */}
      <mesh position={[0, 0.9, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.035, 0.035, 1.0, 8]} />
        <meshStandardMaterial color="#e8b84a" roughness={0.35} metalness={0.7} />
      </mesh>
      <mesh position={[0, -0.9, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, 0.95, 8]} />
        <meshStandardMaterial color="#e8b84a" roughness={0.35} metalness={0.7} />
      </mesh>
    </group>
  );
}

function Lantern({ position, scale = 1, color = "#ff4a1f" }: { position: [number, number, number]; scale?: number; color?: string }) {
  const sway = useRef<THREE.Group>(null);
  const phase = useMemo(() => Math.random() * Math.PI * 2, []);
  useFrame((state) => {
    if (!sway.current) return;
    const t = state.clock.elapsedTime;
    sway.current.rotation.z = Math.sin(t * 1.1 + phase) * 0.045;
    sway.current.rotation.x = Math.cos(t * 0.9 + phase) * 0.025;
  });
  return (
    <group position={position}>
      {/* 吊绳 */}
      <mesh position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.55, 5]} />
        <meshBasicMaterial color="#2a1410" />
      </mesh>
      <group ref={sway}>
        <mesh scale={[0.3 * scale, 0.36 * scale, 0.3 * scale]} castShadow>
          <sphereGeometry args={[1, 18, 14]} />
          <meshStandardMaterial color={color} emissive="#ff5a1c" emissiveIntensity={2.0} roughness={0.55} metalness={0.0} toneMapped={false} />
        </mesh>
        {/* 骨架环 */}
        {[-0.2, 0, 0.2].map((oy) => (
          <mesh key={oy} position={[0, oy * scale, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[(0.3 - Math.abs(oy) * 0.42) * scale, 0.012 * scale, 6, 20]} />
            <meshStandardMaterial color="#ffcf6a" emissive="#ff9a2a" emissiveIntensity={0.8} roughness={0.4} metalness={0.5} />
          </mesh>
        ))}
        {/* 上下金盖 */}
        <mesh position={[0, 0.36 * scale, 0]}>
          <cylinderGeometry args={[0.11 * scale, 0.14 * scale, 0.07 * scale, 10]} />
          <meshStandardMaterial color="#e8b84a" roughness={0.35} metalness={0.75} />
        </mesh>
        <mesh position={[0, -0.36 * scale, 0]}>
          <cylinderGeometry args={[0.14 * scale, 0.1 * scale, 0.07 * scale, 10]} />
          <meshStandardMaterial color="#e8b84a" roughness={0.35} metalness={0.75} />
        </mesh>
        <mesh position={[0, -0.55 * scale, 0]}>
          <cylinderGeometry args={[0.025 * scale, 0.045 * scale, 0.32 * scale, 6]} />
          <meshStandardMaterial color="#d42a1e" roughness={0.7} emissive="#8a1408" emissiveIntensity={0.5} />
        </mesh>
      </group>
    </group>
  );
}

function LanternString({ from, to, count, sag = 0.7, scaleRange = [0.85, 1.05], offset = 0 }: { from: [number, number, number]; to: [number, number, number]; count: number; sag?: number; scaleRange?: [number, number]; offset?: number }) {
  const items = useMemo(() => {
    const arr: { pos: [number, number, number]; scale: number }[] = [];
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5 + offset * 0.15) / count;
      const x = from[0] + (to[0] - from[0]) * u;
      const z = from[2] + (to[2] - from[2]) * u;
      const yBase = from[1] + (to[1] - from[1]) * u - Math.sin(u * Math.PI) * sag;
      arr.push({ pos: [x, yBase - 0.05, z], scale: scaleRange[0] + ((i * 37) % 10) / 10 * (scaleRange[1] - scaleRange[0]) });
    }
    return arr;
  }, [from, to, count, sag, scaleRange, offset]);
  // 绳线（抛物线采样）
  const ropeGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const u = i / 24;
      pts.push(new THREE.Vector3(
        from[0] + (to[0] - from[0]) * u,
        from[1] + (to[1] - from[1]) * u - Math.sin(u * Math.PI) * sag,
        from[2] + (to[2] - from[2]) * u,
      ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return new THREE.TubeGeometry(curve, 32, 0.012, 5, false);
  }, [from, to, sag]);
  return (
    <group>
      <mesh geometry={ropeGeo}>
        <meshBasicMaterial color="#24120e" />
      </mesh>
      {items.map((it, i) => (
        <Lantern key={i} position={it.pos} scale={it.scale} />
      ))}
    </group>
  );
}

function Pillar({ x, z, height = 5.4, lean = 0 }: { x: number; z: number; height?: number; lean?: number }) {
  return (
    <group position={[x, 0, z]}>
      {/* 石基 */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.95, 0.56, 0.95]} />
        <meshStandardMaterial color="#4b4a5e" roughness={0.85} metalness={0.05} />
      </mesh>
      <mesh position={[0, 0.6, 0]} castShadow>
        <boxGeometry args={[0.74, 0.12, 0.74]} />
        <meshStandardMaterial color="#d8a646" roughness={0.4} metalness={0.65} />
      </mesh>
      {/* 朱红柱身 */}
      <mesh position={[0, 0.66 + height / 2, 0]} castShadow>
        <cylinderGeometry args={[0.24, 0.28, height, 18]} />
        <meshStandardMaterial color="#a51e18" roughness={0.38} metalness={0.1} emissive="#3a0805" emissiveIntensity={0.35} />
      </mesh>
      {/* 金箍 */}
      {[0.95, height * 0.52, height - 0.35].map((y, i) => (
        <mesh key={i} position={[0, 0.66 + y, 0]}>
          <cylinderGeometry args={[0.29, 0.29, 0.14, 18]} />
          <meshStandardMaterial color="#e6b64c" roughness={0.32} metalness={0.78} />
        </mesh>
      ))}
      {/* 柱头横梁 */}
      <mesh position={[0, 0.66 + height + 0.14, 0]} castShadow>
        <boxGeometry args={[1.9, 0.3, 0.62]} />
        <meshStandardMaterial color="#7c1512" roughness={0.5} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.66 + height + 0.36, 0]} rotation={[0, 0, lean]}>
        <boxGeometry args={[2.3, 0.16, 0.86]} />
        <meshStandardMaterial color="#1d2c4a" roughness={0.45} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.66 + height + 0.49, 0]} rotation={[0, 0, -lean * 0.6]}>
        <boxGeometry args={[2.0, 0.1, 0.6]} />
        <meshStandardMaterial color="#2a3d63" roughness={0.4} metalness={0.3} />
      </mesh>
    </group>
  );
}

function Embers() {
  const count = 90;
  const ref = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const meta: { speed: number; sway: number; phase: number; x: number; y: number; z: number }[] = [];
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 18;
      const y = Math.random() * 6.5;
      const z = -3.5 + Math.random() * 5.5;
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      meta.push({ speed: 0.25 + Math.random() * 0.55, sway: 0.2 + Math.random() * 0.4, phase: Math.random() * 6.28, x, y, z });
    }
    return { pos, meta };
  }, []);
  useFrame((state, delta) => {
    const pts = ref.current;
    if (!pts) return;
    const dt = Math.min(0.05, delta);
    const attr = pts.geometry.getAttribute("position") as THREE.BufferAttribute;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const m = data.meta[i];
      m.y += m.speed * dt;
      if (m.y > 7.2) { m.y = -0.1; m.x = (Math.random() - 0.5) * 18; }
      attr.setXYZ(i, m.x + Math.sin(t * 0.7 + m.phase) * m.sway, m.y, m.z + Math.cos(t * 0.5 + m.phase) * 0.2);
    }
    attr.needsUpdate = true;
  });
  return (
    <points ref={ref} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[data.pos, 3]} />
      </bufferGeometry>
      <pointsMaterial map={texGlow()} color="#ffb04a" size={0.13} sizeAttenuation transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </points>
  );
}

function FloorGlowRing({ radius, width, color, opacity, y = 0.015 }: { radius: number; width: number; color: string; opacity: number; y?: number }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((state) => {
    if (mat.current) mat.current.opacity = opacity + Math.sin(state.clock.elapsedTime * 1.8) * opacity * 0.25;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, y, 0]} renderOrder={2}>
      <ringGeometry args={[radius, radius + width, 96]} />
      <meshBasicMaterial ref={mat} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

export function Stage() {
  const floorTex = useTexture(TEX.floor);
  const backdropTex = useTexture(ART.stageBackdrop);
  useMemo(() => {
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(3.2, 1.9);
    floorTex.anisotropy = 8;
    floorTex.colorSpace = THREE.SRGBColorSpace;
    floorTex.needsUpdate = true;
    backdropTex.colorSpace = THREE.SRGBColorSpace;
    backdropTex.anisotropy = 4;
  }, [floorTex, backdropTex]);

  const redWood = useMemo(() => new THREE.MeshStandardMaterial({ color: "#8e1b16", roughness: 0.48, metalness: 0.08, emissive: "#2c0704", emissiveIntensity: 0.35 }), []);
  const gold = useMemo(() => new THREE.MeshStandardMaterial({ color: "#e2b04a", roughness: 0.34, metalness: 0.72 }), []);
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3a3a52", roughness: 0.82, metalness: 0.06 }), []);

  const railingPosts = useMemo(() => {
    const xs: number[] = [];
    for (let x = -10.2; x <= 10.21; x += 1.275) xs.push(x);
    return xs;
  }, []);

  return (
    <group>
      {/* 远景港湾背板 */}
      <mesh position={[0, 3.55, -9.6]} receiveShadow>
        <planeGeometry args={[30, 13.75]} />
        <meshBasicMaterial map={backdropTex} toneMapped={false} fog={false} />
      </mesh>
      {/* 天空兜底 */}
      <mesh position={[0, 4, -12]}>
        <planeGeometry args={[80, 40]} />
        <meshBasicMaterial color="#2a1238" fog={false} />
      </mesh>

      {/* 3D 地台 */}
      <mesh position={[0, -0.16, 0.35]} receiveShadow>
        <boxGeometry args={[23, 0.3, 11.6]} />
        <meshStandardMaterial color="#2b2a42" roughness={0.58} metalness={0.3} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.002, 0.35]} receiveShadow>
        <planeGeometry args={[23, 11.6]} />
        <meshStandardMaterial map={floorTex} color="#d6dcff" roughness={0.42} metalness={0.35} envMapIntensity={0.5} />
      </mesh>
      {/* 地台边缘金线 */}
      <mesh position={[0, 0.02, -3.65]}>
        <boxGeometry args={[23, 0.05, 0.08]} />
        <meshStandardMaterial color="#e2b04a" roughness={0.35} metalness={0.7} emissive="#7a4a10" emissiveIntensity={0.4} />
      </mesh>
      <FloorGlowRing radius={3.05} width={0.07} color="#ffb347" opacity={0.42} y={0.014} />
      <FloorGlowRing radius={5.0} width={0.035} color="#4fe3ff" opacity={0.22} y={0.012} />

      {/* 后方朱红栏杆 */}
      <group position={[0, 0, -3.86]}>
        <mesh position={[0, 0.92, 0]} castShadow material={redWood}>
          <boxGeometry args={[21.2, 0.11, 0.16]} />
        </mesh>
        <mesh position={[0, 0.5, 0]} material={redWood}>
          <boxGeometry args={[21.2, 0.07, 0.1]} />
        </mesh>
        <mesh position={[0, 0.16, 0]} material={stone}>
          <boxGeometry args={[21.2, 0.12, 0.22]} />
        </mesh>
        {railingPosts.map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh position={[0, 0.5, 0]} castShadow material={redWood}>
              <boxGeometry args={[0.13, 1.0, 0.13]} />
            </mesh>
            <mesh position={[0, 1.06, 0]} material={gold}>
              <sphereGeometry args={[0.095, 12, 10]} />
            </mesh>
          </group>
        ))}
      </group>

      {/* 两侧朱红廊柱 */}
      <Pillar x={-6.9} z={-2.9} height={5.2} lean={0.12} />
      <Pillar x={6.9} z={-2.9} height={5.2} lean={-0.12} />
      <Pillar x={-9.3} z={-2.3} height={4.4} lean={0.08} />
      <Pillar x={9.3} z={-2.3} height={4.4} lean={-0.08} />
      {/* 前景角落灯柱（营造纵深） */}
      <Pillar x={-8.9} z={2.6} height={3.9} lean={0.08} />
      <Pillar x={8.9} z={2.6} height={3.9} lean={-0.08} />

      {/* 灯笼串 */}
      <LanternString from={[-9.5, 6.15, -2.4]} to={[9.5, 6.15, -2.4]} count={11} sag={0.95} scaleRange={[0.85, 1.08]} />
      <LanternString from={[-10.4, 5.5, -1.5]} to={[-3.2, 6.2, -2.6]} count={4} sag={0.55} scaleRange={[0.6, 0.75]} offset={1} />
      <LanternString from={[3.2, 6.2, -2.6]} to={[10.4, 5.5, -1.5]} count={4} sag={0.55} scaleRange={[0.6, 0.75]} offset={2} />
      <Lantern position={[-8.9, 4.2, 2.6]} scale={1.05} />
      <Lantern position={[8.9, 4.2, 2.6]} scale={1.05} />

      {/* 擂台战旗 */}
      <Banner text="焰" position={[-4.55, 2.95, -3.5]} rotationY={0.1} tone="red" scale={0.95} />
      <Banner text="雷" position={[4.55, 2.95, -3.5]} rotationY={-0.1} tone="red" scale={0.95} />
      <Banner text="武" position={[-10.6, 3.2, -3.2]} rotationY={0.2} tone="dark" scale={0.9} />
      <Banner text="魂" position={[10.6, 3.2, -3.2]} rotationY={-0.2} tone="dark" scale={0.9} />

      <Embers />
    </group>
  );
}

export function StageLights() {
  const target = useMemo(() => new THREE.Object3D(), []);
  return (
    <>
      <hemisphereLight args={["#ffb27a", "#2a1838", 0.72]} />
      <directionalLight
        position={[4.5, 8.5, 7.5]}
        target={target}
        intensity={2.5}
        color="#ffd9b0"
        castShadow
        shadow-mapSize-width={LOW ? 1024 : 2048}
        shadow-mapSize-height={LOW ? 1024 : 2048}
        shadow-camera-left={-7.5}
        shadow-camera-right={7.5}
        shadow-camera-top={6}
        shadow-camera-bottom={-3}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[-7, 5, -4]} intensity={1.55} color="#63d4ff" />
      <directionalLight position={[7, 3.5, -3.5]} intensity={0.95} color="#ff7a3a" />
      <directionalLight position={[-3, 2.5, 8]} intensity={0.35} color="#ffd0a0" />
      <pointLight position={[-4.5, 3.6, 2.5]} intensity={22} distance={11} decay={2} color="#ff8a3a" />
      <pointLight position={[4.5, 3.6, 2.5]} intensity={22} distance={11} decay={2} color="#ff8a3a" />
      <primitive object={target} position={[0, 0, 0]} />
    </>
  );
}
