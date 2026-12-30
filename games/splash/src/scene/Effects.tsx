/** 3D 特效：水花 / 星屑 / 彩纸点精灵粒子池（1 次 draw call）+ 扩散光环池 + 板尾持续浪花尾迹。 */
import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { engine } from "../game/engine";
import { useGameStore } from "../game/store";
import { vfxQueue, type VfxColor, VFX_COLORS } from "../game/vfx";
import { makeGlowTexture } from "./canvasTextures";
import { createFrame, frameAt, framePoint, frameQuaternion } from "./trackFrame";

const MAX_PARTICLES = 480;
const MAX_RINGS = 16;

interface ParticleData {
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  vz: Float32Array;
  life: Float32Array;
  maxLife: Float32Array;
  size: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  gravity: Float32Array;
  scroll: Float32Array;
}

interface RingData {
  active: boolean;
  life: number;
  maxLife: number;
  radius: number;
  grow: number;
  vertical: boolean;
  scroll: number;
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
}

function makeParticleData(): ParticleData {
  const f = () => new Float32Array(MAX_PARTICLES);
  return { x: f(), y: f(), z: f(), vx: f(), vy: f(), vz: f(), life: f(), maxLife: f(), size: f(), r: f(), g: f(), b: f(), gravity: f(), scroll: f() };
}

function makeRingData(): RingData[] {
  return Array.from({ length: MAX_RINGS }, () => ({
    active: false,
    life: 0,
    maxLife: 1,
    radius: 1,
    grow: 2,
    vertical: false,
    scroll: 0.2,
    x: 0,
    y: 0,
    z: 0,
    r: 1,
    g: 1,
    b: 1,
  }));
}

const PARTICLE_VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (330.0 / max(0.6, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

export function Effects() {
  const data = useMemo(makeParticleData, []);
  const rings = useMemo(makeRingData, []);
  const cursor = useRef(0);
  const lastTravel = useRef(0);
  const wakeAcc = useRef(0);
  const pointsRef = useRef<THREE.Points>(null);
  const ringRefs = useRef<Array<THREE.Mesh | null>>([]);
  const rnd = useMemo(() => {
    let s = 1337;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }, []);

  const glowTex = useMemo(makeGlowTexture, []);
  // 粒子与光环都保存在「滑道本地坐标」：x 横向、y 相对槽底高度、z 相对玩家的里程差（负值为前方）。
  const scratch = useMemo(() => ({ f: createFrame(), world: new THREE.Vector3(), quat: new THREE.Quaternion() }), []);
  const { geometry, material } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(new Float32Array(MAX_PARTICLES), 1).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -30), 400);
    const m = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: glowTex }, uPixelRatio: { value: 1 } },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry: g, material: m };
  }, [glowTex]);

  useLayoutEffect(() => {
    if (pointsRef.current) pointsRef.current.frustumCulled = false;
  }, []);

  const emit = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    size: number,
    color: VfxColor,
    gravity: number,
    scroll: number,
  ) => {
    const i = cursor.current;
    cursor.current = (cursor.current + 1) % MAX_PARTICLES;
    data.x[i] = x;
    data.y[i] = y;
    data.z[i] = z;
    data.vx[i] = vx;
    data.vy[i] = vy;
    data.vz[i] = vz;
    data.life[i] = life;
    data.maxLife[i] = life;
    data.size[i] = size;
    data.r[i] = color.r;
    data.g[i] = color.g;
    data.b[i] = color.b;
    data.gravity[i] = gravity;
    data.scroll[i] = scroll;
  };

  const emitSplash = (x: number, y: number, z: number, count: number, power: number, color: VfxColor) => {
    for (let k = 0; k < count; k += 1) {
      const a = rnd() * Math.PI * 2;
      const h = power * (0.25 + rnd() * 0.85);
      const c = rnd() < 0.45 ? VFX_COLORS.white : color;
      emit(
        x + (rnd() - 0.5) * 0.5,
        y + rnd() * 0.2,
        z + (rnd() - 0.5) * 0.3,
        Math.cos(a) * h,
        power * (0.45 + rnd() * 0.8),
        0.6 + rnd() * 1.6,
        0.36 + rnd() * 0.45,
        0.34 + rnd() * 0.5,
        c,
        12.5,
        0.74,
      );
    }
  };

  const emitSparkle = (x: number, y: number, z: number, count: number, power: number, color: VfxColor) => {
    for (let k = 0; k < count; k += 1) {
      const a = rnd() * Math.PI * 2;
      const ph = (rnd() - 0.35) * Math.PI;
      const sp = power * (0.25 + rnd() * 0.7);
      const c = rnd() < 0.3 ? VFX_COLORS.white : color;
      emit(
        x,
        y,
        z,
        Math.cos(a) * Math.cos(ph) * sp,
        Math.sin(ph) * sp + 1.0,
        Math.sin(a) * Math.cos(ph) * sp + 0.5,
        0.34 + rnd() * 0.36,
        0.26 + rnd() * 0.34,
        c,
        2.4,
        0.55,
      );
    }
  };

  const emitConfetti = (x: number, y: number, z: number, count: number, power: number) => {
    const palette = [VFX_COLORS.gold, VFX_COLORS.coral, VFX_COLORS.cyan, VFX_COLORS.pink, VFX_COLORS.mint, VFX_COLORS.white];
    for (let k = 0; k < count; k += 1) {
      const a = rnd() * Math.PI * 2;
      const sp = power * (0.35 + rnd() * 0.75);
      emit(
        x + (rnd() - 0.5) * 1.2,
        y + rnd() * 0.6,
        z + (rnd() - 0.5) * 0.6,
        Math.cos(a) * sp,
        power * (0.55 + rnd() * 0.7),
        Math.sin(a) * sp * 0.6 + 0.8,
        0.8 + rnd() * 0.55,
        0.32 + rnd() * 0.3,
        palette[Math.floor(rnd() * palette.length)],
        7.2,
        0.62,
      );
    }
  };

  const activateRing = (
    x: number,
    y: number,
    z: number,
    color: VfxColor,
    radius: number,
    grow: number,
    life: number,
    vertical: boolean,
  ) => {
    let slot = rings.findIndex((r) => !r.active);
    if (slot < 0) slot = 0;
    const r = rings[slot];
    r.active = true;
    r.life = 0;
    r.maxLife = life;
    r.radius = radius;
    r.grow = grow;
    r.vertical = !!vertical;
    r.scroll = vertical ? 0.12 : 0.72;
    r.x = x;
    r.y = y;
    r.z = z;
    r.r = Math.min(2.2, color.r * 1.65);
    r.g = Math.min(2.2, color.g * 1.65);
    r.b = Math.min(2.2, color.b * 1.65);
  };

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const travel = engine.travel;
    const travelDelta = Math.max(0, travel - lastTravel.current);
    lastTravel.current = travel;
    const phase = useGameStore.getState().phase;

    // 1) 消费玩法事件队列
    for (let q = 0; q < vfxQueue.length; q += 1) {
      const ev = vfxQueue[q];
      if (ev.type === "splash") emitSplash(ev.x, ev.y, ev.z, ev.count, ev.power, ev.color ?? VFX_COLORS.water);
      else if (ev.type === "sparkle") emitSparkle(ev.x, ev.y, ev.z, ev.count, ev.power, ev.color ?? VFX_COLORS.gold);
      else if (ev.type === "confetti") emitConfetti(ev.x, ev.y, ev.z, ev.count, ev.power);
      else if (ev.type === "ring") activateRing(ev.x, ev.y, ev.z, ev.color, ev.radius, ev.grow, ev.life, !!ev.vertical);
      else if (ev.type === "wake") emitSplash(ev.x, ev.y, ev.z, 5, ev.power * 2.2, VFX_COLORS.water);
    }
    vfxQueue.length = 0;

    // 2) 板尾持续浪花尾迹
    const p = engine.player;
    if (phase === "playing" && engine.status === "playing") {
      const rate = (20 + engine.speed * 1.15) * (p.grounded ? 1 : 0.25);
      wakeAcc.current += delta * rate;
      let guard = 0;
      while (wakeAcc.current >= 1 && guard < 5) {
        wakeAcc.current -= 1;
        guard += 1;
        const side = rnd() < 0.5 ? -1 : 1;
        const c = rnd() < 0.4 ? VFX_COLORS.white : VFX_COLORS.water;
        emit(
          p.x + side * (0.24 + rnd() * 0.3),
          Math.max(0.06, p.y + 0.06),
          0.62 + rnd() * 0.35,
          side * (0.7 + rnd() * 1.5) - p.lean * 1.6,
          0.9 + rnd() * 1.9,
          0.8 + rnd() * 1.7,
          0.36 + rnd() * 0.34,
          0.24 + rnd() * 0.34,
          c,
          11.5,
          0.82,
        );
      }
    } else {
      wakeAcc.current = 0;
    }

    // 3) 更新粒子并写入 GPU 缓冲
    const { f, world, quat } = scratch;
    const pos = geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = geometry.getAttribute("aColor") as THREE.BufferAttribute;
    const siz = geometry.getAttribute("aSize") as THREE.BufferAttribute;
    const alp = geometry.getAttribute("aAlpha") as THREE.BufferAttribute;
    const pArr = pos.array as Float32Array;
    const cArr = col.array as Float32Array;
    const sArr = siz.array as Float32Array;
    const aArr = alp.array as Float32Array;
    let count = 0;
    for (let i = 0; i < MAX_PARTICLES; i += 1) {
      if (data.life[i] <= 0) continue;
      data.life[i] -= delta;
      if (data.life[i] <= 0) continue;
      data.vy[i] -= data.gravity[i] * delta;
      data.x[i] += data.vx[i] * delta;
      data.y[i] += data.vy[i] * delta;
      data.z[i] += data.vz[i] * delta + travelDelta * data.scroll[i];
      if (data.y[i] < -0.15) {
        data.life[i] = 0;
        continue;
      }
      const k = data.life[i] / data.maxLife[i];
      frameAt(travel - data.z[i], f);
      framePoint(f, data.x[i], data.y[i], world);
      pArr[count * 3] = world.x;
      pArr[count * 3 + 1] = world.y;
      pArr[count * 3 + 2] = world.z;
      cArr[count * 3] = data.r[i];
      cArr[count * 3 + 1] = data.g[i];
      cArr[count * 3 + 2] = data.b[i];
      sArr[count] = data.size[i];
      aArr[count] = Math.pow(k, 0.6) * (0.55 + 0.45 * k);
      count += 1;
    }
    geometry.setDrawRange(0, count);
    pos.needsUpdate = true;
    col.needsUpdate = true;
    siz.needsUpdate = true;
    alp.needsUpdate = true;
    material.uniforms.uPixelRatio.value = state.gl.getPixelRatio();

    // 4) 更新光环池
    for (let i = 0; i < MAX_RINGS; i += 1) {
      const mesh = ringRefs.current[i];
      const r = rings[i];
      if (!mesh) continue;
      if (!r.active) {
        mesh.visible = false;
        continue;
      }
      r.life += delta;
      const k = Math.min(1, r.life / r.maxLife);
      if (k >= 1) {
        r.active = false;
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      const ease = 1 - Math.pow(1 - k, 2.2);
      const sc = 0.4 + ease * r.radius * r.grow;
      r.z += travelDelta * r.scroll;
      frameAt(travel - r.z, f);
      framePoint(f, r.x, r.y, world);
      mesh.position.copy(world);
      if (r.vertical) {
        mesh.quaternion.copy(state.camera.quaternion);
      } else {
        // 贴地光环贴在弯道滑道的地面平面（随坡面俯仰 / 压弯）
        frameQuaternion(f, quat);
        mesh.quaternion.copy(quat);
        mesh.rotateX(-Math.PI / 2);
      }
      mesh.scale.setScalar(sc);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      mat.color.setRGB(r.r, r.g, r.b);
      mat.opacity = Math.pow(1 - k, 1.35) * 0.92;
    }
  });

  return (
    <group>
      <points ref={pointsRef} geometry={geometry} frustumCulled={false} renderOrder={7}>
        <primitive object={material} attach="material" />
      </points>
      {rings.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            ringRefs.current[i] = el;
          }}
          visible={false}
          renderOrder={6}
          frustumCulled={false}
        >
          <ringGeometry args={[0.8, 1.0, 48]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}
