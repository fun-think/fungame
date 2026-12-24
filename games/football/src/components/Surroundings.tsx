import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { PITCH } from "../game/config";
import { createAdTexture, createGlowTexture } from "../game/textures";

function AdBoard({ side, ad }: { side: -1 | 1; ad: THREE.Texture }) {
  const innerZ = side * PITCH.wallZ;
  const texture = useMemo(() => {
    const t = ad.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(5, 1);
    return t;
  }, [ad]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <group position={[0, 0, innerZ]}>
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[32.2, 0.44, 0.14]} />
        <meshStandardMaterial color="#071018" roughness={0.45} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.23, side === 1 ? -0.076 : 0.076]} rotation-y={side === 1 ? Math.PI : 0}>
        <planeGeometry args={[32, 0.36]} />
        <meshStandardMaterial
          map={texture}
          emissiveMap={texture}
          emissive="#ffffff"
          emissiveIntensity={0.75}
          roughness={0.35}
          metalness={0.2}
        />
      </mesh>
      {/* glowing cap rail */}
      <mesh position={[0, 0.46, 0]}>
        <boxGeometry args={[32.2, 0.028, 0.03]} />
        <meshBasicMaterial color={side === 1 ? "#22d3ee" : "#fb3b64"} />
      </mesh>
      {/* glass wall */}
      <mesh position={[0, 1.48, 0]}>
        <boxGeometry args={[32.1, 2.05, 0.025]} />
        <meshStandardMaterial
          color="#8fe9ff"
          transparent
          opacity={0.055}
          roughness={0.05}
          metalness={0.4}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 2.51, 0]}>
        <boxGeometry args={[32.2, 0.035, 0.045]} />
        <meshBasicMaterial color={side === 1 ? "#22d3ee" : "#fb3b64"} transparent opacity={0.8} />
      </mesh>
      {Array.from({ length: 12 }).map((_, i) => (
        <mesh key={i} position={[-16 + i * 2.9, 1.47, 0]}>
          <boxGeometry args={[0.05, 2.08, 0.07]} />
          <meshStandardMaterial color="#162536" roughness={0.5} metalness={0.7} />
        </mesh>
      ))}
    </group>
  );
}

function EndBoard({ side, ad }: { side: -1 | 1; ad: THREE.Texture }) {
  const x = side * PITCH.wallX;
  const texture = useMemo(() => {
    const t = ad.clone();
    t.needsUpdate = true;
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(1.4, 1);
    return t;
  }, [ad]);
  useEffect(() => () => texture.dispose(), [texture]);

  const segments: [number, number][] = [
    [-10.6, -2.08],
    [2.08, 10.6],
  ];

  return (
    <group>
      {segments.map(([a, b]) => {
        const len = b - a;
        const z = (a + b) / 2;
        return (
          <group key={`${a}`} position={[x, 0, z]}>
            <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.14, 0.44, len]} />
              <meshStandardMaterial color="#071018" roughness={0.45} metalness={0.65} />
            </mesh>
            <mesh position={[side === 1 ? -0.076 : 0.076, 0.23, 0]} rotation-y={side === 1 ? -Math.PI / 2 : Math.PI / 2}>
              <planeGeometry args={[len, 0.36]} />
              <meshStandardMaterial
                map={texture}
                emissiveMap={texture}
                emissive="#ffffff"
                emissiveIntensity={0.7}
                roughness={0.35}
                metalness={0.2}
              />
            </mesh>
            <mesh position={[0, 0.46, 0]}>
              <boxGeometry args={[0.03, 0.028, len]} />
              <meshBasicMaterial color="#9bffef" />
            </mesh>
            <mesh position={[0, 1.48, 0]}>
              <boxGeometry args={[0.025, 2.05, len - 0.1]} />
              <meshStandardMaterial
                color="#8fe9ff"
                transparent
                opacity={0.05}
                roughness={0.05}
                metalness={0.4}
                depthWrite={false}
              />
            </mesh>
            <mesh position={[0, 2.51, 0]}>
              <boxGeometry args={[0.045, 0.035, len]} />
              <meshBasicMaterial color="#9bffef" transparent opacity={0.75} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Crowd({ side }: { side: -1 | 1 }) {
  const count = 576;
  const geometry = useMemo(() => new THREE.BoxGeometry(0.34, 0.5, 0.28), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        vertexColors: true,
      }),
    [],
  );
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    if (!ref.current) return;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    let index = 0;
    for (let tier = 0; tier < 4 && index < count; tier++) {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 72 && index < count; i++) {
          const x = -17.1 + i * 0.48 + Math.random() * 0.16;
          const z = side * (12.85 + tier * 1.55 + row * 0.55);
          const y = 0.78 + tier * 0.55 + Math.random() * 0.04;
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, side === 1 ? Math.PI : 0, 0);
          const s = 0.82 + Math.random() * 0.45;
          dummy.scale.set(s, s * (0.9 + Math.random() * 0.2), s);
          dummy.updateMatrix();
          ref.current.setMatrixAt(index, dummy.matrix);
          const roll = Math.random();
          if (tier === 0 && side === -1) color.set(roll < 0.55 ? "#22d3ee" : "#dffcff");
          else if (tier === 3 && side === -1) color.set(roll < 0.5 ? "#fb3b64" : "#ffb199");
          else color.set(["#31445c", "#d9fff2", "#22d3ee", "#fb3b64", "#ffd166"][Math.floor(roll * 5)]);
          color.multiplyScalar(0.55 + Math.random() * 0.55);
          ref.current.setColorAt(index, color);
          index++;
        }
      }
    }
    ref.current.count = index;
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [count, side]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />;
}

function Stand({ side }: { side: -1 | 1 }) {
  const tiers = [0, 1, 2, 3];
  return (
    <group>
      {tiers.map((tier) => (
        <mesh key={tier} position={[0, 0.26 + tier * 0.55, side * (12.9 + tier * 1.55)]} receiveShadow>
          <boxGeometry args={[34, 0.52, 1.55]} />
          <meshStandardMaterial color={tier % 2 ? "#0b1220" : "#0a0f1a"} roughness={0.82} metalness={0.15} />
        </mesh>
      ))}
      <Crowd side={side} />
      {/* front LED ribbon */}
      <mesh position={[0, 1.45, side * 11.95]} rotation-y={side === 1 ? Math.PI : 0}>
        <planeGeometry args={[33.5, 0.5]} />
        <meshStandardMaterial
          color="#071019"
          emissive="#22d3ee"
          emissiveIntensity={0.4}
          roughness={0.4}
          metalness={0.4}
        />
      </mesh>
      <mesh position={[0, 1.45, side * 11.94]} rotation-y={side === 1 ? Math.PI : 0}>
        <planeGeometry args={[33.5, 0.06]} />
        <meshBasicMaterial color={side === 1 ? "#fb3b64" : "#22d3ee"} transparent opacity={0.9} />
      </mesh>
      {/* rear wall */}
      <mesh position={[0, 2.4, side * 19.4]} receiveShadow>
        <boxGeometry args={[38, 4.8, 0.5]} />
        <meshStandardMaterial color="#060a12" roughness={0.9} />
      </mesh>
      <mesh position={[0, 4.75, side * 19.15]} rotation-y={side === 1 ? Math.PI : 0}>
        <planeGeometry args={[38, 0.12]} />
        <meshBasicMaterial color="#22d3ee" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

function Floodlight({ x, z, flip }: { x: number; z: number; flip: boolean }) {
  const glow = useMemo(() => createGlowTexture("rgba(230,255,255,1)", "rgba(90,210,255,0)"), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const heads = [0, 1, 2, 3];

  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 5.2, 0]} castShadow>
        <boxGeometry args={[0.32, 10.4, 0.32]} />
        <meshStandardMaterial color="#1a2637" roughness={0.5} metalness={0.7} />
      </mesh>
      {[2.4, 4.4, 6.4, 8.4].map((y, i) => (
        <mesh key={y} position={[0, y, 0]} rotation-z={i % 2 ? 0.72 : -0.72}>
          <boxGeometry args={[0.08, 0.08, 1.25]} />
          <meshStandardMaterial color="#243247" roughness={0.5} metalness={0.7} />
        </mesh>
      ))}
      <group position={[0, 10.35, 0]} rotation-y={flip ? Math.PI : 0} rotation-x={-0.18}>
        <mesh position={[0, 0, 0]}>
          <boxGeometry args={[2.6, 0.16, 0.32]} />
          <meshStandardMaterial color="#2b3c50" metalness={0.8} roughness={0.35} />
        </mesh>
        {heads.map((i) => (
          <mesh key={i} position={[-0.95 + i * 0.63, 0.24, 0.12]}>
            <boxGeometry args={[0.42, 0.42, 0.1]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive="#d9fdff"
              emissiveIntensity={5}
              toneMapped={false}
            />
          </mesh>
        ))}
        <sprite scale={[5.2, 5.2, 1]} position={[0, 0.2, 0.2]}>
          <spriteMaterial
            map={glow}
            color="#d9fdff"
            transparent
            opacity={0.6}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
        <pointLight color="#cfefff" intensity={26} distance={30} decay={2} position={[0, 0, 1.2]} />
      </group>
    </group>
  );
}

function CornerFlags() {
  const flagGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.lineTo(0.55, -0.16);
    shape.lineTo(0, -0.32);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, []);
  return (
    <group>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}-${sz}`} position={[sx * (PITCH.halfLength - 0.12), 0, sz * (PITCH.halfWidth - 0.12)]}>
            <mesh position={[0, 0.72, 0]}>
              <cylinderGeometry args={[0.022, 0.028, 1.45, 6]} />
              <meshStandardMaterial color="#e8fff4" metalness={0.5} roughness={0.4} />
            </mesh>
            <mesh geometry={flagGeo} position={[0, 1.42, 0]} rotation-y={sz > 0 ? Math.PI : 0}>
              <meshStandardMaterial
                color={sx === sz ? "#fb3b64" : "#22d3ee"}
                emissive={sx === sz ? "#fb3b64" : "#22d3ee"}
                emissiveIntensity={0.6}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}

function CityLights() {
  const points = useMemo(() => {
    const positions: number[] = [];
    const colors: number[] = [];
    const color = new THREE.Color();
    for (let i = 0; i < 520; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 28 + Math.random() * 26;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = 1.5 + Math.random() * Math.random() * 22;
      positions.push(x, y, z);
      color.set(["#22d3ee", "#fb3b64", "#ffd166", "#d9fff2"][Math.floor(Math.random() * 4)]);
      color.multiplyScalar(0.3 + Math.random() * 0.7);
      colors.push(color.r, color.g, color.b);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  }, []);
  useEffect(() => () => points.dispose(), [points]);
  return (
    <points geometry={points}>
      <pointsMaterial
        size={0.22}
        vertexColors
        transparent
        opacity={0.8}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

function Skyline() {
  const buildings = useMemo(() => {
    const out: { x: number; z: number; w: number; h: number; d: number }[] = [];
    for (let i = 0; i < 34; i++) {
      const angle = (i / 34) * Math.PI * 2 + Math.random() * 0.12;
      const radius = 28 + Math.random() * 20;
      out.push({
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        w: 2.4 + Math.random() * 5,
        h: 4 + Math.random() * 20,
        d: 2.4 + Math.random() * 5,
      });
    }
    return out;
  }, []);
  return (
    <group>
      {buildings.map((b, i) => (
        <mesh key={i} position={[b.x, b.h / 2, b.z]}>
          <boxGeometry args={[b.w, b.h, b.d]} />
          <meshStandardMaterial color={i % 3 === 0 ? "#0a1523" : "#070d16"} roughness={0.9} metalness={0.2} />
        </mesh>
      ))}
      <CityLights />
    </group>
  );
}

function Drone() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime * 0.16;
    ref.current.position.set(Math.cos(t) * 7.5, 7.6 + Math.sin(t * 2.1) * 0.25, Math.sin(t) * 6.2 - 4);
    ref.current.rotation.y = -t;
  });
  return (
    <group ref={ref}>
      <mesh>
        <boxGeometry args={[0.22, 0.08, 0.22]} />
        <meshStandardMaterial color="#0b1220" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.13]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial color="#ff5b77" />
      </mesh>
      <mesh position={[0, 0, -0.13]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshBasicMaterial color="#6ff7ff" />
      </mesh>
    </group>
  );
}

export function Surroundings() {
  const ad = useMemo(() => createAdTexture(), []);
  useEffect(() => () => ad.dispose(), [ad]);

  return (
    <group>
      <AdBoard side={1} ad={ad} />
      <AdBoard side={-1} ad={ad} />
      <EndBoard side={1} ad={ad} />
      <EndBoard side={-1} ad={ad} />
      <Stand side={1} />
      <Stand side={-1} />
      <Floodlight x={-18.5} z={14.5} flip={false} />
      <Floodlight x={18.5} z={14.5} flip />
      <Floodlight x={-18.5} z={-14.5} flip={false} />
      <Floodlight x={18.5} z={-14.5} flip />
      <CornerFlags />
      <Skyline />
      <Drone />
    </group>
  );
}
