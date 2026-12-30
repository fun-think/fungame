/** 敌人渲染：6 种骨骼机体（蒙皮 GLB + Idle/Move/攻击/受击倒地 骨骼剪辑）与 2 种程序化机体（浮游炮 / 自爆虫）实例池、状态驱动动画切换与自发光（受击闪白 / 前摇警示 / 精英金边 / Boss 二阶段）。 */
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { ENEMIES, RULES } from "../game/config";
import { engine } from "../game/engine";
import type { EnemyAIState, EnemyState, EnemyType } from "../game/types";
import { cloneModel, cloneSkinnedModel, MODELS } from "./assets";

type RiggedName = "striker" | "gunner" | "bulwark" | "sentinel" | "reaper" | "core";
type PlainName = "wisp" | "crawler";

/** 带骨骼动画的机体；wisp / crawler 没有骨架，保留程序化变形。 */
const RIGGED: Record<EnemyType, RiggedName | null> = {
  striker: "striker",
  gunner: "gunner",
  bulwark: "bulwark",
  wisp: null,
  crawler: null,
  sentinel: "sentinel",
  reaper: "reaper",
  core: "core",
};

/** 进入 AI 攻击状态时播放的剪辑；recover 阶段让一次性剪辑继续播完再交还 Idle/Move。 */
const ENTER_CLIP: Record<RiggedName, Partial<Record<EnemyAIState, { clip: string; once: boolean }>>> = {
  striker: { windup: { clip: "Attack", once: true } },
  gunner: {
    aim: { clip: "Aim", once: true },
    burst: { clip: "Fire", once: false },
  },
  bulwark: { windup: { clip: "Attack", once: true } },
  sentinel: {
    aim: { clip: "Aim", once: true },
    burst: { clip: "Fire", once: false },
    windup: { clip: "Slam", once: true },
    cast: { clip: "Cast", once: true },
  },
  reaper: {
    aim: { clip: "Dash", once: true },
    windup: { clip: "Spin", once: true },
    cast: { clip: "Cast", once: true },
  },
  core: {
    aim: { clip: "Ring", once: true },
    burst: { clip: "Ring", once: true },
    windup: { clip: "Orbs", once: true },
    cast: { clip: "Cast", once: true },
  },
};

interface Instance {
  root: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction>;
  clip: string;
  once: boolean;
  lastState: EnemyAIState | "";
  dead: boolean;
}

const k01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** 切换骨骼剪辑并淡入淡出；同一循环剪辑只更新播放速度，同一一次性剪辑不重播。 */
function startAction(inst: Instance, name: string, once: boolean, fade: number, timeScale: number): void {
  const next = inst.actions[name];
  if (!next) return;
  if (inst.clip === name) {
    if (!once) next.timeScale = timeScale;
    return;
  }
  const prev = inst.clip ? inst.actions[inst.clip] : null;
  next.reset();
  next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  next.clampWhenFinished = once;
  next.timeScale = timeScale;
  next.enabled = true;
  next.setEffectiveWeight(1);
  next.play();
  if (prev && prev !== next) next.crossFadeFrom(prev, fade, false);
  inst.clip = name;
  inst.once = once;
}

/** Idle / Move 循环：按实际移动速度切换并调节步频。 */
function locomotion(inst: Instance, e: EnemyState, w: number): void {
  if (RIGGED[e.type] === "core" || w < 0.12) {
    startAction(inst, "Idle", false, 0.18, 1);
  } else {
    startAction(inst, "Move", false, 0.18, 0.6 + 0.75 * w);
  }
}

function actionFinished(act: THREE.AnimationAction): boolean {
  return act.paused || act.time >= act.getClip().duration - 1e-3;
}

export function EnemyRig() {
  const strikerGltf = useGLTF(MODELS.striker);
  const gunnerGltf = useGLTF(MODELS.gunner);
  const bulwarkGltf = useGLTF(MODELS.bulwark);
  const wispGltf = useGLTF(MODELS.wisp);
  const crawlerGltf = useGLTF(MODELS.crawler);
  const sentinelGltf = useGLTF(MODELS.sentinel);
  const reaperGltf = useGLTF(MODELS.reaper);
  const coreGltf = useGLTF(MODELS.core);
  const rigged = { striker: strikerGltf, gunner: gunnerGltf, bulwark: bulwarkGltf, sentinel: sentinelGltf, reaper: reaperGltf, core: coreGltf };
  const plain = { wisp: wispGltf, crawler: crawlerGltf };
  const container = useRef<THREE.Group>(null);
  const pool = useRef<Map<number, Instance>>(new Map());

  useEffect(() => {
    const map = pool.current;
    const box = container.current;
    return () => {
      for (const inst of map.values()) {
        inst.mixer?.stopAllAction();
        for (const m of inst.mats) m.dispose();
        box?.remove(inst.root);
      }
      map.clear();
    };
  }, []);

  useFrame((_, delta) => {
    const box = container.current;
    if (!box) return;
    const dt = Math.min(0.05, delta);
    const t = engine.time;
    const seen = new Set<number>();

    for (const e of engine.enemies) {
      seen.add(e.id);
      let inst = pool.current.get(e.id);
      if (!inst) {
        const root = new THREE.Group();
        const rn = RIGGED[e.type];
        let body: THREE.Group;
        let mixer: THREE.AnimationMixer | null = null;
        const actions: Record<string, THREE.AnimationAction> = {};
        if (rn) {
          const g = rigged[rn];
          body = cloneSkinnedModel(rn, g.scene, true);
          mixer = new THREE.AnimationMixer(body);
          for (const clip of g.animations) actions[clip.name] = mixer.clipAction(clip);
        } else {
          body = cloneModel(e.type as PlainName, plain[e.type as PlainName].scene, true);
        }
        root.add(body);
        const mats: THREE.MeshStandardMaterial[] = [];
        body.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const m = o.material as THREE.MeshStandardMaterial;
            m.emissive = new THREE.Color(0x000000);
            m.emissiveMap = m.map ?? null;
            m.emissiveIntensity = 0;
            m.needsUpdate = true;
            mats.push(m);
          }
        });
        root.scale.setScalar(0.01);
        box.add(root);
        inst = { root, mats, mixer, actions, clip: "", once: false, lastState: "", dead: false };
        pool.current.set(e.id, inst);
      }

      const { root, mats, mixer } = inst;
      const def = ENEMIES[e.type];
      const id = e.id;
      const w = Math.min(1, Math.hypot(e.vx, e.vz) / Math.max(0.1, def.speed));
      const flashK = e.flash > 0 ? k01(e.flash / 0.14) : 0;
      const lateral = e.vx * Math.cos(e.yaw) - e.vz * Math.sin(e.yaw);
      const rn = RIGGED[e.type];

      // 姿态（每帧从零累加）：位置偏移 / 欧拉角（YXZ）/ 缩放
      let px = e.x;
      let py = e.y;
      let pz = e.z;
      let rx = 0;
      let ry = e.yaw;
      let rz = 0;
      let sx = 1;
      let sy = 1;
      let sz = 1;

      // ---- 骨骼动画状态机（6 种带骨架机体） ----
      if (mixer) {
        if (e.dead) {
          if (!inst.dead) {
            inst.dead = true;
            startAction(inst, "Death", true, 0.06, 1);
          }
        } else if (!inst.dead) {
          if (inst.lastState !== e.state) {
            inst.lastState = e.state;
            const enter = ENTER_CLIP[rn!][e.state];
            if (enter) {
              // 同一剪辑连续（主脑 aim→burst 都是 Ring）时不重播
              if (inst.clip !== enter.clip) startAction(inst, enter.clip, enter.once, enter.once ? 0.09 : 0.05, 1);
              else if (!enter.once) inst.actions[enter.clip].timeScale = 1;
            } else if (e.state === "move" || e.state === "chase") {
              locomotion(inst, e, w);
            } else if (e.state === "recover" && !inst.once) {
              locomotion(inst, e, w);
            }
          }
          if (inst.once) {
            const act = inst.actions[inst.clip];
            const settled = e.state === "recover" || e.state === "move" || e.state === "chase";
            if (act && settled && actionFinished(act)) locomotion(inst, e, w);
          } else if (inst.clip === "Idle" || inst.clip === "Move") {
            locomotion(inst, e, w);
          }
        }
        mixer.update(dt);
      } else if (!e.dead) {
        // ---- 程序化动画：浮游炮 / 自爆虫 ----
        switch (e.type) {
          case "wisp": {
            const ph = t * 2.6 + id * 2.1;
            py += Math.sin(ph) * 0.12;
            rz += Math.sin(ph * 0.7) * 0.08;
            rz += Math.max(-0.25, Math.min(0.25, lateral * 0.06));
            const fwd = -(e.vx * Math.sin(e.yaw) + e.vz * Math.cos(e.yaw));
            rx += Math.max(-0.2, Math.min(0.2, fwd * 0.05));
            if (e.state === "aim") {
              const k = 1 - k01(e.stateT / def.aimTime);
              const s = 1 + 0.14 * k;
              sx *= s;
              sy *= s;
              sz *= s;
              rz += Math.sin(t * 50 + id) * 0.05 * k;
            }
            if (flashK > 0) rz += Math.sin(t * 80 + id) * flashK * 0.1;
            break;
          }
          case "crawler": {
            const ph = t * 16 + id * 1.9;
            ry += Math.sin(ph * 0.7) * 0.22 * w;
            py += Math.abs(Math.sin(ph)) * 0.05 * w;
            rz += Math.sin(ph * 0.7) * 0.12 * w;
            if (e.state === "windup") {
              const k = 1 - k01(e.stateT / def.windup);
              const s = 1 + 0.32 * k;
              sx *= s;
              sy *= s;
              sz *= s;
              py += 0.03 * k;
              ry += Math.sin(t * 70 + id) * 0.12 * k;
              rz += Math.sin(t * 63 + id) * 0.08 * k;
            }
            break;
          }
          default:
            break;
        }
      }

      // 重装兵破盾后的歪斜（骨骼剪辑之外的常驻姿态偏移）
      if (rn === "bulwark" && e.shieldBroken && !e.dead) {
        rz += 0.12;
        py -= 0.04;
      }

      // 入场缩放 / 精英放大 / 倒地淡出
      const pop = 1 - Math.pow(1 - Math.min(1, e.spawnT), 3);
      const eliteS = e.elite ? RULES.eliteScale : 1;
      let deadRot = 0;
      let deadDrop = 0;
      let deadScale = 1;
      if (e.dead) {
        const dur = e.type === "sentinel" ? 1.1 : 0.55;
        const k = 1 - k01(e.deadT / dur);
        if (!rn) {
          // 无骨骼机体：整体后仰倒地；骨骼机体由 Death 剪辑完成倒地
          deadRot = -Math.min(1, k * 2.0) * 1.2;
          deadDrop = -k * (e.type === "sentinel" ? 0.45 : 0.15);
        }
        deadScale = k > 0.6 ? Math.max(0, 1 - (k - 0.6) / 0.4) : 1;
      }
      const base = pop * eliteS * deadScale;
      root.position.set(px, py + deadDrop, pz);
      root.rotation.set(rx + deadRot, ry, rz, "YXZ");
      root.scale.set(Math.max(0.001, base * sx), Math.max(0.001, base * sy), Math.max(0.001, base * sz));

      // 自发光：受击闪白 > 入场 > 前摇 / 蓄力警示 > 精英金边 > Boss 二阶段
      let em = 0;
      let color = 0xffffff;
      const telegraph =
        !e.dead &&
        (((e.type === "striker" || e.type === "bulwark") && e.state === "windup") ||
          ((e.type === "gunner" || e.type === "wisp") && e.state === "aim") ||
          (e.type === "gunner" && e.state === "burst") ||
          (e.type === "crawler" && e.state === "windup") ||
          (e.type === "sentinel" && (e.state === "aim" || e.state === "burst" || e.state === "cast" || e.state === "windup")) ||
          (e.type === "reaper" && (e.state === "aim" || e.state === "windup" || e.state === "cast")) ||
          (e.type === "core" && (e.state === "aim" || e.state === "burst" || e.state === "cast" || e.state === "windup")));
      if (e.flash > 0) {
        em = flashK * 2.2;
        color = 0xffffff;
      } else if (!e.dead && e.spawnT < 0.4) {
        em = (1 - e.spawnT / 0.4) * 1.8;
        color = 0x7fe9ff;
      } else if (telegraph) {
        const rate = e.type === "crawler" ? 55 : 34;
        em = (0.55 + 0.45 * Math.sin(t * rate + id)) * 1.7;
        color = e.type === "wisp" || e.type === "core" ? 0xc9a8ff : e.type === "reaper" ? 0xff6a3a : e.type === "sentinel" ? 0xff5f2a : 0xff8a3a;
      } else if (e.elite) {
        em = 0.24 + 0.08 * Math.sin(t * 4 + id);
        color = 0xffc44d;
      } else if (e.type === "sentinel" && e.phase2) {
        em = 0.4 + 0.22 * Math.sin(t * 6);
        color = 0xff5f3a;
      } else if (e.type === "reaper" && e.phase2) {
        em = 0.42 + 0.24 * Math.sin(t * 7);
        color = 0xff5f3a;
      } else if (e.type === "core" && e.phase2) {
        em = 0.45 + 0.25 * Math.sin(t * 5.2);
        color = 0xff5f8f;
      } else if (e.type === "sentinel" && !e.dead) {
        em = 0.12 + 0.08 * Math.sin(t * 2.4);
        color = 0x4fd8ff;
      } else if (e.type === "reaper" && !e.dead) {
        em = 0.14 + 0.08 * Math.sin(t * 3.2);
        color = 0xff8a3a;
      } else if (e.type === "core" && !e.dead) {
        em = 0.16 + 0.1 * Math.sin(t * 2.0);
        color = 0xb78bff;
      }
      for (const m of mats) {
        if (em > 0.01) {
          m.emissive.setHex(color);
          m.emissiveIntensity = em;
        } else {
          m.emissiveIntensity = 0;
        }
      }
    }

    for (const [id, inst] of pool.current) {
      if (seen.has(id)) continue;
      inst.mixer?.stopAllAction();
      box.remove(inst.root);
      for (const m of inst.mats) m.dispose();
      pool.current.delete(id);
    }
  });

  return <group ref={container} />;
}
