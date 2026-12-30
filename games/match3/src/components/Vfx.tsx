import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { subscribeVfx } from "../game/vfxBus";

const MAX_SPARKS = 180;

interface Spark {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  drag: number;
  spin: number;
  phase: number;
}

const WHITE = new THREE.Color("#fff6d8");
const GOLD = new THREE.Color("#ffd166");
const CONFETTI = ["#f29ca3", "#e7b24c", "#3f8f8a", "#4f73dd", "#4f9d5d", "#e05252", "#fff1e0"].map(
  (c) => new THREE.Color(c),
);

/** 消除 / 通关的粒子特效：实例化的小星屑 */
export function Vfx() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dirtyRef = useRef(true);
  const cursorRef = useRef(0);
  const scratchColor = useMemo(() => new THREE.Color(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const sparks = useMemo<Spark[]>(
    () =>
      Array.from({ length: MAX_SPARKS }, () => ({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        size: 0.08,
        gravity: 9,
        drag: 0.6,
        spin: 0,
        phase: 0,
      })),
    [],
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < MAX_SPARKS; i++) {
      mesh.setMatrixAt(i, zero);
      mesh.setColorAt(i, WHITE);
    }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, []);

  useEffect(() => {
    const nextSlot = (): number => {
      for (let k = 0; k < MAX_SPARKS; k++) {
        const index = (cursorRef.current + k) % MAX_SPARKS;
        if (!sparks[index].active) {
          cursorRef.current = (index + 1) % MAX_SPARKS;
          return index;
        }
      }
      const index = cursorRef.current;
      cursorRef.current = (cursorRef.current + 1) % MAX_SPARKS;
      return index;
    };

    const spawn = (
      x: number,
      y: number,
      z: number,
      vx: number,
      vy: number,
      vz: number,
      color: THREE.Color,
      size: number,
      life: number,
      gravity: number,
      drag: number,
    ) => {
      const mesh = meshRef.current;
      if (!mesh) return;
      const index = nextSlot();
      const s = sparks[index];
      s.active = true;
      s.pos.set(x, y, z);
      s.vel.set(vx, vy, vz);
      s.life = life;
      s.maxLife = life;
      s.size = size;
      s.gravity = gravity;
      s.drag = drag;
      s.spin = 2 + Math.random() * 5;
      s.phase = Math.random() * Math.PI * 2;
      mesh.setColorAt(index, color);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      dirtyRef.current = true;
    };

    const unsubscribe = subscribeVfx((event) => {
      if (event.type === "match") {
        const base = scratchColor.set(event.color);
        const count = event.combo > 1 ? 14 : 10;
        for (const [x, y, z] of event.positions) {
          for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const up = 1.4 + Math.random() * 2.2;
            const radial = 0.5 + Math.random() * 1.6;
            const tintPick = Math.random();
            const color = new THREE.Color();
            if (tintPick < 0.55) color.copy(base);
            else if (tintPick < 0.8) color.copy(GOLD);
            else color.copy(WHITE);
            spawn(
              x + (Math.random() - 0.5) * 0.3,
              y + (Math.random() - 0.5) * 0.12,
              z + (Math.random() - 0.5) * 0.2,
              Math.cos(angle) * radial,
              up,
              Math.sin(angle) * radial * 0.6,
              color,
              0.045 + Math.random() * 0.06,
              0.45 + Math.random() * 0.4,
              8.5,
              0.8,
            );
          }
        }
        return;
      }

      if (event.type === "roomClear" || event.type === "win") {
        const isWin = event.type === "win";
        const total = isWin ? 150 : 70;
        for (let i = 0; i < total; i++) {
          const color = CONFETTI[Math.floor(Math.random() * CONFETTI.length)];
          if (isWin) {
            const x = (Math.random() - 0.5) * 8.4;
            const y = 2.4 + Math.random() * 2.4;
            const z = -2.6 + Math.random() * 6.4;
            spawn(
              x,
              y,
              z,
              (Math.random() - 0.5) * 1.4,
              -0.4 - Math.random() * 1.0,
              (Math.random() - 0.5) * 0.8,
              color,
              0.06 + Math.random() * 0.07,
              1.1 + Math.random() * 0.7,
              2.6,
              0.5,
            );
          } else {
            const [ox, oy, oz] = event.origin;
            const angle = Math.random() * Math.PI * 2;
            const speed = 1.2 + Math.random() * 2.4;
            spawn(
              ox + (Math.random() - 0.5) * 1.8,
              oy + 0.6 + Math.random() * 0.8,
              oz + (Math.random() - 0.5) * 1.2,
              Math.cos(angle) * speed,
              1.8 + Math.random() * 2.4,
              Math.sin(angle) * speed * 0.6,
              color,
              0.055 + Math.random() * 0.06,
              0.7 + Math.random() * 0.5,
              6,
              0.6,
            );
          }
        }
      }
    });
    return unsubscribe;
  }, [sparks, scratchColor]);

  useFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dt = Math.min(delta, 0.05);
    let changed = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      const s = sparks[i];
      if (!s.active) continue;
      changed = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        dummy.position.set(0, 0, 0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      s.vel.y -= s.gravity * dt;
      s.vel.multiplyScalar(1 - Math.min(0.9, s.drag * dt));
      s.pos.addScaledVector(s.vel, dt);
      const k = s.life / s.maxLife;
      const alive = s.maxLife - s.life;
      dummy.position.copy(s.pos);
      dummy.rotation.set(s.phase + alive * s.spin, s.phase * 0.7 + alive * s.spin * 0.6, 0);
      dummy.scale.setScalar(s.size * (0.35 + 0.65 * k) * Math.min(1, k * 5));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    if (changed || dirtyRef.current) {
      mesh.instanceMatrix.needsUpdate = true;
      dirtyRef.current = changed;
    }
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, MAX_SPARKS]} frustumCulled={false}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
