import { asset } from "../asset";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF, useTexture } from "@react-three/drei";
import {
  FLOOR,
  LAMPS,
  PROPS,
  WALLS,
  WALL_H,
  type AABB,
  type LampDef,
  type PropDef,
} from "../game/level";
import { useGameStore } from "../game/store";

type TexSet = "wall" | "floor" | "ceiling" | "metal" | "wood" | "rust";

function usePbrMaterial(set: TexSet, metalness = 0, roughness = 1) {
  const base = asset(`/textures/${set}`);
  const textures = useTexture({
    map: `${base}/diffuse.jpg`,
    normalMap: `${base}/normal.jpg`,
    roughnessMap: `${base}/rough.jpg`,
  });

  return useMemo(() => {
    textures.map.colorSpace = THREE.SRGBColorSpace;
    for (const texture of Object.values(textures)) {
      texture.wrapS = THREE.RepeatWrapping;
      texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
    }
    return new THREE.MeshStandardMaterial({
      map: textures.map,
      normalMap: textures.normalMap,
      roughnessMap: textures.roughnessMap,
      metalness,
      roughness,
    });
  }, [textures, metalness, roughness]);
}

function scaleUV(geometry: THREE.BufferGeometry, u: number, v: number) {
  const uv = geometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  }
  uv.needsUpdate = true;
  return geometry;
}

function Wall({ def, material }: { def: AABB; material: THREE.Material }) {
  const geometry = useMemo(() => {
    const width = def.maxX - def.minX;
    const depth = def.maxZ - def.minZ;
    const box = new THREE.BoxGeometry(width, WALL_H, depth);
    return scaleUV(box, Math.max(width, depth) / 2.2, WALL_H / 2.2);
  }, [def]);

  return (
    <mesh
      geometry={geometry}
      material={material}
      position={[(def.minX + def.maxX) / 2, WALL_H / 2, (def.minZ + def.maxZ) / 2]}
      castShadow
      receiveShadow
    />
  );
}

function PropModel({ def }: { def: PropDef }) {
  const { scene } = useGLTF(asset(`/models/${def.model}/${def.model}_1k.gltf`));
  const object = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return clone;
  }, [scene]);

  return (
    <primitive
      object={object}
      position={def.pos}
      rotation-y={def.rot ?? 0}
      scale={def.scale ?? 1}
    />
  );
}

function CeilingLamp({ def }: { def: LampDef }) {
  const light = useRef<THREE.PointLight>(null);
  const panel = useRef<THREE.MeshStandardMaterial>(null);
  const powerOn = useGameStore((state) => state.powerOn);
  const phase = useGameStore((state) => state.phase);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const seed = def.pos[0] + def.pos[2];
    const pulse = 0.68 + 0.32 * Math.sin(t * 9 + seed);
    const flicker = def.broken
      ? (Math.sin(t * 2.4 + seed) > 0.72 ? 0.16 : 1) * (0.72 + Math.random() * 0.28)
      : 1 - def.flicker * 0.3 * pulse;
    const factor = phase === "title" ? 0.55 : 1;
    if (light.current) light.current.intensity = def.intensity * (powerOn ? 1.75 : 1) * flicker * factor;
    if (panel.current) panel.current.emissiveIntensity = (powerOn ? 2.4 : 0.7) * flicker;
  });

  return (
    <group position={def.pos}>
      <mesh>
        <boxGeometry args={[0.92, 0.07, 0.24]} />
        <meshStandardMaterial color="#22272b" metalness={0.6} roughness={0.55} />
      </mesh>
      <mesh position={[0, -0.04, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[0.82, 0.15]} />
        <meshStandardMaterial
          ref={panel}
          color="#d7e5ee"
          emissive="#c6dff0"
          emissiveIntensity={1}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <pointLight
        ref={light}
        color={def.color}
        intensity={def.intensity}
        distance={9}
        decay={2}
        position={[0, -0.25, 0]}
      />
    </group>
  );
}

function ExitDoor({ material }: { material: THREE.Material }) {
  const leftLeaf = useRef<THREE.Group>(null);
  const rightLeaf = useRef<THREE.Group>(null);
  const powerOn = useGameStore((state) => state.powerOn);
  const open = useRef(0);

  useFrame((_, delta) => {
    const target = powerOn ? 1 : 0;
    open.current += (target - open.current) * Math.min(1, delta * 1.4);
    const offset = open.current * 0.86;
    if (leftLeaf.current) leftLeaf.current.position.x = -0.425 - offset;
    if (rightLeaf.current) rightLeaf.current.position.x = 0.425 + offset;
  });

  return (
    <group position={[0, 0, 13.5]}>
      {/* 门套：包住 1.7m 的开口，让电梯门收进墙体 */}
      <mesh position={[-0.88, 1.22, 0]} material={material} castShadow receiveShadow>
        <boxGeometry args={[0.06, 2.44, 0.3]} />
      </mesh>
      <mesh position={[0.88, 1.22, 0]} material={material} castShadow receiveShadow>
        <boxGeometry args={[0.06, 2.44, 0.3]} />
      </mesh>
      <mesh position={[0, 2.47, 0]} material={material} castShadow receiveShadow>
        <boxGeometry args={[1.82, 0.06, 0.3]} />
      </mesh>

      {/* 双扇电梯门，通电后向两侧滑入墙体 */}
      <group ref={leftLeaf} position={[-0.425, 0, 0]}>
        <mesh position={[0, 1.21, 0]} material={material} castShadow receiveShadow>
          <boxGeometry args={[0.83, 2.4, 0.07]} />
        </mesh>
        <mesh position={[0.4, 1.21, -0.05]}>
          <boxGeometry args={[0.03, 2.4, 0.01]} />
          <meshStandardMaterial color="#14171a" roughness={0.9} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.22, -0.05]}>
          <boxGeometry args={[0.8, 0.36, 0.01]} />
          <meshStandardMaterial color="#2a2f33" roughness={0.7} metalness={0.65} />
        </mesh>
      </group>
      <group ref={rightLeaf} position={[0.425, 0, 0]}>
        <mesh position={[0, 1.21, 0]} material={material} castShadow receiveShadow>
          <boxGeometry args={[0.83, 2.4, 0.07]} />
        </mesh>
        <mesh position={[-0.4, 1.21, -0.05]}>
          <boxGeometry args={[0.03, 2.4, 0.01]} />
          <meshStandardMaterial color="#14171a" roughness={0.9} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.22, -0.05]}>
          <boxGeometry args={[0.8, 0.36, 0.01]} />
          <meshStandardMaterial color="#2a2f33" roughness={0.7} metalness={0.65} />
        </mesh>
      </group>

      {/* 楼层指示灯 */}
      <mesh position={[0, 2.68, -0.15]} material={material} castShadow>
        <boxGeometry args={[0.72, 0.26, 0.08]} />
      </mesh>
      <mesh position={[0, 2.68, -0.21]}>
        <boxGeometry args={[0.62, 0.17, 0.02]} />
        <meshStandardMaterial color="#0a0c0d" roughness={0.85} metalness={0.3} />
      </mesh>
      <mesh position={[0, 2.68, -0.225]}>
        <boxGeometry args={[0.34, 0.045, 0.01]} />
        <meshStandardMaterial
          color="#5c0c0c"
          emissive="#ff2a1a"
          emissiveIntensity={2.4}
          toneMapped={false}
        />
      </mesh>

      {/* 呼梯面板 */}
      <mesh position={[1.12, 1.18, -0.16]} material={material} castShadow>
        <boxGeometry args={[0.18, 0.34, 0.05]} />
      </mesh>
      <mesh position={[1.12, 1.22, -0.19]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.032, 0.032, 0.02, 14]} />
        <meshStandardMaterial
          color={powerOn ? "#ffcf7a" : "#3a1414"}
          emissive={powerOn ? "#ffb238" : "#ff2010"}
          emissiveIntensity={powerOn ? 2.6 : 0.45}
          toneMapped={false}
        />
      </mesh>

      <pointLight color="#ff2a1a" intensity={1.6} distance={4.5} decay={2} position={[0, 2.6, -0.6]} />
    </group>
  );
}

function FuseBox({ material, rust }: { material: THREE.Material; rust: THREE.Material }) {
  const powerOn = useGameStore((state) => state.powerOn);
  const fuses = useGameStore((state) => state.fuses);

  return (
    <group position={[0, 1.6, -14.78]}>
      <mesh material={material} castShadow receiveShadow>
        <boxGeometry args={[0.78, 0.92, 0.2]} />
      </mesh>
      <mesh position={[0, 0, 0.11]}>
        <boxGeometry args={[0.62, 0.75, 0.02]} />
        <meshStandardMaterial color="#0a0c0d" roughness={0.8} metalness={0.4} />
      </mesh>
      {[-0.2, 0, 0.2].map((x, index) => (
        <mesh key={x} position={[x, 0.05, 0.13]}>
          <cylinderGeometry args={[0.045, 0.045, 0.18, 10]} />
          <meshStandardMaterial
            color={index < fuses ? "#ffbd5c" : "#2a2016"}
            emissive={index < fuses ? "#ff9f2e" : "#000000"}
            emissiveIntensity={index < fuses ? 2.2 : 0}
            roughness={0.4}
            toneMapped={false}
          />
        </mesh>
      ))}
      <mesh position={[0.26, 0.32, 0.13]}>
        <sphereGeometry args={[0.035, 10, 10]} />
        <meshStandardMaterial
          color={powerOn ? "#5dff9d" : "#ff3b30"}
          emissive={powerOn ? "#35ff7c" : "#ff2a1a"}
          emissiveIntensity={3}
          toneMapped={false}
        />
      </mesh>
      <pointLight
        color={powerOn ? "#5dff9d" : "#ff2a1a"}
        intensity={1.2}
        distance={4}
        decay={2}
        position={[0, 0.3, 0.6]}
      />
      <mesh material={rust} position={[0.3, -0.75, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 0.55, 8]} />
      </mesh>
    </group>
  );
}

function Pipes({ material }: { material: THREE.Material }) {
  return (
    <group>
      <mesh material={material} position={[1.24, 2.92, 0]} rotation-x={Math.PI / 2} castShadow>
        <cylinderGeometry args={[0.055, 0.055, 27, 10]} />
      </mesh>
      <mesh material={material} position={[-1.3, 3.0, 4]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.04, 0.04, 16, 8]} />
      </mesh>
      <mesh material={material} position={[4.8, 2.92, 3.65]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.05, 0.05, 5.5, 8]} />
      </mesh>
    </group>
  );
}

const DEBRIS: { pos: [number, number, number]; rot: number }[] = [
  { pos: [-2.5, 0.02, 1.5], rot: 0.4 },
  { pos: [2.3, 0.02, -5.5], rot: 1.2 },
  { pos: [-4.2, 0.02, -6.8], rot: 0.8 },
  { pos: [3.2, 0.02, 7.2], rot: 2.1 },
  { pos: [-7.8, 0.02, -7.4], rot: 0.2 },
  { pos: [6.2, 0.02, -3.4], rot: 1.7 },
];

function Debris({ material }: { material: THREE.Material }) {
  return (
    <group>
      {DEBRIS.map((piece, index) => (
        <mesh
          key={index}
          material={material}
          position={piece.pos}
          rotation-y={piece.rot}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.9, 0.04, 0.16]} />
        </mesh>
      ))}
    </group>
  );
}

export default function Level() {
  const wallMaterial = usePbrMaterial("wall");
  const floorMaterial = usePbrMaterial("floor", 0, 0.9);
  const ceilingMaterial = usePbrMaterial("ceiling");
  const metalMaterial = usePbrMaterial("metal", 0.75, 0.9);
  const woodMaterial = usePbrMaterial("wood", 0, 0.95);
  const rustMaterial = usePbrMaterial("rust", 0.45, 1);

  const floorGeometry = useMemo(() => {
    const width = FLOOR.maxX - FLOOR.minX;
    const depth = FLOOR.maxZ - FLOOR.minZ;
    return scaleUV(new THREE.PlaneGeometry(width, depth), width / 2.2, depth / 2.2);
  }, []);

  useEffect(() => {
    for (const prop of PROPS) {
      useGLTF.preload(asset(`/models/${prop.model}/${prop.model}_1k.gltf`));
    }
  }, []);

  return (
    <group>
      <mesh
        geometry={floorGeometry}
        material={floorMaterial}
        rotation-x={-Math.PI / 2}
        position={[(FLOOR.minX + FLOOR.maxX) / 2, 0, (FLOOR.minZ + FLOOR.maxZ) / 2]}
        receiveShadow
      />
      <mesh
        geometry={floorGeometry}
        material={ceilingMaterial}
        rotation-x={Math.PI / 2}
        position={[(FLOOR.minX + FLOOR.maxX) / 2, WALL_H, (FLOOR.minZ + FLOOR.maxZ) / 2]}
      />
      {WALLS.map((wall) => (
        <Wall key={wall.id} def={wall} material={wallMaterial} />
      ))}
      <ExitDoor material={metalMaterial} />
      <mesh position={[0, 2.84, 13.5]} material={wallMaterial} castShadow receiveShadow>
        <boxGeometry args={[1.7, 0.72, 0.3]} />
      </mesh>
      <FuseBox material={metalMaterial} rust={rustMaterial} />
      <Pipes material={rustMaterial} />
      <Debris material={woodMaterial} />
      {LAMPS.map((lamp, index) => (
        <CeilingLamp key={index} def={lamp} />
      ))}
      {PROPS.map((prop, index) => (
        <PropModel key={index} def={prop} />
      ))}
    </group>
  );
}
