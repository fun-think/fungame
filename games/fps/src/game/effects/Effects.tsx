import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import { fxQueue } from "./FxManager";

interface TimedSprite {
  sprite: Sprite;
  life: number;
  maxLife: number;
  growth: number;
}

interface TimedTracer {
  line: Line;
  material: LineBasicMaterial;
  life: number;
  maxLife: number;
}

interface TimedRing {
  mesh: Mesh;
  material: MeshBasicMaterial;
  life: number;
  maxLife: number;
  growth: number;
}

interface DecalEntry {
  mesh: Mesh;
  material: MeshBasicMaterial;
  life: number;
  maxLife: number;
}

function makeGlowTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.35, "rgba(255,190,95,0.9)");
    gradient.addColorStop(1, "rgba(255,100,20,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  }
  return new CanvasTexture(canvas);
}

function makeDecalTexture(): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(24, 24, 4, 24, 24, 24);
    gradient.addColorStop(0, "rgba(10,8,6,0.95)");
    gradient.addColorStop(0.55, "rgba(20,16,12,0.65)");
    gradient.addColorStop(1, "rgba(20,16,12,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(24, 24, 23, 0, Math.PI * 2);
    ctx.fill();
  }
  return new CanvasTexture(canvas);
}

export function Effects() {
  const group = useMemo(() => new Group(), []);
  const glowTexture = useMemo(() => makeGlowTexture(), []);
  const decalTexture = useMemo(() => makeDecalTexture(), []);
  const muzzlePool = useRef<TimedSprite[]>([]);
  const impactPool = useRef<TimedSprite[]>([]);
  const tracerPool = useRef<TimedTracer[]>([]);
  const deathPool = useRef<TimedSprite[]>([]);
  const ringPool = useRef<TimedRing[]>([]);
  const decals = useRef<DecalEntry[]>([]);
  const nextDecal = useRef(0);
  const quaternion = useMemo(() => new Quaternion(), []);
  const zAxis = useMemo(() => new Vector3(0, 0, 1), []);

  useEffect(() => {
    for (let i = 0; i < 8; i++) {
      const material = new SpriteMaterial({
        map: glowTexture,
        color: 0xffc274,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new Sprite(material);
      sprite.visible = false;
      group.add(sprite);
      muzzlePool.current.push({ sprite, life: 0, maxLife: 0.06, growth: 0.35 });
    }
    for (let i = 0; i < 24; i++) {
      const material = new SpriteMaterial({
        map: glowTexture,
        color: 0xffb56b,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new Sprite(material);
      sprite.visible = false;
      group.add(sprite);
      impactPool.current.push({ sprite, life: 0, maxLife: 0.16, growth: 0.7 });
    }
    for (let i = 0; i < 20; i++) {
      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
      const material = new LineBasicMaterial({
        color: 0xffd18a,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const line = new Line(geometry, material);
      line.visible = false;
      line.frustumCulled = false;
      group.add(line);
      tracerPool.current.push({ line, material, life: 0, maxLife: 0.075 });
    }
    for (let i = 0; i < 24; i++) {
      const material = new SpriteMaterial({
        map: glowTexture,
        color: 0xff6428,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new Sprite(material);
      sprite.visible = false;
      group.add(sprite);
      deathPool.current.push({ sprite, life: 0, maxLife: 0.55, growth: 2.4 });
    }
    for (let i = 0; i < 8; i++) {
      const material = new MeshBasicMaterial({
        color: 0xff5a20,
        transparent: true,
        opacity: 0,
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new Mesh(new RingGeometry(0.92, 1, 48), material);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      group.add(mesh);
      ringPool.current.push({ mesh, material, life: 0, maxLife: 0.7, growth: 10 });
    }
    for (let i = 0; i < 64; i++) {
      const material = new MeshBasicMaterial({
        map: decalTexture,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      });
      const mesh = new Mesh(new PlaneGeometry(0.16, 0.16), material);
      mesh.visible = false;
      group.add(mesh);
      decals.current.push({ mesh, material, life: 0, maxLife: 18 });
    }
    return () => {
      group.clear();
      glowTexture.dispose();
      decalTexture.dispose();
      for (const pool of [muzzlePool.current, impactPool.current, deathPool.current]) {
        for (const item of pool) {
          item.sprite.material.dispose();
        }
      }
      for (const item of tracerPool.current) {
        item.line.geometry.dispose();
        item.material.dispose();
      }
      for (const item of ringPool.current) {
        item.mesh.geometry.dispose();
        item.material.dispose();
      }
      for (const item of decals.current) {
        item.mesh.geometry.dispose();
        item.material.dispose();
      }
    };
  }, [decalTexture, glowTexture, group]);

  useFrame((_, dt) => {
    const clampedDelta = Math.min(dt, 0.05);
    let muzzleIndex = 0;
    let impactIndex = 0;
    let tracerIndex = 0;
    let deathIndex = 0;
    let ringIndex = 0;

    for (const command of fxQueue) {
      if (command.type === "muzzle") {
        const item = muzzlePool.current[muzzleIndex++ % muzzlePool.current.length];
        item.sprite.position.set(...command.position);
        item.sprite.scale.setScalar(0.32);
        item.sprite.visible = true;
        item.life = item.maxLife;
      } else if (command.type === "tracer") {
        const item = tracerPool.current[tracerIndex++ % tracerPool.current.length];
        const positions = item.line.geometry.getAttribute("position") as Float32BufferAttribute;
        positions.setXYZ(0, ...command.from);
        positions.setXYZ(1, ...command.to);
        positions.needsUpdate = true;
        item.material.color.setHex(command.color);
        item.material.opacity = 1;
        item.line.visible = true;
        item.life = item.maxLife;
      } else if (command.type === "impact" || command.type === "spark") {
        const flash = impactPool.current[impactIndex++ % impactPool.current.length];
        flash.sprite.position.set(...command.position);
        flash.sprite.scale.setScalar(0.42);
        (flash.sprite.material as SpriteMaterial).color.setHex(command.color);
        flash.sprite.visible = true;
        flash.life = flash.maxLife;
        if (command.type === "impact") {
          const decal = decals.current[nextDecal.current % decals.current.length];
          nextDecal.current += 1;
          decal.mesh.position.set(
            command.position[0] + command.normal[0] * 0.012,
            command.position[1] + command.normal[1] * 0.012,
            command.position[2] + command.normal[2] * 0.012,
          );
          quaternion.setFromUnitVectors(zAxis, new Vector3(...command.normal).normalize());
          decal.mesh.quaternion.copy(quaternion);
          decal.material.opacity = 0.95;
          decal.life = decal.maxLife;
          decal.mesh.visible = true;
        }
      } else if (command.type === "death") {
        const item = deathPool.current[deathIndex++ % deathPool.current.length];
        item.sprite.position.set(...command.position);
        item.sprite.scale.setScalar(0.7);
        (item.sprite.material as SpriteMaterial).color.setHex(command.color);
        item.sprite.visible = true;
        item.life = item.maxLife;
      } else if (command.type === "shockwave") {
        const item = ringPool.current[ringIndex++ % ringPool.current.length];
        item.mesh.position.set(...command.position);
        item.mesh.position.y = 0.04;
        item.mesh.scale.setScalar(0.4);
        item.material.color.setHex(command.color);
        item.material.opacity = 0.85;
        item.mesh.visible = true;
        item.life = item.maxLife;
        item.growth = command.radius / item.maxLife;
      }
    }
    fxQueue.length = 0;

    for (const item of muzzlePool.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      const alpha = Math.max(0, item.life / item.maxLife);
      (item.sprite.material as SpriteMaterial).opacity = alpha;
      item.sprite.scale.setScalar(0.32 + (1 - alpha) * item.growth);
      if (item.life <= 0) item.sprite.visible = false;
    }
    for (const item of impactPool.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      const alpha = Math.max(0, item.life / item.maxLife);
      (item.sprite.material as SpriteMaterial).opacity = alpha;
      item.sprite.scale.setScalar(0.3 + (1 - alpha) * item.growth);
      if (item.life <= 0) item.sprite.visible = false;
    }
    for (const item of tracerPool.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      item.material.opacity = Math.max(0, item.life / item.maxLife);
      if (item.life <= 0) item.line.visible = false;
    }
    for (const item of deathPool.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      const alpha = Math.max(0, item.life / item.maxLife);
      (item.sprite.material as SpriteMaterial).opacity = alpha;
      item.sprite.scale.setScalar(0.7 + (1 - alpha) * item.growth);
      if (item.life <= 0) item.sprite.visible = false;
    }
    for (const item of ringPool.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      const t = 1 - Math.max(0, item.life / item.maxLife);
      item.material.opacity = Math.max(0, 0.85 * (1 - t));
      item.mesh.scale.setScalar(0.4 + t * item.growth);
      if (item.life <= 0) item.mesh.visible = false;
    }
    for (const item of decals.current) {
      if (item.life <= 0) continue;
      item.life -= clampedDelta;
      if (item.life < 3) item.material.opacity = Math.max(0, (item.life / 3) * 0.95);
      if (item.life <= 0) item.mesh.visible = false;
    }
  });

  return <primitive object={group} />;
}
