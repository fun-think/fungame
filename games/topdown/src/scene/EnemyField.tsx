import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";
import type { Enemy } from "../game/world";
import { createActorInstance, type ActorAnimator, type ActorAsset } from "./actors";
import { shadowTexture } from "./textures";

const SHADOW_CAPACITY = 320;

/** 敌人渲染池：每个敌人复用一份带独立骨架的 SkinnedMesh 克隆 + AnimationMixer */
interface Unit {
  root: THREE.Object3D;
  anim: ActorAnimator;
  mat: THREE.MeshStandardMaterial;
  seen: number;
  /** 下一次允许触发攻击/施法的时间（秒，逐单位倒计时） */
  attackCd: number;
  castCd: number;
  prevTelegraph: number;
  /** 动画速度微抖动，避免整群同步机械感 */
  jitter: number;
}

const C_WHITE = new THREE.Color("#ffffff");
const C_ELITE = new THREE.Color("#ffe9b8");
const C_ENRAGED = new THREE.Color("#ff5a36");

/**
 * 敌群渲染：池化骨骼动画单位（SkeletonUtils 克隆的 SkinnedMesh + 每单位 AnimationMixer），
 * 根据敌人状态机切换 idle / run / walk / fly / attack / cast / roar 片段；
 * 影子仍用单个 InstancedMesh 圆片批量绘制。
 */
export function EnemyField({ kind, actor }: { kind: EnemyKindLike; actor: ActorAsset }) {
  const dummy = useMemo(() => {
    const o = new THREE.Object3D();
    o.rotation.order = "YXZ";
    return o;
  }, []);

  const pool = useMemo(() => {
    const container = new THREE.Group();
    const make = (): Unit => {
      const inst = createActorInstance(actor);
      inst.root.visible = false;
      container.add(inst.root);
      return {
        root: inst.root,
        anim: inst.animator,
        mat: inst.material,
        seen: 0,
        attackCd: 0,
        castCd: 0,
        prevTelegraph: 0,
        jitter: 1,
      };
    };
    return {
      container,
      make,
      byEnemy: new Map<Enemy, Unit>(),
      free: [] as Unit[],
      stamp: 0,
    };
  }, [actor]);

  const shadows = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const mat = new THREE.MeshBasicMaterial({
      map: shadowTexture(),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      color: "#000000",
    });
    const shadowMesh = new THREE.InstancedMesh(geo, mat, SHADOW_CAPACITY);
    shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    shadowMesh.frustumCulled = false;
    shadowMesh.count = 0;
    return shadowMesh;
  }, []);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const t = state.clock.elapsedTime;
    const px = world.player.x;
    const pz = world.player.z;
    const enemies = world.enemies;
    const height = actor.def.targetHeight;
    const hover = actor.hover;
    const forward = actor.def.forward;
    const glow = actor.def.glow ?? 0.22;
    const { byEnemy, free, stamp } = pool;
    pool.stamp = stamp + 1;
    const mark = pool.stamp;
    let sn = 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.alive || e.kind !== kind) continue;

      let u = byEnemy.get(e);
      if (!u) {
        u = free.pop() ?? pool.make();
        u.attackCd = 0.35 + Math.random() * 1.5;
        u.castCd = 0.9 + Math.random() * 2.4;
        u.prevTelegraph = 0;
        u.jitter = 0.92 + Math.random() * 0.16;
        u.root.visible = true;
        byEnemy.set(e, u);
      }
      u.seen = mark;

      // 出场弹出：ease-out-back
      const spawnDur = e.boss ? 0.9 : e.elite ? 0.45 : 0.32;
      const k = e.spawnT > 0 ? Math.max(0, 1 - e.spawnT / spawnDur) : 1;
      const pop = k >= 1 ? 1 : 1 + 1.6 * (k - 1) ** 3 + 0.6 * (k - 1) ** 2;
      const eliteScale = e.elite ? 1.18 : 1;
      const s = height * eliteScale * Math.max(0.02, pop);

      const face = Math.atan2(px - e.x, pz - e.z) - forward;
      const wob = e.wobble;
      let y: number;
      let rollZ = 0;
      if (kind === "swarmer") {
        // 飞行单位：整体浮空起伏 + 轻微侧倾（扇翼交给 fly 片段）
        y = hover + Math.sin(t * 2.8 + wob) * 0.1;
        rollZ = Math.sin(t * 4.2 + wob) * 0.12;
      } else if (e.boss) {
        y = hover * 0.7 + Math.sin(t * 2.0 + wob) * 0.025;
      } else {
        y = Math.sin(t * 2.0 + wob) * 0.012;
      }

      u.root.position.set(e.x, y, e.z);
      u.root.rotation.set(0, face, rollZ);
      u.root.scale.setScalar(s);

      // ------------------------------------------------ 骨骼动画状态机
      const spawning = e.spawnT > 0;
      const dist = Math.hypot(px - e.x, pz - e.z);
      u.attackCd = Math.max(0, u.attackCd - dt);
      u.castCd = Math.max(0, u.castCd - dt);
      const anim = u.anim;
      const speed = e.boss && e.enraged ? 1.22 : e.elite ? 1.1 : 1;

      if (spawning) {
        anim.setLoop(kind === "swarmer" ? "fly" : "idle", kind === "swarmer" ? 1.15 * u.jitter : 1.0);
      } else if (kind === "swarmer") {
        anim.setLoop("fly", 1.15 * u.jitter);
      } else if (kind === "warden") {
        anim.setLoop("move", 0.95 * u.jitter);
      } else if (kind === "brute") {
        anim.setLoop("walk", 0.95 * u.jitter);
      } else if (kind === "boss") {
        anim.setLoop("walk", (e.enraged ? 1.25 : 0.95) * u.jitter);
      } else {
        anim.setLoop("run", 1.12 * u.jitter);
      }

      if (!spawning) {
        if (kind === "boss") {
          if (e.telegraph > 0 && u.prevTelegraph <= 0) {
            // telegraph 期间完整播完 roar（起身展翼 → 下砸怒吼），与落地重砸同步
            const total = e.enraged ? 0.9 : 1.05;
            anim.playOnce("roar", 26 / 24 / total, 0.1);
          }
        } else if (!anim.busy) {
          if (kind === "crawler" && dist < 1.9 && u.attackCd <= 0) {
            anim.playOnce("attack", 1.05 * speed, 0.06);
            u.attackCd = 2.6 + Math.random() * 2.4;
          } else if (kind === "swarmer" && dist < 3.2 && u.attackCd <= 0) {
            anim.playOnce("attack", 1.0 * speed, 0.06);
            u.attackCd = 2.4 + Math.random() * 2.0;
          } else if (kind === "brute" && dist < 3.0 && u.attackCd <= 0) {
            anim.playOnce("attack", 0.85 * speed, 0.08);
            u.attackCd = 2.8 + Math.random() * 2.2;
          } else if (kind === "warden" && dist < 11 && u.castCd <= 0) {
            anim.playOnce("cast", 0.85 * speed, 0.1);
            u.castCd = 4.4 + Math.random() * 2.6;
          }
        }
      }
      u.prevTelegraph = e.telegraph;
      anim.update(dt);

      // 受击闪白 / 精英暖金 / Boss 狂暴泛红
      let cr = 1;
      let cg = 1;
      let cb = 1;
      let em = glow;
      let tint = C_WHITE;
      if (e.elite) {
        cr = 1.16;
        cg = 1.06;
        cb = 0.82;
        em = glow + 0.08;
        tint = C_ELITE;
      }
      if (e.boss && e.enraged) {
        cr = 1.4;
        cg = 0.62;
        cb = 0.5;
        em = glow + 0.18;
        tint = C_ENRAGED;
      }
      if (e.flash > 0) {
        const f = Math.min(1, e.flash);
        cr += f * 2.3;
        cg += f * 2.1;
        cb += f * 1.9;
        em += f * 1.5;
        tint = C_WHITE;
      }
      const mat = u.mat;
      mat.color.setRGB(cr, cg, cb);
      mat.emissive.copy(tint);
      mat.emissiveIntensity = em;

      if (sn < SHADOW_CAPACITY) {
        dummy.position.set(e.x, 0.035, e.z);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        const ss = e.radius * 3.1 * (hover > 0 ? 0.8 : 1);
        dummy.scale.set(ss, ss, ss);
        dummy.updateMatrix();
        shadows.setMatrixAt(sn, dummy.matrix);
        sn++;
      }
    }

    // 回收本帧未出现的单位（阵亡 / 换局）
    for (const [enemy, u] of byEnemy) {
      if (u.seen !== mark) {
        byEnemy.delete(enemy);
        u.root.visible = false;
        u.anim.reset();
        free.push(u);
      }
    }

    shadows.count = sn;
    shadows.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <primitive object={pool.container} />
      <primitive object={shadows} />
    </group>
  );
}

type EnemyKindLike = "crawler" | "swarmer" | "brute" | "warden" | "boss";
