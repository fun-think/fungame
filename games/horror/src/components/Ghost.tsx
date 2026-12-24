import { asset } from "../asset";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { audio } from "../game/audio";
import { bus } from "../game/bus";
import {
  DOORWAY,
  GHOST_SPAWN,
  GHOST_WAYPOINTS,
  WALLS,
  moveWithCollision,
  roomOf,
} from "../game/level";
import { useGameStore } from "../game/store";

type Mode = "idle" | "patrol" | "chase";

interface GhostAI {
  mode: Mode;
  waypoint: number;
  lostTimer: number;
  activated: boolean;
  statsTimer: number;
  growlTimer: number;
  breathTimer: number;
}

interface BoneMap {
  bone: THREE.Bone;
  source: THREE.Object3D;
  parent: BoneMap | null;
  parentStatic: THREE.Quaternion | null;
  world: THREE.Quaternion;
}

interface Rig {
  scene: THREE.Group;
  source: THREE.Group;
  bones: BoneMap[];
  align: THREE.Quaternion;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction;
  walk: THREE.AnimationAction;
  run: THREE.AnimationAction;
  weights: { idle: number; walk: number; run: number };
  groundOffset: number;
  scale: number;
}

const _matrix = new THREE.Matrix4();
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _pose = new THREE.Quaternion();
const _world = new THREE.Quaternion();
const _inverse = new THREE.Quaternion();
const _local = new THREE.Quaternion();

function worldQuaternion(object: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
  _matrix.copy(object.matrixWorld);
  _matrix.decompose(_position, out, _scale);
  return out;
}

// 两套骨架的静止朝向相差约 180 度，直接照搬世界旋转会让手臂反向抬起。
// 先用髋部静止姿态求出两套骨架之间的姿态差 align，再把源动画的世界旋转换算到目标朝向。
function applyRetarget(rig: Pick<Rig, "source" | "bones" | "align">) {
  rig.source.updateMatrixWorld(true);
  for (const entry of rig.bones) {
    worldQuaternion(entry.source, _pose);
    _world.copy(rig.align).multiply(_pose);
    const parentWorld = entry.parent ? entry.parent.world : entry.parentStatic;
    if (parentWorld) {
      _inverse.copy(parentWorld).invert();
      _local.copy(_inverse).multiply(_world);
    } else {
      _local.copy(_world);
    }
    entry.bone.quaternion.copy(_local);
    entry.world.copy(_world);
  }
}

// 把人物贴图处理成腐坏尸体：去饱和、病态泛绿，再叠加血迹。
function corpseTexture(source: THREE.Texture): THREE.Texture {
  const image = source.image as CanvasImageSource | undefined;
  if (!image || typeof document === "undefined") return source;
  const width = 512;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return source;
  ctx.drawImage(image, 0, 0, width, height);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = "#6d755f";
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const radius = 4 + Math.random() * 26;
    const splat = ctx.createRadialGradient(x, y, 0, x, y, radius);
    splat.addColorStop(0, "rgba(74,10,8,0.85)");
    splat.addColorStop(0.6, "rgba(88,16,12,0.45)");
    splat.addColorStop(1, "rgba(60,8,6,0)");
    ctx.fillStyle = splat;
    ctx.beginPath();
    ctx.ellipse(x, y, radius, radius * (0.4 + Math.random() * 0.6), Math.random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(62,8,6,0.6)";
    ctx.fillRect(x - 1.5, y, 3, 6 + Math.random() * 26);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = source.flipY;
  texture.colorSpace = source.colorSpace;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

function useZombieRig(): Rig {
  const body = useGLTF(asset("/models/zombie/zombie_body.glb"));
  const motion = useGLTF(asset("/models/zombie/zombie_motion.glb"));

  return useMemo(() => {
    const scene = body.scene as THREE.Group;
    scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const item of materials) {
        if (!(item instanceof THREE.MeshStandardMaterial)) continue;
        if (item.map) item.map = corpseTexture(item.map);
        item.color.set("#6b7361");
        item.roughness = 0.97;
        item.metalness = 0;
        item.emissive.set("#120403");
        item.emissiveIntensity = 0.35;
        item.needsUpdate = true;
      }
    });

    const source = motion.scene as THREE.Group;
    const mixer = new THREE.AnimationMixer(source);
    const findClip = (name: string) =>
      THREE.AnimationClip.findByName(motion.animations, name) ?? motion.animations[0];
    const idle = mixer.clipAction(findClip("Idle"));
    const walk = mixer.clipAction(findClip("Walk"));
    const run = mixer.clipAction(findClip("Run"));
    for (const action of [idle, walk, run]) {
      action.play();
      action.setEffectiveWeight(0);
    }
    idle.setEffectiveWeight(1);
    walk.timeScale = 0.72;
    run.timeScale = 1.15;

    scene.updateMatrixWorld(true);
    source.updateMatrixWorld(true);

    // 按骨骼名把两套 mixamorig 骨架配对，记录父子关系以便逐帧换算局部旋转。
    const bones: BoneMap[] = [];
    const mapped = new Map<THREE.Object3D, BoneMap>();
    scene.traverse((child) => {
      if (!(child as THREE.Bone).isBone) return;
      const match = source.getObjectByName(child.name);
      if (!match) return;
      let ancestor: THREE.Object3D | null = child.parent;
      let parent: BoneMap | null = null;
      let staticAncestor: THREE.Object3D | null = null;
      while (ancestor) {
        const entry = mapped.get(ancestor);
        if (entry) {
          parent = entry;
          break;
        }
        if (!(ancestor as THREE.Bone).isBone) {
          staticAncestor = ancestor;
          break;
        }
        ancestor = ancestor.parent;
      }
      let parentStatic: THREE.Quaternion | null = null;
      if (!parent) {
        parentStatic = new THREE.Quaternion();
        if (staticAncestor) worldQuaternion(staticAncestor, parentStatic);
      }
      const entry: BoneMap = {
        bone: child as THREE.Bone,
        source: match,
        parent,
        parentStatic,
        world: new THREE.Quaternion(),
      };
      bones.push(entry);
      mapped.set(child, entry);
    });

    const align = new THREE.Quaternion();
    const rootEntry = bones.find((entry) => !entry.parent) ?? bones[0];
    if (rootEntry) {
      const targetRest = new THREE.Quaternion();
      const sourceRest = new THREE.Quaternion();
      worldQuaternion(rootEntry.bone, targetRest);
      worldQuaternion(rootEntry.source, sourceRest);
      align.copy(targetRest).multiply(sourceRest.invert());
    }

    mixer.update(0);
    applyRetarget({ source, bones, align });
    scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene, true);
    const height = box.max.y - box.min.y;
    const scale = height > 0.2 ? 1.85 / height : 1;
    const groundOffset = Number.isFinite(box.min.y) ? -box.min.y : 0;

    return {
      scene,
      source,
      bones,
      align,
      mixer,
      idle,
      walk,
      run,
      weights: { idle: 1, walk: 0, run: 0 },
      groundOffset,
      scale,
    };
  }, [body.scene, motion.scene, motion.animations]);
}

export default function Ghost() {
  const root = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const position = useRef(new THREE.Vector3(...GHOST_SPAWN));
  const heading = useRef(Math.PI / 2);
  const ai = useRef<GhostAI>({
    mode: "idle",
    waypoint: 0,
    lostTimer: 0,
    activated: false,
    statsTimer: 0,
    growlTimer: 0,
    breathTimer: 0,
  });

  const rig = useZombieRig();
  const fuses = useGameStore((state) => state.fuses);

  useEffect(() => {
    return () => {
      rig.mixer.stopAllAction();
    };
  }, [rig]);

  useEffect(() => {
    if (fuses >= 1 && !ai.current.activated) {
      ai.current.activated = true;
      ai.current.mode = "patrol";
      audio.stinger();
      useGameStore.getState().setToast("走廊深处传来拖拽声……它醒了。");
    }
  }, [fuses]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const t = state.clock.elapsedTime;
    const data = ai.current;
    const pos = position.current;

    if (root.current) {
      root.current.rotation.y = heading.current;
    }
    if (glow.current) {
      glow.current.intensity = 0.9 + Math.sin(t * 6.3) * 0.4 + Math.sin(t * 2.1) * 0.2;
    }

    const target = { idle: 0, walk: 0, run: 0 };
    const phase = useGameStore.getState().phase;
    const player = bus.playerPos;
    const distance = Math.hypot(player.x - pos.x, player.z - pos.z);
    let moving = false;

    if (phase === "playing" && data.activated) {
      if (data.mode !== "chase") {
        const noticed = distance < 4.2 || (distance < 13 && (bus.flashlightOn || bus.sprinting));
        if (noticed) {
          data.mode = "chase";
          data.lostTimer = 0;
          data.growlTimer = 0;
          data.breathTimer = 0;
          audio.roar();
          useGameStore.getState().setToast("它发现你了。跑。");
        }
      } else if (distance > 20) {
        data.lostTimer += delta;
        if (data.lostTimer > 4) {
          data.mode = "patrol";
          data.lostTimer = 0;
        }
      } else {
        data.lostTimer = 0;
      }

      let targetX = pos.x;
      let targetZ = pos.z;
      let speed = 0;

      if (data.mode === "patrol") {
        speed = 1.05;
        if (pos.x < -1.85) {
          targetX = DOORWAY.C[0];
          targetZ = DOORWAY.C[1];
        } else {
          const waypoint = GHOST_WAYPOINTS[data.waypoint];
          targetX = waypoint[0];
          targetZ = waypoint[1];
          if (Math.hypot(targetX - pos.x, targetZ - pos.z) < 0.6) {
            data.waypoint = (data.waypoint + 1) % GHOST_WAYPOINTS.length;
          }
        }
      } else if (data.mode === "chase") {
        speed = 3.15;
        const playerRoom = roomOf(player.x, player.z);
        const ghostRoom = roomOf(pos.x, pos.z);
        if (playerRoom && playerRoom !== ghostRoom) {
          const door = DOORWAY[playerRoom];
          targetX = door[0];
          targetZ = door[1];
        } else {
          targetX = player.x;
          targetZ = player.z;
        }
      }

      const deltaX = targetX - pos.x;
      const deltaZ = targetZ - pos.z;
      const length = Math.hypot(deltaX, deltaZ);

      if (speed > 0 && length > 0.02) {
        const step = Math.min(speed * delta, length);
        const moveX = (deltaX / length) * step;
        const moveZ = (deltaZ / length) * step;
        const beforeX = pos.x;
        const beforeZ = pos.z;
        moveWithCollision(pos, moveX, moveZ, 0.34, WALLS);
        const travelled = Math.hypot(pos.x - beforeX, pos.z - beforeZ);
        if (travelled < step * 0.25) {
          moveWithCollision(pos, -moveZ * 0.9, moveX * 0.9, 0.34, WALLS);
        }
        const desired = Math.atan2(-deltaX, -deltaZ);
        const difference = Math.atan2(
          Math.sin(desired - heading.current),
          Math.cos(desired - heading.current),
        );
        heading.current += difference * Math.min(1, delta * 6);
        moving = travelled > 0.001;
      }

      if (data.mode === "chase" && distance < 1.25) {
        data.mode = "idle";
        useGameStore.getState().die();
        return;
      }

      let fear = 0;
      const proximity = Math.max(0, 1 - distance / 16);
      fear = Math.min(
        1,
        0.07 + proximity * (data.mode === "chase" ? 1.15 : 0.7) + (bus.flashlightOn ? 0 : 0.05),
      );
      audio.update(delta, fear);

      data.statsTimer += delta;
      if (data.statsTimer > 0.2) {
        data.statsTimer = 0;
        useGameStore.getState().setStats({ fear });
      }

      if (data.mode === "chase") {
        data.growlTimer -= delta;
        if (data.growlTimer <= 0) {
          data.growlTimer = 4 + Math.random() * 4;
          audio.growl();
        }
        data.breathTimer -= delta;
        if (data.breathTimer <= 0) {
          data.breathTimer = 2.4 + Math.random() * 2.2;
          audio.breath();
        }
      }

      if (data.mode === "patrol") {
        target.walk = moving ? 1 : 0;
        target.idle = moving ? 0 : 1;
      } else if (data.mode === "chase") {
        target.run = 1;
      } else {
        target.idle = 1;
      }
    } else {
      target.idle = 1;
    }

    const weights = rig.weights;
    const blend = Math.min(1, delta * 7);
    weights.idle += (target.idle - weights.idle) * blend;
    weights.walk += (target.walk - weights.walk) * blend;
    weights.run += (target.run - weights.run) * blend;
    rig.idle.setEffectiveWeight(weights.idle);
    rig.walk.setEffectiveWeight(weights.walk);
    rig.run.setEffectiveWeight(weights.run);
    rig.walk.timeScale = 0.72;
    rig.mixer.update(delta);
    applyRetarget(rig);

    if (root.current) {
      const bob = moving ? Math.abs(Math.sin(t * 5.2)) * 0.045 : Math.sin(t * 1.1) * 0.012;
      root.current.position.set(pos.x, bob, pos.z);
    }
  });

  return (
    <group ref={root} position={GHOST_SPAWN}>
      <group
        position={[0, rig.groundOffset * rig.scale, 0]}
        rotation-y={Math.PI}
        scale={rig.scale}
      >
        <primitive object={rig.scene} />
      </group>
      <pointLight
        ref={glow}
        color="#ff2414"
        intensity={1}
        distance={3.4}
        decay={2}
        position={[0, 1.62, -0.3]}
      />
    </group>
  );
}

useGLTF.preload(asset("/models/zombie/zombie_body.glb"));
useGLTF.preload(asset("/models/zombie/zombie_motion.glb"));
