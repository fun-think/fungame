/** 场景陈设：紫檀棋案、朱红织锦桌旗、月夜山水挂轴、纸灯笼、铜香炉、茶盏与浮尘。 */
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { asset } from "../asset.ts";
import { tiledTexture, getSoftDotTexture } from "./textures.ts";
import { useCheapMaterial } from "./QualityContext.tsx";

const GOLD = "#c99a4a";

function latheProfile(points: [number, number][]): THREE.LatheGeometry {
  return new THREE.LatheGeometry(
    points.map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  );
}

/* ---------------- 纸灯笼 ---------------- */

function PaperLantern({
  position,
  scale = 1,
  woodMat,
  brassMat,
}: {
  position: [number, number, number];
  scale?: number;
  woodMat: THREE.Material;
  brassMat: THREE.Material;
}) {
  const cheap = useCheapMaterial();
  const paperMat = useMemo(
    () =>
      cheap
        ? new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffc06a") })
        : new THREE.MeshStandardMaterial({
            color: new THREE.Color("#ffb15c"),
            emissive: new THREE.Color("#ff8a33"),
            emissiveIntensity: 2.5,
            roughness: 0.85,
            metalness: 0,
          }),
    [cheap],
  );
  useEffect(() => () => paperMat.dispose(), [paperMat]);

  const bodyGeo = useMemo(() => new THREE.SphereGeometry(0.5, 28, 20), []);
  const ringGeo = useMemo(() => new THREE.TorusGeometry(0.5, 0.014, 6, 32), []);
  useEffect(
    () => () => {
      bodyGeo.dispose();
      ringGeo.dispose();
    },
    [bodyGeo, ringGeo],
  );

  return (
    <group position={position} scale={scale}>
      {/* 底座 */}
      <mesh material={woodMat} position={[0, 0.06, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.44, 0.5, 0.12, 28]} />
      </mesh>
      <mesh material={brassMat} position={[0, 0.135, 0]}>
        <cylinderGeometry args={[0.36, 0.42, 0.035, 28]} />
      </mesh>
      {/* 立柱 */}
      <mesh material={woodMat} position={[0, 0.42, 0]} castShadow>
        <cylinderGeometry args={[0.055, 0.08, 0.58, 16]} />
      </mesh>
      <mesh material={brassMat} position={[0, 0.7, 0]}>
        <cylinderGeometry args={[0.34, 0.2, 0.09, 28]} />
      </mesh>
      {/* 灯笼主体 */}
      <mesh
        geometry={bodyGeo}
        material={paperMat}
        position={[0, 1.32, 0]}
        scale={[0.96, 1.18, 0.96]}
      />
      {/* 竹骨环 */}
      {[
        [1.0, 0.405],
        [1.32, 0.49],
        [1.64, 0.405],
      ].map(([y, r], i) => (
        <mesh
          key={i}
          geometry={ringGeo}
          material={woodMat}
          position={[0, y, 0]}
          rotation-x={Math.PI / 2}
          scale={[r / 0.5, r / 0.5, 1]}
        />
      ))}
      {/* 上下金盖与宝顶 */}
      <mesh material={brassMat} position={[0, 1.86, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.31, 0.09, 28]} />
      </mesh>
      <mesh material={brassMat} position={[0, 1.94, 0]}>
        <sphereGeometry args={[0.09, 16, 12]} />
      </mesh>
      <mesh material={brassMat} position={[0, 0.78, 0]}>
        <cylinderGeometry args={[0.31, 0.24, 0.07, 28]} />
      </mesh>
      {/* 腰封红绦 */}
      <mesh material={woodMat} position={[0, 1.32, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.492, 0.026, 8, 36]} />
      </mesh>
    </group>
  );
}

/* ---------------- 铜香炉 ---------------- */

function IncenseBurner({
  position,
  brassMat,
}: {
  position: [number, number, number];
  brassMat: THREE.Material;
}) {
  const bowlGeo = useMemo(
    () =>
      latheProfile([
        [0.01, 0.1],
        [0.2, 0.1],
        [0.3, 0.16],
        [0.34, 0.26],
        [0.33, 0.33],
        [0.37, 0.35],
        [0.33, 0.37],
        [0.27, 0.35],
        [0.24, 0.28],
      ]),
    [],
  );
  useEffect(() => () => bowlGeo.dispose(), [bowlGeo]);
  const cheap = useCheapMaterial();
  const ashMat = useMemo(
    () =>
      cheap
        ? new THREE.MeshLambertMaterial({ color: "#8c8378" })
        : new THREE.MeshStandardMaterial({ color: "#8c8378", roughness: 1 }),
    [cheap],
  );
  const emberMat = useMemo(
    () =>
      cheap
        ? new THREE.MeshBasicMaterial({ color: "#ff7a3a" })
        : new THREE.MeshStandardMaterial({
            color: "#3a1408",
            emissive: new THREE.Color("#ff5a24"),
            emissiveIntensity: 3.2,
            roughness: 0.6,
          }),
    [cheap],
  );
  useEffect(
    () => () => {
      ashMat.dispose();
      emberMat.dispose();
    },
    [ashMat, emberMat],
  );
  return (
    <group position={position}>
      <mesh geometry={bowlGeo} material={brassMat} castShadow receiveShadow />
      {/* 三足 */}
      {[0, 1, 2].map((i) => {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        return (
          <mesh
            key={i}
            material={brassMat}
            position={[Math.cos(a) * 0.22, 0.06, Math.sin(a) * 0.22]}
            rotation={[Math.sin(a) * 0.32, 0, -Math.cos(a) * 0.32]}
          >
            <cylinderGeometry args={[0.035, 0.026, 0.16, 10]} />
          </mesh>
        );
      })}
      {/* 香灰 */}
      <mesh material={ashMat} position={[0, 0.345, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.275, 24]} />
      </mesh>
      {/* 三炷香 */}
      {[
        [0.02, 0.0, 0.06],
        [-0.09, 0.05, -0.04],
        [0.1, -0.06, -0.03],
      ].map(([ox, oz, lean], i) => (
        <group key={i} position={[ox, 0.34, oz]} rotation={[lean, 0, -lean * 0.7]}>
          <mesh position={[0, 0.25, 0]}>
            <cylinderGeometry args={[0.011, 0.011, 0.5, 6]} />
            <meshStandardMaterial color="#5b3520" roughness={0.9} />
          </mesh>
          <mesh position={[0, 0.505, 0]} material={emberMat}>
            <sphereGeometry args={[0.02, 8, 8]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ---------------- 茶盏 ---------------- */

function TeaCup({ position }: { position: [number, number, number] }) {
  const cheap = useCheapMaterial();
  const cupGeo = useMemo(
    () =>
      latheProfile([
        [0.0, 0.03],
        [0.09, 0.03],
        [0.15, 0.07],
        [0.18, 0.17],
        [0.185, 0.21],
        [0.165, 0.21],
        [0.15, 0.16],
        [0.1, 0.075],
        [0.02, 0.06],
      ]),
    [],
  );
  const mats = useMemo(
    () =>
      cheap
        ? {
            porcelain: new THREE.MeshLambertMaterial({ color: "#e9e2d2" }),
            tea: new THREE.MeshLambertMaterial({ color: "#7a3d14" }),
          }
        : {
            porcelain: new THREE.MeshPhysicalMaterial({
              color: "#e9e2d2",
              roughness: 0.22,
              clearcoat: 0.8,
              clearcoatRoughness: 0.1,
              envMapIntensity: 0.9,
            }),
            tea: new THREE.MeshPhysicalMaterial({
              color: "#7a3d14",
              roughness: 0.12,
              clearcoat: 1,
              clearcoatRoughness: 0.05,
              envMapIntensity: 1,
            }),
          },
    [cheap],
  );
  useEffect(() => {
    return () => {
      cupGeo.dispose();
      mats.porcelain.dispose();
      mats.tea.dispose();
    };
  }, [cupGeo, mats]);
  return (
    <group position={position}>
      <mesh material={mats.porcelain} position={[0, 0.015, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.34, 0.28, 0.03, 28]} />
      </mesh>
      <mesh geometry={cupGeo} material={mats.porcelain} position={[0, 0.03, 0]} castShadow />
      <mesh material={mats.tea} position={[0, 0.255, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.158, 24]} />
      </mesh>
    </group>
  );
}

/* ---------------- 浮尘 ---------------- */

function DustMotes() {
  const cheap = useCheapMaterial();
  const count = 140;
  const ref = useRef<THREE.Points>(null);
  const data = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const speed = new Float32Array(count);
    let seed = 20261228;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 24;
      const y = 0.35 + rand() * 6.2;
      const z = -8.5 + rand() * 16;
      positions[i * 3] = base[i * 3] = x;
      positions[i * 3 + 1] = base[i * 3 + 1] = y;
      positions[i * 3 + 2] = base[i * 3 + 2] = z;
      phase[i] = rand() * Math.PI * 2;
      speed[i] = 0.025 + rand() * 0.055;
    }
    return { positions, base, phase, speed };
  }, []);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.positions.slice(), 3));
    return g;
  }, [data]);
  useEffect(() => () => geo.dispose(), [geo]);

  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: getSoftDotTexture(),
        color: new THREE.Color("#ffd9a6"),
        size: 0.085,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);

  useFrame((state) => {
    const g = ref.current?.geometry;
    if (!g || cheap) return;
    const attr = g.getAttribute("position") as THREE.BufferAttribute;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const ph = data.phase[i];
      attr.setX(i, data.base[i * 3] + Math.sin(t * 0.22 + ph) * 0.55);
      attr.setY(i, 0.3 + ((data.base[i * 3 + 1] - 0.3 + data.speed[i] * t) % 6.3));
      attr.setZ(i, data.base[i * 3 + 2] + Math.cos(t * 0.17 + ph * 1.3) * 0.4);
    }
    attr.needsUpdate = true;
  });

  if (cheap) return null;
  return <points ref={ref} geometry={geo} material={mat} frustumCulled={false} />;
}

/* ---------------- 房间 / 陈设总装 ---------------- */

export default function Room() {
  const cheap = useCheapMaterial();
  const roseRaw = useTexture(asset("tex/rosewood.jpg"));
  const silkRaw = useTexture(asset("tex/silk.jpg"));
  const backdrop = useTexture(asset("art/backdrop.jpg"));

  const tableTex = useMemo(() => tiledTexture(roseRaw, 0.24, 0.2), [roseRaw]);
  const runnerTex = useMemo(() => tiledTexture(silkRaw, 2.4, 3.4), [silkRaw]);
  const mountTex = useMemo(() => tiledTexture(silkRaw, 3.2, 1.8), [silkRaw]);
  const rollerTex = useMemo(() => tiledTexture(roseRaw, 0.4, 0.4), [roseRaw]);

  const mats = useMemo(() => {
    if (cheap) {
      const table = new THREE.MeshLambertMaterial({ map: tableTex, color: new THREE.Color("#c7a28a") });
      const runner = new THREE.MeshLambertMaterial({ map: runnerTex, color: new THREE.Color("#e2c3b8") });
      const trim = new THREE.MeshLambertMaterial({ color: new THREE.Color("#d8ac5c") });
      const wood = new THREE.MeshLambertMaterial({ map: tiledTexture(roseRaw, 0.5, 0.5), color: new THREE.Color("#d9b79c") });
      const brass = new THREE.MeshLambertMaterial({ color: new THREE.Color("#dcae5c") });
      const mount = new THREE.MeshLambertMaterial({ map: mountTex, color: new THREE.Color("#6a251f") });
      const art = new THREE.MeshBasicMaterial({ map: backdrop, color: new THREE.Color("#cfd0d8") });
      const roller = new THREE.MeshLambertMaterial({ map: rollerTex, color: new THREE.Color("#d8b8a0") });
      return { table, runner, trim, wood, brass, mount, art, roller };
    }
    const table = new THREE.MeshPhysicalMaterial({
      map: tableTex,
      color: new THREE.Color("#c7a28a"),
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.5,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.65,
    });
    const runner = new THREE.MeshPhysicalMaterial({
      map: runnerTex,
      color: new THREE.Color("#e2c3b8"),
      roughness: 0.86,
      metalness: 0.0,
      sheen: 0.55,
      sheenColor: new THREE.Color("#ffc27a"),
      sheenRoughness: 0.5,
      envMapIntensity: 0.22,
    });
    const trim = new THREE.MeshStandardMaterial({
      color: new THREE.Color(GOLD),
      metalness: 0.72,
      roughness: 0.42,
      envMapIntensity: 0.9,
    });
    const wood = new THREE.MeshPhysicalMaterial({
      map: tiledTexture(roseRaw, 0.5, 0.5),
      color: new THREE.Color("#d9b79c"),
      roughness: 0.46,
      clearcoat: 0.35,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.6,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#c8994a"),
      metalness: 0.9,
      roughness: 0.32,
      envMapIntensity: 1.2,
    });
    const mount = new THREE.MeshStandardMaterial({
      map: mountTex,
      color: new THREE.Color("#5a1f1a"),
      roughness: 0.82,
      metalness: 0.0,
    });
    const art = new THREE.MeshStandardMaterial({
      map: backdrop,
      color: new THREE.Color("#2a2c36"),
      emissive: new THREE.Color("#ffffff"),
      emissiveMap: backdrop,
      emissiveIntensity: 0.78,
      roughness: 1,
      metalness: 0,
    });
    const roller = new THREE.MeshPhysicalMaterial({
      map: rollerTex,
      color: new THREE.Color("#d8b8a0"),
      roughness: 0.4,
      clearcoat: 0.4,
      clearcoatRoughness: 0.35,
      envMapIntensity: 0.7,
    });
    return { table, runner, trim, wood, brass, mount, art, roller };
  }, [cheap, tableTex, runnerTex, mountTex, rollerTex, roseRaw, backdrop]);

  useEffect(() => {
    if (backdrop.image) {
      backdrop.colorSpace = THREE.SRGBColorSpace;
      backdrop.anisotropy = 8;
      backdrop.needsUpdate = true;
    }
  }, [backdrop]);

  useEffect(() => {
    return () => {
      mats.table.dispose();
      mats.runner.dispose();
      mats.trim.dispose();
      mats.wood.dispose();
      mats.brass.dispose();
      mats.mount.dispose();
      mats.art.dispose();
      mats.roller.dispose();
      tableTex.dispose();
      runnerTex.dispose();
      mountTex.dispose();
      rollerTex.dispose();
    };
  }, [mats, tableTex, runnerTex, mountTex, rollerTex]);

  if (backdrop.image) {
    backdrop.colorSpace = THREE.SRGBColorSpace;
  }

  return (
    <group name="room">
      {/* 紫檀棋案 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0.7]} material={mats.table} receiveShadow>
        <planeGeometry args={[27, 20]} />
      </mesh>
      {/* 朱红织锦桌旗 */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.013, 0.35]} material={mats.runner} receiveShadow>
        <planeGeometry args={[13.0, 18.4]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.trim} position={[s * 6.18, 0.018, 0.35]}>
          <boxGeometry args={[0.075, 0.012, 18.4]} />
        </mesh>
      ))}

      {/* 月夜山水挂轴 */}
      <group position={[0.6, 0, -10.2]}>
        <mesh material={mats.mount} position={[0, 4.85, 0]}>
          <planeGeometry args={[17.9, 10.6]} />
        </mesh>
        <mesh material={mats.art} position={[0, 4.85, 0.03]}>
          <planeGeometry args={[16.2, 9.26]} />
        </mesh>
        {[0.12, 9.58].map((y, i) => (
          <group key={i} position={[0, y, 0.08]}>
            <mesh material={mats.roller} rotation-z={Math.PI / 2} castShadow>
              <cylinderGeometry args={[0.16, 0.16, 18.7, 20]} />
            </mesh>
            {[-1, 1].map((s) => (
              <mesh key={s} material={mats.brass} position={[s * 9.42, 0, 0]} rotation-z={Math.PI / 2}>
                <cylinderGeometry args={[0.185, 0.185, 0.18, 20]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* 纸灯笼：一右后、一左前，围合出棋桌的暖光区 */}
      <PaperLantern position={[8.4, 0, -2.5]} woodMat={mats.wood} brassMat={mats.brass} />
      <PaperLantern position={[-8.15, 0, 0.85]} scale={0.92} woodMat={mats.wood} brassMat={mats.brass} />

      {/* 案头小物 */}
      <IncenseBurner position={[-6.9, 0.012, -5.9]} brassMat={mats.brass} />
      <TeaCup position={[7.15, 0.012, 6.05]} />

      <DustMotes />
    </group>
  );
}
