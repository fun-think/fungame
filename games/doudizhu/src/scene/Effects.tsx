/** 场景氛围与特效：金色浮尘、当前行动方光圈、炸弹 / 王炸冲击波。 */
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { SEATS, type Seat } from "../game/engine.ts";
import { useGame } from "../game/store.ts";
import { HUMAN_Z, OPP_X, OPP_Z } from "./layout.ts";

function makeGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255, 240, 200, 1)");
  g.addColorStop(0.35, "rgba(255, 214, 130, 0.7)");
  g.addColorStop(1, "rgba(255, 180, 80, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function GoldDust() {
  const points = useRef<THREE.Points>(null);
  const sprite = useMemo(() => makeGlowTexture(), []);
  const positions = useMemo(() => {
    const count = 170;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 20;
      arr[i * 3 + 1] = 0.3 + Math.random() * 6.2;
      arr[i * 3 + 2] = -6.5 + Math.random() * 13;
    }
    return arr;
  }, []);

  useFrame((state, rawDt) => {
    const p = points.current;
    if (!p) return;
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    p.rotation.y += dt * 0.012;
    p.position.y = Math.sin(t * 0.35) * 0.12;
    const mat = p.material as THREE.PointsMaterial;
    mat.opacity = 0.5 + Math.sin(t * 0.8) * 0.12;
  });

  return (
    <points ref={points} frustumCulled={false}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        map={sprite}
        size={0.17}
        sizeAttenuation
        transparent
        opacity={0.55}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        color="#ffd58a"
      />
    </points>
  );
}

const AI_SEATS: Seat[] = [1, 2];

export function TurnRing() {
  const round = useGame((s) => s.round);
  const dealing = useGame((s) => s.dealing);
  const revealing = useGame((s) => s.revealing);
  const settling = useGame((s) => s.settling);
  const matRefs = useRef<Record<number, THREE.MeshBasicMaterial | null>>({});

  const activeSeat: Seat | null = useMemo(() => {
    if (dealing || revealing || settling) return null;
    if (round.stage === "bidding") {
      const s = round.bidTurn;
      return s === 1 || s === 2 ? s : null;
    }
    if (round.stage === "playing") {
      const s = round.turn;
      return s === 1 || s === 2 ? s : null;
    }
    return null;
  }, [round, dealing, revealing, settling]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (const seat of AI_SEATS) {
      const mat = matRefs.current[seat];
      if (!mat) continue;
      const on = activeSeat === seat;
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, on ? 0.55 + Math.sin(t * 3.4) * 0.25 : 0, 0.12);
      mat.visible = mat.opacity > 0.01;
    }
  });

  return (
    <group>
      {SEATS.filter((s): s is 1 | 2 => s === 1 || s === 2).map((seat) => (
        <mesh
          key={seat}
          position={[seat === 1 ? OPP_X : -OPP_X, 0.0795, OPP_Z]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
        >
          <ringGeometry args={[1.0, 1.16, 64]} />
          <meshBasicMaterial
            ref={(m) => {
              matRefs.current[seat] = m;
            }}
            color="#ffd36b"
            transparent
            opacity={0}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

function Burst({ rocket, seedId }: { rocket: boolean; seedId: number }) {
  const ring = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const age = useRef(0);
  const ringMat = useRef<THREE.MeshBasicMaterial>(null);
  const ringMat2 = useRef<THREE.MeshBasicMaterial>(null);
  const done = useRef(false);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    age.current += dt;
    const t = Math.min(1, age.current / (rocket ? 0.95 : 0.75));
    const eased = 1 - Math.pow(1 - t, 3);
    if (ring.current) {
      const s = 0.4 + eased * (rocket ? 7.2 : 5.6);
      ring.current.scale.setScalar(s);
      ring.current.visible = t < 1;
    }
    if (ring2.current) {
      const s = 0.2 + eased * (rocket ? 4.8 : 3.8);
      ring2.current.scale.setScalar(s);
      ring2.current.visible = t < 0.85;
    }
    if (ringMat.current) ringMat.current.opacity = (1 - t) * 0.9;
    if (ringMat2.current) ringMat2.current.opacity = Math.max(0, 1 - t * 1.4) * 0.8;
    if (light.current) light.current.intensity = (1 - t) * (rocket ? 160 : 120);
    if (t >= 1 && !done.current) done.current = true;
  });

  const cx = 0;
  const cz = 0.25;
  return (
    <group>
      <mesh ref={ring} position={[cx, 0.12, cz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <ringGeometry args={[0.86, 1.0, 72]} />
        <meshBasicMaterial
          ref={ringMat}
          color={rocket ? "#ffd36b" : "#ff9a3c"}
          transparent
          opacity={0.9}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh ref={ring2} position={[cx, 0.13, cz]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <ringGeometry args={[0.72, 1.0, 48]} />
        <meshBasicMaterial
          ref={ringMat2}
          color="#fff2cc"
          transparent
          opacity={0.8}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <pointLight ref={light} position={[cx, 1.6, cz]} color={rocket ? "#ffcf6a" : "#ff8a3a"} intensity={0} distance={18} decay={2} />
      <group key={seedId} />
    </group>
  );
}

export function BombBurst() {
  const fx = useGame((s) => s.fx);
  const [burst, setBurst] = useState<{ id: number; rocket: boolean } | null>(null);

  useEffect(() => {
    if (fx.kind === "bomb" || fx.kind === "rocket") {
      setBurst({ id: fx.id, rocket: fx.kind === "rocket" });
    }
  }, [fx]);

  if (!burst) return null;
  return <Burst key={burst.id} rocket={burst.rocket} seedId={burst.id} />;
}

/** 玩家回合的桌沿暖光提示（幕布式顶部小灯） */
export function HumanGlow() {
  const round = useGame((s) => s.round);
  const dealing = useGame((s) => s.dealing);
  const revealing = useGame((s) => s.revealing);
  const settling = useGame((s) => s.settling);
  const auto = useGame((s) => s.auto);
  const matRef = useRef<THREE.MeshBasicMaterial>(null);
  const on =
    !dealing &&
    !revealing &&
    !settling &&
    !auto &&
    ((round.stage === "bidding" && round.bidTurn === 0) ||
      (round.stage === "playing" && round.turn === 0));

  useFrame((state) => {
    const m = matRef.current;
    if (!m) return;
    const t = state.clock.elapsedTime;
    m.opacity = THREE.MathUtils.lerp(m.opacity, on ? 0.34 + Math.sin(t * 3.2) * 0.12 : 0, 0.1);
  });

  return (
    <mesh position={[0, 0.0795, HUMAN_Z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <ringGeometry args={[1.0, 1.08, 96]} />
      <meshBasicMaterial
        ref={matRef}
        color="#ffd36b"
        transparent
        opacity={0}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}
