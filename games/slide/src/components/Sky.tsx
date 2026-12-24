import { asset } from "../asset";
import { useEffect, useState } from "react";
import { useThree } from "@react-three/fiber";
import {
  CanvasTexture,
  EquirectangularReflectionMapping,
  PMREMGenerator,
  SRGBColorSpace,
  Vector3,
  type Texture,
} from "three";
import { WORLD } from "../game/constants";

const SKY_URL = asset("/hdri/sky_2048.png");
let cached: Texture | null = null;
let pending: Promise<Texture> | null = null;

/**
 * Poly Haven pure-sky panorama (CC0, `kloofendal_48d_partly_cloudy_puresky`).
 *
 * The image is decoded into a canvas and uploaded as a CanvasTexture on purpose: the
 * plain HTMLImageElement upload path hits an ANGLE/D3D11 sampler bug on some AMD
 * drivers that dithers every textured surface in the scene.
 */
function loadSkyTexture(): Promise<Texture> {
  if (cached) return Promise.resolve(cached);
  if (pending) return pending;
  pending = new Promise<Texture>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 2048;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("2D canvas unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      // The panorama's lower hemisphere is a mirrored, murky copy of the ground and
      // shows up as a grey band right above the mountain silhouette. Veil only the
      // few degrees below the horizon, with the same haze colour the terrain fades to.
      const horizon = canvas.height * 0.5;
      const fade = ctx.createLinearGradient(0, horizon, 0, horizon + canvas.height * 0.1);
      fade.addColorStop(0, "rgba(186, 205, 224, 0)");
      fade.addColorStop(0.18, "rgba(186, 205, 224, 0.5)");
      fade.addColorStop(0.45, "rgba(186, 205, 224, 0.85)");
      fade.addColorStop(1, "rgba(186, 205, 224, 1)");
      ctx.fillStyle = fade;
      ctx.fillRect(0, horizon, canvas.width, canvas.height * 0.1);
      ctx.fillStyle = "rgb(186, 205, 224)";
      ctx.fillRect(0, horizon + canvas.height * 0.1, canvas.width, canvas.height * 0.4);

      const texture = new CanvasTexture(canvas);
      texture.mapping = EquirectangularReflectionMapping;
      texture.colorSpace = SRGBColorSpace;
      texture.needsUpdate = true;
      cached = texture;
      resolve(texture);
    };
    img.onerror = () => reject(new Error(`failed to load ${SKY_URL}`));
    img.src = SKY_URL;
  });
  return pending;
}

export function SkyEnvironment() {
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const [sky, setSky] = useState<Texture | null>(cached);

  useEffect(() => {
    let alive = true;
    loadSkyTexture()
      .then((texture) => {
        if (alive) setSky(texture);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!sky) return undefined;
    const pmrem = new PMREMGenerator(gl);
    const probe = pmrem.fromEquirectangular(sky).texture;
    scene.background = sky;
    scene.environment = probe;
    scene.backgroundIntensity = 1;
    scene.environmentIntensity = 0.9;
    return () => {
      scene.background = null;
      scene.environment = null;
      scene.backgroundIntensity = 1;
      scene.environmentIntensity = 1;
      probe.dispose();
      pmrem.dispose();
    };
  }, [sky, gl, scene]);

  return null;
}

export function Lights() {
  const sun = new Vector3(...WORLD.sunDirection).normalize();
  return (
    <>
      <hemisphereLight args={["#dcefff", "#93a897", 0.62]} />
      <directionalLight
        position={[sun.x * 800, sun.y * 800, sun.z * 800]}
        intensity={2.1}
        color="#fff4e0"
      />
      <directionalLight position={[-520, 140, -380]} intensity={0.28} color="#9cc8ff" />
    </>
  );
}
