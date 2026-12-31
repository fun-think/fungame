/** 3D 特效：主题氛围粒子（花瓣 / 雪 / 星尘 / 气泡 / 余烬…）与事件爆发（爆炸、音爆、破箱、命中、星环）。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { ParticleKind, ThemeDef } from "../game/types";
import { fxQueue } from "../game/fx";
import { makeFrame, sampleFrame, trackPoint, type TrackRuntime } from "../game/spline";
import { getSoftDotTexture } from "./canvasTextures";

interface AmbientCfg {
  color: string;
  size: number;
  count: number;
  vx: number;
  vy: number;
  vz: number;
  sway: number;
  glow: boolean;
}

const AMBIENT: Record<ParticleKind, AmbientCfg> = {
  petal: { color: "#ffb3d4", size: 0.62, count: 110, vx: 2.2, vy: -1.0, vz: 0.6, sway: 1.2, glow: false },
  snow: { color: "#ffffff", size: 0.55, count: 130, vx: 0.8, vy: -2.4, vz: 0.3, sway: 0.8, glow: false },
  ember: { color: "#ff9a3c", size: 0.5, count: 100, vx: 0.6, vy: 1.6, vz: 0.4, sway: 1.4, glow: true },
  firefly: { color: "#fff2a8", size: 0.5, count: 70, vx: 0.3, vy: 0.15, vz: 0.3, sway: 1.6, glow: true },
  star: { color: "#fff6c4", size: 0.55, count: 120, vx: 0.9, vy: 0.25, vz: 0.5, sway: 0.8, glow: true },
  bubble: { color: "#bff4ff", size: 0.6, count: 90, vx: 0.3, vy: 1.7, vz: 0.2, sway: 1.5, glow: false },
  spark: { color: "#ffe27a", size: 0.45, count: 95, vx: 0.7, vy: 0.9, vz: 0.4, sway: 1.1, glow: true },
  leaf: { color: "#8fdc6a", size: 0.6, count: 85, vx: 1.8, vy: -1.1, vz: 0.5, sway: 1.4, glow: false },
};

function AmbientParticles({ kind, tr }: { kind: ParticleKind; tr: TrackRuntime }) {
  const cfg = AMBIENT[kind];
  const camera = useThree((s) => s.camera);
  const dot = useMemo(() => getSoftDotTexture(), []);
  const N = cfg.count;
  const data = useMemo(() => {
    let a = 987654321 + kind.length * 7919;
    const rnd = () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
    const off = new Float32Array(N * 3);
    const vel = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      off[i * 3] = (rnd() - 0.5) * 44;
      off[i * 3 + 1] = rnd() * 22 - 3;
      off[i * 3 + 2] = (rnd() - 0.5) * 44;
      vel[i * 3] = cfg.vx * (0.5 + rnd() * 0.9);
      vel[i * 3 + 1] = cfg.vy * (0.5 + rnd() * 0.9);
      vel[i * 3 + 2] = cfg.vz * (0.5 + rnd() * 0.9);
    }
    return { off, vel, phase: Array.from({ length: N }, () => rnd() * 10) };
  }, [N, kind, cfg]);

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.off, 3));
    return g;
  }, [data]);

  const mat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: dot,
        color: cfg.color,
        size: cfg.size,
        sizeAttenuation: true,
        transparent: true,
        opacity: cfg.glow ? 0.95 : 0.85,
        depthWrite: false,
        blending: cfg.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        toneMapped: false,
      }),
    [dot, cfg],
  );

  const points = useMemo(() => {
    const p = new THREE.Points(geo, mat);
    p.frustumCulled = false;
    return p;
  }, [geo, mat]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const off = data.off;
    const vel = data.vel;
    for (let i = 0; i < N; i++) {
      const k = i * 3;
      const ph = data.phase[i];
      off[k] += (vel[k] + Math.sin(t * 1.1 + ph) * cfg.sway) * dt;
      off[k + 1] += vel[k + 1] * dt + Math.sin(t * 2.2 + ph) * 0.25 * dt;
      off[k + 2] += (vel[k + 2] + Math.cos(t * 0.9 + ph) * cfg.sway * 0.7) * dt;
      if (off[k] > 22) off[k] -= 44;
      else if (off[k] < -22) off[k] += 44;
      if (off[k + 2] > 22) off[k + 2] -= 44;
      else if (off[k + 2] < -22) off[k + 2] += 44;
      if (off[k + 1] > 19) off[k + 1] = -3;
      else if (off[k + 1] < -3) off[k + 1] = 19;
    }
    geo.attributes.position.needsUpdate = true;
    // 跟随相机，粒子在视锥附近循环
    const cx = Math.round(camera.position.x * 0) + camera.position.x;
    const cz = camera.position.z;
    points.position.set(cx, camera.position.y, cz);
    void tr;
  });

  return <primitive object={points} />;
}

interface BurstSlot {
  group: THREE.Group;
  flash: THREE.Mesh;
  ring: THREE.Mesh;
  shards: THREE.Mesh[];
  flashMat: THREE.MeshBasicMaterial;
  ringMat: THREE.MeshBasicMaterial;
  shardMat: THREE.MeshBasicMaterial;
  active: boolean;
  t: number;
  dur: number;
  radius: number;
  base: THREE.Vector3;
  dirs: THREE.Vector3[];
}

const BURST_COUNT = 5;

function Bursts({ tr }: { tr: TrackRuntime }) {
  const fs = useMemo(() => makeFrame(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const cursor = useMemo(() => ({ i: 0 }), []);
  const slots = useMemo<BurstSlot[]>(() => {
    const arr: BurstSlot[] = [];
    const flashGeo = new THREE.SphereGeometry(1, 14, 10);
    const ringGeo = new THREE.RingGeometry(0.8, 1, 36);
    const shardGeo = new THREE.OctahedronGeometry(1, 0);
    for (let i = 0; i < BURST_COUNT; i++) {
      const group = new THREE.Group();
      group.visible = false;
      const flashMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
      const ringMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
      const shardMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
      const flash = new THREE.Mesh(flashGeo, flashMat);
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      group.add(flash, ring);
      const shards: THREE.Mesh[] = [];
      for (let k = 0; k < 8; k++) {
        const m = new THREE.Mesh(shardGeo, shardMat);
        group.add(m);
        shards.push(m);
      }
      arr.push({
        group, flash, ring, shards, flashMat, ringMat, shardMat,
        active: false, t: 0, dur: 0.5, radius: 2, base: new THREE.Vector3(),
        dirs: Array.from({ length: 8 }, () => new THREE.Vector3(1, 0, 0)),
      });
    }
    return arr;
  }, []);

  useEffect(
    () => () => {
      slots.forEach((s) => {
        s.flash.geometry.dispose();
        s.ring.geometry.dispose();
        if (s.shards[0]) s.shards[0].geometry.dispose();
        s.flashMat.dispose();
        s.ringMat.dispose();
        s.shardMat.dispose();
      });
    },
    [slots],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    // 生成新爆发
    while (fxQueue.length) {
      const ev = fxQueue.shift()!;
      const slot = slots[cursor.i % BURST_COUNT];
      cursor.i++;
      sampleFrame(tr, ev.dist, fs);
      trackPoint(tr, ev.dist, ev.x, 1.0, v);
      slot.group.position.copy(v);
      slot.base.copy(v);
      slot.active = true;
      slot.t = 0;
      slot.radius = ev.radius ?? 2;
      slot.dur = ev.kind === "explosion" ? 0.75 : ev.kind === "horn" ? 0.5 : 0.4;
      const col = new THREE.Color(ev.color ?? "#ffe27a");
      slot.flashMat.color.copy(col);
      slot.ringMat.color.copy(col);
      slot.shardMat.color.copy(col);
      slot.group.visible = true;
      const seed = Math.random() * 6.28 + cursor.i;
      for (let k = 0; k < 8; k++) {
        const a = seed + (k / 8) * Math.PI * 2;
        const el = 0.25 + ((k * 37) % 10) / 16;
        slot.dirs[k].set(Math.cos(a), el, Math.sin(a)).normalize();
      }
    }
    // 更新
    for (const s of slots) {
      if (!s.active) continue;
      s.t += dt / s.dur;
      if (s.t >= 1) {
        s.active = false;
        s.group.visible = false;
        continue;
      }
      const t = s.t;
      const e = 1 - Math.pow(1 - t, 2.2);
      s.flash.scale.setScalar(s.radius * (0.35 + e * 0.55));
      s.flashMat.opacity = (1 - t) * 0.55;
      const rs = s.radius * (0.35 + e * 1.15);
      s.ring.scale.set(rs, rs, rs);
      s.ringMat.opacity = (1 - t) * 0.95;
      s.shardMat.opacity = Math.min(1, (1 - t) * 1.5);
      for (let k = 0; k < 8; k++) {
        const d = s.dirs[k];
        const r = s.radius * (0.25 + e * 0.95);
        s.shards[k].position.set(d.x * r, d.y * r - t * t * 1.6, d.z * r);
        s.shards[k].scale.setScalar((1 - t) * s.radius * 0.16 + 0.05);
        s.shards[k].rotation.set(t * 7 + k, t * 5, k);
      }
    }
  });

  return (
    <group>
      {slots.map((s, i) => (
        <primitive key={i} object={s.group} />
      ))}
    </group>
  );
}

export function Effects({ theme, tr }: { theme: ThemeDef; tr: TrackRuntime }) {
  return (
    <group>
      <AmbientParticles kind={theme.particles} tr={tr} />
      <Bursts tr={tr} />
    </group>
  );
}

export default Effects;
