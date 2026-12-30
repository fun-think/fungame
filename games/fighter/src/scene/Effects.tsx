/** 事件驱动特效层：命中火花、冲击环、刀光、残影烟尘、飞行道具与超必杀爆发 */
import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { FIGHTERS } from "../game/constants";
import { drainFx, getEngine } from "../game/session";
import type { GameEvent } from "../game/types";
import { texDust, texGlow, texRing, texSlash, texSpark, texStreak } from "./textures";

const ELEMENT: Record<"fire" | "thunder", [string, string]> = {
  fire: ["#ff7a1f", "#ffd76a"],
  thunder: ["#3fdcff", "#d6fbff"],
};

function elemColors(fighterId: "yan" | "lei"): [THREE.Color, THREE.Color] {
  const e = ELEMENT[FIGHTERS[fighterId].element];
  return [new THREE.Color(e[0]), new THREE.Color(e[1])];
}

interface ParticleSpec {
  x: number; y: number; z?: number;
  vx: number; vy: number; vz?: number;
  life: number; size0: number; size1: number;
  color: THREE.Color | string;
  map?: THREE.Texture;
  gravity?: number; drag?: number;
  rot?: number; rotSpeed?: number;
  opacity?: number;
  sx?: number; sy?: number;
  additive?: boolean;
}

interface Particle {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  active: boolean;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; maxLife: number;
  size0: number; size1: number;
  gravity: number; drag: number;
  rot: number; rotSpeed: number;
  opacity: number;
  sx: number; sy: number;
}

class FxSystem {
  group = new THREE.Group();
  private particles: Particle[] = [];
  private rings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; active: boolean; life: number; maxLife: number; s0: number; s1: number; opacity: number; y: number }[] = [];
  private projectiles = new Map<number, { root: THREE.Group; core: THREE.Mesh; coreMat: THREE.MeshBasicMaterial; halo: THREE.Sprite; haloMat: THREE.SpriteMaterial; spark: THREE.Sprite; sparkMat: THREE.SpriteMaterial; light: THREE.PointLight; color: THREE.Color; alt: THREE.Color }>();
  private projGroup = new THREE.Group();

  constructor() {
    this.group.add(this.projGroup);
    const pGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: texRing(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(pGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.rings.push({ mesh, mat, active: false, life: 0, maxLife: 1, s0: 1, s1: 4, opacity: 1, y: 0.02 });
    }
  }

  reset(): void {
    for (const p of this.particles) { p.active = false; p.sprite.visible = false; }
    for (const r of this.rings) { r.active = false; r.mesh.visible = false; }
    for (const [, p] of this.projectiles) { p.root.visible = false; }
  }

  private spawnParticle(s: ParticleSpec): void {
    let p = this.particles.find((q) => !q.active);
    if (!p) {
      if (this.particles.length >= 220) return;
      const mat = new THREE.SpriteMaterial({ map: texSpark(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
      const sprite = new THREE.Sprite(mat);
      sprite.renderOrder = 8;
      this.group.add(sprite);
      p = { sprite, mat, active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size0: 1, size1: 0, gravity: 0, drag: 0, rot: 0, rotSpeed: 0, opacity: 1, sx: 1, sy: 1 };
      this.particles.push(p);
    }
    p.active = true;
    p.sprite.visible = true;
    p.x = s.x; p.y = s.y; p.z = s.z ?? 0.5;
    p.vx = s.vx; p.vy = s.vy; p.vz = s.vz ?? 0;
    p.life = s.life; p.maxLife = s.life;
    p.size0 = s.size0; p.size1 = s.size1;
    p.gravity = s.gravity ?? 0; p.drag = s.drag ?? 1.5;
    p.rot = s.rot ?? 0; p.rotSpeed = s.rotSpeed ?? 0;
    p.opacity = s.opacity ?? 1;
    p.sx = s.sx ?? 1; p.sy = s.sy ?? 1;
    p.mat.map = s.map ?? texSpark();
    p.mat.blending = s.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending;
    p.mat.color.set(s.color as THREE.ColorRepresentation);
    p.mat.opacity = p.opacity;
    p.sprite.position.set(p.x, p.y, p.z);
    p.sprite.material.rotation = p.rot;
    p.sprite.scale.set(p.size0 * p.sx, p.size0 * p.sy, 1);
  }

  private spawnGroundRing(x: number, z: number, color: THREE.Color, s0: number, s1: number, life: number, opacity = 0.9, y = 0.025): void {
    const r = this.rings.find((q) => !q.active) ?? this.rings[0];
    r.active = true;
    r.mesh.visible = true;
    r.mesh.position.set(x, y, z);
    r.mesh.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
    r.mat.color.copy(color);
    r.mat.opacity = opacity;
    r.life = life; r.maxLife = life;
    r.s0 = s0; r.s1 = s1; r.opacity = opacity; r.y = y;
    r.mesh.scale.set(s0, s0, 1);
  }

  private makeProjectileVisual(id: number, kind: "fire" | "thunder"): void {
    const pair = kind === "fire" ? ELEMENT.fire : ELEMENT.thunder;
    const color = new THREE.Color(pair[0]);
    const alt = new THREE.Color(pair[1]);
    const root = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ color: alt, toneMapped: false });
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), coreMat);
    const haloMat = new THREE.SpriteMaterial({ map: texGlow(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95, toneMapped: false });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(1.55, 1.55, 1);
    const sparkMat = new THREE.SpriteMaterial({ map: texSpark(), color: alt, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95, toneMapped: false });
    const spark = new THREE.Sprite(sparkMat);
    spark.scale.set(1.0, 1.0, 1);
    const light = new THREE.PointLight(color, 16, 7, 2);
    root.add(core, halo, spark, light);
    root.visible = false;
    this.projGroup.add(root);
    this.projectiles.set(id, { root, core, coreMat, halo, haloMat, spark, sparkMat, light, color, alt });
  }

  private emitHitBurst(x: number, y: number, colors: [THREE.Color, THREE.Color], heavy: boolean, facing: 1 | -1, scale = 1, ground = true): void {
    const [c1, c2] = colors;
    this.spawnParticle({ x, y, z: 0.65, vx: 0, vy: 0, life: heavy ? 0.24 : 0.16, size0: (heavy ? 1.9 : 1.1) * scale, size1: (heavy ? 3.4 : 1.9) * scale, color: c2, map: texSpark(), rot: Math.random() * 6, rotSpeed: facing * 5, opacity: 1, drag: 0 });
    this.spawnParticle({ x, y, z: 0.6, vx: 0, vy: 0, life: heavy ? 0.3 : 0.2, size0: 0.6 * scale, size1: heavy ? 2.8 * scale : 1.6 * scale, color: c1, map: texRing(), opacity: 0.9, drag: 0, additive: true });
    const n = heavy ? 22 : 9;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (heavy ? 3.2 : 2.2) * (0.45 + Math.random() * 0.9) * scale;
      const sparkCol = Math.random() < 0.4 ? "#fff3d0" : (Math.random() < 0.5 ? c1 : c2);
      this.spawnParticle({
        x, y, z: 0.6 + Math.random() * 0.1,
        vx: Math.cos(a) * sp + facing * (heavy ? 1.4 : 0.8),
        vy: Math.sin(a) * sp + 0.8,
        life: 0.26 + Math.random() * 0.24,
        size0: (heavy ? 0.32 : 0.22) * scale,
        size1: 0.03,
        color: sparkCol,
        map: Math.random() < 0.5 ? texSpark() : texGlow(),
        gravity: 9, drag: 2.6,
        rot: Math.random() * 6, rotSpeed: (Math.random() - 0.5) * 12,
      });
    }
    for (let i = 0; i < (heavy ? 6 : 2); i++) {
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 0.5, y: y + Math.random() * 0.4, z: 0.55,
        vx: -facing * (0.3 + Math.random() * 0.8), vy: 0.6 + Math.random() * 1.1,
        life: 0.55 + Math.random() * 0.3, size0: 0.5 * scale, size1: 0.05, color: c1, map: texGlow(), gravity: -0.4, drag: 1.4,
      });
    }
    if (heavy) {
      this.spawnParticle({ x, y, z: 0.58, vx: 0, vy: 0, life: 0.34, size0: 0.5, size1: 4.2 * scale, color: "#ffffff", map: texRing(), opacity: 0.75, drag: 0 });
      if (ground) this.spawnGroundRing(x * 0.8, 0.25, c1, 0.4, 2.6 * scale, 0.36, 0.8);
    }
  }

  private emitDust(x: number, y: number, dir: number, strength = 1): void {
    for (let i = 0; i < 5; i++) {
      this.spawnParticle({
        x: x + (Math.random() - 0.5) * 0.35, y: Math.max(0.05, y + Math.random() * 0.12), z: 0.2 + Math.random() * 0.3,
        vx: dir * (0.5 + Math.random() * 1.2) * strength, vy: 0.25 + Math.random() * 0.55,
        life: 0.42 + Math.random() * 0.25, size0: 0.34 * strength, size1: 0.95 * strength,
        color: "#ffd9b0", map: texDust(), gravity: -0.25, drag: 2.6, opacity: 0.32, additive: false,
      });
    }
  }

  private emitSlash(ev: Extract<GameEvent, { type: "whoosh" }>, pos: { x: number; y: number; facing: 1 | -1 }, colors: [THREE.Color, THREE.Color]): void {
    const [c1, c2] = colors;
    const dir = pos.facing;
    const move = ev.move;
    if (move === "jab" || move === "lowJab" || move === "fireball" || move === "super") return;
    let x = pos.x + dir * 0.72, y = 1.05, rot = dir > 0 ? -0.3 : Math.PI + 0.3, sx = 1.5, sy = 1.1, life = 0.17;
    if (move === "heavy" || move === "launcher") { x = pos.x + dir * 0.68; y = 1.15; rot = dir > 0 ? -0.15 : Math.PI + 0.15; sx = 1.35; sy = 1.3; }
    if (move === "kick" || move === "sweep") { x = pos.x + dir * 0.82; y = move === "sweep" ? 0.42 : 1.05; rot = dir > 0 ? -0.18 : Math.PI + 0.18; sx = 1.75; sy = 1.15; }
    if (move === "airKick") { x = pos.x + dir * 0.7; y = 1.35; rot = dir > 0 ? -0.65 : Math.PI + 0.65; }
    if (move === "uppercut") { x = pos.x + dir * 0.52; y = Math.max(0.9, pos.y + 1.25); rot = dir > 0 ? 1.15 : -1.15; sx = 1.35; sy = 2.0; life = 0.22; }
    this.spawnParticle({ x, y, z: 0.55, vx: dir * 0.5, vy: 0.25, life, size0: 0.55, size1: 1.0, color: c1, map: texSlash(), rot, rotSpeed: dir * 2.2, sx, sy, opacity: 0.85, drag: 2 });
    this.spawnParticle({ x, y, z: 0.54, vx: dir * 0.5, vy: 0.25, life: life * 0.8, size0: 0.4, size1: 0.75, color: c2, map: texSlash(), rot: rot + 0.12, rotSpeed: dir * 2.2, sx: sx * 0.86, sy: sy * 0.86, opacity: 0.6, drag: 2 });
  }

  handle(ev: GameEvent): void {
    const e = getEngine();
    switch (ev.type) {
      case "hit": {
        const att = e?.fighters[ev.attacker] ?? e?.fighters[ev.victim];
        const colors: [THREE.Color, THREE.Color] = att ? elemColors(att.id) : [new THREE.Color("#ffb347"), new THREE.Color("#fff3d0")];
        if (ev.blocked) {
          this.spawnParticle({ x: ev.x, y: ev.y, z: 0.62, vx: 0, vy: 0, life: 0.2, size0: 0.45, size1: 1.5, color: "#bfefff", map: texRing(), opacity: 0.85, drag: 0 });
          for (let i = 0; i < 5; i++) {
            this.spawnParticle({
              x: ev.x, y: ev.y, z: 0.6, vx: (Math.random() - 0.5) * 2.4 - ev.facing * 0.5, vy: Math.random() * 1.8, life: 0.22 + Math.random() * 0.12, size0: 0.2, size1: 0.02,
              color: Math.random() < 0.5 ? "#9fe8ff" : "#ffffff", map: texSpark(), gravity: 5, drag: 2.4,
            });
          }
        } else {
          this.emitHitBurst(ev.x, ev.y, colors, ev.heavy || ev.launch, ev.facing, ev.ko ? 1.5 : 1);
        }
        break;
      }
      case "super-hit": {
        const f = e?.fighters[ev.side];
        const colors: [THREE.Color, THREE.Color] = f ? elemColors(f.id) : [new THREE.Color("#ff8a2b"), new THREE.Color("#fff0c0")];
        this.emitHitBurst(ev.x, ev.y + (ev.index % 2 === 0 ? 0.08 : -0.08), colors, ev.heavy, e?.fighters[ev.side].facing ?? 1, ev.heavy ? 2.0 : 1.15, ev.heavy);
        break;
      }
      case "super-start": {
        const f = e?.fighters[ev.side];
        if (!f) break;
        const colors = elemColors(f.id);
        this.spawnGroundRing(f.x, 0, colors[0], 0.6, 4.4, 0.7, 0.95);
        this.spawnGroundRing(f.x, 0, colors[1], 0.4, 2.6, 0.5, 0.8);
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = 0.35 + Math.random() * 0.9;
          this.spawnParticle({
            x: f.x + Math.cos(a) * r, y: 0.1 + Math.random() * 0.5, z: 0.2 + Math.random() * 0.5,
            vx: -Math.cos(a) * 0.6, vy: 2.6 + Math.random() * 3.4, vz: 0,
            life: 0.55 + Math.random() * 0.45, size0: 0.34, size1: 0.04, color: Math.random() < 0.5 ? colors[0] : colors[1],
            map: Math.random() < 0.5 ? texGlow() : texSpark(), gravity: -1.2, drag: 1.2, rot: Math.random() * 6, rotSpeed: 5,
          });
        }
        break;
      }
      case "whoosh": {
        if (!e) break;
        const f = e.fighters[ev.side];
        this.emitSlash(ev, { x: f.x, y: f.y, facing: f.facing }, elemColors(f.id));
        break;
      }
      case "jump": {
        const f = e?.fighters[ev.side];
        if (f) this.emitDust(f.x, 0, 0, 0.7);
        break;
      }
      case "land": {
        const f = e?.fighters[ev.side];
        if (!f) break;
        this.emitDust(f.x, 0, 0, ev.hard ? 1.35 : 0.75);
        if (ev.hard) this.spawnGroundRing(f.x, 0, new THREE.Color("#ffd9a8"), 0.4, 2.2, 0.3, 0.5);
        break;
      }
      case "dash": {
        const f = e?.fighters[ev.side];
        if (!f) break;
        this.emitDust(f.x - ev.dir * 0.25, 0, -ev.dir, 1.0);
        for (let i = 0; i < 6; i++) {
          const colors = elemColors(f.id);
          this.spawnParticle({
            x: f.x - ev.dir * (0.1 + Math.random() * 0.9), y: 0.45 + Math.random() * 1.05, z: 0.15 + Math.random() * 0.3,
            vx: -ev.dir * (2.2 + Math.random() * 2.6), vy: 0.1, life: 0.24 + Math.random() * 0.1,
            size0: 0.5, size1: 0.18, color: colors[0], map: texStreak(), rot: ev.dir > 0 ? 0 : Math.PI, sx: 2.6, sy: 0.45, opacity: 0.55, drag: 2.2,
          });
        }
        break;
      }
      case "projectile-spawn": {
        const colors = ev.kind === "fire" ? ELEMENT.fire : ELEMENT.thunder;
        this.spawnParticle({ x: ev.x, y: ev.y, z: 0.4, vx: 0, vy: 0, life: 0.28, size0: 0.5, size1: 2.2, color: colors[0], map: texRing(), opacity: 0.85, drag: 0 });
        for (let i = 0; i < 8; i++) {
          this.spawnParticle({
            x: ev.x, y: ev.y, z: 0.38, vx: ev.facing * (1 + Math.random() * 2.5), vy: (Math.random() - 0.5) * 2.2, life: 0.2 + Math.random() * 0.16,
            size0: 0.26, size1: 0.04, color: colors[Math.random() < 0.5 ? 0 : 1], map: texSpark(), drag: 2.2, gravity: 1.2,
          });
        }
        break;
      }
      case "projectile-clash": {
        const fire = elemColors("yan"), th = elemColors("lei");
        this.emitHitBurst(ev.x, ev.y, fire, true, 1, 1.15, false);
        this.emitHitBurst(ev.x, ev.y, th, true, -1, 1.15, false);
        this.spawnGroundRing(ev.x, 0, fire[0], 0.4, 3.0, 0.45, 0.65);
        break;
      }
      case "projectile-end": {
        const colors = ev.kind === "fire" ? ELEMENT.fire : ELEMENT.thunder;
        const c1 = new THREE.Color(colors[0]);
        this.spawnParticle({ x: ev.x, y: ev.y, z: 0.4, vx: 0, vy: 0, life: 0.24, size0: 0.5, size1: 1.9, color: c1, map: texRing(), opacity: 0.75, drag: 0 });
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          this.spawnParticle({ x: ev.x, y: ev.y, z: 0.4, vx: Math.cos(a) * 2.2, vy: Math.sin(a) * 2.2 + 0.6, life: 0.3, size0: 0.24, size1: 0.02, color: colors[1], map: texGlow(), gravity: 5, drag: 2.2 });
        }
        break;
      }
      case "ko": {
        const colors: [THREE.Color, THREE.Color] = [new THREE.Color("#ffd36a"), new THREE.Color("#ffffff")];
        this.emitHitBurst(ev.x, Math.max(1.0, ev.y), colors, true, 1, 1.9, false);
        this.spawnGroundRing(ev.x, 0.2, new THREE.Color("#ffcf6a"), 0.6, 6.0, 0.8, 0.85);
        this.spawnGroundRing(ev.x, 0.2, new THREE.Color("#ff7a2a"), 0.3, 3.6, 0.55, 0.7);
        for (let i = 0; i < 26; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 2.4 + Math.random() * 4.2;
          this.spawnParticle({
            x: ev.x, y: 1.0 + Math.random() * 0.5, z: 0.4 + Math.random() * 0.4,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 1.2, life: 0.6 + Math.random() * 0.5,
            size0: 0.34, size1: 0.03, color: Math.random() < 0.5 ? "#ffd36a" : "#fff3d0", map: texSpark(), gravity: 7, drag: 1.9,
            rot: Math.random() * 6, rotSpeed: (Math.random() - 0.5) * 9,
          });
        }
        break;
      }
      case "round-announce":
      case "fight": {
        this.spawnGroundRing(0, 0, new THREE.Color("#ffc56a"), 1.2, 7.0, 0.65, 0.3);
        break;
      }
      default:
        break;
    }
  }

  update(dt: number, t: number): void {
    const e = getEngine();
    // particles
    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; p.sprite.visible = false; continue; }
      const u = 1 - p.life / p.maxLife;
      p.vy -= p.gravity * dt;
      const dragK = Math.exp(-p.drag * dt);
      p.vx *= dragK; p.vy *= dragK; p.vz *= dragK;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.rotSpeed * dt;
      const size = p.size0 + (p.size1 - p.size0) * u;
      p.sprite.position.set(p.x, p.y, p.z);
      p.sprite.scale.set(size * p.sx, size * p.sy, 1);
      p.sprite.material.rotation = p.rot;
      p.mat.opacity = p.opacity * (u < 0.15 ? u / 0.15 : 1 - Math.pow((u - 0.15) / 0.85, 1.6));
    }
    // ground rings
    for (const r of this.rings) {
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) { r.active = false; r.mesh.visible = false; continue; }
      const u = 1 - r.life / r.maxLife;
      const ease = 1 - Math.pow(1 - u, 2.4);
      const s = r.s0 + (r.s1 - r.s0) * ease;
      r.mesh.scale.set(s, s, 1);
      r.mat.opacity = r.opacity * (1 - u) * (1 - u * 0.4);
    }
    // projectiles
    if (e) {
      const live = new Set<number>();
      for (const p of e.projectiles) {
        if (!p.alive) continue;
        live.add(p.id);
        let v = this.projectiles.get(p.id);
        if (!v) { this.makeProjectileVisual(p.id, p.kind); v = this.projectiles.get(p.id)!; }
        v.root.visible = true;
        v.root.position.set(p.x, p.y, 0.28);
        const pulse = 1 + Math.sin(t * 28 + p.id) * 0.1;
        v.core.scale.setScalar(0.9 + Math.sin(t * 34 + p.id) * 0.12);
        v.halo.scale.set(1.55 * pulse, 1.55 * pulse, 1);
        v.spark.scale.set(1.0 * pulse, 1.0 * pulse, 1);
        v.sparkMat.rotation = t * 6 * Math.sign(p.vx);
        v.light.intensity = 14 + Math.sin(t * 30 + p.id) * 4;
        // trail
        const dir = Math.sign(p.vx) || 1;
        const n = p.kind === "fire" ? 2 : (Math.random() < 0.7 ? 2 : 1);
        for (let i = 0; i < n; i++) {
          const back = p.x - dir * (0.12 + Math.random() * 0.2);
          this.spawnParticle({
            x: back, y: p.y + (Math.random() - 0.5) * 0.3, z: 0.22 + Math.random() * 0.2,
            vx: p.vx * 0.08 + (Math.random() - 0.5) * 0.8, vy: 0.4 + Math.random() * 0.8,
            life: p.kind === "fire" ? 0.26 + Math.random() * 0.2 : 0.16 + Math.random() * 0.12,
            size0: p.kind === "fire" ? 0.48 : 0.3, size1: 0.04,
            color: p.kind === "fire" ? (Math.random() < 0.55 ? "#ff7a1f" : "#ffd76a") : (Math.random() < 0.5 ? "#3fdcff" : "#e8fcff"),
            map: p.kind === "fire" ? texGlow() : texSpark(), drag: 2.2, gravity: p.kind === "fire" ? -0.6 : 0.5,
            rot: Math.random() * 6, rotSpeed: p.kind === "fire" ? 2 : 8,
          });
        }
      }
      for (const [id, v] of this.projectiles) {
        if (!live.has(id)) v.root.visible = false;
      }
    }
  }
}

export function Effects() {
  const fx = useMemo(() => new FxSystem(), []);
  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta);
    const events = drainFx();
    for (const ev of events) fx.handle(ev.ev);
    fx.update(dt, state.clock.elapsedTime);
  });
  return <primitive object={fx.group} />;
}
