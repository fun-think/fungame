import { asset } from "../asset";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BALL } from "../game/config";
import { useGame } from "../game/GameContext";
import { createGlowTexture, createShadowTexture } from "../game/textures";

const TRAIL_POINTS = 16;

export function Ball() {
  const { world } = useGame();
  const group = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const marker = useRef<THREE.Mesh>(null);
  const glow = useRef<THREE.Sprite>(null);
  const { scene } = useGLTF(asset("/models/ball.glb"));
  const model = useMemo(() => scene.clone(true), [scene]);
  const glowTexture = useMemo(() => createGlowTexture(), []);
  const shadowTexture = useMemo(() => createShadowTexture(), []);
  const trail = useRef<{
    positions: Float32Array;
    colors: Float32Array;
    filled: number;
    initialized: boolean;
  }>({
    positions: new Float32Array(TRAIL_POINTS * 3),
    colors: new Float32Array(TRAIL_POINTS * 3),
    filled: 0,
    initialized: false,
  });

  useEffect(() => {
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const mat = obj.material as THREE.MeshStandardMaterial;
        if (mat) {
          mat.roughness = Math.max(mat.roughness ?? 0.4, 0.32);
          mat.metalness = 0.05;
        }
      }
    });
  }, [model]);

  useEffect(
    () => () => {
      glowTexture.dispose();
      shadowTexture.dispose();
    },
    [glowTexture, shadowTexture],
  );

  const trailGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(trail.current.positions, 3),
    );
    geometry.setAttribute("color", new THREE.BufferAttribute(trail.current.colors, 3));
    geometry.setDrawRange(0, 0);
    const color = new THREE.Color("#4bf3ff");
    for (let i = 0; i < TRAIL_POINTS; i++) {
      const t = i / (TRAIL_POINTS - 1);
      trail.current.colors[i * 3] = color.r * t;
      trail.current.colors[i * 3 + 1] = color.g * t;
      trail.current.colors[i * 3 + 2] = color.b * t;
    }
    return geometry;
  }, []);

  const trailMaterial = useMemo(
    () =>
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  const trailLine = useMemo(
    () => new THREE.Line(trailGeometry, trailMaterial),
    [trailGeometry, trailMaterial],
  );
  useEffect(
    () => () => {
      trailGeometry.dispose();
      trailMaterial.dispose();
    },
    [trailGeometry, trailMaterial],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const b = world.ball;
    if (group.current) group.current.position.set(b.pos.x, b.height + 0.018, b.pos.z);
    if (spin.current) {
      const speed = Math.hypot(b.vel.x, b.vel.z);
      if (speed > 0.02) {
        const axis = new THREE.Vector3(b.vel.z, 0, -b.vel.x).normalize();
        const q = new THREE.Quaternion().setFromAxisAngle(axis, (speed * dt) / BALL.radius);
        spin.current.quaternion.premultiply(q);
      }
    }
    if (shadow.current) {
      shadow.current.position.set(b.pos.x, 0.014, b.pos.z);
      const fade = THREE.MathUtils.clamp(1 - b.height / 3, 0.2, 1);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * fade;
      const scale = 0.75 + b.height * 0.16;
      shadow.current.scale.setScalar(scale);
    }
    if (marker.current) {
      marker.current.position.set(b.pos.x, 0.026, b.pos.z);
      const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.08;
      marker.current.scale.setScalar(pulse);
      (marker.current.material as THREE.MeshBasicMaterial).opacity = 0.32;
    }
    const speed = Math.hypot(b.vel.x, b.vel.z);
    if (glow.current) {
      const strength = THREE.MathUtils.clamp((speed - 9) / 18, 0, 1);
      (glow.current.material as THREE.SpriteMaterial).opacity = 0.12 + strength * 0.55;
      glow.current.scale.setScalar(0.42 + strength * 0.9);
    }

    // trail
    const positions = trail.current.positions;
    if (!trail.current.initialized) {
      for (let i = 0; i < TRAIL_POINTS; i++) {
        positions[i * 3] = b.pos.x;
        positions[i * 3 + 1] = b.height;
        positions[i * 3 + 2] = b.pos.z;
      }
      trail.current.initialized = true;
    }
    if (speed > 8.5) {
      for (let i = TRAIL_POINTS - 1; i > 0; i--) {
        positions[i * 3] = positions[(i - 1) * 3];
        positions[i * 3 + 1] = positions[(i - 1) * 3 + 1];
        positions[i * 3 + 2] = positions[(i - 1) * 3 + 2];
      }
      positions[0] = b.pos.x;
      positions[1] = Math.max(BALL.radius, b.height);
      positions[2] = b.pos.z;
      trail.current.filled = Math.min(TRAIL_POINTS, trail.current.filled + 1);
    } else {
      for (let i = 0; i < TRAIL_POINTS; i++) {
        positions[i * 3] += (b.pos.x - positions[i * 3]) * 0.25;
        positions[i * 3 + 1] += (b.height - positions[i * 3 + 1]) * 0.25;
        positions[i * 3 + 2] += (b.pos.z - positions[i * 3 + 2]) * 0.25;
      }
      trail.current.filled = Math.max(0, trail.current.filled - 1);
    }
    trailGeometry.setDrawRange(0, Math.max(2, trail.current.filled));
    const posAttr = trailGeometry.getAttribute("position") as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  });

  return (
    <group>
      <group ref={group}>
        <group ref={spin} scale={1.18}>
          <primitive object={model} />
        </group>
        <sprite ref={glow} scale={[0.4, 0.4, 0.4]}>
          <spriteMaterial
            map={glowTexture}
            transparent
            opacity={0}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      </group>
      <mesh ref={shadow} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.24, 20]} />
        <meshBasicMaterial map={shadowTexture} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh ref={marker} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.29, 0.36, 28]} />
        <meshBasicMaterial
          color="#eaffff"
          transparent
          opacity={0.32}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <primitive object={trailLine} />
    </group>
  );
}

useGLTF.preload(asset("/models/ball.glb"));
