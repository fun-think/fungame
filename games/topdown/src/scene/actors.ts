import { asset } from "../asset";
/**
 * 角色模型：由本地 ComfyUI（Pixal3D）生成静态网格，再用 Blender 绑定骨骼并烘焙关键帧动画。
 * 每个 GLB 已离线归一化：脚底 y=0、水平居中、身高 1、正面朝 +Z；
 * 场景层用 SkeletonUtils.clone 克隆 SkinnedMesh，再用 AnimationMixer 播放片段
 * （idle / run / walk / fly / attack / cast / roar / dash / hurt 等）。
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";

export type ActorKey = "hero" | "crawler" | "swarmer" | "brute" | "warden" | "boss";

export interface ActorDef {
  key: ActorKey;
  url: string;
  targetHeight: number;
  /** 模型正面朝向的 yaw 修正（0 表示模型正面为 +Z） */
  forward: number;
  /** 悬浮高度（飞行单位） */
  hover?: number;
  /** 自发光强度：让霓虹亮色在 Bloom 下发光 */
  glow?: number;
}

export const ACTORS: Record<ActorKey, ActorDef> = {
  hero: { key: "hero", url: asset("/models/hero.glb"), targetHeight: 2.1, forward: 0, glow: 0.24 },
  crawler: { key: "crawler", url: asset("/models/crawler.glb"), targetHeight: 1.25, forward: 0, glow: 0.24 },
  swarmer: {
    key: "swarmer",
    url: asset("/models/swarmer.glb"),
    targetHeight: 0.85,
    forward: 0,
    hover: 1.05,
    glow: 0.38,
  },
  brute: { key: "brute", url: asset("/models/brute.glb"), targetHeight: 1.7, forward: 0, glow: 0.26 },
  warden: { key: "warden", url: asset("/models/warden.glb"), targetHeight: 2.0, forward: 0, glow: 0.4 },
  boss: {
    key: "boss",
    url: asset("/models/boss.glb"),
    targetHeight: 3.1,
    forward: 0,
    hover: 0.15,
    glow: 0.42,
  },
};

export interface ActorAsset {
  def: ActorDef;
  /** 归一化模板场景（带骨骼的 SkinnedMesh，身高 1、脚底 y=0、正面 +Z） */
  template: THREE.Object3D;
  /** 骨骼动画片段（按 clip 名索引） */
  clips: Map<string, THREE.AnimationClip>;
  /** 调好的基础材质模板 */
  material: THREE.MeshStandardMaterial;
  /** 归一化水平半径（相对身高） */
  radius: number;
  hover: number;
}

/** 配置烘焙贴图材质：压低金属度、加一点自发光让霓虹色在 Bloom 下更醒目 */
export function tuneMaterial(
  material: THREE.MeshStandardMaterial,
  glow = 0.22,
): THREE.MeshStandardMaterial {
  const mat = material.clone();
  mat.side = THREE.FrontSide;
  mat.metalness = Math.min(mat.metalness ?? 0, 0.18);
  mat.roughness = Math.max(mat.roughness ?? 0.7, 0.58);
  mat.envMapIntensity = 0.7;
  mat.dithering = true;
  if (mat.map) {
    mat.emissiveMap = mat.map;
    mat.emissive = new THREE.Color("#ffffff");
    mat.emissiveIntensity = glow;
  }
  mat.needsUpdate = true;
  return mat;
}

const loader = new GLTFLoader();

async function loadOne(def: ActorDef): Promise<ActorAsset> {
  const gltf = await loader.loadAsync(def.url);
  const template = gltf.scene as THREE.Group;
  template.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  template.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) meshes.push(m);
  });
  const m = meshes.find((x) => (x as THREE.SkinnedMesh).isSkinnedMesh) ?? meshes[0];
  if (!m) throw new Error(`模型 ${def.key} 中没有网格`);
  const srcMat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
  const glow = def.glow ?? 0.22;
  const material = tuneMaterial(srcMat, glow);
  const clips = new Map<string, THREE.AnimationClip>();
  for (const clip of gltf.animations) {
    clips.set(clip.name.toLowerCase(), clip);
  }
  for (const mesh of meshes) {
    mesh.material = material;
    mesh.frustumCulled = false;
  }
  // 归一化尺寸从骨骼网格的绑定姿态包围盒读取（导出时已按身高 1 对齐）
  const box = new THREE.Box3().setFromObject(template);
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    def,
    template,
    clips,
    material,
    radius: Math.max(size.x, size.z) * 0.5,
    hover: def.hover ?? 0,
  };
}

export async function loadActors(
  onProgress?: (done: number, total: number, key: string) => void,
): Promise<Record<ActorKey, ActorAsset>> {
  const keys = Object.keys(ACTORS) as ActorKey[];
  let done = 0;
  const entries = await Promise.all(
    keys.map(async (k) => {
      const a = await loadOne(ACTORS[k]);
      done++;
      onProgress?.(done, keys.length, k);
      return [k, a] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<ActorKey, ActorAsset>;
}

export interface ActorInstance {
  /** 克隆出来的场景根（自带独立骨架与材质） */
  root: THREE.Object3D;
  animator: ActorAnimator;
  material: THREE.MeshStandardMaterial;
}

/**
 * 克隆一个可独立播放骨骼动画的角色实例。
 * SkeletonUtils.clone 会重建蒙皮骨架；材质单独克隆以便逐实例做受击闪白 / 精英 / 狂暴着色。
 */
export function createActorInstance(asset: ActorAsset, height = 1): ActorInstance {
  const root = cloneSkeleton(asset.template);
  const material = asset.material.clone();
  root.traverse((obj) => {
    const m = obj as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    m.material = material;
    m.frustumCulled = false;
  });
  root.scale.setScalar(height);
  return { root, animator: new ActorAnimator(root, asset.clips), material };
}

/** 片段播放器：维护一个循环底片段 + 可叠加的一次性片段（攻击 / 冲刺 / 受击 / Boss 怒吼） */
export class ActorAnimator {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private loop: THREE.AnimationAction | null = null;
  private loopName = "";
  private oneShot: THREE.AnimationAction | null = null;
  private oneShotLeft = 0;
  private lastFade = 0.14;

  constructor(root: THREE.Object3D, clips: Map<string, THREE.AnimationClip>) {
    this.mixer = new THREE.AnimationMixer(root);
    for (const [name, clip] of clips) {
      this.actions.set(name, this.mixer.clipAction(clip));
    }
  }

  has(name: string): boolean {
    return this.actions.has(name);
  }

  /** 当前是否正在播放一次性片段 */
  get busy(): boolean {
    return this.oneShot !== null;
  }

  get currentLoop(): string {
    return this.loopName;
  }

  /** 切换循环底片段（相同片段只更新时间倍率） */
  setLoop(name: string, timeScale = 1, fade = 0.14): void {
    const a = this.actions.get(name);
    if (!a) return;
    if (this.loop === a) {
      a.timeScale = timeScale;
      return;
    }
    const prev = this.loop;
    this.loop = a;
    this.loopName = name;
    this.lastFade = fade;
    a.reset();
    a.setLoop(THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = false;
    a.timeScale = timeScale;
    a.play();
    if (this.oneShot) {
      // 一次性片段还在播：底片段先静音待命，等一次性结束后再淡入
      a.setEffectiveWeight(0);
    } else {
      a.fadeIn(fade);
      if (prev) prev.fadeOut(fade);
    }
  }

  /** 播放一次性片段，返回该片段（按 timeScale 缩放后）的时长秒数 */
  playOnce(name: string, timeScale = 1, fade = 0.06): number {
    const a = this.actions.get(name);
    if (!a) return 0;
    if (this.oneShot && this.oneShot !== a) this.oneShot.fadeOut(fade);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    a.timeScale = timeScale;
    a.play();
    a.fadeIn(fade);
    if (this.loop) this.loop.fadeOut(fade);
    this.oneShot = a;
    const dur = a.getClip().duration / Math.max(0.05, timeScale);
    this.oneShotLeft = dur;
    return dur;
  }

  /** 清空播放状态（单位回池复用时调用） */
  reset(): void {
    this.mixer.stopAllAction();
    this.loop = null;
    this.loopName = "";
    this.oneShot = null;
    this.oneShotLeft = 0;
  }

  update(dt: number): void {
    this.mixer.update(dt);
    if (this.oneShot) {
      this.oneShotLeft -= dt;
      if (this.oneShotLeft <= 0) {
        const fade = Math.max(0.08, this.lastFade);
        this.oneShot.fadeOut(fade);
        this.oneShot = null;
        if (this.loop) this.loop.fadeIn(fade);
      }
    }
  }
}
