import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BallCollider,
  RigidBody,
  type RapierRigidBody,
} from "@react-three/rapier";
import { BIRD_RADIUS, STAGE_SCALE, STAGE_Z } from "../game/constants";
import type { Shot } from "../game/store";
import { useGame } from "../game/store";
import { sfx } from "../game/sfx";
import { BirdMesh } from "./BirdMesh";

export function ShotBird({ shot }: { shot: Shot }) {
  const body = useRef<RapierRigidBody>(null);
  const started = useRef(0);
  const slowTime = useRef(0);
  const done = useRef(false);
  const lastSound = useRef(0);
  const finishShot = useGame((state) => state.finishShot);

  useFrame((_, delta) => {
    const rigid = body.current;
    if (!rigid || done.current) return;
    const now = performance.now();
    if (!started.current) started.current = now;
    const elapsed = (now - started.current) / 1000;
    const position = rigid.translation();
    const velocity = rigid.linvel();
    const speed = Math.hypot(velocity.x, velocity.y);

    if (position.x > 32 || position.y < -6) {
      done.current = true;
      finishShot();
      return;
    }
    if (elapsed > 0.9 && speed < 1.3) {
      slowTime.current += delta;
      if (slowTime.current > 0.35) {
        done.current = true;
        finishShot();
        return;
      }
    } else {
      slowTime.current = 0;
    }
    if (elapsed > 9) {
      done.current = true;
      finishShot();
    }
  });

  return (
    <RigidBody
      ref={body}
      colliders={false}
      position={[shot.x, shot.y, STAGE_Z]}
      linearVelocity={[shot.vx, shot.vy, 0]}
      enabledRotations={[false, false, true]}
      enabledTranslations={[true, true, false]}
      ccd
      canSleep={false}
    >
      <BallCollider
        args={[BIRD_RADIUS]}
        density={4}
        friction={0.6}
        restitution={0.28}
        onContactForce={(payload) => {
          if (payload.totalForceMagnitude < 900) return;
          const now = performance.now();
          if (now - lastSound.current < 100) return;
          lastSound.current = now;
          sfx.hit();
        }}
      />
      <group scale={STAGE_SCALE}>
        <BirdMesh />
      </group>
    </RigidBody>
  );
}
