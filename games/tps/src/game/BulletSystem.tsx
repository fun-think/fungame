import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameStore } from "../store/gameStore";
import { combat, type EnemyRuntime } from "./combat";
import { spawnEffect } from "./effects";
import { sfx } from "./audio";
import { clearBullets, getBullets, removeBullet, type Bullet } from "./bullets";
import { rumble } from "./rumble";

const HIT_RADIUS = 0.9;
const HEAD_HEIGHT = 1.5;
const HEAD_MULTIPLIER = 2.5;

export function BulletSystem() {
  const scene = useThree((state) => state.scene);
  const geometry = useMemo(() => new THREE.CylinderGeometry(0.02, 0.02, 0.8, 5), []);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffe4ad",
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const vec = useMemo(
    () => ({
      prev: new THREE.Vector3(),
      center: new THREE.Vector3(),
      closest: new THREE.Vector3(),
      point: new THREE.Vector3(),
      segment: new THREE.Vector3(),
      offset: new THREE.Vector3(),
      axis: new THREE.Vector3(0, 1, 0),
    }),
    [],
  );

  useEffect(() => {
    return () => {
      for (const bullet of getBullets()) {
        if (bullet.mesh) scene.remove(bullet.mesh);
      }
      clearBullets();
      geometry.dispose();
      material.dispose();
    };
  }, [scene, geometry, material]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (useGameStore.getState().phase !== "playing") return;
    const bullets = getBullets();
    const arena = combat.arena;
    const drop = (bullet: Bullet) => {
      if (bullet.mesh) scene.remove(bullet.mesh);
    };

    for (let i = bullets.length - 1; i >= 0; i -= 1) {
      const bullet = bullets[i];

      if (!bullet.mesh) {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.copy(bullet.pos);
        mesh.quaternion.setFromUnitVectors(vec.axis, bullet.dir);
        mesh.userData.camExcludeCollision = true;
        scene.add(mesh);
        bullet.mesh = mesh;
      }

      vec.prev.copy(bullet.pos);
      bullet.pos.addScaledVector(bullet.dir, bullet.speed * dt);
      bullet.life -= dt;
      bullet.mesh.position.copy(bullet.pos);

      const travel = bullet.speed * dt;
      let target: EnemyRuntime | null = null;
      let targetT = Infinity;
      let headshot = false;

      for (const enemy of combat.enemies.values()) {
        if (!enemy.alive || !enemy.group) continue;
        const baseY = enemy.group.position.y;
        vec.center.set(enemy.group.position.x, baseY + 1, enemy.group.position.z);
        vec.segment.copy(bullet.pos).sub(vec.prev);
        vec.offset.copy(vec.center).sub(vec.prev);
        const lengthSq = vec.segment.lengthSq();
        if (lengthSq < 0.000001) continue;
        const t = THREE.MathUtils.clamp(vec.offset.dot(vec.segment) / lengthSq, 0, 1);
        vec.closest.copy(vec.prev).addScaledVector(vec.segment, t);
        if (t >= targetT || vec.closest.distanceTo(vec.center) > HIT_RADIUS) continue;
        targetT = t;
        target = enemy;
        headshot = vec.closest.y > baseY + HEAD_HEIGHT;
      }

      let wallHit: THREE.Intersection | null = null;
      if (arena) {
        raycaster.set(vec.prev, bullet.dir);
        raycaster.far = travel;
        wallHit = raycaster.intersectObject(arena, true)[0] ?? null;
      }
      const wallT = wallHit ? wallHit.distance / travel : Infinity;

      if (target && targetT <= wallT) {
        vec.point.copy(vec.prev).addScaledVector(bullet.dir, travel * targetT);
        target.takeDamage(headshot ? bullet.damage * HEAD_MULTIPLIER : bullet.damage, vec.point, headshot);
        useGameStore.getState().registerHit(headshot);
        if (headshot) sfx.headshot();
        else sfx.hit();
        combat.shake = Math.min(0.3, combat.shake + (headshot ? 0.12 : 0.05));
        rumble(headshot ? 110 : 50, headshot ? 0.6 : 0.25, headshot ? 0.9 : 0.5);
        spawnEffect("explosion", vec.point, vec.point, headshot ? "#ffe066" : "#ff5470", 0.55);
        drop(bullet);
        removeBullet(i);
        continue;
      }

      if (wallHit) {
        spawnEffect("explosion", wallHit.point, wallHit.point, "#ffcf9a", 0.5);
        drop(bullet);
        removeBullet(i);
        continue;
      }

      if (bullet.life <= 0) {
        drop(bullet);
        removeBullet(i);
      }
    }
  });

  return null;
}
