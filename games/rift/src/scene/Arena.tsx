/** Sector 1 回廊房间：地板 / 墙面 / 霓虹灯带 / 立柱 / 货箱 / 反应堆，以及由引擎状态驱动的传送门与武器台。 */
import { Html, useGLTF, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { ARENA, CRATES, PILLARS, REACTOR } from "../game/arena";
import { AFFIXES, CHIPS, FLOORS, RARITY_META, ROOM_META, RULES, WEAPONS } from "../game/config";
import { useGameStore } from "../game/store";
import { engine } from "../game/engine";
import type { DoorState, PedestalState, WeaponId } from "../game/types";
import { cloneModel, MODELS, TEX, useModel, type ModelName } from "./assets";

function Model({ name, position = [0, 0, 0], rotationY = 0, scale = 1 }: { name: ModelName; position?: [number, number, number]; rotationY?: number; scale?: number }) {
  const model = useModel(name);
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      <primitive object={model} />
    </group>
  );
}

function NeonStrip({ position, size, color = "#5ee7ff", intensity = 2.6 }: { position: [number, number, number]; size: [number, number, number]; color?: string; intensity?: number }) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial color="#04101a" emissive={color} emissiveIntensity={intensity} roughness={0.4} metalness={0.2} />
    </mesh>
  );
}

function makeTiled(source: THREE.Texture, rx: number, ry: number): THREE.Texture {
  const t = source.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

const TONE_COLOR: Record<string, string> = {
  cyan: "#5ee7ff",
  amber: "#ffb454",
  violet: "#b78bff",
  green: "#63f5b0",
  red: "#ff5f6d",
};

function DoorModel({ scene }: { scene: THREE.Object3D }) {
  const model = useMemo(() => cloneModel("portal", scene), [scene]);
  return <primitive object={model} />;
}

function Door({ door, portalScene }: { door: DoorState; portalScene: THREE.Object3D }) {
  const meta = ROOM_META[door.type];
  const mx = door.x + (door.x !== 0 ? Math.sign(door.x) * 0.75 : 0);
  const mz = door.z + (door.z !== 0 ? Math.sign(door.z) * 0.75 : 0);
  return (
    <group>
      <group position={[mx, 0, mz]} rotation={[0, door.rotY, 0]}>
        <DoorModel scene={portalScene} />
      </group>
      <pointLight position={[door.x, 1.9, door.z]} color={TONE_COLOR[meta.tone]} intensity={9} distance={9} decay={2} />
      <Html position={[door.x, 3.3, door.z]} center distanceFactor={7.5} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
        <div className={`door-tag door-tag--${meta.tone}`}>
          <i>{meta.glyph}</i>
          <div>
            <b>{meta.name}</b>
            <small>{meta.desc}</small>
          </div>
        </div>
      </Html>
    </group>
  );
}

function Pedestal({ ped, scene }: { ped: PedestalState; scene: THREE.Object3D }) {
  const floatRef = useRef<THREE.Group>(null);
  const def = WEAPONS[ped.weapon];
  const chipDef = ped.chip ? CHIPS[ped.chip] : null;
  const rm = RARITY_META[ped.rarity];
  const ringColor = ped.kind === "chip" ? "#b78bff" : ped.kind === "heal" ? "#63f5b0" : rm.color;
  const modelName: ModelName = ped.kind === "weapon" ? ped.weapon : ped.kind === "chip" ? "data_chip" : "med_canister";
  const modelScale = ped.kind === "weapon" ? 1.15 : 1.45;
  const model = useMemo(() => {
    const g = cloneModel(modelName, scene);
    g.scale.setScalar(modelScale);
    return g;
  }, [modelName, scene, modelScale]);

  useFrame((state) => {
    const g = floatRef.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    g.position.y = 1.12 + Math.sin(t * 2 + ped.id) * 0.07;
    g.rotation.y = t * 0.7 + ped.id;
  });

  const glyph = ped.kind === "chip" && chipDef ? chipDef.glyph : ped.kind === "heal" ? "✚" : def.glyph;
  const title = ped.kind === "chip" && chipDef ? `芯片 · ${chipDef.name}` : ped.kind === "heal" ? "纳米修复" : def.name;
  const subtitle =
    ped.kind === "chip" && chipDef
      ? chipDef.desc
      : ped.kind === "heal"
        ? `回复 ${RULES.shopHealAmount} 生命`
        : ped.affixes.length > 0
          ? ped.affixes.map((a) => `${AFFIXES[a].glyph} ${AFFIXES[a].name}：${AFFIXES[a].desc}`).join(" · ")
          : def.blurb;
  const rarityLabel = ped.kind === "weapon" ? rm.name : "";
  return (
    <group position={[ped.x, 0, ped.z]}>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.62, 0.44, 24]} />
        <meshStandardMaterial color="#101a28" roughness={0.45} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.45, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.44, 0.022, 10, 40]} />
        <meshStandardMaterial color="#0a1220" emissive={ringColor} emissiveIntensity={2.1} roughness={0.4} metalness={0.2} />
      </mesh>
      {!ped.taken ? (
        <>
          <group ref={floatRef} position={[0, 1.12, 0]}>
            <primitive object={model} />
          </group>
          <pointLight position={[0, 1.4, 0]} color={ringColor} intensity={6} distance={6} decay={2} />
          <Html position={[0, 2.3, 0]} center distanceFactor={7.5} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
            <div className="door-tag door-tag--violet" style={{ borderColor: `${ringColor}99` }}>
              <i style={{ color: ringColor }}>{glyph}</i>
              <div>
                <b>
                  {title}
                  {rarityLabel ? (
                    <span className="ped-rarity" style={{ color: rm.color }}>
                      {" "}
                      · {rarityLabel}
                    </span>
                  ) : null}
                </b>
                <small>{subtitle}</small>
                {ped.price > 0 ? <span className="ped-price">◈ {ped.price} 合金</span> : null}
              </div>
            </div>
          </Html>
        </>
      ) : (
        <Html position={[0, 1.2, 0]} center distanceFactor={7.5} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <div className="door-tag door-tag--dim">
            <div>
              <small>{ped.price > 0 ? "已售出" : "已拾取"}</small>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

/** 传送门与武器台：每帧对比引擎状态签名，有变化才触发 React 重渲染。 */
function DynamicProps() {
  const [doors, setDoors] = useState<DoorState[]>([]);
  const [peds, setPeds] = useState<PedestalState[]>([]);
  const sig = useRef("");
  const portalScene = useGLTF(MODELS.portal).scene;
  const weaponScenes = {
    pulse_rifle: useGLTF(MODELS.pulse_rifle).scene,
    scatter_shotgun: useGLTF(MODELS.scatter_shotgun).scene,
    rail_sniper: useGLTF(MODELS.rail_sniper).scene,
  } as Record<WeaponId, THREE.Object3D>;
  const chipScene = useGLTF(MODELS.data_chip).scene;
  const healScene = useGLTF(MODELS.med_canister).scene;

  useFrame(() => {
    const s = JSON.stringify([engine.doors.map((d) => [d.id, d.type]), engine.pedestals.map((p) => [p.id, p.kind, p.weapon, p.taken])]);
    if (s === sig.current) return;
    sig.current = s;
    setDoors(engine.doors.map((d) => ({ ...d })));
    setPeds(engine.pedestals.map((p) => ({ ...p })));
  });

  return (
    <group>
      {doors.map((d) => (
        <Door key={`door-${d.id}`} door={d} portalScene={portalScene} />
      ))}
      {peds.map((p) => (
        <Pedestal
          key={`ped-${p.id}`}
          ped={p}
          scene={p.kind === "weapon" ? weaponScenes[p.weapon] : p.kind === "chip" ? chipScene : healScene}
        />
      ))}
    </group>
  );
}

/** 事件房间的未知终端：屏幕发出紫色脉冲光，与事件弹窗呼应。 */
function EventTerminal({ scene }: { scene: THREE.Object3D }) {
  const model = useMemo(() => cloneModel("terminal", scene), [scene]);
  const glow = useRef<THREE.PointLight>(null);
  useFrame((state) => {
    if (glow.current) glow.current.intensity = 7 + Math.sin(state.clock.elapsedTime * 3.4) * 2.2;
  });
  return (
    <group position={[-3.8, 0, -8.6]} rotation={[0, 0.22, 0]}>
      <primitive object={model} />
      <pointLight ref={glow} position={[0, 1.55, 0.7]} color="#b78bff" intensity={7} distance={8} decay={2} />
      <Html position={[0, 2.3, 0]} center distanceFactor={7.5} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
        <div className="door-tag door-tag--violet">
          <i>?</i>
          <div>
            <b>未知终端</b>
            <small>{ROOM_META.event.desc}</small>
          </div>
        </div>
      </Html>
    </group>
  );
}

export function Arena() {
  const floorLevel = useGameStore((s) => s.floor);
  const roomType = useGameStore((s) => s.roomType);
  const terminalScene = useGLTF(MODELS.terminal).scene;
  const theme = FLOORS[Math.min(FLOORS.length, Math.max(1, floorLevel)) - 1] ?? FLOORS[0];
  const sources = useTexture([TEX.floor, TEX.wall, TEX.floor2, TEX.wall2, TEX.floor3, TEX.wall3]);
  const idx = Math.min(FLOORS.length, Math.max(1, floorLevel)) - 1;
  const floorSrc = sources[idx * 2];
  const wallSrc = sources[idx * 2 + 1];
  const floorTex = useMemo(() => makeTiled(floorSrc, 4, 4), [floorSrc]);
  const wallTex = useMemo(() => makeTiled(wallSrc, 4, 1), [wallSrc]);

  const reactorLight = useRef<THREE.PointLight>(null);
  const H = ARENA.half;
  const WH = ARENA.wallHeight;

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (reactorLight.current) reactorLight.current.intensity = 14 + Math.sin(t * 3.1) * 4 + Math.sin(t * 11.3) * 1.2;
  });

  return (
    <group>
      {/* 地面 */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[H * 2, H * 2]} />
        <meshStandardMaterial map={floorTex} roughness={0.62} metalness={0.35} />
      </mesh>

      {/* 四面墙（朝内） */}
      <mesh position={[0, WH / 2, -H]} receiveShadow>
        <planeGeometry args={[H * 2, WH]} />
        <meshStandardMaterial map={wallTex} roughness={0.58} metalness={0.42} />
      </mesh>
      <mesh position={[0, WH / 2, H]} rotation-y={Math.PI} receiveShadow>
        <planeGeometry args={[H * 2, WH]} />
        <meshStandardMaterial map={wallTex} roughness={0.58} metalness={0.42} />
      </mesh>
      <mesh position={[-H, WH / 2, 0]} rotation-y={Math.PI / 2} receiveShadow>
        <planeGeometry args={[H * 2, WH]} />
        <meshStandardMaterial map={wallTex} roughness={0.58} metalness={0.42} />
      </mesh>
      <mesh position={[H, WH / 2, 0]} rotation-y={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[H * 2, WH]} />
        <meshStandardMaterial map={wallTex} roughness={0.58} metalness={0.42} />
      </mesh>

      {/* 墙顶 / 墙脚霓虹灯带 */}
      <NeonStrip position={[0, WH - 0.35, -H + 0.06]} size={[H * 2 - 0.6, 0.07, 0.05]} color={theme.accent} />
      <NeonStrip position={[0, WH - 0.35, H - 0.06]} size={[H * 2 - 0.6, 0.07, 0.05]} color={theme.accent} />
      <NeonStrip position={[-H + 0.06, WH - 0.35, 0]} size={[0.05, 0.07, H * 2 - 0.6]} color={theme.accent} />
      <NeonStrip position={[H - 0.06, WH - 0.35, 0]} size={[0.05, 0.07, H * 2 - 0.6]} color={theme.accent} />
      <NeonStrip position={[0, 0.035, -H + 0.2]} size={[H * 2 - 1.2, 0.03, 0.07]} color={theme.accent2} intensity={1.8} />
      <NeonStrip position={[0, 0.035, H - 0.2]} size={[H * 2 - 1.2, 0.03, 0.07]} color={theme.accent2} intensity={1.8} />
      <NeonStrip position={[-H + 0.2, 0.035, 0]} size={[0.07, 0.03, H * 2 - 1.2]} color={theme.accent2} intensity={1.8} />
      <NeonStrip position={[H - 0.2, 0.035, 0]} size={[0.07, 0.03, H * 2 - 1.2]} color={theme.accent2} intensity={1.8} />

      {/* 顶部横梁 + 灯条 */}
      {[-6, 0, 6].map((z) => (
        <group key={z}>
          <mesh position={[0, WH - 0.12, z]}>
            <boxGeometry args={[H * 2, 0.24, 0.3]} />
            <meshStandardMaterial color="#0b1420" roughness={0.5} metalness={0.65} />
          </mesh>
          <NeonStrip position={[0, WH - 0.28, z]} size={[H * 2 - 2, 0.035, 0.08]} color={theme.accent} intensity={2.2} />
        </group>
      ))}

      {/* 立柱 */}
      {PILLARS.map((p, i) => (
        <group key={i} position={[p.x, 0, p.z]}>
          <mesh position={[0, WH / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.4, WH, 1.4]} />
            <meshStandardMaterial map={wallTex} roughness={0.55} metalness={0.45} color="#9fb4cc" />
          </mesh>
          <NeonStrip position={[0, 0.05, 0]} size={[1.46, 0.06, 1.46]} color={theme.accent} intensity={2.4} />
          <NeonStrip position={[0, WH - 0.06, 0]} size={[1.46, 0.06, 1.46]} color={theme.accent} intensity={2.4} />
        </group>
      ))}

      {/* 货箱掩体 */}
      {CRATES.map((c, i) => (
        <Model key={i} name="crate" position={[c.x, 0, c.z]} rotationY={c.rot} />
      ))}

      {/* 反应堆（发光 + 点光源） */}
      <Model name="reactor" position={[REACTOR.x, 0, REACTOR.z]} rotationY={-0.6} />
      <pointLight ref={reactorLight} position={[REACTOR.x, 1.7, REACTOR.z]} color={theme.accent} intensity={14} distance={14} decay={2} />

      {/* 事件终端（仅事件房间） */}
      {roomType === "event" ? <EventTerminal scene={terminalScene} /> : null}

      {/* 动态传送门 / 武器台 */}
      <DynamicProps />
    </group>
  );
}

