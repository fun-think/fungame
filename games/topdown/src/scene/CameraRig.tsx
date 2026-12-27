import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { world } from "../game/instance";

const HEIGHT = 18.6;
const DISTANCE = 13.4;
const LOOK_HEIGHT = 1.2;

export function CameraRig() {
  const { camera } = useThree();
  const look = useMemo(() => new THREE.Vector3(), []);
  const kick = useRef(0);
  const lead = useRef(new THREE.Vector2());

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.1);
    const p = world.player;
    const shake = Math.min(world.shake, 1.6);
    const sx = (Math.random() - 0.5) * shake;
    const sz = (Math.random() - 0.5) * shake;
    const k = 1 - Math.exp(-dt * 4.5);

    // 冲刺时镜头轻推（拉近 + 压低），强化速度感
    kick.current += ((p.dashTime > 0 ? 1 : 0) - kick.current) * (1 - Math.exp(-dt * 12));
    // 前瞻：朝移动方向偏移视野，提前看到前方敌群
    const sp = Math.hypot(p.vx, p.vz);
    const lx = sp > 0.6 ? (p.vx / sp) * 1.25 : Math.cos(p.aim) * 0.5;
    const lz = sp > 0.6 ? (p.vz / sp) * 1.25 : Math.sin(p.aim) * 0.5;
    const lk = 1 - Math.exp(-dt * 3.2);
    lead.current.x += (lx - lead.current.x) * lk;
    lead.current.y += (lz - lead.current.y) * lk;

    const tx = p.x + lead.current.x;
    const tz = p.z + lead.current.y;
    const dist = DISTANCE - kick.current * 1.6;
    const height = HEIGHT - kick.current * 1.0;

    camera.position.x += (tx + sx - camera.position.x) * k;
    camera.position.z += (tz + dist + sz - camera.position.z) * k;
    camera.position.y += (height - camera.position.y) * k;

    look.set(tx, LOOK_HEIGHT, tz);
    camera.lookAt(look);
  });

  return null;
}
