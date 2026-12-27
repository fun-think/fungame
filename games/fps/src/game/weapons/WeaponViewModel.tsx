import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Camera,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  MathUtils,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  type Object3D,
} from "three";
import { useModelLibrary } from "../assets/library";
import { playerRuntime } from "../playerRuntime";
import type { WeaponId } from "../types";

export interface WeaponViewState {
  weaponId: WeaponId;
  ads: boolean;
  kick: number;
  reloading: boolean;
  reloadProgress: number;
  switching: boolean;
  switchProgress: number;
  /** 冲刺时收枪下沉（不阻断开火——按下开火会自动中断冲刺） */
  sprinting: boolean;
}

interface WeaponLayout {
  /** 腰射 / 瞄准时的相机空间位置（米） */
  hip: [number, number, number];
  ads: [number, number, number];
  /** GLB 归一化模型（枪口朝 -Z、bbox 居中）的缩放 */
  scale: number;
  /** 枪身基础构图旋转（相机空间欧拉弧度） */
  rot: [number, number, number];
}

/** 枪械模型归一化长度（米）：pistol 0.62 / rifle 1.24 / shotgun 1.16，枪口朝 -Z、bbox 居中 */
const MODEL_LENGTHS: Record<WeaponId, number> = {
  pistol: 0.62,
  rifle: 1.24,
  shotgun: 1.16,
};

/** 构图：枪身向画面中心略微内收，露出右侧枪身与瞄具；ADS 时把机瞄准星移到画面中心附近 */
const LAYOUTS: Record<WeaponId, WeaponLayout> = {
  pistol: { hip: [0.145, -0.16, -0.52], ads: [0.0, -0.086, -0.55], scale: 0.43, rot: [-0.015, 0.07, 0.02] },
  rifle: { hip: [0.18, -0.215, -0.6], ads: [0.0, -0.112, -0.72], scale: 0.38, rot: [-0.015, 0.11, 0.035] },
  shotgun: { hip: [0.18, -0.195, -0.6], ads: [0.0, -0.042, -0.64], scale: 0.38, rot: [-0.015, 0.11, 0.03] },
};

const WEAPON_IDS: WeaponId[] = ["pistol", "rifle", "shotgun"];
const muzzleTmp = new Vector3();
const muzzleEuler = new Euler();
const rigEuler = new Euler();
const rigPos = new Vector3();

/**
 * 计算指定武器的枪口在世界空间的近似位置（与视图模型的构图 / 缩放 / 开火后坐位移一致），
 * 供 WeaponSystem 生成枪口焰、曳光与抛壳。
 */
export function getWeaponMuzzle(
  camera: Camera,
  weaponId: WeaponId,
  ads: boolean,
  out: Vector3,
  kick = 0,
): Vector3 {
  const layout = LAYOUTS[weaponId];
  const [px, py, pz] = ads ? layout.ads : layout.hip;
  const half = MODEL_LENGTHS[weaponId] * 0.5 * layout.scale;
  muzzleEuler.set(layout.rot[0], layout.rot[1], layout.rot[2], "XYZ");
  muzzleTmp.set(0, 0, -half).applyEuler(muzzleEuler);
  // rig 组的位置 / 旋转（含开火后坐上跳；忽略 sway / bob 等微小量）
  rigPos.set(px, py + kick * 0.006, pz + kick * 0.032);
  rigEuler.set(-0.01 + kick * 0.085, kick * 0.012, kick * 0.03, "XYZ");
  muzzleTmp.applyEuler(rigEuler).add(rigPos);
  out.copy(muzzleTmp).applyQuaternion(camera.quaternion).add(camera.position);
  return out;
}

/**
 * 第一人称武器视图模型：
 * 使用独立叠加场景 + 相机（fov 58）在后期处理之后渲染，避免枪身过宽变形，
 * 同时用独立灯光让 ComfyUI + Blender 枪械的写实涂装与法线细节更清晰。
 * 惯性：视角摆动滞后（sway）、行走起伏（bob）、跳跃/落地滞后、开火上跳后座与换弹/切枪动画。
 */
export function WeaponViewModel({ stateRef }: { stateRef: { current: WeaponViewState } }) {
  const { gl } = useThree();
  const library = useModelLibrary();
  const rootRef = useRef<Group>(null);
  const rigRef = useRef<Group>(null);
  const holderRefs = useRef<Partial<Record<WeaponId, Group | null>>>({});
  const bufferSize = useMemo(() => new Vector2(), []);

  // 惯性 / 缓动状态
  const posRef = useRef(new Vector3(...LAYOUTS.pistol.hip));
  const swayRef = useRef({ x: 0, y: 0 });
  const lastLookRef = useRef({ yaw: playerRuntime.yaw, pitch: playerRuntime.pitch });
  const lastEyeYRef = useRef(playerRuntime.eyePosition.y);
  const lagYRef = useRef(0);
  const sprintRef = useRef(0);
  const initializedRef = useRef(false);

  const overlay = useMemo(() => {
    const scene = new Scene();
    const camera = new PerspectiveCamera(58, 1, 0.01, 12);
    // 中性棚拍布光：主光提亮金属与聚合物细节，暖色轮廓光勾边，冷色补光提亮暗部
    const hemi = new HemisphereLight(0xe6eef8, 0x3d3a36, 1.35);
    const key = new DirectionalLight(0xfff6ea, 3.3);
    key.position.set(0.75, 1.25, 0.8);
    const rim = new DirectionalLight(0xffe2c4, 0.75);
    rim.position.set(-0.9, 0.35, -0.65);
    const fill = new DirectionalLight(0xa9c3e2, 1.25);
    fill.position.set(-0.55, -0.45, 0.9);
    scene.add(hemi);
    scene.add(key);
    scene.add(rim);
    scene.add(fill);
    return { scene, camera };
  }, []);

  /* 资源库中的枪械模板克隆（共享几何与烘焙贴图材质） */
  const models = useMemo(() => {
    const out: Partial<Record<WeaponId, Object3D>> = {};
    for (const id of WEAPON_IDS) {
      const assetData = library.props[id];
      if (assetData) out[id] = assetData.template.clone(true);
    }
    return out;
  }, [library.props]);

  useEffect(() => {
    initializedRef.current = false;
  }, [stateRef]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const root = rootRef.current;
    const rig = rigRef.current;
    // 武器层相机与主相机保持同一世界位姿，这样挂在 root 下的枪械相对相机的位置与主视角一致
    overlay.camera.position.copy(state.camera.position);
    overlay.camera.quaternion.copy(state.camera.quaternion);
    if (root && rig) {
      const view = stateRef.current;
      const layout = LAYOUTS[view.weaponId];
      root.position.copy(state.camera.position);
      root.quaternion.copy(state.camera.quaternion);

      // —— 视角摆动：枪身因惯性滞后于镜头转动 ——
      const yaw = playerRuntime.yaw;
      const pitch = playerRuntime.pitch;
      let dYaw = yaw - lastLookRef.current.yaw;
      if (dYaw > Math.PI) dYaw -= Math.PI * 2;
      else if (dYaw < -Math.PI) dYaw += Math.PI * 2;
      const dPitch = pitch - lastLookRef.current.pitch;
      lastLookRef.current.yaw = yaw;
      lastLookRef.current.pitch = pitch;
      if (!initializedRef.current) {
        initializedRef.current = true;
        dYaw = 0;
      }
      const swayScale = view.ads ? 0.35 : 1;
      const swayTargetX = MathUtils.clamp(-dYaw * 2.4, -0.1, 0.1) * swayScale;
      const swayTargetY = MathUtils.clamp(-dPitch * 2.4, -0.09, 0.09) * swayScale;
      swayRef.current.x = MathUtils.damp(swayRef.current.x, swayTargetX, 11, dt);
      swayRef.current.y = MathUtils.damp(swayRef.current.y, swayTargetY, 11, dt);

      // —— 位置缓动（腰射 ↔ 瞄准）——
      const [hx, hy, hz] = view.ads ? layout.ads : layout.hip;
      const smooth = 1 - Math.exp(-15 * dt);
      posRef.current.x += (hx - posRef.current.x) * smooth;
      posRef.current.y += (hy - posRef.current.y) * smooth;
      posRef.current.z += (hz - posRef.current.z) * smooth;

      // —— 跳跃 / 落地滞后 ——
      const eyeY = playerRuntime.eyePosition.y;
      const vy = MathUtils.clamp((eyeY - lastEyeYRef.current) / Math.max(dt, 1e-4), -12, 12);
      lastEyeYRef.current = eyeY;
      lagYRef.current = MathUtils.damp(lagYRef.current, MathUtils.clamp(-vy * 0.0045, -0.028, 0.028), 13, dt);

      // —— 行走起伏 ——
      const movingBob =
        playerRuntime.moving && playerRuntime.grounded && !view.ads ? 1 : 0;
      const bobStr = movingBob * (playerRuntime.sprinting ? 1.5 : 1);
      const bobX = Math.cos(playerRuntime.bobPhase) * 0.0065 * bobStr;
      const bobY = Math.sin(playerRuntime.bobPhase * 2) * 0.0055 * bobStr;

      const reloadWave = view.reloading ? Math.sin(Math.min(1, view.reloadProgress) * Math.PI) : 0;
      // 换弹姿态：枪身先下沉并保持，末段回到瞄准位置；在弹匣到位 / 上膛两个节点给短促的“顿挫”
      const rp = Math.min(1, Math.max(0, view.reloadProgress));
      const reloadHold = view.reloading
        ? MathUtils.smoothstep(rp, 0.02, 0.16) * (1 - MathUtils.smoothstep(rp, 0.84, 0.98))
        : 0;
      const reloadJolt = view.reloading
        ? Math.exp(-Math.pow((rp - 0.52) / 0.035, 2)) + 0.7 * Math.exp(-Math.pow((rp - 0.84) / 0.03, 2))
        : 0;
      const switchWave = view.switching ? Math.sin(Math.min(1, view.switchProgress) * Math.PI) : 0;
      // 冲刺收枪：枪口下压外摆，松开冲刺后平滑回位
      const sprintTarget = view.sprinting && !view.ads && !view.reloading && !view.switching ? 1 : 0;
      sprintRef.current = MathUtils.damp(sprintRef.current, sprintTarget, 10, dt);
      const sprint = sprintRef.current;
      const kick = view.kick;

      rig.position.set(
        posRef.current.x + bobX - swayRef.current.x * 0.12 - sprint * 0.035 - reloadHold * 0.01,
        posRef.current.y +
          bobY +
          lagYRef.current +
          kick * 0.006 -
          reloadWave * 0.06 -
          reloadHold * 0.03 -
          switchWave * 0.34 -
          sprint * 0.085,
        posRef.current.z +
          kick * 0.032 +
          reloadWave * 0.025 +
          reloadHold * 0.02 +
          switchWave * 0.05 +
          sprint * 0.045,
      );
      rig.rotation.x =
        -0.01 +
        swayRef.current.y +
        kick * 0.085 -
        reloadWave * 0.42 -
        reloadHold * 0.2 -
        reloadJolt * 0.05 -
        switchWave * 0.85 -
        sprint * 0.34;
      rig.rotation.y =
        swayRef.current.x +
        kick * 0.012 +
        reloadWave * 0.2 +
        reloadHold * 0.1 +
        reloadJolt * 0.015 +
        switchWave * 0.12 +
        sprint * 0.2;
      rig.rotation.z =
        kick * 0.03 +
        reloadWave * 0.28 +
        reloadHold * 0.18 +
        reloadJolt * 0.03 +
        switchWave * 0.05 +
        swayRef.current.x * 0.4 +
        sprint * 0.42;

      for (const id of WEAPON_IDS) {
        const holder = holderRefs.current[id];
        if (holder) holder.visible = view.weaponId === id;
      }
    }
    // 与主画布绘制缓冲保持相同纵横比（AdaptiveDpr 可能缩放分辨率）
    gl.getDrawingBufferSize(bufferSize);
    const aspect = bufferSize.x / Math.max(1, bufferSize.y);
    if (overlay.camera.aspect !== aspect) {
      overlay.camera.aspect = aspect;
      overlay.camera.updateProjectionMatrix();
    }
    // EffectComposer 在 priority 1 完成主场景合成；这里 priority 2 清理深度后叠加武器层
    gl.setRenderTarget(null);
    gl.autoClear = false;
    gl.clearDepth();
    gl.render(overlay.scene, overlay.camera);
    gl.autoClear = true;
  }, 2);

  return createPortal(
    <group ref={rootRef}>
      <group ref={rigRef} position={LAYOUTS.pistol.hip}>
        {WEAPON_IDS.map((id) => {
          const model = models[id];
          const layout = LAYOUTS[id];
          return (
            <group
              key={id}
              ref={(node) => {
                holderRefs.current[id] = node;
              }}
              rotation={layout.rot}
              scale={layout.scale}
              visible={false}
            >
              {model && <primitive object={model} />}
            </group>
          );
        })}
      </group>
    </group>,
    overlay.scene,
  );
}
