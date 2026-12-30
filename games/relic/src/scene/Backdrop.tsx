/** 场景远景与陈设 */
import { Sparkles, useTexture } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useRelicAssets, TEX_PATHS } from "./assets";
import { cloudTexture, glowTexture } from "./canvasTextures";
import { boardExtents } from "./layout";
import { GOLD } from "./materials";

const SKY_DIST = 46;
const SKY_FOV = 38;

const CLOUDS: { x: number; y: number; z: number; sx: number; sy: number; op: number; ph: number; sp: number }[] = [
  { x: -15, y: 0.6, z: -12, sx: 18, sy: 7.0, op: 0.22, ph: 0.0, sp: 0.5 },
  { x: 15, y: 1.0, z: -13, sx: 20, sy: 7.5, op: 0.2, ph: 1.7, sp: 0.42 },
  { x: 0, y: -1.2, z: -9, sx: 24, sy: 7.0, op: 0.16, ph: 3.1, sp: 0.34 },
  { x: -22, y: -0.8, z: -4, sx: 16, sy: 5.5, op: 0.12, ph: 2.2, sp: 0.6 },
  { x: 22, y: -1.0, z: -3, sx: 17, sy: 5.8, op: 0.12, ph: 0.8, sp: 0.55 },
];

/** 贴在相机前方的全屏天空挂画：保持 16:9 原图构图，不随关卡 / 镜头缩放丢失画面。 */
function SkyMatte() {
  const skyRaw = useTexture(TEX_PATHS.sky);
  const { camera, size } = useThree();
  const meshRef = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => {
    const t = skyRaw.clone();
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }, [skyRaw]);
  const fwd = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const m = meshRef.current;
    if (!m) return;
    camera.getWorldDirection(fwd);
    m.position.copy(camera.position).addScaledVector(fwd, SKY_DIST);
    m.quaternion.copy(camera.quaternion);
    const aspect = Math.max(0.5, size.width / Math.max(1, size.height));
    const fovRad = (((camera as THREE.PerspectiveCamera).fov || SKY_FOV) * Math.PI) / 180;
    const h = 2 * SKY_DIST * Math.tan(fovRad / 2) * 1.04;
    // 按 16:9 原图比例铺满：窄屏以高度为准，宽屏以宽度为准（多出的部分被裁掉）
    const w = Math.max(h * aspect, h * (16 / 9));
    const hh = w / (16 / 9) / 1.0;
    m.scale.set(w, Math.max(h, hh), 1);
  });
  return (
    <mesh ref={meshRef} renderOrder={-10} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={tex} toneMapped={false} depthWrite={false} depthTest={false} color="#f2f6ff" />
    </mesh>
  );
}

function CloudLayer() {
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const mat = useMemo(() => {
    const tex = cloudTexture();
    return new THREE.SpriteMaterial({ map: tex, color: "#c6e2f2", transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false });
  }, []);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    CLOUDS.forEach((c, i) => {
      const s = refs.current[i];
      if (!s) return;
      s.position.set(c.x + Math.sin(t * 0.05 * c.sp + c.ph) * 3.2, c.y + Math.sin(t * 0.11 * c.sp + c.ph) * 0.25, c.z);
    });
  });
  return (
    <group>
      {CLOUDS.map((c, i) => (
        <sprite
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          position={[c.x, c.y, c.z]}
          scale={[c.sx, c.sy, 1]}
        >
          <spriteMaterial map={mat.map} color="#c6e2f2" transparent opacity={c.op} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

export function Backdrop({ cols, rows }: { cols: number; rows: number }) {
  const assets = useRelicAssets();
  const ext = useMemo(() => boardExtents(cols, rows), [cols, rows]);

  const glow = useMemo(() => glowTexture(), []);
  const glowMatGold = useMemo(
    () => new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(2.0, 1.25, 0.45), transparent: true, opacity: 0.72, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    [glow],
  );
  const glowMatInner = useMemo(
    () => new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(2.6, 1.9, 0.9), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    [glow],
  );

  const lanternTemplate = assets.relics[1];
  const backZ = -(ext.baseD / 2 + 1.25);
  const consoleW = Math.min(ext.baseW - 0.6, 11.2);
  const consoleTop = 0.3;

  return (
    <group>
      <SkyMatte />
      <CloudLayer />

      {/* 棋盘后的供案：铜香炉居中，宫灯与盆景对称陈列 */}
      <group position={[0, 0, backZ]}>
        <mesh position={[0, consoleTop - 0.3, 0]} castShadow receiveShadow>
          <boxGeometry args={[consoleW, 0.6, 1.0]} />
          <meshStandardMaterial color="#431a13" roughness={0.5} metalness={0.16} />
        </mesh>
        <mesh position={[0, consoleTop + 0.015, 0]}>
          <boxGeometry args={[consoleW - 0.14, 0.04, 0.86]} />
          <meshStandardMaterial color="#7a3324" roughness={0.4} metalness={0.2} />
        </mesh>
        <mesh position={[0, consoleTop - 0.2, 0.505]}>
          <boxGeometry args={[consoleW - 0.3, 0.06, 0.03]} />
          <meshStandardMaterial {...GOLD} />
        </mesh>
        {/* 铜香炉 */}
        <primitive object={assets.props.incenseBurner.clone(true)} position={[0, consoleTop + 0.03, 0.05]} scale={0.95} />
        {/* 两侧盆景 */}
        {[-1, 1].map((sx) => (
          <primitive key={`b${sx}`} object={assets.props.bonsai.clone(true)} position={[sx * consoleW * 0.365, consoleTop + 0.03, 0]} scale={0.84} rotation-y={sx * -0.3} />
        ))}
        {/* 两盏宫灯 */}
        {[-1, 1].map((sx) => (
          <group key={`l${sx}`} position={[sx * consoleW * 0.19, consoleTop + 0.035, 0.08]}>
            <mesh position={[0, 0.04, 0]} castShadow>
              <cylinderGeometry args={[0.2, 0.26, 0.1, 8]} />
              <meshStandardMaterial {...GOLD} />
            </mesh>
            <primitive object={lanternTemplate.clone(true)} position={[0, 0.09, 0]} scale={1.08} />
            <sprite position={[0, 0.55, 0]} scale={[1.9, 1.9, 1]} material={glowMatGold} />
            <sprite position={[0, 0.55, 0.08]} scale={[0.72, 0.72, 1]} material={glowMatInner} />
            <pointLight position={[0, 0.62, 0.3]} color="#ff9d52" intensity={14} distance={11} decay={2} />
          </group>
        ))}
      </group>

      {/* 飘浮金色萤火 */}
      <Sparkles count={58} scale={[Math.max(14, ext.padW * 1.1), 4.6, Math.max(10, ext.padD * 1.15)]} position={[0, 2.3, -1.8]} size={2.6} speed={0.24} opacity={0.56} color="#ffd98a" />
    </group>
  );
}
