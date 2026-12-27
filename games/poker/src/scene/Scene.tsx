import { OrbitControls, useGLTF } from "@react-three/drei";
import { useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { createDeck } from "../game/cards";
import type { Card } from "../game/cards";
import type { Combo } from "../game/combos";
import type { DdzGame } from "../game/engine";
import { CardMesh, type CardGeometry } from "./CardMesh";
import { CARD_Y, computeLayout, placementFor } from "./layout";
import { EnvLight, Lights, TableModel } from "./models";

const BASE = import.meta.env.BASE_URL;
const CARD_URL = `${BASE}game-assets/models/card.glb`;
const RADIUS = 0.0045;

function roundedPlane(width: number, height: number): THREE.BufferGeometry {
  const w = width / 2;
  const h = height / 2;
  const r = Math.min(RADIUS, w, h);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - r);
  shape.quadraticCurveTo(w, h, w - r, h);
  shape.lineTo(-w + r, h);
  shape.quadraticCurveTo(-w, h, -w, h - r);
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const geometry = new THREE.ShapeGeometry(shape, 6);
  const position = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
  uv.needsUpdate = true;
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function buildGeometry(cardScene: THREE.Group): CardGeometry {
  const meshes: THREE.Mesh[] = [];
  cardScene.traverse((node) => {
    if (node instanceof THREE.Mesh) meshes.push(node);
  });
  if (meshes.length === 0) throw new Error("card.glb 里没有网格");
  const body = meshes[0].geometry.clone();
  body.computeBoundingBox();
  const box = body.boundingBox!;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  body.translate(-center.x, -center.y, -center.z);
  return {
    body,
    face: roundedPlane(size.x, size.z),
    back: roundedPlane(size.x, size.z),
    thickness: size.y,
  };
}

interface CardLayerProps {
  layout: ReturnType<typeof computeLayout>;
  onSelect: (card: Card) => void;
}

function CardLayer({ layout, onSelect }: CardLayerProps) {
  const { scene: cardScene } = useGLTF(CARD_URL);
  const deck = useMemo(() => createDeck(), []);
  const urls = useMemo(
    () => [...deck.map((card) => `${BASE}game-assets/cards/${card.texture}`), `${BASE}game-assets/cards/back.png`],
    [deck],
  );
  const loaded = useLoader(THREE.TextureLoader, urls) as THREE.Texture[];
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());
  const textures = useMemo(() => {
    for (const texture of loaded) {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, maxAnisotropy);
      texture.needsUpdate = true;
    }
    return loaded;
  }, [loaded, maxAnisotropy]);
  const geometry = useMemo(() => buildGeometry(cardScene), [cardScene]);
  const backTexture = textures[textures.length - 1];

  return (
    <>
      {deck.map((card, index) => (
        <CardMesh
          key={card.id}
          card={card}
          placement={placementFor(layout, card.id)}
          geometry={geometry}
          faceTexture={textures[index]}
          backTexture={backTexture}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

export interface SceneProps {
  game: DdzGame;
  played: (Combo | null)[];
  bottomRevealed: boolean;
  selected: Set<string>;
  version: number;
  onSelect: (card: Card) => void;
  onReady: () => void;
}

export function Scene({ game, played, bottomRevealed, selected, version, onSelect, onReady }: SceneProps) {
  const layout = useMemo(
    () =>
      computeLayout({
        hands: game.players.map((player) => player.hand),
        bottom: game.bottom,
        bottomRevealed,
        landlord: game.landlord,
        played,
        selected,
      }),
    [game, played, bottomRevealed, selected, version],
  );

  useEffect(() => {
    onReady();
  }, [onReady]);

  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug")) {
    (window as unknown as { __ddz?: unknown }).__ddz = { layout, game };
  }

  return (
    <>
      <color attach="background" args={["#060a12"]} />
      <Lights />
      <EnvLight />
      <TableModel />
      <CardLayer layout={layout} onSelect={onSelect} />
      <OrbitControls
        target={[0, CARD_Y, 0]}
        enablePan={false}
        enableDamping
        dampingFactor={0.1}
        minDistance={2.2}
        maxDistance={8}
        minPolarAngle={0.01}
        maxPolarAngle={1.2}
        rotateSpeed={0.5}
      />
    </>
  );
}

useGLTF.preload(CARD_URL);
