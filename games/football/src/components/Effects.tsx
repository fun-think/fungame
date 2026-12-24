import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TEAMS } from "../game/config";
import { useGame } from "../game/GameContext";
import type { FxEvent, TeamId } from "../game/types";

const MAX = 420;

interface Particle {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  r: number;
  g: number;
  b: number;
  size: number;
}

const vertexShader = /* glsl */ `
  attribute float size;
  attribute vec3 aColor;
  varying vec3 vColor;
  void main() {
    vColor = aColor;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (820.0 / max(0.5, -mvPosition.z));
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float d = length(c);
    if (d > 0.5) discard;
    float alpha = smoothstep(0.5, 0.06, d);
    gl_FragColor = vec4(vColor, alpha);
  }
`;

export function Effects() {
  const { world } = useGame();
  const points = useRef<THREE.Points>(null);
  const ring = useRef<THREE.Mesh>(null);
  const flash = useRef<THREE.PointLight>(null);
  const ringState = useRef({ life: 0, team: "home" as TeamId });
  const dustTimer = useRef(0);

  const pool = useMemo<Particle[]>(
    () =>
      Array.from({ length: MAX }, () => ({
        active: false,
        life: 0,
        maxLife: 1,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        r: 0,
        g: 0,
        b: 0,
        size: 0,
      })),
    [],
  );
  const cursor = useRef(0);

  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setAttribute("size", new THREE.BufferAttribute(new Float32Array(MAX), 1));
    return g;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  const spawn = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    color: THREE.Color,
    size: number,
    gravity = 4,
  ) => {
    const p = pool[cursor.current];
    cursor.current = (cursor.current + 1) % MAX;
    p.active = true;
    p.life = life;
    p.maxLife = life;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.gravity = gravity;
    p.r = color.r;
    p.g = color.g;
    p.b = color.b;
    p.size = size;
  };

  const burst = (fx: FxEvent) => {
    const team: TeamId = fx.team ?? (fx.pos.x > 0 ? "home" : "away");
    const style = TEAMS[team];
    const base = new THREE.Color();
    const ballY = fx.height ?? 0.2;

    switch (fx.kind) {
      case "kick": {
        const n = 6 + Math.round((fx.power ?? 0.5) * 9);
        for (let i = 0; i < n; i++) {
          base.set(i % 3 === 0 ? "#d9fff2" : "#6ff7ff");
          spawn(
            fx.pos.x,
            ballY + 0.02,
            fx.pos.z,
            (Math.random() - 0.5) * 4,
            1.5 + Math.random() * 3,
            (Math.random() - 0.5) * 4,
            0.3 + Math.random() * 0.25,
            base,
            0.06 + Math.random() * 0.07,
            6,
          );
        }
        break;
      }
      case "tackle": {
        for (let i = 0; i < 10; i++) {
          base.set(i % 4 === 0 ? style.primary : "#8fa6b5");
          base.multiplyScalar(0.5);
          spawn(
            fx.pos.x,
            0.06 + Math.random() * 0.15,
            fx.pos.z,
            (Math.random() - 0.5) * 3,
            0.6 + Math.random() * 1.6,
            (Math.random() - 0.5) * 3,
            0.35 + Math.random() * 0.3,
            base,
            0.1 + Math.random() * 0.12,
            2.5,
          );
        }
        break;
      }
      case "wall": {
        for (let i = 0; i < 9; i++) {
          base.set(i % 2 ? "#d9fff2" : "#ffd166");
          spawn(
            fx.pos.x,
            ballY + Math.random() * 0.2,
            fx.pos.z,
            (Math.random() - 0.5) * 5,
            Math.random() * 2.4,
            (Math.random() - 0.5) * 5,
            0.25 + Math.random() * 0.2,
            base,
            0.05 + Math.random() * 0.06,
            5,
          );
        }
        break;
      }
      case "post":
      case "save": {
        for (let i = 0; i < 16; i++) {
          base.set(i % 2 ? "#ffd166" : "#d9fff2");
          spawn(
            fx.pos.x,
            ballY + Math.random() * 0.4,
            fx.pos.z,
            (Math.random() - 0.5) * 6,
            Math.random() * 3,
            (Math.random() - 0.5) * 6,
            0.3 + Math.random() * 0.35,
            base,
            0.05 + Math.random() * 0.07,
            6,
          );
        }
        break;
      }
      case "goal": {
        const side = team === "home" ? 1 : -1;
        for (let i = 0; i < 170; i++) {
          const tone = Math.random();
          base.set(tone < 0.34 ? style.primary : tone < 0.66 ? style.accent : tone < 0.85 ? "#ffd166" : "#ffffff");
          const z = (Math.random() - 0.5) * 5.5;
          spawn(
            side * (15.1 + Math.random() * 1.8),
            0.4 + Math.random() * 2.6,
            z,
            (Math.random() - 0.5) * 5,
            3.5 + Math.random() * 6,
            (Math.random() - 0.5) * 5,
            1.8 + Math.random() * 1.3,
            base,
            0.08 + Math.random() * 0.16,
            5.5,
          );
        }
        for (let i = 0; i < 40; i++) {
          base.set(i % 2 ? style.primary : "#ffffff");
          spawn(
            (Math.random() - 0.5) * 8,
            0.1,
            (Math.random() - 0.5) * 6,
            (Math.random() - 0.5) * 3,
            5 + Math.random() * 4,
            (Math.random() - 0.5) * 3,
            1.4 + Math.random(),
            base,
            0.07 + Math.random() * 0.08,
            4,
          );
        }
        ringState.current.life = 1;
        ringState.current.team = team;
        break;
      }
      case "confetti": {
        for (let i = 0; i < 70; i++) {
          base.set(i % 3 === 0 ? style.primary : i % 3 === 1 ? "#ffd166" : "#ffffff");
          spawn(
            (Math.random() - 0.5) * 16,
            3 + Math.random() * 5,
            (Math.random() - 0.5) * 8,
            (Math.random() - 0.5) * 4,
            1 + Math.random() * 2,
            (Math.random() - 0.5) * 4,
            2.2 + Math.random() * 1.4,
            base,
            0.08 + Math.random() * 0.12,
            2.6,
          );
        }
        break;
      }
    }
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    for (const fx of world.drainFx()) burst(fx);

    // running dust
    dustTimer.current += dt;
    if (dustTimer.current > 0.07) {
      dustTimer.current = 0;
      for (const p of world.players) {
        if (p.speed > 6.1 && Math.random() < 0.4) {
          const base = new THREE.Color(p.team === "home" ? "#22d3ee" : "#fb3b64");
          base.multiplyScalar(0.18);
          spawn(
            p.pos.x,
            0.03,
            p.pos.z,
            (Math.random() - 0.5) * 0.8,
            0.2 + Math.random() * 0.4,
            (Math.random() - 0.5) * 0.8,
            0.4,
            base,
            0.09,
            1,
          );
        }
      }
    }

    const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
    const colors = geometry.getAttribute("aColor") as THREE.BufferAttribute;
    const sizes = geometry.getAttribute("size") as THREE.BufferAttribute;
    for (let i = 0; i < MAX; i++) {
      const p = pool[i];
      if (!p.active) {
        sizes.setX(i, 0);
        continue;
      }
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        sizes.setX(i, 0);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.02) {
        p.y = 0.02;
        p.vy = Math.abs(p.vy) * 0.2;
        p.vx *= 0.8;
        p.vz *= 0.8;
      }
      const fade = Math.pow(p.life / p.maxLife, 0.7);
      positions.setXYZ(i, p.x, p.y, p.z);
      colors.setXYZ(i, p.r * fade, p.g * fade, p.b * fade);
      sizes.setX(i, p.size);
    }
    positions.needsUpdate = true;
    colors.needsUpdate = true;
    sizes.needsUpdate = true;

    if (ring.current) {
      ringState.current.life = Math.max(0, ringState.current.life - dt);
      const t = 1 - ringState.current.life;
      const mat = ring.current.material as THREE.MeshBasicMaterial;
      ring.current.visible = ringState.current.life > 0;
      ring.current.scale.setScalar(1 + t * 11);
      mat.opacity = ringState.current.life * 0.55;
      ring.current.position.x = ringState.current.team === "home" ? 15.2 : -15.2;
    }
    if (flash.current) {
      flash.current.intensity = ringState.current.life * 80;
    }
    void state;
  });

  return (
    <group>
      <points ref={points} geometry={geometry} material={material} frustumCulled={false} />
      <mesh
        ref={ring}
        rotation-x={-Math.PI / 2}
        position={[15.2, 0.03, 0]}
        visible={false}
      >
        <ringGeometry args={[0.7, 0.82, 64]} />
        <meshBasicMaterial
          color="#d9fff2"
          transparent
          opacity={0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <pointLight
        ref={flash}
        position={[0, 3, 0]}
        color="#bffcff"
        intensity={0}
        distance={30}
        decay={2}
      />
    </group>
  );
}
