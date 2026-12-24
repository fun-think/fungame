import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { GRAVITY } from '../game/config'
import { getFleshTexture, getSkinBump, getSkinTexture } from '../game/textures'

const UP = new THREE.Vector3(0, 1, 0)
const spinQuat = new THREE.Quaternion()

export default function Half({ item, onDone }) {
  const group = useRef()
  const state = useRef(null)

  if (!state.current) {
    state.current = {
      pos: item.pos.clone(),
      vel: item.vel.clone(),
      base: new THREE.Quaternion().setFromUnitVectors(UP, item.normal),
      rot: Math.random() * 6.28,
      spin: item.spin,
      life: 0,
      done: false,
    }
  }

  useFrame((_, rawDt) => {
    const s = state.current
    const dt = Math.min(rawDt, 0.05)
    s.life += dt
    s.vel.y -= GRAVITY * dt
    s.pos.addScaledVector(s.vel, dt)
    s.rot += s.spin * dt

    if (group.current) {
      group.current.position.copy(s.pos)
      spinQuat.setFromAxisAngle(UP, s.rot)
      group.current.quaternion.copy(s.base).multiply(spinQuat)
    }

    if (s.pos.y < -9 || s.life > 4) {
      if (!s.done) {
        s.done = true
        onDone(item.id)
      }
    }
  })

  const r = item.baseRadius
  const d = THREE.MathUtils.clamp(item.offset, -0.55, 0.55) * r
  const thetaCut = Math.acos(THREE.MathUtils.clamp(d / r, -1, 1))
  const capRadius = Math.sqrt(Math.max(r * r - d * d, 0.0001))
  const upper = item.sign >= 0

  return (
    <group ref={group} scale={item.scale} position={[item.pos.x, item.pos.y, item.pos.z]}>
      <mesh>
        {upper ? (
          <sphereGeometry args={[r, 32, 20, 0, Math.PI * 2, 0, thetaCut]} />
        ) : (
          <sphereGeometry args={[r, 32, 20, 0, Math.PI * 2, thetaCut, Math.PI - thetaCut]} />
        )}
        <meshStandardMaterial
          map={getSkinTexture(item.type)}
          bumpMap={getSkinBump(item.type)}
          bumpScale={0.015}
          roughness={0.55}
          metalness={0.02}
        />
      </mesh>
      <mesh position={[0, d, 0]} rotation={[upper ? Math.PI / 2 : -Math.PI / 2, 0, 0]}>
        <circleGeometry args={[capRadius, 32]} />
        <meshStandardMaterial
          map={getFleshTexture(item.type)}
          roughness={0.48}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  )
}
