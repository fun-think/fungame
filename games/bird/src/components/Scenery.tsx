import { asset } from "../asset";
import { useMemo } from "react";
import { RigidBody, CuboidCollider } from "@react-three/rapier";
import {
  CanvasTexture,
  MeshToonMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Mesh,
  type MeshStandardMaterial,
} from "three";
import { useModel } from "./GltfModel";

const GROUND_WIDTH = 120;
const GROUND_DEPTH = 170;
const GROUND_FRONT = 5;

const SHRUB_A: [number, number, number, number][] = [
  [-15, -2.5, 1.0, 0.4],
  [1.4, -2.2, 0.9, -0.7],
];

const SHRUB_B: [number, number, number, number][] = [
  [-8.6, -2.0, 8, 0.9],
  [17.6, -1.9, 8.5, -0.3],
];

const CLOUDS: [number, number, number, number][] = [
  [-18, 14, 1.8, -20],
  [-3, 16.5, 2.2, -26],
  [15, 15, 1.9, -22],
  [30, 13, 1.4, -18],
];

const SHRUB_COLORS = ["#4c9c38", "#57ac40", "#45922f", "#5cb447"];

const PUFFS: [number, number, number, number][] = [
  [0, 0, 0, 1.3],
  [1.2, -0.1, 0, 0.95],
  [-1.15, -0.15, 0.1, 0.9],
  [0.45, 0.55, 0, 0.85],
  [-0.5, 0.35, 0.1, 0.8],
  [1.9, 0.05, 0, 0.6],
  [-1.9, -0.05, 0, 0.65],
];

function createTexture(base: string, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  paint(ctx);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function createGrassTexture() {
  const texture = createTexture("#7cc94a", (ctx) => {
    const colors = ["#66b23a", "#8bd24f", "#59a034", "#9ade63"];
    for (let i = 0; i < 900; i += 1) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const length = 3 + Math.random() * 6;
      ctx.strokeStyle = colors[i % colors.length];
      ctx.lineWidth = 1 + Math.random() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 2, y - length);
      ctx.stroke();
    }
    for (let i = 0; i < 24; i += 1) {
      ctx.fillStyle = i % 3 === 0 ? "#fff6b0" : "#f0ffd2";
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 1.5 + Math.random(), 0, Math.PI * 2);
      ctx.fill();
    }
  });
  texture.repeat.set(24, 34);
  return texture;
}

function createDirtTexture() {
  const texture = createTexture("#8a5a34", (ctx) => {
    const colors = ["#6e4527", "#a07048", "#7c4f2d", "#96653c"];
    for (let i = 0; i < 700; i += 1) {
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 28; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? "#b9b0a2" : "#a49a8c";
      ctx.beginPath();
      ctx.arc(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  texture.repeat.set(24, 1);
  return texture;
}

function useCartoonModel(url: string, colors: string | string[], castShadow = true) {
  const model = useModel(url, false, castShadow);
  return useMemo(() => {
    const palette = Array.isArray(colors) ? colors : [colors];
    const materials = palette.map((color) => new MeshToonMaterial({ color }));
    let index = 0;
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      mesh.material = materials[index % materials.length];
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      index += 1;
    });
    return model;
  }, [model, colors, castShadow]);
}

function useToonModel(url: string, castShadow = true) {
  const model = useModel(url, false, castShadow);
  return useMemo(() => {
    const cache = new Map<string, MeshToonMaterial>();
    model.traverse((child) => {
      const mesh = child as Mesh;
      if (!mesh.isMesh) return;
      const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const standard = source as MeshStandardMaterial;
      let toon = cache.get(standard.uuid);
      if (!toon) {
        toon = new MeshToonMaterial({ color: standard.color });
        cache.set(standard.uuid, toon);
      }
      mesh.material = toon;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
    });
    return model;
  }, [model, castShadow]);
}

function Ground() {
  const textures = useMemo(() => {
    const grass = createGrassTexture();
    const dirt = createDirtTexture();
    return { grass, dirt };
  }, []);

  const materials = useMemo(() => {
    const grass = new MeshToonMaterial({ map: textures.grass });
    const dirt = new MeshToonMaterial({ map: textures.dirt });
    return [dirt, dirt, grass, dirt, dirt, dirt];
  }, [textures]);

  return (
    <mesh
      position={[0, -0.5, GROUND_FRONT - GROUND_DEPTH / 2]}
      material={materials}
      receiveShadow
    >
      <boxGeometry args={[GROUND_WIDTH, 1, GROUND_DEPTH]} />
    </mesh>
  );
}

function Hills() {
  const model = useToonModel(asset("/models/hills.glb"), false);
  return <primitive object={model} />;
}

function Trees() {
  const model = useToonModel(asset("/models/trees.glb"));
  return <primitive object={model} />;
}

function ShrubA({ def }: { def: [number, number, number, number] }) {
  const [x, z, scale, rotation] = def;
  const model = useCartoonModel(asset("/models/shrub_a.glb"), SHRUB_COLORS);
  return (
    <primitive
      object={model}
      position={[x, 0, z]}
      rotation={[0, rotation, 0]}
      scale={scale}
    />
  );
}

function ShrubB({ def }: { def: [number, number, number, number] }) {
  const [x, z, scale, rotation] = def;
  const model = useCartoonModel(asset("/models/shrub_b.glb"), "#52a63c");
  return (
    <primitive
      object={model}
      position={[x, 0, z]}
      rotation={[0, rotation, 0]}
      scale={scale}
    />
  );
}

function Cloud({ def }: { def: [number, number, number, number] }) {
  const [x, y, scale, z] = def;
  return (
    <group position={[x, y, z]} scale={scale}>
      {PUFFS.map((puff, index) => {
        const [px, py, pz, puffScale] = puff;
        return (
          <mesh
            key={`puff-${index}`}
            position={[px, py, pz]}
            scale={[puffScale, puffScale * 0.78, puffScale]}
          >
            <sphereGeometry args={[1, 20, 14]} />
            <meshToonMaterial
              color="#f7fbff"
              emissive="#ffffff"
              emissiveIntensity={0.5}
            />
          </mesh>
        );
      })}
    </group>
  );
}

export function Scenery() {
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[60, 0.5, 5]} position={[0, -0.5, 0]} friction={0.9} />
      </RigidBody>

      <Ground />

      <Hills />
      <Trees />
      {SHRUB_A.map((def, index) => (
        <ShrubA key={`shrub-a-${index}`} def={def} />
      ))}
      {SHRUB_B.map((def, index) => (
        <ShrubB key={`shrub-b-${index}`} def={def} />
      ))}
      {CLOUDS.map((def, index) => (
        <Cloud key={`cloud-${index}`} def={def} />
      ))}
    </>
  );
}
