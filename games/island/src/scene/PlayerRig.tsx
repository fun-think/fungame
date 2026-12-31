/** 第一人称相机与武器视图模型：菜单环绕镜头、移动 / 开镜 / 后坐 / 换弹 / 切枪动画。
 *  手枪、突击步枪、霰弹枪、狙击步枪与燃烧瓶模型均由本地 ComfyUI 生成
 *  （Z-Image 第一人称视角概念图 → TRELLIS.2 重建），在 Blender 中按相机空间构图烘焙，
 *  自带 Idle / Fire / Reload / Equip 四段根骨骼动画。
 *  网格与手臂已直接摆放在相机空间（相机位于原点、+Y 朝前），无需额外的旋转或偏移。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";
import { PLAYER, WEAPONS, WEAPON_ORDER } from "../game/config";
import { getEngine } from "../game/session";
import { useGameStore } from "../game/store";
import type { WeaponId } from "../game/types";
import { DEBUG } from "./layout";
import { useAllModels, type ModelKey } from "./models";

type GunId = Exclude<WeaponId, "molotov">;
type ClipKey = "idle" | "fire" | "reload" | "equip";

const CLIP_NAMES: Record<ClipKey, string> = { idle: "Idle", fire: "Fire", reload: "Reload", equip: "Equip" };
const GUN_IDS: GunId[] = ["pistol", "rifle", "shotgun", "sniper"];

const GUN_MODEL: Record<GunId, ModelKey> = { pistol: "deagle", rifle: "m4a1s", shotgun: "scorpion", sniper: "uzi" };

interface AnimRig {
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<ClipKey, THREE.AnimationAction>>;
  idle: THREE.AnimationAction;
  current: THREE.AnimationAction;
  oneShot: ClipKey | null;
}

function configureFpScene(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const m = mat as THREE.MeshStandardMaterial;
      if ("metalness" in m) {
        m.metalness = Math.min(m.metalness ?? 0, 0.34);
        m.roughness = Math.max(m.roughness ?? 0.5, 0.48);
        m.envMapIntensity = 0.65;
        m.needsUpdate = true;
      }
    }
  });
}

function makeRig(scene: THREE.Object3D, animations: THREE.AnimationClip[]): AnimRig {
  const mixer = new THREE.AnimationMixer(scene);
  const actions: Partial<Record<ClipKey, THREE.AnimationAction>> = {};
  for (const key of Object.keys(CLIP_NAMES) as ClipKey[]) {
    const clip = animations.find((a) => a.name === CLIP_NAMES[key]);
    if (clip) actions[key] = mixer.clipAction(clip);
  }
  const idle = actions.idle ?? actions.equip ?? actions.fire;
  if (!idle) throw new Error("first-person rig: missing Idle clip");
  idle.setLoop(THREE.LoopRepeat, Infinity);
  idle.play();
  return { mixer, actions, idle, current: idle, oneShot: null };
}

function rigPlay(rig: AnimRig, name: ClipKey, rate = 1, fade = 0.06): void {
  const act = rig.actions[name];
  if (!act) return;
  const prev = rig.current;
  act.reset();
  act.setLoop(THREE.LoopOnce, 1);
  act.clampWhenFinished = true;
  act.timeScale = rate;
  act.setEffectiveWeight(1);
  act.play();
  act.fadeIn(fade);
  if (prev && prev !== act) prev.fadeOut(fade);
  rig.current = act;
  rig.oneShot = name;
}

function rigToIdle(rig: AnimRig, fade = 0.14): void {
  const idle = rig.idle;
  const prev = rig.current;
  idle.enabled = true;
  idle.timeScale = 1;
  idle.setLoop(THREE.LoopRepeat, Infinity);
  if (!idle.isRunning()) idle.play();
  idle.setEffectiveWeight(1);
  idle.fadeIn(fade);
  if (prev && prev !== idle) prev.fadeOut(fade);
  rig.current = idle;
  rig.oneShot = null;
}

function buildWeaponRig(gltf: GLTF): { group: THREE.Group; rig: AnimRig } {
  const scene = gltf.scene;
  configureFpScene(scene);
  const group = new THREE.Group();
  group.add(scene);
  return { group, rig: makeRig(scene, gltf.animations) };
}

export function PlayerRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gltfs = useAllModels();

  const { root, guns, rigs, molotovRig } = useMemo(() => {
    const root = new THREE.Group();
    root.name = "viewmodel";
    const guns = {} as Record<WeaponId, THREE.Group>;
    const rigs = {} as Record<GunId, AnimRig>;

    for (const id of GUN_IDS) {
      const built = buildWeaponRig(gltfs[GUN_MODEL[id]]);
      guns[id] = built.group;
      rigs[id] = built.rig;
    }

    const molotov = buildWeaponRig(gltfs.molotov);
    guns.molotov = molotov.group;
    const molotovRig = molotov.rig;

    for (const id of WEAPON_ORDER) {
      const g = guns[id];
      g.visible = false;
      root.add(g);
    }
    if (DEBUG) {
      const w = window as unknown as { __islandViewmodel?: { root: THREE.Group; guns: Record<WeaponId, THREE.Group>; rigs: Record<GunId, AnimRig>; molotovRig: AnimRig } };
      w.__islandViewmodel = { root, guns, rigs, molotovRig };
    }
    return { root, guns, rigs, molotovRig };
  }, [gltfs]);

  const anim = useMemo(
    () => ({
      ads: 0,
      swayX: 0,
      swayY: 0,
      sprint: 0,
      lastYaw: 0,
      lastPitch: 0,
      init: false,
      prevSlot: "" as WeaponId | "",
      prevAmmo: 0,
      prevReloading: false,
    }),
    [],
  );

  useFrame((state, rawDelta) => {
    const dt = Math.min(0.05, rawDelta);
    const st = useGameStore.getState();
    const e = getEngine();
    const phase = st.phase;
    const t = state.clock.elapsedTime;

    if (!e || phase === "menu") {
      // 菜单：环绕孤岛的缓慢航拍
      const ang = t * 0.045 + 0.55;
      const rad = 118;
      camera.position.set(Math.cos(ang) * rad + 6, 30 + Math.sin(t * 0.12) * 2.5, Math.sin(ang) * rad - 4);
      camera.lookAt(0, 8.5, -12);
      camera.fov += (56 - camera.fov) * (1 - Math.exp(-3 * dt));
      camera.updateProjectionMatrix();
      root.visible = false;
      return;
    }

    const p = e.player;
    if (phase === "over") {
      const ang = t * 0.1;
      camera.position.set(p.x + Math.cos(ang) * 6.5, p.y + 3.2, p.z + Math.sin(ang) * 6.5);
      camera.lookAt(p.x, p.y + 1.3, p.z);
      camera.fov += (56 - camera.fov) * (1 - Math.exp(-3 * dt));
      camera.updateProjectionMatrix();
      root.visible = false;
      return;
    }

    // ---- 第一人称相机 ----
    const hSpeed = Math.hypot(p.vx, p.vz);
    const moving = p.onGround && hSpeed > 0.6;
    const adsT = e.adsT;
    const bobAmp = moving ? Math.min(1, hSpeed / 4.6) * (1 - adsT * 0.75) : 0;
    const bobY = Math.sin(p.walkPhase * 2) * 0.03 * bobAmp;
    const bobX = Math.cos(p.walkPhase) * 0.018 * bobAmp;

    const sy = Math.sin(p.yaw);
    const cy = Math.cos(p.yaw);
    const rightDot = p.vx * cy - p.vz * sy;
    const strafeRoll = rightDot * 0.0055 * (1 - adsT * 0.5);

    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (p.lastDamageT < 0.35) {
      const k = (1 - p.lastDamageT / 0.35) ** 2 * 0.035;
      const tt = e.time * 55;
      shakeX = Math.sin(tt * 1.3) * k;
      shakeY = Math.cos(tt * 1.7) * k;
      shakeRoll = Math.sin(tt * 1.1) * k * 1.8;
    }

    const eyeY = p.y + e.eyeHeight() + bobY * 0.6;
    camera.position.set(p.x + bobX, eyeY, p.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(p.pitch + e.kick * 0.011 + shakeY, p.yaw + shakeX, strafeRoll + shakeRoll, "YXZ");
    const sprinting = e.slot !== "molotov" && hSpeed > 6.2 && !e.ads && !p.binoc && p.onGround;
    const fovTarget = p.binoc ? PLAYER.binocFov : e.ads ? WEAPONS[e.slot].adsFov : PLAYER.baseFov + (sprinting ? 3.5 : 0);
    camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-(p.binoc ? 18 : 13) * dt));
    if (Math.abs(camera.fov - fovTarget) < 0.02) camera.fov = fovTarget;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // ---- 视图模型状态（第一人称骨骼动画） ----
    const wId = e.slot;
    const cur = e.weapon;
    const playing = phase === "playing" && !e.over;
    if (playing && wId !== "molotov") {
      const rig = rigs[wId];
      const def = WEAPONS[wId];
      const reloadDur = def.reload * (e.hasPerk("scavenger") ? 0.8 : 1);
      if (anim.prevSlot !== wId) {
        if (anim.prevSlot !== "") {
          // 切枪：播放快速 Equip 动画
          const equipClip = rig.actions.equip?.getClip();
          rigPlay(rig, "equip", (equipClip?.duration ?? 0.42) / 0.42, 0.04);
        }
        anim.prevSlot = wId;
        anim.prevAmmo = cur.ammo;
        anim.prevReloading = cur.reloading;
      }
      if (cur.reloading && !anim.prevReloading) {
        const reloadClip = rig.actions.reload?.getClip();
        rigPlay(rig, "reload", (reloadClip?.duration ?? reloadDur) / Math.max(0.5, reloadDur), 0.06);
      } else if (!cur.reloading && anim.prevReloading && rig.oneShot === "reload") {
        rigToIdle(rig, 0.14);
      }
      if (!cur.reloading && cur.ammo < anim.prevAmmo) {
        rigPlay(rig, "fire", 1, 0.03);
      }
      anim.prevAmmo = cur.ammo;
      anim.prevReloading = cur.reloading;
      // 一次性动画播完回到 Idle
      const one = rig.current;
      if (rig.oneShot && one && one !== rig.idle && one.time >= one.getClip().duration - 0.03) {
        if (rig.oneShot === "equip") rigToIdle(rig, 0.12);
        else if (rig.oneShot === "fire") rigToIdle(rig, 0.1);
      }
      rig.mixer.update(dt);
    } else if (playing && wId === "molotov") {
      if (anim.prevSlot !== "molotov") {
        anim.prevSlot = "molotov";
        anim.prevAmmo = cur.ammo;
      }
      if (cur.ammo < anim.prevAmmo) rigPlay(molotovRig, "fire", 1.2, 0.03);
      anim.prevAmmo = cur.ammo;
      const one = molotovRig.current;
      if (molotovRig.oneShot && one && one !== molotovRig.idle && one.time >= one.getClip().duration - 0.03) rigToIdle(molotovRig, 0.12);
      molotovRig.mixer.update(dt);
    } else {
      if (anim.prevSlot === "molotov") molotovRig.mixer.update(0);
      anim.prevSlot = "";
    }

    // ---- 武器视图模型 ----
    const def = WEAPONS[wId];
    const shown = !p.binoc && !(wId === "sniper" && adsT > 0.55) && playing;
    root.visible = shown;
    if (!shown) return;

    if (!anim.init) {
      anim.init = true;
      anim.lastYaw = p.yaw;
      anim.lastPitch = p.pitch;
    }
    const dYaw = p.yaw - anim.lastYaw;
    const dPitch = p.pitch - anim.lastPitch;
    anim.lastYaw = p.yaw;
    anim.lastPitch = p.pitch;
    const swayK = 1 - Math.exp(-8 * dt);
    anim.swayX += (THREE.MathUtils.clamp(dYaw * 2.2, -0.09, 0.09) - anim.swayX) * swayK;
    anim.swayY += (THREE.MathUtils.clamp(dPitch * 2.0, -0.07, 0.07) - anim.swayY) * swayK;
    anim.ads += (adsT - anim.ads) * Math.min(1, dt * 14);
    anim.sprint += ((sprinting ? 1 : 0) - anim.sprint) * Math.min(1, dt * 8);

    const swapK = Math.sin(Math.min(1, e.switchT / 0.32) * Math.PI);
    const ads = anim.ads;
    const kick = e.kick;

    const bx = def.view.hip[0] + (def.view.ads[0] - def.view.hip[0]) * ads;
    const by = def.view.hip[1] + (def.view.ads[1] - def.view.hip[1]) * ads;
    const bz = def.view.hip[2] + (def.view.ads[2] - def.view.hip[2]) * ads;

    // 所有枪械都有独立的换弹动画，不再叠加程序化换弹下沉；
    // 腰射姿态附加旋转（开镜时归零，便于对准准星）
    const baseRot = def.view.rot ?? [0, 0, 0];
    const hipK = 1 - ads;

    const local = new THREE.Vector3(
      bx + anim.swayX * (1 - ads * 0.7) + bobX * 0.55 * (1 - ads * 0.8),
      by + anim.swayY * (1 - ads * 0.7) + bobY * 0.5 * (1 - ads * 0.8) - swapK * 0.28 - anim.sprint * 0.07,
      bz + kick * 0.05,
    );
    const euler = new THREE.Euler(
      kick * 0.085 - swapK * 0.45 + anim.swayY * 0.6 + anim.sprint * 0.12 + baseRot[0] * hipK,
      (1 - ads) * -0.045 + anim.swayX * 0.9 + anim.sprint * 0.25 + baseRot[1] * hipK,
      (1 - ads) * 0.025 + swapK * 0.22 + strafeRoll * 1.6 + anim.sprint * 0.1 + baseRot[2] * hipK,
      "YXZ",
    );
    const quat = new THREE.Quaternion().setFromEuler(euler);
    root.position.copy(camera.position).add(local.applyQuaternion(camera.quaternion));
    root.quaternion.copy(camera.quaternion).multiply(quat);

    for (const id of WEAPON_ORDER) {
      const g = guns[id];
      g.visible = id === wId;
      if (g.visible) g.scale.setScalar(def.view.scale);
    }
  });

  return <primitive object={root} />;
}
