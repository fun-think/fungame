import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const dummy = new THREE.Object3D()

export default function Burst({ item, onDone }) {
  const mesh = useRef()
  const material = useRef()
  const state = useRef(null)

  if (!state.current) {
    const count = item.count || 10
    const spread = item.spread || 0
    const parts = []
    for (let i = 0; i < count; i += 1) {
      const v = new THREE.Vector3(
        Math.random() - 0.5,
        Math.random() - 0.5,
        Math.random() - 0.5
      )
      // 有切割方向时，果汁沿切面法线呈锥形喷出
      if (item.dir) v.addScaledVector(item.dir, 1.15)
      else v.y += 0.6
      const origin = item.pos.clone()
      if (spread > 0) {
        origin.addScaledVector(
          new THREE.Vector3(
            Math.random() - 0.5,
            Math.random() - 0.5,
            Math.random() - 0.5
          ),
          spread * 2
        )
      }
      parts.push({
        pos: origin,
        vel: v.normalize().multiplyScalar(2 + Math.random() * 4),
        size: 0.6 + Math.random() * 0.8,
        spin: Math.random() * 6.28,
      })
    }
    state.current = { parts, life: 0, count, done: false }
  }

  useFrame((_, rawDt) => {
    const s = state.current
    const dt = Math.min(rawDt, 0.05)
    s.life += dt

    if (s.life > 0.85) {
      if (!s.done) {
        s.done = true
        onDone(item.id)
      }
      return
    }

    const fade = Math.max(0, 1 - s.life / 0.85)
    if (material.current) material.current.opacity = fade

    s.parts.forEach((p, i) => {
      p.vel.y -= 16 * dt
      p.pos.addScaledVector(p.vel, dt)
      p.spin += dt * 6
      dummy.position.copy(p.pos)
      dummy.rotation.set(p.spin, p.spin * 0.7, p.spin * 0.3)
      dummy.scale.setScalar(0.16 * p.size * (0.4 + fade * 0.6))
      dummy.updateMatrix()
      mesh.current.setMatrixAt(i, dummy.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.visible = true
  })

  return (
    <instancedMesh
      ref={mesh}
      args={[null, null, state.current.count]}
      frustumCulled={false}
      visible={false}
    >
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial
        ref={material}
        color={item.color}
        roughness={0.45}
        transparent
        opacity={1}
      />
    </instancedMesh>
  )
}
