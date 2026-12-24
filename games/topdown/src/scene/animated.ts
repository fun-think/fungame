/**
 * Skinned-model animation layer.
 *
 * Every unit owns a `Facing` pivot that sits between the world transform and the
 * cloned glTF scene. Directional clips animate that pivot, which turns the whole
 * rig in 45° steps — the same trick a 2D game uses with 8-directional sprites.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

export interface AnimAsset {
  name: string;
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  height: number;
  /** lowest point of the bind pose (usually 0) */
  footY: number;
  radius: number;
}

export const DIR_COUNT = 8;
const loader = new GLTFLoader();

export function dirAngle(d: number): number {
  return (d * Math.PI) / 4;
}

/** Snap an angle to the nearest 45° sector (0 = +Z, increasing toward +X). */
export function snap8(angle: number): number {
  return Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
}

const assetCache = new Map<string, Promise<AnimAsset>>();

export function loadAnimAsset(url: string, name = url): Promise<AnimAsset> {
  const cached = assetCache.get(url);
  if (cached) return cached;
  const promise = (async () => {
    const gltf = await loader.loadAsync(url);
    const scene = gltf.scene as THREE.Group;
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat) {
        mat.envMapIntensity = 0.5;
        mat.roughness = Math.min(1, (mat.roughness ?? 0.8) + 0.05);
        // Quaternius FBX exports carry baseColorFactor alpha = 0 with alphaMode
        // MASK, which makes every mesh invisible. These characters are opaque.
        mat.opacity = 1;
        mat.transparent = false;
        mat.alphaTest = 0;
        mat.depthWrite = true;
        mat.side = THREE.FrontSide;
        mat.needsUpdate = true;
      }
    });
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene);
    const size = new THREE.Vector3();
    box.getSize(size);
    const height = Math.max(0.1, size.y);
    return {
      name,
      scene,
      clips: gltf.animations,
      height,
      footY: box.min.y,
      radius: Math.max(size.x, size.z) * 0.5,
    } satisfies AnimAsset;
  })();
  assetCache.set(url, promise);
  return promise;
}

export interface UnitOptions {
  scale?: number;
  tint?: string;
  /** yaw of the model's natural forward, applied to directional clips */
  forward?: number;
}

/** One animated instance. */
export class Unit {
  readonly root = new THREE.Group();
  readonly facing = new THREE.Group();
  readonly mixer: THREE.AnimationMixer;
  readonly asset: AnimAsset;
  current: string | null = null;
  private actions = new Map<string, THREE.AnimationAction>();
  private clipByName = new Map<string, THREE.AnimationClip>();
  private tintMaterial: THREE.MeshStandardMaterial | null = null;

  constructor(asset: AnimAsset, clips: THREE.AnimationClip[], opts: UnitOptions = {}) {
    this.asset = asset;
    this.facing.name = "Facing";
    this.facing.rotation.y = 0;

    const model = cloneSkinned(asset.scene) as THREE.Group;
    if (opts.tint) {
      const tint = new THREE.Color(opts.tint);
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const cloned = source.map((m) => {
          const c = (m as THREE.MeshStandardMaterial).clone();
          c.color.multiply(tint);
          c.emissive = tint.clone().multiplyScalar(0.18);
          c.needsUpdate = true;
          return c;
        });
        mesh.material = Array.isArray(mesh.material) ? cloned : cloned[0];
      });
    }
    this.facing.add(model);
    this.root.add(this.facing);
    if (opts.scale) this.root.scale.setScalar(opts.scale);

    this.mixer = new THREE.AnimationMixer(this.root);
    for (const clip of clips) this.clipByName.set(clip.name, clip);
  }

  /** Play once (clamped) or loop, cross-fading from the current clip. */
  play(name: string, fade = 0.18, once = false): void {
    if (this.current === name) return;
    const clip = this.clipByName.get(name);
    if (!clip) return;

    let next = this.actions.get(name);
    if (!next) {
      next = this.mixer.clipAction(clip);
      this.actions.set(name, next);
    }
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = once;
    next.fadeIn(fade).play();

    if (this.current) {
      const prev = this.actions.get(this.current);
      if (prev && prev !== next) prev.fadeOut(fade);
    }
    this.current = name;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.tintMaterial?.dispose();
  }
}
