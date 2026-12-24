import { AdditiveBlending, Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { makeRailTexture, makeSlideTexture } from "./textures";

let slideMaterial: MeshStandardMaterial | null = null;
let railMaterial: MeshStandardMaterial | null = null;
let metalMaterial: MeshStandardMaterial | null = null;
let foamMaterial: MeshStandardMaterial | null = null;

export function getSlideMaterial(): MeshStandardMaterial {
  if (!slideMaterial) {
    slideMaterial = new MeshStandardMaterial({
      map: makeSlideTexture(),
      vertexColors: true,
      roughness: 0.3,
      metalness: 0.08,
      envMapIntensity: 1.05,
      side: DoubleSide,
    });
  }
  return slideMaterial;
}

export function getRailMaterial(): MeshStandardMaterial {
  if (!railMaterial) {
    railMaterial = new MeshStandardMaterial({
      map: makeRailTexture(),
      roughness: 0.38,
      metalness: 0.05,
      envMapIntensity: 1.2,
    });
  }
  return railMaterial;
}

export function getMetalMaterial(): MeshStandardMaterial {
  if (!metalMaterial) {
    metalMaterial = new MeshStandardMaterial({
      color: new Color("#c3d3e2"),
      roughness: 0.42,
      metalness: 0.35,
      envMapIntensity: 0.9,
    });
  }
  return metalMaterial;
}

export function getFoamMaterial(): MeshStandardMaterial {
  if (!foamMaterial) {
    foamMaterial = new MeshStandardMaterial({
      color: new Color("#f4fbff"),
      roughness: 0.6,
      metalness: 0,
      emissive: new Color("#a9e7ff"),
      emissiveIntensity: 0.25,
    });
  }
  return foamMaterial;
}

export function makeGlowMaterial(color: string, opacity: number): MeshBasicMaterial {
  return new MeshBasicMaterial({
    color: new Color(color),
    transparent: true,
    opacity,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
}
