/**
 * 角色实例与骨骼动画播放器：SkeletonUtils.clone 重建独立骨架，
 * AnimationMixer 播放 Blender 烘焙的 clip（idle / walk / run / attack / shoot ...）。
 */
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { ActorAsset } from "./library";

export interface ActorInstance {
  /** 克隆出的场景根（自带独立骨架与材质），脚底在原点、默认朝 +Z */
  root: THREE.Object3D;
  animator: ActorAnimator;
  material: THREE.MeshStandardMaterial;
}

/** 克隆一个可独立播放骨骼动画的角色实例，并按目标身高缩放 */
export function spawnActor(assetData: ActorAsset, height: number): ActorInstance {
  const root = cloneSkeleton(assetData.template);
  const material = assetData.material.clone();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = material;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  root.scale.setScalar(height);
  return { root, animator: new ActorAnimator(root, assetData.clips, material, assetData.glow), material };
}

/** 片段播放器：维护一个循环底片段 + 可叠加的一次性片段（攻击 / 砸地 / 发射等） */
export class ActorAnimator {
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  private loop: THREE.AnimationAction | null = null;
  private loopName = "";
  private oneShot: THREE.AnimationAction | null = null;
  private oneShotLeft = 0;
  private lastFade = 0.14;
  private material: THREE.MeshStandardMaterial;
  private baseGlow: number;
  private flashLevel = 0;

  constructor(
    root: THREE.Object3D,
    clips: Map<string, THREE.AnimationClip>,
    material: THREE.MeshStandardMaterial,
    glow: number,
  ) {
    this.mixer = new THREE.AnimationMixer(root);
    this.material = material;
    this.baseGlow = glow;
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
    const action = this.actions.get(name);
    if (!action) return;
    if (this.loop === action) {
      action.timeScale = timeScale;
      return;
    }
    const prev = this.loop;
    this.loop = action;
    this.loopName = name;
    this.lastFade = fade;
    // 已在播放（或淡出中）的循环片段不再 reset，避免来回切换时动画被反复拨回第 0 帧而“卡住不动”
    if (!action.isRunning()) {
      action.reset();
      action.play();
    } else if (action.paused) {
      action.paused = false;
    }
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = false;
    action.timeScale = timeScale;
    if (this.oneShot) {
      // 一次性片段还在播：新旧底片段都静音待命，播完后再由 update() 淡入当前底片段
      action.setEffectiveWeight(0);
      if (prev) prev.setEffectiveWeight(0);
    } else {
      action.fadeIn(fade);
      if (prev) prev.fadeOut(fade);
    }
  }

  /** 播放一次性片段，返回缩放后的时长（秒） */
  playOnce(name: string, timeScale = 1, fade = 0.06): number {
    const action = this.actions.get(name);
    if (!action) return 0;
    if (this.oneShot && this.oneShot !== action) this.oneShot.fadeOut(fade);
    action.reset();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.timeScale = timeScale;
    action.play();
    action.fadeIn(fade);
    if (this.loop) this.loop.fadeOut(fade);
    this.oneShot = action;
    const dur = action.getClip().duration / Math.max(0.05, timeScale);
    this.oneShotLeft = dur;
    return dur;
  }

  /** 受击闪白：level 0..1，之后自动衰减 */
  flash(level = 1): void {
    this.flashLevel = Math.max(this.flashLevel, level);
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
    if (this.flashLevel > 0 || this.material.emissiveIntensity !== this.baseGlow) {
      this.flashLevel = Math.max(0, this.flashLevel - dt * 5.5);
      this.material.emissiveIntensity = this.baseGlow + this.flashLevel * 1.6;
    }
  }
}
