import { asset } from "../asset";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

export type AvatarState =
  | "idle"
  | "walk"
  | "run"
  | "sprint"
  | "strafeL"
  | "strafeR"
  | "backward"
  | "crouch"
  | "crouchWalk"
  | "shoot"
  | "reload"
  | "jump"
  | "block"
  | "dead";

export interface AvatarClips {
  idle?: string;
  walk?: string;
  run?: string;
  dead?: string;
}

export interface AvatarController {
  state: AvatarState;
  oneShot: string | null;
  oneShotId: number;
  timeScale: number;
  flash: number;
  pistol: boolean;
  clips: AvatarClips;
}

export interface AvatarHands {
  left: THREE.Object3D;
  right: THREE.Object3D;
}

export function createAvatarController(): AvatarController {
  return {
    state: "idle",
    oneShot: null,
    oneShotId: 0,
    timeScale: 1,
    flash: 0,
    pistol: false,
    clips: {},
  };
}

const MEDIUM_STATES: Record<AvatarState, string> = {
  idle: "Ranged_2H_Aiming",
  walk: "Walking_A",
  run: "Running_A",
  sprint: "Running_HoldingRifle",
  strafeL: "Running_Strafe_Left",
  strafeR: "Running_Strafe_Right",
  backward: "Walking_Backwards",
  crouch: "Crouching",
  crouchWalk: "Sneaking",
  shoot: "Ranged_2H_Shooting",
  reload: "Ranged_2H_Reload",
  jump: "Jump_Idle",
  block: "Melee_Blocking",
  dead: "Death_A",
};

const MEDIUM_PISTOL_STATES: Record<AvatarState, string> = {
  ...MEDIUM_STATES,
  idle: "Ranged_1H_Aiming",
  shoot: "Ranged_1H_Shooting",
  reload: "Ranged_1H_Reload",
};

const LARGE_STATES: Record<AvatarState, string> = {
  idle: "Idle_A",
  walk: "Walking_A",
  run: "Running_A",
  sprint: "Running_A",
  strafeL: "Walking_A",
  strafeR: "Walking_A",
  backward: "Walking_A",
  crouch: "Idle_A",
  crouchWalk: "Walking_A",
  shoot: "Idle_A",
  reload: "Idle_A",
  jump: "Idle_A",
  block: "Melee_Blocking",
  dead: "Death_A",
};

interface AvatarProps {
  rig: "medium" | "large";
  controller: { current: AvatarController };
  tint?: string;
  scale: number;
  footOffset?: number;
  handsRef?: { current: AvatarHands | null };
}

interface RigProps extends AvatarProps {
  model: THREE.Object3D;
  clips: THREE.AnimationClip[];
  states: Record<AvatarState, string>;
  pistolStates?: Record<AvatarState, string>;
}

export function Mannequin(props: AvatarProps) {
  return props.rig === "medium" ? <MediumRig {...props} /> : <LargeRig {...props} />;
}

function MediumRig(props: AvatarProps) {
  const character = useGLTF(asset("/models/mannequin_medium.glb"));
  const move = useGLTF(asset("/models/anim_medium_move.glb"));
  const general = useGLTF(asset("/models/anim_medium_general.glb"));
  const ranged = useGLTF(asset("/models/anim_medium_ranged.glb"));
  const melee = useGLTF(asset("/models/anim_medium_melee.glb"));
  const advanced = useGLTF(asset("/models/anim_medium_advanced.glb"));
  const simulation = useGLTF(asset("/models/anim_medium_simulation.glb"));
  const special = useGLTF(asset("/models/anim_medium_special.glb"));
  const clips = useMemo(
    () => [
      ...move.animations,
      ...general.animations,
      ...ranged.animations,
      ...melee.animations,
      ...advanced.animations,
      ...simulation.animations,
      ...special.animations,
    ],
    [move, general, ranged, melee, advanced, simulation, special],
  );
  return (
    <AvatarRig
      {...props}
      model={character.scene}
      clips={clips}
      states={MEDIUM_STATES}
      pistolStates={MEDIUM_PISTOL_STATES}
    />
  );
}

function LargeRig(props: AvatarProps) {
  const character = useGLTF(asset("/models/mannequin_large.glb"));
  const move = useGLTF(asset("/models/anim_large_move.glb"));
  const general = useGLTF(asset("/models/anim_large_general.glb"));
  const melee = useGLTF(asset("/models/anim_large_melee.glb"));
  const advanced = useGLTF(asset("/models/anim_large_advanced.glb"));
  const clips = useMemo(
    () => [...move.animations, ...general.animations, ...melee.animations, ...advanced.animations],
    [move, general, melee, advanced],
  );
  return <AvatarRig {...props} model={character.scene} clips={clips} states={LARGE_STATES} />;
}

function AvatarRig({
  model,
  clips,
  states,
  pistolStates,
  controller,
  tint,
  scale,
  footOffset = 0,
  handsRef,
}: RigProps) {
  const built = useMemo(() => {
    const root = clone(model);
    addSlot(root, "handslotr", "handr", -5.14e-10, -0.0575, 0.7071068);
    addSlot(root, "handslotl", "handl", 5.14e-10, -0.0575, -0.7071068);

    const materials: THREE.Material[] = [];
    root.traverse((object) => {
      if (object.name.includes("Head")) object.userData.head = true;
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const source = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const copies = source.map((material) => {
        const copy = material.clone();
        const standard = copy as THREE.MeshStandardMaterial;
        if (tint) {
          standard.color.set(tint);
          standard.emissive.set(tint);
          standard.emissiveIntensity = 0.18;
        }
        materials.push(copy);
        return copy;
      });
      mesh.material = Array.isArray(mesh.material) ? copies : copies[0];
    });

    const left = root.getObjectByName("handl");
    const right = root.getObjectByName("handr");
    const hands = left && right ? { left, right } : null;
    return { root, materials, hands };
  }, [model, tint]);

  useEffect(() => {
    return () => {
      for (const material of built.materials) material.dispose();
    };
  }, [built]);

  useEffect(() => {
    if (!handsRef) return;
    handsRef.current = built.hands;
    return () => {
      handsRef.current = null;
    };
  }, [built, handsRef]);

  const mixer = useMemo(() => new THREE.AnimationMixer(built.root), [built]);
  const actions = useMemo(() => {
    const map: Record<string, THREE.AnimationAction> = {};
    for (const clip of clips) {
      if (clip.name === "T-Pose" || map[clip.name]) continue;
      map[clip.name] = mixer.clipAction(clip);
    }
    return map;
  }, [mixer, clips]);

  const baseName = useRef<string | null>(null);
  const baseAction = useRef<THREE.AnimationAction | null>(null);
  const shotAction = useRef<THREE.AnimationAction | null>(null);
  const shotId = useRef(-1);
  const lastFlash = useRef(-1);

  useFrame((_, delta) => {
    const ctl = controller.current;
    mixer.update(Math.min(delta, 0.05) * ctl.timeScale);

    if (ctl.flash !== lastFlash.current) {
      lastFlash.current = ctl.flash;
      const intensity = 0.18 + ctl.flash * 2.8;
      for (const material of built.materials) {
        (material as THREE.MeshStandardMaterial).emissiveIntensity = intensity;
      }
    }

    if (ctl.oneShot && ctl.oneShotId !== shotId.current) {
      shotId.current = ctl.oneShotId;
      const action = actions[ctl.oneShot];
      if (action) {
        baseAction.current?.fadeOut(0.1);
        shotAction.current?.fadeOut(0.1);
        action.reset();
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.fadeIn(0.08).play();
        shotAction.current = action;
      }
    }

    if (shotAction.current) {
      if (shotAction.current.isRunning()) return;
      shotAction.current.fadeOut(0.15);
      shotAction.current = null;
      baseAction.current = null;
      baseName.current = null;
    }

    const activeStates = ctl.pistol && pistolStates ? pistolStates : states;
    let name = activeStates[ctl.state];
    if (ctl.state === "idle" && ctl.clips.idle) name = ctl.clips.idle;
    else if (ctl.state === "walk" && ctl.clips.walk) name = ctl.clips.walk;
    else if (ctl.state === "run" && ctl.clips.run) name = ctl.clips.run;
    else if (ctl.state === "dead" && ctl.clips.dead) name = ctl.clips.dead;

    const action = actions[name];
    if (!action || name === baseName.current) return;

    const previous = baseAction.current;
    action.reset();
    if (ctl.state === "dead") {
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
    } else {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
    }
    previous?.fadeOut(0.2);
    action.fadeIn(0.2).play();
    baseName.current = name;
    baseAction.current = action;
  });

  return (
    <group position={[0, footOffset, 0]} rotation-y={Math.PI} scale={scale}>
      <primitive object={built.root} />
    </group>
  );
}

function addSlot(root: THREE.Object3D, slot: string, hand: string, x: number, z: number, roll: number) {
  if (root.getObjectByName(slot)) return;
  const parent = root.getObjectByName(hand);
  if (!parent) return;
  const node = new THREE.Object3D();
  node.name = slot;
  node.position.set(x, 0.096125, z);
  node.quaternion.set(0, 0, roll, 0.7071068);
  parent.add(node);
}
