/** 玩家相机与角色：第一人称 3 把武器的视图模型（晃动 / 后坐 / 换弹 / 切枪 / 开镜）与第三人称越肩角色（程序化步伐 / 倾斜）。 */
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { WEAPONS, WEAPON_ORDER } from "../game/config";
import { engine } from "../game/engine";
import { useGameStore } from "../game/store";
import type { WeaponId } from "../game/types";
import { computeView } from "../game/view";
import { cloneModel, MODELS } from "./assets";
import { debugCam } from "./debugCam";

const RANGER_GUN_POS = [0.3, 1.0, 0.06] as const;

const _local = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");
const _quat = new THREE.Quaternion();

function tuneViewmodel(root: THREE.Group): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const m = o.material as THREE.MeshStandardMaterial;
      m.metalness = Math.min(m.metalness ?? 0.5, 0.42);
      m.roughness = Math.max(m.roughness ?? 0.5, 0.42);
      m.emissiveMap = m.map ?? null;
      m.emissive = new THREE.Color("#3d586c");
      m.emissiveIntensity = 0.4;
      m.needsUpdate = true;
    }
  });
}

export function PlayerRig() {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const pulseScene = useGLTF(MODELS.pulse_rifle).scene;
  const shotgunScene = useGLTF(MODELS.scatter_shotgun).scene;
  const sniperScene = useGLTF(MODELS.rail_sniper).scene;
  const rangerScene = useGLTF(MODELS.ranger).scene;

  const weaponRoot = useMemo(() => new THREE.Group(), []);
  const rangerRoot = useMemo(() => new THREE.Group(), []);

  const viewGuns = useMemo(() => {
    const scenes: Record<WeaponId, THREE.Group> = { pulse_rifle: pulseScene, scatter_shotgun: shotgunScene, rail_sniper: sniperScene };
    const out = {} as Record<WeaponId, THREE.Group>;
    for (const id of WEAPON_ORDER) {
      const def = WEAPONS[id];
      const gun = cloneModel(id, scenes[id]);
      tuneViewmodel(gun);
      gun.rotation.y = def.view.yaw;
      gun.scale.setScalar(def.view.scale);
      gun.visible = false;
      weaponRoot.add(gun);
      out[id] = gun;
    }
    return out;
  }, [weaponRoot, pulseScene, shotgunScene, sniperScene]);

  const heldGuns = useMemo(() => {
    const body = cloneModel("ranger", rangerScene);
    rangerRoot.add(body);
    const scenes: Record<WeaponId, THREE.Group> = { pulse_rifle: pulseScene, scatter_shotgun: shotgunScene, rail_sniper: sniperScene };
    const out = {} as Record<WeaponId, THREE.Group>;
    for (const id of WEAPON_ORDER) {
      const def = WEAPONS[id];
      const gun = cloneModel(id, scenes[id]);
      gun.rotation.y = def.view.yaw + 0.12;
      gun.position.set(RANGER_GUN_POS[0], RANGER_GUN_POS[1], RANGER_GUN_POS[2]);
      gun.scale.setScalar(def.view.scale * 1.32);
      gun.visible = false;
      rangerRoot.add(gun);
      out[id] = gun;
    }
    return out;
  }, [rangerRoot, rangerScene, pulseScene, shotgunScene, sniperScene]);

  const anim = useRef({ ads: 0, roll: 0 });

  useFrame((_, rawDelta) => {
    debugCam.camera = camera;
    const dt = Math.min(rawDelta, 0.05);
    const st = useGameStore.getState();
    const phase = st.phase;
    const p = engine.player;
    const a = anim.current;

    if (phase === "menu") {
      // 菜单主视觉覆盖全屏，这里仅保持缓慢环绕机位
      const t = performance.now() / 1000;
      camera.position.set(Math.sin(t * 0.14) * 8.5, 3.6, Math.cos(t * 0.14) * 8.5 + 1.5);
      camera.lookAt(0, 1.4, 0);
      camera.fov = 60;
      camera.updateProjectionMatrix();
      weaponRoot.visible = false;
      rangerRoot.visible = false;
      return;
    }

    const mode = st.cameraMode;
    const view = computeView(engine, engine.colliders);
    a.ads += ((engine.ads ? 1 : 0) - a.ads) * (1 - Math.exp(-14 * dt));

    const speed = Math.hypot(p.vx, p.vz);
    const moving = p.onGround && speed > 0.6;
    const bobAmp = moving ? Math.min(1, speed / 5) * (1 - a.ads * 0.75) : 0;
    const bobY = Math.sin(p.walkPhase * 2) * 0.022 * bobAmp;
    const bobX = Math.cos(p.walkPhase) * 0.012 * bobAmp;
    const rightDot = p.vx * Math.cos(p.yaw) - p.vz * Math.sin(p.yaw);
    a.roll += ((mode === "fps" ? rightDot * 0.006 : 0) - a.roll) * (1 - Math.exp(-10 * dt));

    // 受击 / 冲刺镜头反馈
    let shakeX = 0;
    let shakeY = 0;
    let shakeRoll = 0;
    if (engine.hurtFlash < 0.4) {
      const k = (1 - engine.hurtFlash / 0.4) ** 2 * 0.035;
      const t = engine.time * 60;
      shakeX = Math.sin(t * 1.3) * k;
      shakeY = Math.cos(t * 1.7) * k;
      shakeRoll = Math.sin(t * 1.1) * k * 1.6;
    }
    if (p.dashT > 0) shakeRoll += (p.dashT / 0.16) * 0.03;

    camera.position.set(view.x, view.y + bobY * 0.6, view.z);
    camera.rotation.order = "YXZ";
    camera.rotation.set(view.pitch + (mode === "fps" ? engine.kick * 0.01 : 0) + shakeY, view.yaw + shakeX, a.roll + shakeRoll, "YXZ");
    const fovTarget = view.fov + (p.dashT > 0 ? 5 : 0);
    camera.fov += (fovTarget - camera.fov) * (1 - Math.exp(-16 * dt));
    if (Math.abs(camera.fov - fovTarget) < 0.02) camera.fov = fovTarget;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    const wId = engine.weapon.id;
    const vdef = WEAPONS[wId].view;
    const fps = mode === "fps";

    for (const id of WEAPON_ORDER) {
      viewGuns[id].visible = id === wId;
      heldGuns[id].visible = id === wId;
    }

    // 磁轨狙击开镜时收起枪模，由 HUD 的瞄准镜遮罩接管画面
    const scopedOut = wId === "rail_sniper" && a.ads > 0.55;
    weaponRoot.visible = fps && !scopedOut;
    if (fps) {
      const stt = engine.stats(engine.weapon);
      const cur = engine.weapon;
      const rr = cur.reloading ? Math.min(1, cur.reloadT / stt.reloadTime) : 0;
      const reloadDip = cur.reloading ? Math.sin(rr * Math.PI) : 0;
      const swapDip = Math.sin(Math.min(1, engine.switchT) * Math.PI);
      const kick = engine.kick;
      const bx = vdef.base[0] + (vdef.ads[0] - vdef.base[0]) * a.ads;
      const by = vdef.base[1] + (vdef.ads[1] - vdef.base[1]) * a.ads + 0.02;
      const bz = vdef.base[2] + (vdef.ads[2] - vdef.base[2]) * a.ads;
      _local.set(bx + bobX * 0.5, by + bobY * 0.45 - reloadDip * 0.16 - swapDip * 0.24, bz + kick * 0.055);
      _local.applyQuaternion(camera.quaternion);
      weaponRoot.position.copy(camera.position).add(_local);
      _euler.set(
        kick * (wId === "pulse_rifle" ? 0.07 : 0.1) - reloadDip * 0.75 - swapDip * 0.45,
        (1 - a.ads) * -0.035,
        (1 - a.ads) * 0.02 + reloadDip * 0.35 + swapDip * 0.22 + a.roll * 2,
        "YXZ",
      );
      _quat.setFromEuler(_euler);
      weaponRoot.quaternion.copy(camera.quaternion).multiply(_quat);
    }

    // ---- 第三人称角色 ----
    const tps = !fps;
    rangerRoot.visible = tps && view.tpsDist > 1.1;
    if (tps) {
      rangerRoot.position.set(p.x, p.y + Math.abs(Math.sin(p.walkPhase)) * 0.035 * bobAmp, p.z);
      rangerRoot.rotation.set((moving ? 0.05 * Math.min(1, speed / 5) : 0) + (p.onGround ? 0 : -0.08), p.yaw, -rightDot * 0.02 + (p.dashT > 0 ? 0.12 : 0), "YXZ");
    }
  });

  return (
    <>
      <primitive object={weaponRoot} />
      <primitive object={rangerRoot} />
    </>
  );
}
