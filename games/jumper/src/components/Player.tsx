import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  CanvasTexture,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Vector2,
  Vector3,
} from "three";
import { containsPoint, lerp } from "../game/engine";
import {
  PLAYER_COLLISION_RADIUS,
  isOverPlatformTop,
  isWithinPlatformBody,
  sideHit,
} from "../game/collision";
import { useGame } from "../game/store";
import type { Phase } from "../game/types";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const PAWN_PROFILE = [
  new Vector2(0.001, 0),
  new Vector2(0.33, 0),
  new Vector2(0.4, 0.045),
  new Vector2(0.4, 0.1),
  new Vector2(0.31, 0.17),
  new Vector2(0.26, 0.36),
  new Vector2(0.232, 0.61),
  new Vector2(0.25, 0.74),
  new Vector2(0.31, 0.83),
  new Vector2(0.33, 0.88),
  new Vector2(0.19, 0.915),
  new Vector2(0.175, 1.0),
];

function useShadowTexture() {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext("2d");
    if (context) {
      const gradient = context.createRadialGradient(64, 64, 3, 64, 64, 62);
      gradient.addColorStop(0, "rgba(54, 42, 30, 0.55)");
      gradient.addColorStop(0.5, "rgba(54, 42, 30, 0.22)");
      gradient.addColorStop(1, "rgba(54, 42, 30, 0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
    }
    return new CanvasTexture(canvas);
  }, []);

  return texture;
}

/**
 * 主角：一只奶油色的棋子。位移/翻转在外层组，压扁拉伸在内层组，
 * 阴影是独立的世界空间平面，会跟随角色并投在脚下的平台上。
 */
export function Player() {
  const outer = useRef<Group>(null);
  const flip = useRef<Group>(null);
  const squash = useRef<Group>(null);
  const chargeRing = useRef<Mesh>(null);
  const chargeRingMaterial = useRef<MeshBasicMaterial>(null);
  const shadow = useRef<Mesh>(null);
  const shadowMaterial = useRef<MeshBasicMaterial>(null);
  const shadowTexture = useShadowTexture();

  const lastRunId = useRef(-1);
  const lastPhase = useRef<Phase>("ready");
  const lastJumpAt = useRef(-1);
  const completed = useRef(false);
  const falling = useRef(false);
  const fallStartedAt = useRef(0);
  const fallVelocity = useRef(0);
  const fallSpin = useRef(0);
  const fallSpinSpeed = useRef(7);
  const fallHorizontal = useRef({ x: 0, z: 0 });
  const fallImpact = useRef(0);
  const lastBumpAt = useRef(0);
  const lastDir = useRef({ x: 0, z: 1 });
  const landAt = useRef(0);
  const scratch = useMemo(
    () => ({ axis: new Vector3(), quaternion: new Quaternion() }),
    [],
  );

  useFrame((_, rawDelta) => {
    const state = useGame.getState();
    const now = performance.now();
    const delta = Math.min(0.05, rawDelta);
    const group = outer.current;
    const flipGroup = flip.current;
    const squashGroup = squash.current;
    if (!group || !flipGroup || !squashGroup) return;

    if (state.runId !== lastRunId.current) {
      lastRunId.current = state.runId;
      lastJumpAt.current = -1;
      completed.current = false;
      falling.current = false;
      landAt.current = 0;
      fallImpact.current = 0;
      lastBumpAt.current = 0;
      flipGroup.quaternion.identity();
      squashGroup.position.x = 0;
      group.visible = true;
    }

    if (state.phase === "playing" && lastPhase.current !== "playing") {
      landAt.current = now;
    }

    let scaleX = 1;
    let scaleY = 1;
    let jitter = 0;

    if (state.phase === "jumping" && state.jump) {
      const jump = state.jump;
      if (jump.startedAt !== lastJumpAt.current) {
        lastJumpAt.current = jump.startedAt;
        completed.current = false;
        lastDir.current = { ...jump.dir };
        landAt.current = 0;
      }

      const t = clamp01(
        (now - jump.startedAt) / (jump.duration * 1000),
      );
      const x = lerp(jump.from.x, jump.to.x, t);
      const z = lerp(jump.from.z, jump.to.z, t);
      const arc = 4 * jump.height * t * (1 - t);
      group.position.set(x, 0.03 + arc, z);

      scratch.axis.set(jump.dir.z, 0, -jump.dir.x);
      if (scratch.axis.lengthSq() < 1e-6) scratch.axis.set(1, 0, 0);
      scratch.axis.normalize();
      scratch.quaternion.setFromAxisAngle(
        scratch.axis,
        jump.spin * Math.PI * 2 * easeInOutCubic(t),
      );
      flipGroup.quaternion.copy(scratch.quaternion);

      if (t < 0.18) {
        const k = Math.sin((t / 0.18) * Math.PI * 0.5);
        scaleY = 1 + 0.14 * k;
        scaleX = 1 - 0.065 * k;
      } else if (t > 0.88) {
        const k = (t - 0.88) / 0.12;
        scaleY = 1 - 0.1 * k;
        scaleX = 1 + 0.05 * k;
      }

      if (t >= 1 && !completed.current) {
        completed.current = true;
        group.position.set(jump.to.x, 0.03, jump.to.z);
        state.settleJump();
      }
    } else if (state.phase === "falling") {
      if (!falling.current) {
        falling.current = true;
        fallStartedAt.current = now;
        fallVelocity.current = 0;
        fallSpin.current = 0;
        fallSpinSpeed.current = 7;
        fallImpact.current = 0;
        lastBumpAt.current = 0;
        fallHorizontal.current = {
          x: lastDir.current.x * 0.85,
          z: lastDir.current.z * 0.85,
        };
      }

      const elapsed = (now - fallStartedAt.current) / 1000;
      const previousY = group.position.y;
      fallVelocity.current -= 17 * delta;

      let x = group.position.x + fallHorizontal.current.x * delta;
      let z = group.position.z + fallHorizontal.current.z * delta;
      let y = previousY + fallVelocity.current * delta;
      let bumped = false;

      for (const platform of state.platforms) {
        // 从上方穿过顶面：落在平台上并弹一下，再翻下去。
        if (
          fallVelocity.current < 0 &&
          previousY >= -0.02 &&
          y <= 0.045 &&
          isOverPlatformTop(platform, x, z)
        ) {
          let nx = x - platform.x;
          let nz = z - platform.z;
          const normalLength = Math.hypot(nx, nz);
          if (normalLength < 1e-4) {
            nx = lastDir.current.x;
            nz = lastDir.current.z;
          } else {
            nx /= normalLength;
            nz /= normalLength;
          }

          y = 0.03;
          fallVelocity.current = Math.min(
            3.4,
            Math.max(1.25, -fallVelocity.current * 0.32),
          );
          fallHorizontal.current.x =
            fallHorizontal.current.x * 0.45 + nx * 1.7;
          fallHorizontal.current.z =
            fallHorizontal.current.z * 0.45 + nz * 1.7;
          fallSpinSpeed.current = Math.min(
            11,
            fallSpinSpeed.current + 3,
          );
          fallImpact.current = 1;
          bumped = true;
          break;
        }

        // 身体侧面撞到平台：沿最近侧面推出去，避免穿模。
        if (isWithinPlatformBody(y, platform)) {
          const hit = sideHit(
            platform,
            x,
            z,
            PLAYER_COLLISION_RADIUS,
            lastDir.current.x,
            lastDir.current.z,
          );
          if (hit) {
            x += hit.nx * (hit.penetration + 0.015);
            z += hit.nz * (hit.penetration + 0.015);
            const into =
              fallHorizontal.current.x * hit.nx +
              fallHorizontal.current.z * hit.nz;
            const outwardSpeed = Math.max(
              0.9,
              Math.min(2.4, Math.abs(into) * 0.6),
            );
            fallHorizontal.current.x =
              fallHorizontal.current.x * 0.35 + hit.nx * outwardSpeed;
            fallHorizontal.current.z =
              fallHorizontal.current.z * 0.35 + hit.nz * outwardSpeed;
            fallVelocity.current *= 0.88;
            fallSpinSpeed.current = Math.min(
              12,
              fallSpinSpeed.current + 2.5,
            );
            fallImpact.current = 1;
            bumped = true;
            break;
          }
        }
      }

      group.position.set(x, y, z);
      fallImpact.current = Math.max(0, fallImpact.current - delta * 5);
      fallSpin.current += delta * fallSpinSpeed.current;
      scratch.axis.set(lastDir.current.z, 0, -lastDir.current.x);
      if (scratch.axis.lengthSq() < 1e-6) scratch.axis.set(1, 0, 0);
      scratch.axis.normalize();
      flipGroup.quaternion.setFromAxisAngle(scratch.axis, fallSpin.current);
      scaleY = 1.04 - fallImpact.current * 0.22;
      scaleX = 0.96 + fallImpact.current * 0.12;

      if (bumped && now - lastBumpAt.current > 220) {
        lastBumpAt.current = now;
        state.bump(x, z);
      }

      if (
        elapsed > 1.15 &&
        (group.position.y < -1.3 || elapsed > 2.3)
      ) {
        state.finishGameOver();
        group.visible = false;
      }
    } else {
      group.position.set(state.player.x, 0.03, state.player.z);
      falling.current = false;
      completed.current = false;
      flipGroup.quaternion.identity();

      if (state.phase === "charging") {
        const p = state.power;
        scaleY = 1 - 0.3 * p;
        scaleX = 1 + 0.18 * p;
        jitter =
          Math.sin(now * 0.055) * 0.012 * p * p +
          Math.sin(now * 0.027) * 0.006 * p * p;
      } else if (state.phase === "playing" && landAt.current > 0) {
        const age = (now - landAt.current) / 1000;
        if (age < 0.45) {
          const impact = Math.max(0, 1 - age / 0.42);
          const wobble = Math.cos(age * 24);
          scaleY -= 0.2 * impact * wobble;
          scaleX += 0.11 * impact * wobble;
        }
        const breathe = 1 + Math.sin(now * 0.003) * 0.007;
        scaleY *= breathe;
      } else {
        const breathe = 1 + Math.sin(now * 0.0026) * 0.012;
        scaleY = breathe;
        scaleX = 1 - (breathe - 1) * 0.5;
      }
    }

    const sX = Math.max(0.35, scaleX);
    const sY = Math.max(0.35, scaleY);
    squashGroup.scale.set(sX, sY, sX);
    squashGroup.position.x = jitter;

    const charging = state.phase === "charging";
    if (chargeRing.current && chargeRingMaterial.current) {
      chargeRing.current.visible = charging;
      if (charging) {
        const p = state.power;
        chargeRing.current.scale.setScalar(0.9 + p * 0.6);
        chargeRingMaterial.current.opacity = 0.26 + p * 0.42;
      }
    }

    if (shadow.current && shadowMaterial.current) {
      let supported = false;
      for (const platform of state.platforms) {
        if (containsPoint(platform, group.position.x, group.position.z, 1)) {
          supported = true;
          break;
        }
      }
      const height = Math.max(0, group.position.y - 0.03);
      const opacity =
        supported && group.position.y > -0.2
          ? Math.max(0.055, 0.38 - height * 0.11)
          : 0;
      shadow.current.position.set(
        group.position.x,
        0.022,
        group.position.z,
      );
      shadow.current.scale.setScalar(1 + height * 0.1);
      shadowMaterial.current.opacity = opacity;
      shadow.current.visible = opacity > 0.01;
    }

    lastPhase.current = state.phase;
  });

  return (
    <>
      <group ref={outer} name="player" position={[0, 0.03, 0]}>
        <group ref={flip} position={[0, 0.76, 0]}>
          <group position={[0, -0.76, 0]}>
            <group ref={squash}>
              <group rotation={[0, Math.PI / 4, 0]}>
                {/* 身体 */}
                <mesh castShadow receiveShadow>
                  <latheGeometry args={[PAWN_PROFILE, 48]} />
                  <meshStandardMaterial
                    color="#F7F1E3"
                    roughness={0.4}
                    metalness={0.02}
                    emissive="#FFF3D8"
                    emissiveIntensity={0.045}
                  />
                </mesh>

                {/* 底座装饰 */}
                <mesh
                  position={[0, 0.065, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                  castShadow
                >
                  <torusGeometry args={[0.355, 0.032, 10, 48]} />
                  <meshStandardMaterial
                    color="#E7B05C"
                    roughness={0.4}
                    metalness={0.25}
                  />
                </mesh>

                {/* 胸口小纽扣 */}
                <mesh position={[0, 0.72, 0.248]}>
                  <sphereGeometry args={[0.038, 16, 16]} />
                  <meshStandardMaterial
                    color="#E7B05C"
                    roughness={0.3}
                    metalness={0.4}
                  />
                </mesh>

                {/* 围巾 */}
                <mesh
                  position={[0, 0.965, 0]}
                  rotation={[Math.PI / 2, 0, 0]}
                  castShadow
                >
                  <torusGeometry args={[0.22, 0.058, 12, 32]} />
                  <meshStandardMaterial
                    color="#EC7F68"
                    roughness={0.58}
                    metalness={0.02}
                  />
                </mesh>
                <mesh position={[0.105, 0.945, 0.225]} castShadow>
                  <sphereGeometry args={[0.065, 16, 16]} />
                  <meshStandardMaterial color="#EC7F68" roughness={0.55} />
                </mesh>

                {/* 头 */}
                <mesh position={[0, 1.26, 0]} castShadow receiveShadow>
                  <sphereGeometry args={[0.335, 40, 32]} />
                  <meshStandardMaterial
                    color="#FAF5E9"
                    roughness={0.38}
                    metalness={0.01}
                    emissive="#FFF4DC"
                    emissiveIntensity={0.05}
                  />
                </mesh>

                {/* 眼睛 */}
                <mesh position={[-0.118, 1.315, 0.3]}>
                  <sphereGeometry args={[0.037, 16, 16]} />
                  <meshStandardMaterial
                    color="#34313B"
                    roughness={0.18}
                    metalness={0.1}
                  />
                </mesh>
                <mesh position={[0.118, 1.315, 0.3]}>
                  <sphereGeometry args={[0.037, 16, 16]} />
                  <meshStandardMaterial
                    color="#34313B"
                    roughness={0.18}
                    metalness={0.1}
                  />
                </mesh>
                <mesh position={[-0.13, 1.33, 0.326]}>
                  <sphereGeometry args={[0.011, 8, 8]} />
                  <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
                </mesh>
                <mesh position={[0.106, 1.33, 0.326]}>
                  <sphereGeometry args={[0.011, 8, 8]} />
                  <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
                </mesh>

                {/* 微笑 */}
                <mesh
                  position={[0, 1.17, 0.312]}
                  rotation={[0, 0, Math.PI]}
                >
                  <torusGeometry args={[0.052, 0.011, 8, 20, Math.PI]} />
                  <meshStandardMaterial color="#4A4048" roughness={0.35} />
                </mesh>
              </group>
            </group>
          </group>
        </group>

        <mesh
          ref={chargeRing}
          position={[0, 0.045, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={3}
          visible={false}
        >
          <ringGeometry args={[0.55, 0.635, 64]} />
          <meshBasicMaterial
            ref={chargeRingMaterial}
            color="#EF8A6D"
            transparent
            opacity={0.4}
            depthWrite={false}
            side={DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>

      <mesh
        ref={shadow}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.022, 0]}
        renderOrder={2}
      >
        <planeGeometry args={[1.55, 1.55]} />
        <meshBasicMaterial
          ref={shadowMaterial}
          map={shadowTexture ?? undefined}
          transparent
          opacity={0.38}
          depthWrite={false}
          polygonOffset
          polygonOffsetFactor={-2}
          polygonOffsetUnits={-2}
          side={DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}
