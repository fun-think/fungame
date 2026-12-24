import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  SphereGeometry,
  Vector3,
} from "three";
import { predictLanding } from "../game/physics";
import type { GameRuntime } from "../game/runtime";
import { telemetry } from "../game/runtime";
import { surfaceNormal, type SampleOut } from "../game/track";
import { useUI } from "../game/store";
import { controls } from "../game/input";
import { clamp } from "../game/util";

const Z = new Vector3(0, 0, 1);

const scratch: SampleOut = {
  p: new Vector3(),
  t: new Vector3(),
  r: new Vector3(),
  u: new Vector3(),
};

const tmpNormal = new Vector3();
const tmpPos = new Vector3();

/** Glowing gate around the entrance of the rack the rider is aiming for. */
export function TargetHalo({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color("#8ff2ff"),
        transparent: true,
        opacity: 0.4,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const soft = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color("#b8f7ff"),
        transparent: true,
        opacity: 0.18,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const beam = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color("#7fe9ff"),
        transparent: true,
        opacity: 0.07,
        blending: AdditiveBlending,
        depthWrite: false,
        side: 2,
        toneMapped: false,
      }),
    [],
  );
  const quat = useMemo(() => new Quaternion(), []);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const ui = useUI.getState();
    const target = runtime.course.racks[runtime.player.rack + 1];
    const visible = !!target && ui.phase !== "dead" && ui.phase !== "finished";
    g.visible = visible;
    if (!target || !visible) return;
    g.position.copy(target.entry).addScaledVector(target.frames[0].u, 3.2);
    quat.setFromUnitVectors(Z, target.entryDir);
    g.quaternion.copy(quat);
    const t = performance.now() * 0.001;
    g.rotateZ(t * 0.25);
    if (inner.current) inner.current.scale.setScalar(1 + Math.sin(t * 2.6) * 0.06);
  });

  return (
    <group ref={group} visible={false}>
      <group ref={inner}>
        <mesh material={material}>
          <torusGeometry args={[6.2, 0.16, 6, 48]} />
        </mesh>
        <mesh material={soft}>
          <torusGeometry args={[7.1, 0.08, 6, 48]} />
        </mesh>
      </group>
      <mesh material={beam} position={[0, 0, 18]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[3.2, 3.2, 36, 16, 1, true]} />
      </mesh>
    </group>
  );
}

/** Where the current flight will touch down. */
export function LandingPreview({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const ring = useRef<Group>(null);
  const hitMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color("#8dffb9"),
        transparent: true,
        opacity: 0.95,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const missMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color("#ff5f74"),
        transparent: true,
        opacity: 0.85,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const quat = useMemo(() => new Quaternion(), []);

  useFrame(() => {
    const g = group.current;
    const r = ring.current;
    if (!g || !r) return;
    const ui = useUI.getState();
    const player = runtime.player;
    if (ui.phase !== "riding" || player.mode !== "air") {
      g.visible = false;
      return;
    }
    const prediction = predictLanding(player, runtime.course.racks, controls.steer, controls.pitch);
    const targetRack = runtime.course.racks[prediction.rack];
    const distance = prediction.point.distanceTo(player.pos);
    if (!targetRack || distance < 14 || player.airTime < 0.25) {
      g.visible = false;
      return;
    }
    g.visible = true;
    tmpPos.copy(prediction.point);
    surfaceNormal(
      targetRack,
      prediction.s,
      clamp(prediction.u / targetRack.halfWidth, -1, 1),
      tmpNormal,
      scratch,
    );
    g.position.copy(tmpPos).addScaledVector(tmpNormal, 0.16);
    quat.setFromUnitVectors(Z, tmpNormal);
    g.quaternion.copy(quat);
    r.scale.setScalar(1 + Math.sin(performance.now() * 0.007) * 0.08);
    const material = prediction.hit ? hitMaterial : missMaterial;
    r.traverse((child) => {
      const mesh = child as import("three").Mesh;
      if (mesh.isMesh && mesh.material !== material) mesh.material = material;
    });
  });

  return (
    <group ref={group} visible={false}>
      <group ref={ring}>
        <mesh>
          <torusGeometry args={[2.6, 0.12, 6, 32]} />
        </mesh>
        <mesh>
          <torusGeometry args={[1.1, 0.07, 6, 24]} />
        </mesh>
        <mesh position={[0, 2.4, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 6.4, 6]} />
        </mesh>
      </group>
    </group>
  );
}

/** Splash ring + droplets when the rider slams into a flume. */
export function LandingBurst({ runtime }: { runtime: GameRuntime }) {
  const group = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const drops = useRef<Array<Mesh | null>>([]);
  const ringMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color("#ffe27a"),
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        side: 2,
        toneMapped: false,
      }),
    [],
  );
  const dropMaterial = useMemo(
    () => new MeshBasicMaterial({ color: new Color("#eafaff"), transparent: true, opacity: 0.9 }),
    [],
  );
  const dropGeometry = useMemo(() => new SphereGeometry(0.09, 6, 4), []);
  const seeds = useMemo(
    () =>
      Array.from({ length: 12 }, () => {
        const angle = Math.random() * Math.PI * 2;
        return {
          x: Math.cos(angle),
          z: Math.sin(angle),
          speed: 2.4 + Math.random() * 3.4,
          lift: 1.8 + Math.random() * 3.4,
        };
      }),
    [],
  );

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const fx = runtime.fx.landing;
    const age = fx.age;
    if (age > 0.85) {
      g.visible = false;
      return;
    }
    g.visible = true;
    g.position.copy(fx.pos);
    g.quaternion.setFromUnitVectors(Z, fx.normal);
    const k = age / 0.85;
    ringMaterial.opacity = (1 - k) * 0.85;
    ringMaterial.color.set(
      fx.quality === "perfect" ? "#ffe27a" : fx.quality === "good" ? "#9dffcb" : "#ff8a9a",
    );
    if (ring.current) ring.current.scale.setScalar(1 + k * 6.5);
    dropMaterial.opacity = 0.9 * (1 - k);
    for (let i = 0; i < seeds.length; i += 1) {
      const mesh = drops.current[i];
      if (!mesh) continue;
      const s = seeds[i];
      const t = age;
      mesh.position.set(
        s.x * s.speed * t,
        s.lift * t - 9.8 * t * t,
        s.z * s.speed * t,
      );
      mesh.visible = age > 0.02;
    }
  });

  return (
    <group ref={group} visible={false}>
      <mesh ref={ring} material={ringMaterial}>
        <ringGeometry args={[0.55, 0.78, 36]} />
      </mesh>
      {seeds.map((_, i) => (
        <mesh
          key={i}
          ref={(node) => {
            drops.current[i] = node;
          }}
          geometry={dropGeometry}
          material={dropMaterial}
        />
      ))}
    </group>
  );
}

/** Speed streaks in camera space; they only appear at speed. */
export function WindStreaks() {
  const camera = useThree((s) => s.camera);
  const group = useRef<Group>(null);
  const count = 90;

  const data = useMemo(() => {
    const positions = new Float32Array(count * 2 * 3);
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2.4 + Math.random() * 13;
      seeds[i * 3] = Math.cos(angle) * radius;
      seeds[i * 3 + 1] = Math.sin(angle) * radius;
      seeds[i * 3 + 2] = -6 - Math.random() * 70;
    }
    return { positions, seeds };
  }, []);

  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    const attr = new BufferAttribute(data.positions, 3);
    attr.setUsage(35048);
    g.setAttribute("position", attr);
    return g;
  }, [data]);

  const material = useMemo(
    () =>
      new MeshBasicMaterial({
        color: new Color("#e8f7ff"),
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    const ui = useUI.getState();
    const visible = ui.phase === "riding" || ui.phase === "dying";
    g.visible = visible;
    if (!visible) return;
    g.position.copy(camera.position);
    g.quaternion.copy(camera.quaternion);
    const speed = telemetry.speed;
    material.opacity = clamp((speed - 12) / 60, 0, 0.5);
    const dt = Math.min(delta, 1 / 30);
    const positions = data.positions;
    const seeds = data.seeds;
    for (let i = 0; i < count; i += 1) {
      seeds[i * 3 + 2] += (12 + speed * 2.4) * dt;
      if (seeds[i * 3 + 2] > -2.5) {
        const angle = Math.random() * Math.PI * 2;
        const radius = 2.4 + Math.random() * 13;
        seeds[i * 3] = Math.cos(angle) * radius;
        seeds[i * 3 + 1] = Math.sin(angle) * radius;
        seeds[i * 3 + 2] = -70 - Math.random() * 20;
      }
      const z = seeds[i * 3 + 2];
      positions[i * 6] = seeds[i * 3];
      positions[i * 6 + 1] = seeds[i * 3 + 1];
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = seeds[i * 3];
      positions[i * 6 + 4] = seeds[i * 3 + 1];
      positions[i * 6 + 5] = z - 3.5 - speed * 0.04;
    }
    (geometry.getAttribute("position") as BufferAttribute).needsUpdate = true;
  });

  return (
    <group ref={group} visible={false}>
      <lineSegments geometry={geometry} material={material} frustumCulled={false} />
    </group>
  );
}
