/** 追尾相机：倒计时前侧运镜 → 无延迟跟随的追尾视角（加速拉远 / FOV 拉伸 / 漂移侧摆）→ 完赛环绕；带弯道侧倾与创伤震屏。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { CC_BY_VALUE } from "../game/data";
import { feel, prefersReducedMotion } from "../game/feel";
import { getLiveEngine } from "../game/session";
import { useGame } from "../game/store";
import { makeFrame, sampleFrame, trackPoint, type TrackRuntime } from "../game/spline";

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function CameraRig({ tr }: { tr: TrackRuntime }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const s = useRef({
    lat: 0, h: 3.8, back: 7.3, lookLat: 0, lookY: 1.1, lookAhead: 8,
    fov: 66, side: 0, init: false, orbit: 0.55,
  });
  const memo = useMemo(
    () => ({
      fs: makeFrame(),
      pos: new THREE.Vector3(),
      look: new THREE.Vector3(),
      center: new THREE.Vector3(),
    }),
    [],
  );

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const engine = getLiveEngine();
    if (!engine) return;
    const store = useGame.getState();
    const sm = s.current;
    const time = state.clock.elapsedTime;
    const reduced = prefersReducedMotion();
    const p = engine.racers[0];
    const fs = memo.fs;
    sampleFrame(tr, p.dist, fs);
    const aspect = Math.max(0.4, camera.aspect);
    const portrait = THREE.MathUtils.clamp((1.05 - aspect) / 0.55, 0, 1);
    const ccSpeed = CC_BY_VALUE[engine.cc].maxSpeed;
    const speedT = THREE.MathUtils.clamp((p.speed - ccSpeed * 0.35) / (ccSpeed * 1.05), 0, 1);

    /* ---------------- 完赛环绕 ---------------- */
    if (store.screen === "raceResult" || store.screen === "cupResult") {
      trackPoint(tr, p.dist, p.x, 1.05 + p.yOff, memo.center);
      sm.orbit += dt * 0.42;
      const a = sm.orbit;
      const radius = 7.4 + portrait * 2.5;
      memo.pos.set(
        memo.center.x + fs.rx * Math.cos(a) * radius + fs.tx * Math.sin(a) * radius,
        memo.center.y + 2.35 + Math.sin(a * 0.6) * 0.35,
        memo.center.z + fs.rz * Math.cos(a) * radius + fs.tz * Math.sin(a) * radius,
      );
      camera.position.copy(memo.pos);
      camera.up.set(0, 1, 0);
      camera.lookAt(memo.center);
      if (Math.abs(camera.fov - 54) > 0.05) {
        camera.fov = 54;
        camera.updateProjectionMatrix();
      }
      sm.init = false;
      return;
    }

    /* ---------------- 追尾机位（在赛道局部坐标中平滑，避免高速滞后） ---------------- */
    const back = 7.3 + portrait * 3.4 - speedT * 0.5 + (p.airborne ? 0.4 : 0);
    const lat = p.x * 0.48 + (p.drifting ? p.driftDir * 0.8 : 0);
    const height = 3.85 + portrait * 1.4 + p.yOff * 0.28 + p.antiBlend * 0.2 - speedT * 0.1 + (p.glider ? 0.3 : 0);
    const lookAhead = 8.0;
    const lookLat = p.x * 0.34 + p.steer * 1.05;
    const lookY = 1.15 + p.yOff * 0.32 + p.antiBlend * 0.14;

    // 倒计时：从车头前侧运镜平滑过渡到追尾机位
    const countdown = store.screen === "countdown" ? (store.hud?.countdown ?? 0) : 0;
    const k = smoothstep(0, 1, 1 - THREE.MathUtils.clamp(countdown / 3.0, 0, 1));
    const tb = lerp(-8.6, back, k);
    const tl = lerp(p.x + 5.4, lat, k);
    const th = lerp(2.65 + countdown * 0.22, height, k);
    const tla = lerp(-0.4, lookAhead, k);
    const tll = lerp(p.x, lookLat, k);
    const tly = lerp(1.2, lookY, k);

    if (!sm.init) {
      sm.init = true;
      sm.lat = tl;
      sm.h = th;
      sm.back = tb;
      sm.lookLat = tll;
      sm.lookY = tly;
      sm.lookAhead = tla;
      sm.fov = 66;
      sm.side = 0;
    }
    sm.lat = damp(sm.lat, tl, 7.5, dt);
    sm.h = damp(sm.h, th, 7.5, dt);
    sm.back = damp(sm.back, tb, k < 0.999 ? 5.2 : 9, dt);
    sm.lookLat = damp(sm.lookLat, tll, 9, dt);
    sm.lookY = damp(sm.lookY, tly, 9, dt);
    sm.lookAhead = damp(sm.lookAhead, tla, 7, dt);

    const targetFov = 64 + speedT * 9 + (p.boostTime > 0 ? 5 : 0) + (p.starTime > 0 ? 2 : 0) - portrait * 5 + (p.glider ? 2 : 0);
    sm.fov = damp(sm.fov, targetFov, 4.2, dt);
    const targetSide = p.drifting ? -p.driftDir * 0.5 : 0;
    sm.side = damp(sm.side, targetSide, 5, dt);

    trackPoint(tr, p.dist - sm.back, sm.lat + sm.side, sm.h, memo.pos);
    trackPoint(tr, p.dist + sm.lookAhead, sm.lookLat, sm.lookY, memo.look);

    camera.position.copy(memo.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(memo.look);

    // 弯道与漂移侧倾
    let roll = fs.bank * 0.55 + (p.drifting ? p.driftDir * 0.035 : 0) * (1 - portrait * 0.5);
    if (p.spinTime > 0) roll += Math.sin(p.spinT * 9) * 0.05;
    camera.rotateZ(roll);

    // 创伤震屏
    feel.trauma = Math.max(0, feel.trauma - dt * 1.8);
    if (!reduced && feel.trauma > 0.01) {
      const sh = feel.trauma * feel.trauma;
      const f = time * 42;
      camera.position.x += (Math.sin(f * 1.3 + 1) + Math.sin(f * 2.1)) * 0.5 * sh * 0.55;
      camera.position.y += (Math.cos(f * 1.7 + 2) + Math.sin(f * 2.5)) * 0.5 * sh * 0.45;
      camera.rotateZ(Math.sin(f * 1.9 + 3) * 0.03 * sh);
    }

    if (Math.abs(camera.fov - sm.fov) > 0.01) {
      camera.fov = sm.fov;
      camera.updateProjectionMatrix();
    }
  });

  return null;
}

export default CameraRig;
