import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { GRAVITY, SPAWN_Y } from '../game/config'
import { checkSlice } from '../game/pointer'
import { playSlice, playBomb } from '../game/audio'
import { registerFruitBody } from '../game/collision'
import { getSkinBump, getSkinTexture } from '../game/textures'
import useGame from '../game/store'

const projected = new THREE.Vector3()

function FruitModel({ baseRadius, type }) {
  return (
    <group>
      <mesh>
        <sphereGeometry args={[baseRadius, 32, 24]} />
        <meshStandardMaterial
          map={getSkinTexture(type)}
          bumpMap={getSkinBump(type)}
          bumpScale={0.02}
          roughness={0.55}
          metalness={0.02}
        />
      </mesh>
      {type.stem && (
        <mesh position={[0, baseRadius * 0.95, 0]} rotation={[0.25, 0, 0.25]}>
          <cylinderGeometry args={[0.045, 0.06, 0.26, 6]} />
          <meshStandardMaterial color="#6b4a2b" roughness={0.9} />
        </mesh>
      )}
    </group>
  )
}

function BombModel() {
  const spark = useRef()
  const glow = useRef()

  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (spark.current) spark.current.scale.setScalar(0.85 + Math.sin(t * 18) * 0.2)
    if (glow.current) glow.current.emissiveIntensity = 1.6 + Math.sin(t * 9) * 0.7
  })

  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.62, 24, 18]} />
        <meshStandardMaterial color="#15161d" roughness={0.3} metalness={0.6} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.64, 24, 18]} />
        <meshStandardMaterial
          ref={glow}
          color="#ff5a1f"
          emissive="#ff5a1f"
          emissiveIntensity={1.8}
          transparent
          opacity={0.16}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0.66, 0]} rotation={[0, 0, 0.45]}>
        <cylinderGeometry args={[0.07, 0.09, 0.28, 8]} />
        <meshStandardMaterial color="#7a6440" roughness={0.85} />
      </mesh>
      <mesh ref={spark} position={[0.12, 0.84, 0]}>
        <sphereGeometry args={[0.1, 10, 8]} />
        <meshStandardMaterial color="#ffd166" emissive="#ff9d00" emissiveIntensity={4} toneMapped={false} />
      </mesh>
    </group>
  )
}

export default function Fruit({ item, onSliced, onMissed }) {
  const group = useRef()
  const { camera, size } = useThree()
  const state = useRef(null)

  if (!state.current) {
    const s = {
      pos: new THREE.Vector3(item.x, SPAWN_Y, item.z),
      vel: new THREE.Vector3(item.vx, item.vy, item.vz),
      spin: new THREE.Vector3(
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 4
      ),
      rot: new THREE.Euler(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28),
      radius: item.radius,
      dead: false,
    }
    s.apply = () => {
      if (group.current) {
        group.current.position.copy(s.pos)
        group.current.rotation.copy(s.rot)
      }
    }
    state.current = s
  }

  useEffect(() => registerFruitBody(state.current), [])

  useFrame((_, rawDt) => {
    const s = state.current
    if (s.dead) return
    if (useGame.getState().status !== 'playing') return

    const dt = Math.min(rawDt, 0.05)
    s.vel.y -= GRAVITY * dt
    s.pos.addScaledVector(s.vel, dt)
    s.rot.x += s.spin.x * dt
    s.rot.y += s.spin.y * dt
    s.rot.z += s.spin.z * dt

    if (group.current) {
      group.current.position.copy(s.pos)
      group.current.rotation.copy(s.rot)
    }

    if (s.pos.y < SPAWN_Y - 0.6 && s.vel.y < 0) {
      s.dead = true
      onMissed(item)
      return
    }

    projected.copy(s.pos).project(camera)
    const sx = (projected.x * 0.5 + 0.5) * size.width
    const sy = (-projected.y * 0.5 + 0.5) * size.height
    const dist = camera.position.distanceTo(s.pos)
    const pxPerWorld = size.height / (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5))
    const hitRadius = item.radius * pxPerWorld * 0.95

    const hit = checkSlice(sx, sy, hitRadius)
    if (!hit) return

    // 刀光相对果心的偏移，决定是从中间切开还是切下薄薄一片
    const offset = THREE.MathUtils.clamp(
      ((hit.x - sx) * Math.sin(hit.angle) - (hit.y - sy) * Math.cos(hit.angle)) /
        (item.radius * pxPerWorld),
      -0.55,
      0.55
    )

    // 刀在屏幕上的运动方向（屏幕 y 向下，转世界方向时取负）
    const knifeDir = new THREE.Vector3(Math.cos(hit.angle), -Math.sin(hit.angle), 0).normalize()
    // 切割面由刀痕和视线张成，法线取两者叉乘，切口才会真正沿刀痕倾斜
    const viewDir = camera.position.clone().sub(s.pos).normalize()
    const normal = new THREE.Vector3().crossVectors(viewDir, knifeDir).normalize()

    s.dead = true
    if (item.bomb) playBomb()
    else playSlice()
    onSliced(item, s.pos.clone(), s.vel.clone(), normal, knifeDir, offset)
  })

  return (
    <group ref={group} scale={item.scale} position={[item.x, SPAWN_Y, item.z]}>
      {item.bomb ? (
        <BombModel />
      ) : (
        <FruitModel baseRadius={item.baseRadius} type={item.type} />
      )}
    </group>
  )
}
