import { asset } from "../asset";
/**
 * Animated cast: which downloaded model backs which game role, plus the pool
 * that keeps skinned clones alive per enemy type.
 */
import * as THREE from "three";
import { Unit, loadAnimAsset, type AnimAsset } from "./animated";

export type ActorKey = "hero" | "skeleton" | "slime" | "bat" | "dragon";

export interface ActorDef {
  key: ActorKey;
  url: string;
  texture?: string;
  targetHeight: number;
  /** yaw the model faces with no rotation (0 = +Z, Math.PI = -Z) */
  forward: number;
  idle: string;
  run: string;
  /** genuine 8-way gait clips, indexed by movement direction relative to facing */
  run8?: string[];
  tint?: string;
  /** hover height above the floor */
  hover?: number;
  /** multiply base colors so dark creatures read against the arena */
  boost?: number;
}

export const ACTORS: Record<ActorKey, ActorDef> = {
  hero: {
    key: "hero",
    url: asset("/models/anim/hero.glb"),
    texture: asset("/models/anim/hero.png"),
    targetHeight: 2.05,
    forward: Math.PI,
    idle: "UnarmedIdle",
    run: "UnarmedRunForward",
    // relative direction: 0 forward, 1 forward-right, 2 right … 7 forward-left
    run8: [
      "UnarmedRunForward",
      "UnarmedRunForwardRight",
      "UnarmedRunRight",
      "UnarmedRunBackwardRight",
      "UnarmedRunBackward",
      "UnarmedRunBackwardLeft",
      "UnarmedRunLeft",
      "UnarmedRunForwardLeft",
    ],
  },
  skeleton: {
    key: "skeleton",
    url: asset("/models/anim/skeleton.glb"),
    targetHeight: 1.5,
    forward: 0,
    idle: "Skeleton_Idle",
    run: "Skeleton_Running",
  },
  slime: {
    key: "slime",
    url: asset("/models/anim/slime.glb"),
    targetHeight: 1.75,
    forward: 0,
    idle: "Slime_Idle",
    run: "Slime_Walk",
  },
  bat: {
    key: "bat",
    url: asset("/models/anim/bat.glb"),
    targetHeight: 1.05,
    forward: 0,
    idle: "Bat_Flying",
    run: "Bat_Flying",
    hover: 1.25,
    boost: 2.4,
  },
  dragon: {
    key: "dragon",
    url: asset("/models/anim/dragon.glb"),
    targetHeight: 3.6,
    forward: 0,
    idle: "Dragon_Flying",
    run: "Dragon_Flying",
    hover: 0.55,
    boost: 1.8,
  },
};

export interface ActorAsset {
  def: ActorDef;
  asset: AnimAsset;
  scale: number;
  idle: string;
  run: string;
  run8: string[];
  clips: THREE.AnimationClip[];
  hover: number;
}

async function texture(url: string): Promise<THREE.Texture> {
  const tex = await new THREE.TextureLoader().loadAsync(url);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.flipY = false;
  return tex;
}

export async function loadActor(def: ActorDef): Promise<ActorAsset> {
  const asset = await loadAnimAsset(def.url, def.key);
  if (def.texture) {
    const map = await texture(def.texture);
    asset.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
      mat.map = map;
      mat.needsUpdate = true;
      mesh.material = mat;
    });
  }
  if (def.boost) {
    asset.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const mat = m as THREE.MeshStandardMaterial;
        mat.color.multiplyScalar(def.boost!);
        mat.emissive.copy(mat.color).multiplyScalar(0.16);
        mat.needsUpdate = true;
      }
    });
  }
  const scale = def.targetHeight / Math.max(0.001, asset.height);
  return {
    def,
    asset,
    scale,
    idle: def.idle,
    run: def.run,
    run8: def.run8 ?? [def.run, def.run, def.run, def.run, def.run, def.run, def.run, def.run],
    clips: asset.clips,
    hover: def.hover ?? 0,
  };
}

export async function loadActors(): Promise<Record<ActorKey, ActorAsset>> {
  const keys = Object.keys(ACTORS) as ActorKey[];
  const entries = await Promise.all(keys.map(async (k) => [k, await loadActor(ACTORS[k])] as const));
  return Object.fromEntries(entries) as Record<ActorKey, ActorAsset>;
}

export function createUnit(actor: ActorAsset, tint?: string): Unit {
  return new Unit(actor.asset, actor.clips, {
    scale: actor.scale,
    forward: actor.def.forward,
    tint,
  });
}

/**
 * Per-enemy skinned instances. Clones are pooled per type; enemies are matched
 * by id so a unit keeps its animation phase while it lives.
 */
export class ActorPool {
  readonly container = new THREE.Group();
  private free: Unit[] = [];
  private active = new Map<number, Unit>();
  private seen = new Set<number>();

  constructor(
    private actor: ActorAsset,
    private tint?: string,
  ) {
    this.container.name = `pool:${actor.def.key}`;
  }

  private create(): Unit {
    const unit = createUnit(this.actor, this.tint);
    unit.root.visible = false;
    this.container.add(unit.root);
    return unit;
  }

  acquire(id: number): Unit {
    const unit = this.free.pop() ?? this.create();
    unit.root.visible = true;
    this.active.set(id, unit);
    return unit;
  }

  release(id: number): void {
    const unit = this.active.get(id);
    if (!unit) return;
    unit.root.visible = false;
    this.active.delete(id);
    this.free.push(unit);
  }

  get(id: number): Unit | undefined {
    return this.active.get(id);
  }

  /** Drop units whose enemy disappeared. */
  prune(): void {
    for (const id of this.active.keys()) {
      if (!this.seen.has(id)) this.release(id);
    }
    this.seen.clear();
  }

  beginFrame(): void {
    this.seen.clear();
  }

  markSeen(id: number): void {
    this.seen.add(id);
  }

  update(dt: number): void {
    for (const unit of this.active.values()) unit.update(dt);
  }
}
