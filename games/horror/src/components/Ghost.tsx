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

interface Rig {
  scene: THREE.Group;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction;
  walk: THREE.AnimationAction;
  run: THREE.AnimationAction;
  weights: { idle: number; walk: number; run: number };
}

const ZOMBIE_URL = asset("/models/zombie/zombie.glb");

function findClip(animations: THREE.AnimationClip[], name: string): THREE.AnimationClip {
  const lower = name.toLowerCase();
  return (
    THREE.AnimationClip.findByName(animations, name) ??
    animations.find((clip) => clip.name.toLowerCase() === lower) ??
    animations[0]
  );
}

/** 僵尸模型自带骨骼与 Idle / Walk / Run 动画，身高 1.85 米、脚底贴地、面朝 +Z */
function useZombieRig(): Rig {
  const { scene, animations } = useGLTF(ZOMBIE_URL);

  return useMemo(() => {
    scene.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = false;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const item of materials) {
        if (!(item instanceof THREE.MeshStandardMaterial)) continue;
        item.roughness = 0.97;
        item.metalness = 0;
        item.emissive.set("#120403");
        item.emissiveIntensity = 0.3;
        item.needsUpdate = true;
      }
    });

    const mixer = new THREE.AnimationMixer(scene);
    const idle = mixer.clipAction(findClip(animations, "Idle"));
    const walk = mixer.clipAction(findClip(animations, "Walk"));
    const run = mixer.clipAction(findClip(animations, "Run"));
    for (const action of [idle, walk, run]) {
      action.play();
      action.setEffectiveWeight(0);
    }
    idle.setEffectiveWeight(1);
    walk.timeScale = 0.7;
    run.timeScale = 0.95;

    return {
      scene: scene as THREE.Group,
      mixer,
      idle,
      walk,
      run,
      weights: { idle: 1, walk: 0, run: 0 },
    };
  }, [scene, animations]);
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
    rig.mixer.update(delta);

    if (root.current) {
      const bob = moving ? Math.abs(Math.sin(t * 5.2)) * 0.045 : Math.sin(t * 1.1) * 0.012;
      root.current.position.set(pos.x, bob, pos.z);
    }
  });

  return (
    <group ref={root} position={GHOST_SPAWN}>
      <group rotation-y={Math.PI}>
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

useGLTF.preload(ZOMBIE_URL);
