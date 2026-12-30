import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useGameStore } from "../game/store";
import { sampleTrauma } from "../game/feel";
import { ITEM_META } from "../game/items";
import { getAccessibleIds } from "../game/engine";
import { traySlotPosition } from "../game/layout";
import type { RoomId } from "../game/rooms";
import { Bedroom } from "./room/Bedroom";
import { Kitchen } from "./room/Kitchen";
import { LivingRoom } from "./room/LivingRoom";
import { Tray } from "./Tray";
import { ItemsLayer } from "./ItemsLayer";
import { Vfx } from "./Vfx";

const CAMERA_BASE = new THREE.Vector3(0, 9.0, 12.2);
const CAMERA_TARGET = new THREE.Vector3(0, 0.7, 0.6);

interface RoomTheme {
  sky: string;
  ground: string;
  key: string;
  fill: string;
  hemi: number;
  keyIntensity: number;
}

const THEMES: Record<RoomId, RoomTheme> = {
  bedroom: { sky: "#fff0dc", ground: "#7a5a44", key: "#ffe0b6", fill: "#ffeedd", hemi: 0.62, keyIntensity: 1.85 },
  kitchen: { sky: "#fff7ea", ground: "#64746c", key: "#fff0d4", fill: "#eef7f0", hemi: 0.68, keyIntensity: 1.75 },
  living: { sky: "#ffe7cc", ground: "#6e5744", key: "#ffd6a3", fill: "#ffeeda", hemi: 0.58, keyIntensity: 1.9 },
};

function CameraRig() {
  const { camera, size } = useThree();
  const look = useMemo(() => new THREE.Vector3(), []);
  const desired = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const aspect = size.width / Math.max(1, size.height);
    // 窄屏 / 竖屏时把镜头向后拉远，保证整间房与收纳盒都在画面内
    const pull = aspect < 1.55 ? Math.min(2.0, 1.55 / Math.max(aspect, 0.55)) : 1;
    desired.copy(CAMERA_BASE).sub(CAMERA_TARGET).multiplyScalar(pull).add(CAMERA_TARGET);
    look.copy(CAMERA_TARGET);

    const t = state.clock.elapsedTime;
    // 轻微呼吸感
    desired.y += Math.sin(t * 0.6) * 0.025;

    const shake = sampleTrauma(dt);
    if (shake > 0) {
      const n = t * 42;
      desired.x += Math.sin(n * 1.7) * 0.14 * shake;
      desired.y += Math.sin(n * 2.3 + 1.1) * 0.11 * shake;
      look.x += Math.sin(n * 1.3 + 0.4) * 0.05 * shake;
    }

    camera.position.copy(desired);
    camera.lookAt(look);
  });

  return null;
}

/** QA / 截图脚本钩子：暴露世界坐标到屏幕坐标的投影与玩法状态（window.__match3） */
function QaBridge() {
  const { camera, gl, size } = useThree();

  useEffect(() => {
    const win = window as unknown as { __match3?: Record<string, unknown> };
    const api = win.__match3 ?? {};
    const project = (x: number, y: number, z: number) => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      const rect = gl.domElement.getBoundingClientRect();
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
      };
    };
    api.state = () => useGameStore.getState().game;
    api.store = useGameStore;
    api.accessible = () => getAccessibleIds(useGameStore.getState().game);
    api.pick = (id: string) => useGameStore.getState().pick(id);
    api.itemScreenPos = (id: string) => {
      const game = useGameStore.getState().game;
      const item = game.level.items.find((it) => it.id === id);
      if (!item) return null;
      const h = ITEM_META[item.kind].size[1];
      return project(item.x, item.y + Math.min(h * 0.6, 0.35), item.z);
    };
    api.trayScreenPos = (index: number) => {
      const [x, y, z] = traySlotPosition(index);
      return project(x, y + 0.2, z);
    };
    api.project = project;
    api.camera = camera;
    api.gl = gl;
    api.size = { width: size.width, height: size.height };
    win.__match3 = api;
  }, [camera, gl, size]);

  return null;
}

function isLowPowerDevice(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    return coarse || (navigator.maxTouchPoints ?? 0) > 1;
  } catch {
    return false;
  }
}

export function Scene() {
  const roomId = useGameStore((state) => state.game.level.roomId);
  const roomIndex = useGameStore((state) => state.game.roomIndex);
  const theme = THEMES[roomId];
  const shadowSize = useMemo(() => (isLowPowerDevice() ? 1024 : 2048), []);

  return (
    <>
      <CameraRig />
      <QaBridge />

      <hemisphereLight color={theme.sky} groundColor={theme.ground} intensity={theme.hemi} />
      <directionalLight
        castShadow
        position={[-5.2, 9.8, 7.2]}
        intensity={theme.keyIntensity}
        color={theme.key}
        shadow-mapSize-width={shadowSize}
        shadow-mapSize-height={shadowSize}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={8}
        shadow-camera-bottom={-7}
        shadow-camera-near={1}
        shadow-camera-far={32}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[6.5, 5.5, 4.5]} intensity={0.32} color={theme.fill} />

      <Suspense fallback={null}>
        {roomId === "bedroom" ? <Bedroom /> : roomId === "kitchen" ? <Kitchen /> : <LivingRoom />}
        <Tray />
        <ItemsLayer key={roomIndex} />
        <Vfx />
      </Suspense>
    </>
  );
}
