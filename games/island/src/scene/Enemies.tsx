/** 敌方角色：黑鳍帮巡逻兵 / 重装兵 / 狙击手 / 军阀铁鲨。
 *  模型、头盔、武器与动作均来自 Human Soldier Animations 2.0 FREE（Kevin Iglesias）素材包：
 *  Blender 中将男性 / 女性士兵、头盔与步枪 / 火箭筒 / 长枪合并为蒙皮网格，
 *  按调色板贴图区分兵种配色，并把 MilitaryIdle / Walk / Run / Aim / Shoot / Death 动作
 *  烘焙为 6 段同名片段（Idle / Walk / Run / Aim / Shoot / Death）。
 *  按敌人状态机用 AnimationMixer 交叉淡入播放，受击闪光与倒地后的下沉仍由程序处理。 */
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/addons/utils/SkeletonUtils.js";
import { ENEMIES, OUTPOSTS, OUTPOST_ORDER } from "../game/config";
import { getEngine } from "../game/session";
import type { EnemyType } from "../game/types";
import { ENEMY_MODELS, prepareBody, useAllModels } from "./models";
import { makeBlobTexture } from "./textures";

type EnemyClip = "Idle" | "Walk" | "Run" | "Aim" | "Shoot" | "Death";
const CLIP_NAMES: EnemyClip[] = ["Idle", "Walk", "Run", "Aim", "Shoot", "Death"];
/** 动作片段的原生位移速度（米/秒），用于按敌人实际移动速度调整播放速率，减少滑步 */
const WALK_CLIP_SPEED = 1.8;
const RUN_CLIP_SPEED = 4.6;

interface Soldier {
  group: THREE.Group;
  body: THREE.Group;
  mats: THREE.MeshStandardMaterial[];
  mixer: THREE.AnimationMixer | null;
  actions: Partial<Record<EnemyClip, THREE.AnimationAction>>;
  current: EnemyClip | "";
  seeded: boolean;
  /** 上次采样时的引擎时间 / 坐标：引擎按固定 60Hz 步进，必须用引擎时间差估算速度，
   *  不能直接用渲染帧间隔——高刷新率下会出现“隔帧才移动”，速度在 0 与真实值之间跳变，
   *  导致 Walk/Run/Aim/Idle 动作逐帧来回切换而闪烁。 */
  lastEngineT: number;
  lastX: number;
  lastZ: number;
  /** 平滑后的移动速度（米/秒） */
  speed: number;
  lastShotSeq: number;
}

function setClip(m: Soldier, name: EnemyClip, fade = 0.2, once = false): void {
  const next = m.actions[name];
  if (!next || m.current === name) return;
  const prev = m.current ? m.actions[m.current] : undefined;
  next.reset();
  next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  next.clampWhenFinished = once;
  next.timeScale = 1;
  next.setEffectiveWeight(1);
  next.play();
  if (prev && prev !== next) {
    prev.fadeOut(fade);
    next.fadeIn(fade);
  }
  m.current = name;
}

export function Enemies() {
  const gltfs = useAllModels();
  const models = useMemo(() => {
    const blobTex = makeBlobTexture();
    const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.58, toneMapped: false });
    const blobGeo = new THREE.PlaneGeometry(1.55, 1.55);
    // 与引擎相同的敌人创建顺序（增援与 Boss 召唤始终是巡逻兵）
    const types: EnemyType[] = [];
    for (const id of OUTPOST_ORDER) for (const sp of OUTPOSTS[id].enemies) types.push(sp.type);
    for (let i = 0; i < 20; i++) types.push("militia");

    const pools: Record<EnemyType, string[]> = {
      militia: ENEMY_MODELS.militia.map((k) => k as string),
      heavy: ENEMY_MODELS.heavy.map((k) => k as string),
      sniper: ENEMY_MODELS.sniper.map((k) => k as string),
      boss: ENEMY_MODELS.boss.map((k) => k as string),
    };
    const counters: Record<EnemyType, number> = { militia: 0, heavy: 0, sniper: 0, boss: 0 };
    return types.map((type) => {
      const list = pools[type];
      const key = list[counters[type]++ % list.length] as keyof typeof gltfs;
      const gltf = gltfs[key];
      const group = new THREE.Group();
      const body = new THREE.Group();
      const inner = cloneSkeleton(gltf.scene);
      // 素材包角色面向 +Z，而引擎约定 yaw=0 时朝 -Z（前方）
      inner.rotation.y = Math.PI;
      const mats = prepareBody(inner, null);
      body.add(inner);
      group.add(body);
      const blob = new THREE.Mesh(blobGeo, blobMat);
      blob.rotation.x = -Math.PI / 2;
      blob.position.y = 0.04;
      blob.renderOrder = 1;
      group.add(blob);
      const actions: Partial<Record<EnemyClip, THREE.AnimationAction>> = {};
      let mixer: THREE.AnimationMixer | null = null;
      if (gltf.animations.length > 0) {
        mixer = new THREE.AnimationMixer(inner);
        for (const name of CLIP_NAMES) {
          const clip = gltf.animations.find((a) => a.name === name);
          if (clip) actions[name] = mixer.clipAction(clip);
        }
      }
      return { group, body, mats, mixer, actions, current: "", seeded: false, lastEngineT: 0, lastX: 0, lastZ: 0, speed: 0, lastShotSeq: 0 } as Soldier;
    });
  }, [gltfs]);

  useFrame((_, delta) => {
    const e = getEngine();
    const dt = Math.min(0.05, delta);
    for (let i = 0; i < models.length; i++) {
      const m = models[i];
      const en = e?.enemies[i];
      if (!e || !en) {
        m.group.visible = false;
        continue;
      }
      const def = ENEMIES[en.type];
      const dxp = en.x - e.player.x;
      const dzp = en.z - e.player.z;
      const near = dxp * dxp + dzp * dzp < 120 * 120;
      const show = en.dead ? en.deadT < 10 && near : en.active && near;
      m.group.visible = show;
      if (!show) {
        m.seeded = false;
        continue;
      }

      m.group.position.set(en.x, en.y, en.z);
      m.group.rotation.y = en.yaw;
      m.group.scale.setScalar(def.scale);

      if (en.dead) {
        // 倒地动画（一次性，停在最后一帧），随后缓慢下沉
        if (m.current !== "Death") {
          setClip(m, "Death", 0.12, true);
          const act = m.actions.Death;
          if (act) act.timeScale = 1.15;
        }
        const sink = en.deadT > 6 ? Math.min(1.4, (en.deadT - 6) * 0.4) : 0;
        m.group.position.y = en.y - sink;
        m.group.rotation.x = 0;
        for (const mat of m.mats) mat.emissiveIntensity = 0;
        m.mixer?.update(dt);
        continue;
      }

      // 行走速度估计：按引擎固定步进更新，避免渲染帧率 / 刷新率引起的隔帧零速度抖动
      const engineT = e.time;
      let engineDt = engineT - m.lastEngineT;
      if (!m.seeded || engineDt < -1e-4 || engineDt > 0.5) {
        // 首次出现 / 重开一局 / 瞬移：重新建立基准，不把位置跳变当成移动
        m.seeded = true;
        engineDt = 0;
        m.lastX = en.x;
        m.lastZ = en.z;
        m.speed = 0;
        m.lastShotSeq = en.shotSeq;
      }
      if (engineDt > 1e-4) {
        const instSpeed = Math.min(12, Math.hypot(en.x - m.lastX, en.z - m.lastZ) / engineDt);
        // 指数平滑（时间常数约 60ms），消除绕障 / 转向造成的单步速度毛刺
        m.speed += (instSpeed - m.speed) * (1 - Math.exp(-16 * engineDt));
        m.lastX = en.x;
        m.lastZ = en.z;
      }
      m.lastEngineT = engineT;
      const speed = m.speed;

      if (m.mixer) {
        const cur = m.current;
        const shootAct = m.actions.Shoot;
        const shootDone = cur === "Shoot" && (!shootAct || !shootAct.isRunning() || shootAct.time >= shootAct.getClip().duration - 0.05);
        // 开火事件（逐次递增的开火计数，与帧率无关）触发一次 Shoot 动作，播完回到基础状态
        const fired = en.shotSeq !== m.lastShotSeq;
        m.lastShotSeq = en.shotSeq;
        if (fired && cur !== "Shoot" && cur !== "Death" && shootAct) {
          setClip(m, "Shoot", 0.06, true);
        } else if (cur !== "Shoot" || shootDone) {
          // 迟滞阈值：已处于行走 / 奔跑状态时放宽切回条件，避免临界速度下反复重置动作
          const wasMoving = cur === "Walk" || cur === "Run";
          const moving = speed > (wasMoving ? 0.3 : 0.42);
          let target: EnemyClip;
          if (moving) target = speed > (cur === "Run" ? 2.3 : 2.6) ? "Run" : "Walk";
          else target = en.state === "combat" ? "Aim" : "Idle";
          if (cur !== target && (cur !== "Shoot" || shootDone)) setClip(m, target, 0.2);
          const act = m.actions[target];
          if (act && target === "Walk") act.timeScale = THREE.MathUtils.clamp(speed / WALK_CLIP_SPEED, 0.55, 2.0);
          else if (act && target === "Run") act.timeScale = THREE.MathUtils.clamp(speed / RUN_CLIP_SPEED, 0.5, 1.2);
        }
        m.mixer.update(dt);
      }

      // 受击闪光
      for (const mat of m.mats) mat.emissiveIntensity = en.flash * 1.5;
    }
  });

  return (
    <>
      {models.map((m, i) => (
        <primitive key={i} object={m.group} />
      ))}
    </>
  );
}
