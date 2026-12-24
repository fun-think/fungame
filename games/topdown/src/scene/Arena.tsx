import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { ARENA_RADIUS } from "../game/config";
import { world } from "../game/instance";
import type { ModelAsset } from "./assets";
import { createInstances } from "./instancing";
import { Rng } from "../game/rng";

const VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uPlayer;
varying vec3 vWorld;

float gridLine(vec2 p, float spacing, float width) {
  vec2 q = p / spacing;
  vec2 d = abs(fract(q - 0.5) - 0.5) / fwidth(q);
  return 1.0 - clamp(min(d.x, d.y) / width, 0.0, 1.0);
}

void main() {
  vec2 p = vWorld.xz;
  float r = length(p);
  float fade = 1.0 - smoothstep(15.0, 30.0, r);
  float g1 = gridLine(p, 2.0, 1.0);
  float g2 = gridLine(p, 10.0, 1.4);
  float rings = pow(0.5 + 0.5 * cos(r * 0.85 - uTime * 0.55), 16.0);
  float rim = smoothstep(28.7, 29.6, r) * (1.0 - smoothstep(29.7, 30.4, r));
  float outer = smoothstep(30.6, 33.2, r) * (1.0 - smoothstep(33.2, 35.6, r));
  vec3 col = vec3(0.008, 0.012, 0.024);
  col += vec3(0.08, 0.44, 0.75) * (g1 * 0.075 + g2 * 0.17) * fade;
  col += vec3(0.10, 0.35, 0.65) * rings * 0.018 * fade;
  col += vec3(0.20, 0.85, 1.0) * rim * 0.85;
  col += vec3(0.22, 0.36, 0.9) * outer * 0.20;
  col += vec3(0.08, 0.34, 0.70) * exp(-length(p - uPlayer.xz) * 0.16) * 0.10;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function Dust() {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const rng = new Rng(1337);
    const arr = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * 38;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = rng.range(0.2, 4.5);
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    return arr;
  }, []);

  useFrame((_, dt) => {
    if (!ref.current) return;
    ref.current.rotation.y += dt * 0.01;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        size={0.09}
        color="#5fb6ff"
        transparent
        opacity={0.55}
        sizeAttenuation
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

function Decor({ shard }: { shard: ModelAsset }) {
  const meshes = useMemo(() => createInstances(shard, 30), [shard]);
  const ready = useRef(false);

  useFrame(() => {
    if (ready.current) return;
    ready.current = true;
    const rng = new Rng(4242);
    const dummy = new THREE.Object3D();
    let n = 0;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rng.range(-0.12, 0.12);
      const r = rng.range(32.5, 37.5);
      dummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      dummy.rotation.set(rng.range(-0.08, 0.08), rng.range(0, Math.PI * 2), rng.range(-0.15, 0.15));
      const s = rng.range(0.9, 2.1);
      dummy.scale.set(s, s * rng.range(0.8, 1.6), s);
      dummy.updateMatrix();
      for (const mesh of meshes) mesh.setMatrixAt(n, dummy.matrix);
      n++;
    }
    for (const mesh of meshes) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {meshes.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
    </group>
  );
}

export function Arena({ shard }: { shard: ModelAsset }) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPlayer: { value: new THREE.Vector3() },
      uRadius: { value: ARENA_RADIUS },
    }),
    [],
  );

  useFrame((_, dt) => {
    uniforms.uTime.value += dt;
    uniforms.uPlayer.value.set(world.player.x, 0, world.player.z);
  });

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[36, 128]} />
        <shaderMaterial ref={matRef} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[ARENA_RADIUS - 0.35, ARENA_RADIUS, 160]} />
        <meshBasicMaterial
          color="#3fe9ff"
          transparent
          opacity={0.32}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[33.4, 33.6, 160]} />
        <meshBasicMaterial
          color="#7a4bff"
          transparent
          opacity={0.35}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <Dust />
      <Decor shard={shard} />
    </group>
  );
}
