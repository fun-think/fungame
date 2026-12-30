/** 动态实体渲染：ComfyUI 主角（骨骼动画状态机）、敌人、金币与道具。全部逐帧直接读引擎，不触发 React 重渲染。 */
import { useAnimations, useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RUN_SPEED } from "../game/constants";
import { getEngine } from "../game/session";
import type { LevelDef } from "../game/levels";
import { MODELS, TintedModel } from "./assets";

const yawFor = (dir: number): number => (dir > 0 ? Math.PI / 2 - 0.34 : -Math.PI / 2 + 0.34);
const approachAngle = (cur: number, target: number, k: number): number => {
  let d = target - cur;
  d = ((d + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return cur + d * k;
};

// 主角：hero.glb + hero_anims.glb（7 段重定向动画）

export function PlayerView() {
  const { scene } = useGLTF(MODELS.hero);
  const { animations } = useGLTF(MODELS.heroAnims);
  const root = useRef<THREE.Group>(null);
  const modelRef = useRef<THREE.Group>(null);
  const { actions } = useAnimations(animations, modelRef);

  const hero = useMemo(() => {
    // 骨骼网格不能直接 Object3D.clone（骨架仍指向原骨骼），单实例直接使用加载的场景
    const mats: THREE.MeshStandardMaterial[] = [];
    scene.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = true;
        node.receiveShadow = false;
        node.frustumCulled = false;
        if (node.material instanceof THREE.MeshStandardMaterial) {
          const m = node.material.clone();
          m.metalness = Math.min(m.metalness ?? 0, 0.1);
          m.roughness = Math.max(m.roughness ?? 0.6, 0.55);
          mats.push(m);
          node.material = m;
        }
      }
    });
    return { scene, mats };
  }, [scene]);

  useEffect(
    () => () => {
      hero.mats.forEach((m) => m.dispose());
    },
    [hero],
  );

  const state = useRef({ current: "", lockUntil: 0, prevGround: true, prevGrow: 0, starHue: 0 });

  useEffect(() => {
    const s = state.current;
    for (const [name, a] of Object.entries(actions)) {
      if (!a) continue;
      if (name === "Jump_Start" || name === "Jump_Land" || name === "Hit_A" || name === "Death_A") {
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = true;
      } else {
        a.setLoop(THREE.LoopRepeat, Infinity);
      }
    }
    s.current = "Idle_A";
    actions["Idle_A"]?.reset().play();
    return () => {
      Object.values(actions).forEach((a) => a?.stop());
    };
  }, [actions]);

  useFrame((_, rawDt) => {
    const e = getEngine();
    const g = root.current;
    const inner = modelRef.current;
    if (!e || !g || !inner) return;
    const dt = Math.min(rawDt, 0.05);
    const p = e.player;
    const s = state.current;
    const now = performance.now();

    g.position.set(p.x, p.y, 0.05);
    g.rotation.y = approachAngle(g.rotation.y, yawFor(p.facing), 1 - Math.exp(-16 * dt));

    // 体型 / 落地挤压 / 变大脉冲
    const base = p.big ? 1.06 : 0.72;
    g.scale.x += (base - g.scale.x) * Math.min(1, dt * 12);
    const sy = 1 - 0.16 * p.landPulse + 0.1 * Math.sin(p.growPulse * Math.PI);
    const sx = 1 + 0.1 * p.landPulse - 0.05 * Math.sin(p.growPulse * Math.PI);
    inner.scale.set(g.scale.x * sx, g.scale.x * sy, g.scale.x * sx);

    // 无敌闪烁
    const blink = p.invuln > 0 && p.star <= 0 && p.anim !== "dead";
    inner.visible = !blink || Math.floor(now / 70) % 2 === 0;

    // 星铃无敌：彩虹自发光
    if (p.star > 0) {
      s.starHue = (s.starHue + dt * 1.6) % 1;
      const col = new THREE.Color().setHSL(s.starHue, 0.95, 0.6);
      for (const m of hero.mats) {
        m.emissiveMap = m.map;
        m.emissive.copy(col);
        m.emissiveIntensity = 0.55;
      }
    } else if (s.starHue !== -1) {
      s.starHue = -1;
      for (const m of hero.mats) {
        m.emissive.set("#000000");
        m.emissiveIntensity = 0;
      }
    }

    // 动画状态机（与 runner 一致：Jump_Start 快播放完切 Jump_Idle，避免滞空时停在背影后仰帧）
    const play = (name: string, fade = 0.12, timeScale = 1) => {
      if (s.current === name) return;
      const next = actions[name];
      if (!next) return;
      const prev = actions[s.current];
      next.reset().setEffectiveTimeScale(timeScale).fadeIn(fade).play();
      if (prev && prev !== next) prev.fadeOut(fade);
      s.current = name;
    };

    if (p.anim === "dead") {
      play("Death_A", 0.08);
    } else if (now < s.lockUntil) {
      // 落地 / 受击短动作播放中
    } else if (p.anim === "clear") {
      play("Idle_A", 0.15);
    } else if (p.onGround) {
      if (Math.abs(p.vx) > 0.45) {
        play("Running_A", 0.1);
        const run = actions["Running_A"];
        if (run) run.setEffectiveTimeScale(0.55 + (Math.abs(p.vx) / RUN_SPEED) * 0.95);
      } else {
        play("Idle_A");
      }
    } else if (p.vy > 0.4) {
      play("Jump_Start", 0.07, 1.55);
      const js = actions["Jump_Start"];
      if (s.current === "Jump_Start" && js && js.time >= js.getClip().duration - 0.03) play("Jump_Idle", 0.1, 1);
    } else {
      play("Jump_Idle", 0.14, 1);
    }

    // 落地 / 变大 事件 → 单次动作
    if (!s.prevGround && p.onGround && p.anim !== "dead" && p.anim !== "clear") {
      const land = actions["Jump_Land"];
      if (land) {
        const prev = actions[s.current];
        land.reset().fadeIn(0.05).play();
        if (prev && prev !== land) prev.fadeOut(0.05);
        s.current = "Jump_Land";
        s.lockUntil = now + 170;
      }
    }
    if (p.growPulse > s.prevGrow + 0.5 && p.anim !== "dead") {
      const hit = actions["Hit_A"];
      if (hit && p.onGround) {
        const prev = actions[s.current];
        hit.reset().fadeIn(0.05).play();
        if (prev && prev !== hit) prev.fadeOut(0.05);
        s.current = "Hit_A";
        s.lockUntil = now + 300;
      }
    }
    s.prevGround = p.onGround;
    s.prevGrow = p.growPulse;
  });

  return (
    <group ref={root} position={[2.5, 4, 0.05]}>
      <group ref={modelRef}>
        <primitive object={hero.scene} />
      </group>
    </group>
  );
}

// 敌人

const ENEMY_EMISSIVE: Record<string, number> = { sprout: 0.1, shellbug: 0.12, flutter: 0.12, spiky: 0.1 };

function EnemySlot({ index, kind, height }: { index: number; kind: string; height: number }) {
  const group = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  useFrame((state) => {
    const e = getEngine();
    const g = group.current;
    const sp = spin.current;
    if (!e || !g || !sp) return;
    const en = e.enemies.find((x) => x.id === index + 1);
    if (!en || (en.state === "dead" && en.timer <= 0.02)) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const t = state.clock.elapsedTime + index * 1.7;
    g.position.set(en.x, en.y, 0);
    g.rotation.y = approachAngle(g.rotation.y, yawFor(en.dir), 0.25);
    sp.rotation.set(0, 0, 0);
    sp.scale.set(1, 1, 1);
    g.position.y = en.y;

    if (en.state === "flip") {
      sp.rotation.x = t * 9;
      g.position.y = en.y;
      return;
    }
    if (en.state === "dead") {
      const k = Math.min(1, en.timer > 0 ? 1 - en.timer / 0.45 : 1);
      sp.scale.set(1 + k * 0.45, 1 - k * 0.7, 1 + k * 0.3);
      return;
    }
    if (en.kind === "sprout") {
      g.position.y = en.y + Math.abs(Math.sin(t * 7.5)) * 0.07;
      sp.rotation.z = Math.sin(t * 9) * 0.08;
    } else if (en.kind === "shellbug") {
      if (en.state === "shell" || en.state === "shellMove") {
        sp.scale.set(1.06, 0.56, 1.06);
        sp.position.y = 0;
        sp.rotation.z = en.state === "shellMove" ? -en.dir * t * 16 : Math.sin(t * 2.2) * 0.18;
      } else {
        g.position.y = en.y + Math.abs(Math.sin(t * 8)) * 0.05;
        sp.rotation.z = Math.sin(t * 10) * 0.07;
      }
    } else if (en.kind === "flutter") {
      g.position.y = en.y + Math.sin(t * 7) * 0.05;
      sp.rotation.z = Math.sin(t * 13) * 0.16;
    } else if (en.kind === "spiky") {
      sp.rotation.z = -en.dir * t * 3.2;
    }
  });

  const path = MODELS[kind as keyof typeof MODELS] ?? MODELS.sprout;
  return (
    <group ref={group} position={[0, -50, 0]} visible={false}>
      <group ref={spin} position={[0, height * 0.45, 0]}>
        <TintedModel path={path} position={[0, -height * 0.45, 0]} emissive={ENEMY_EMISSIVE[kind] ?? 0.1} />
      </group>
    </group>
  );
}

export function EnemyViews({ level }: { level: LevelDef }) {
  return (
    <>
      {level.spawns.map((s, i) => {
        const h = s.kind === "shellbug" ? 0.72 : s.kind === "flutter" ? 0.95 : s.kind === "spiky" ? 0.86 : 0.86;
        return <EnemySlot key={i} index={i} kind={s.kind} height={h} />;
      })}
    </>
  );
}

// 静态金币（ComfyUI 四叶金币）池：只显示镜头附近的未拾取金币

const COIN_POOL = 14;

export function CoinViews() {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame((state) => {
    const e = getEngine();
    if (!e) return;
    const cam = state.camera;
    const t = state.clock.elapsedTime;
    const half = cam instanceof THREE.PerspectiveCamera ? 13 : 14;
    let slot = 0;
    for (let i = 0; i < e.coins.length && slot < COIN_POOL; i++) {
      const c = e.coins[i];
      if (c.taken || Math.abs(c.x - cam.position.x) > half) continue;
      const g = refs.current[slot];
      if (!g) continue;
      g.visible = true;
      g.position.set(c.x, c.y + Math.sin(t * 2.4 + c.x) * 0.08, 0.1);
      g.rotation.y = t * 3.4 + i * 0.7;
      slot++;
    }
    for (; slot < COIN_POOL; slot++) {
      const g = refs.current[slot];
      if (g) g.visible = false;
    }
  });
  return (
    <>
      {Array.from({ length: COIN_POOL }, (_, i) => (
        <group
          key={i}
          ref={(r) => {
            refs.current[i] = r;
          }}
          visible={false}
        >
          <TintedModel path={MODELS.coin} scale={1.0} emissive={0.55} emissiveColor="#ffd257" />
        </group>
      ))}
    </>
  );
}

// 道具：星苹果 / 星铃 / 顶砖弹出的金币

const ITEM_POOLS: Record<string, number> = { fruit: 4, bell: 2, coinPop: 4 };

export function ItemViews() {
  const pools = useRef<Record<string, (THREE.Group | null)[]>>({ fruit: [], bell: [], coinPop: [] });
  useFrame((state) => {
    const e = getEngine();
    if (!e) return;
    const t = state.clock.elapsedTime;
    const used: Record<string, number> = { fruit: 0, bell: 0, coinPop: 0 };
    for (const it of e.items) {
      if (it.remove) continue;
      const pool = pools.current[it.kind];
      if (!pool) continue;
      const idx = used[it.kind]++;
      const g = pool[idx];
      if (!g) continue;
      g.visible = true;
      if (it.kind === "coinPop") {
        g.position.set(it.x, it.y, 0.15);
        g.rotation.y = t * 16;
      } else {
        g.position.set(it.x, it.y + Math.sin(t * 3 + idx) * 0.05, 0.1);
        g.rotation.y = it.kind === "bell" ? t * 2.2 : Math.sin(t * 2.4 + idx) * 0.5;
      }
    }
    for (const kind of Object.keys(pools.current)) {
      const pool = pools.current[kind];
      for (let i = used[kind] ?? 0; i < pool.length; i++) {
        const g = pool[i];
        if (g) g.visible = false;
      }
    }
  });
  return (
    <>
      {Array.from({ length: ITEM_POOLS.fruit }, (_, i) => (
        <group
          key={`fruit-${i}`}
          ref={(r) => {
            pools.current.fruit[i] = r;
          }}
          visible={false}
        >
          <TintedModel path={MODELS.fruit} emissive={0.16} />
        </group>
      ))}
      {Array.from({ length: ITEM_POOLS.bell }, (_, i) => (
        <group
          key={`bell-${i}`}
          ref={(r) => {
            pools.current.bell[i] = r;
          }}
          visible={false}
        >
          <TintedModel path={MODELS.bell} emissive={0.5} emissiveColor="#ffd257" />
        </group>
      ))}
      {Array.from({ length: ITEM_POOLS.coinPop }, (_, i) => (
        <group
          key={`cpop-${i}`}
          ref={(r) => {
            pools.current.coinPop[i] = r;
          }}
          visible={false}
        >
          <TintedModel path={MODELS.coin} scale={0.85} emissive={0.55} emissiveColor="#ffd257" />
        </group>
      ))}
    </>
  );
}
