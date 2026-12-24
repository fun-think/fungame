import { asset } from "../asset";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TEAMS } from "../game/config";
import { useGame } from "../game/GameContext";
import { clamp } from "../game/math";
import { createShadowTexture } from "../game/textures";
import type { Player } from "../game/types";

const skinTones = ["#c88f6a", "#a86a48", "#79452e", "#e3b490", "#5b3324"];
const hairColors = ["#14100d", "#1f1712", "#2a1c12", "#0d0c0b"];

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

function materialFor(name: string, player: Player) {
  const isGk = player.role === "gk";
  const team = TEAMS[player.team];
  const skin = skinTones[player.number % skinTones.length];
  const hair = hairColors[player.number % hairColors.length];
  const key = `${name}-${player.team}-${isGk}-${skin}-${hair}`;
  const cached = materialCache.get(key);
  if (cached) return cached;

  let color = "#ffffff";
  let roughness = 0.62;
  let metalness = 0.02;
  switch (name) {
    case "Kit":
      color = isGk ? team.gkPrimary : team.primary;
      roughness = 0.55;
      break;
    case "Trim":
      color = isGk ? team.gkSecondary : team.secondary;
      roughness = 0.5;
      break;
    case "Shorts":
      color = isGk ? team.gkSecondary : team.shorts;
      break;
    case "Socks":
      color = isGk ? team.gkPrimary : team.socks;
      break;
    case "Skin":
      color = skin;
      roughness = 0.72;
      break;
    case "Hair":
      color = hair;
      roughness = 0.85;
      break;
    case "Boots":
      color = "#101014";
      roughness = 0.35;
      metalness = 0.25;
      break;
    case "Gloves":
      color = isGk ? "#f4fbff" : "#ffffff";
      break;
    case "Eyes":
      color = "#050506";
      roughness = 0.2;
      break;
    default:
      color = "#8a93a0";
  }
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness });
  material.name = key;
  materialCache.set(key, material);
  return material;
}

function buildModel(source: THREE.Object3D, player: Player) {
  const clone = source.clone(true);
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const replacements = mats.map((m) => materialFor(m.name, player));
      obj.material = Array.isArray(obj.material) ? replacements : replacements[0];
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;
    }
    if (obj.name.startsWith("Glove")) {
      obj.visible = player.role === "gk";
    }
  });
  return clone;
}

const shadowTexture = createShadowTexture();

function PlayerView({ player }: { player: Player }) {
  const { world } = useGame();
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const userRing = useRef<THREE.Mesh>(null);
  const phase = useRef(Math.random() * Math.PI * 2);
  const nodes = useRef<Record<string, THREE.Object3D>>({});
  const { scene } = useGLTF(asset("/models/player.glb"));
  const model = useMemo(() => buildModel(scene, player), [scene, player]);

  useEffect(() => {
    const found: Record<string, THREE.Object3D> = {};
    for (const name of ["ArmL", "ArmR", "LegL", "LegR", "Torso", "Hips", "Head"]) {
      const node = model.getObjectByName(name);
      if (node) found[name] = node;
    }
    nodes.current = found;
  }, [model]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (!group.current || !body.current) return;
    const p = player;
    group.current.position.set(p.pos.x, 0, p.pos.z);
    group.current.rotation.y = p.facing;

    const speed = Math.hypot(p.vel.x, p.vel.z);
    const activity = clamp(speed / 5.2, 0, 1.25);
    phase.current += dt * (4.4 + speed * 1.9);
    const swing = Math.sin(phase.current) * (0.18 + 0.72 * activity);
    const armSwing = -swing * 0.72;

    const legs = nodes.current;
    const kickT = p.kickAnim > 0 ? Math.sin((1 - p.kickAnim / 0.3) * Math.PI) : 0;
    if (legs.LegL) legs.LegL.rotation.x = swing;
    if (legs.LegR) legs.LegR.rotation.x = -swing - kickT * 1.35;
    if (legs.ArmL) legs.ArmL.rotation.x = armSwing + kickT * 0.35;
    if (legs.ArmR) legs.ArmR.rotation.x = -armSwing - kickT * 0.35;
    if (legs.Torso) legs.Torso.rotation.x = 0.02 + activity * 0.09 + kickT * 0.06;
    if (legs.Hips) legs.Hips.rotation.y = Math.sin(phase.current) * 0.08 * activity;
    if (legs.Head) legs.Head.rotation.y = Math.sin(phase.current * 0.42) * 0.06;

    const diveT = p.diveTimer > 0 ? Math.sin((1 - p.diveTimer / 0.55) * Math.PI) : 0;
    body.current.rotation.z = -p.dive * diveT * 1.12;
    body.current.rotation.x = 0;
    body.current.position.y =
      Math.abs(Math.sin(phase.current * 2)) * 0.035 * activity +
      Math.sin(state.clock.elapsedTime * 2.4 + player.number) * 0.005 +
      diveT * 0.24;
    body.current.rotation.y = Math.sin(state.clock.elapsedTime * 1.4 + player.number) * 0.015;

    if (userRing.current) {
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 5.2) * 0.06;
      const show = p.isUser && world.phase !== "menu";
      userRing.current.visible = show;
      userRing.current.scale.setScalar(pulse);
      const mat = userRing.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.55 + Math.sin(state.clock.elapsedTime * 5.2) * 0.15;
    }
  });

  const ringColor = player.role === "gk" ? "#ffd166" : TEAMS[player.team].primary;

  return (
    <group ref={group}>
      <group ref={body} scale={1.12}>
        <primitive object={model} />
      </group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.012}>
        <ringGeometry args={[0.38, 0.44, 32]} />
        <meshBasicMaterial color={ringColor} transparent opacity={0.36} depthWrite={false} />
      </mesh>
      <mesh ref={userRing} rotation-x={-Math.PI / 2} position-y={0.018}>
        <ringGeometry args={[0.52, 0.62, 40]} />
        <meshBasicMaterial
          color="#d9fff2"
          transparent
          opacity={0.65}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.008}>
        <circleGeometry args={[0.62, 24]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={0.62}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

export function Players() {
  const { world } = useGame();
  return (
    <group>
      {world.players.map((player) => (
        <PlayerView key={player.id} player={player} />
      ))}
    </group>
  );
}

useGLTF.preload(asset("/models/player.glb"));
