import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { BallCollider, RigidBody, useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { PHASE, useGame } from './store'
import { audio } from './audio'
import { input } from './input'
import {
  JUMP_IMPULSE,
  SPAWN,
  playerBody,
  playerPosition,
  playerVelocity,
} from './shared'
import { emitDust } from './particles'

const RADIUS = 0.5
const FORCE = 15
const MAX_SPEED = 10
const BOOST_FORCE = 30
const BOOST_MAX_SPEED = 13
const GROUND_RAY = 0.56

export default function Player() {
  const body = useRef()
  const glow = useRef()
  const { world, rapier } = useRapier()
  const grounded = useRef(false)
  const wasGrounded = useRef(true)
  const direction = useRef(new THREE.Vector3())
  const lastVerticalSpeed = useRef(0)
  const boostingRef = useRef(false)

  useEffect(() => {
    playerPosition.copy(SPAWN)
    playerVelocity.set(0, 0, 0)
  }, [])

  useFrame((_, rawDelta) => {
    const rb = body.current
    if (!rb) return
    playerBody.current = rb
    const delta = Math.min(rawDelta, 0.05)
    const phase = useGame.getState().phase

    const position = rb.translation()
    const velocity = rb.linvel()
    playerPosition.set(position.x, position.y, position.z)
    playerVelocity.set(velocity.x, velocity.y, velocity.z)

    const ray = new rapier.Ray(
      { x: position.x, y: position.y, z: position.z },
      { x: 0, y: -1, z: 0 },
    )
    grounded.current =
      world.castRay(
        ray,
        GROUND_RAY,
        true,
        rapier.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        undefined,
        rb,
      ) !== null

    if (!wasGrounded.current && grounded.current && lastVerticalSpeed.current < -1.5) {
      emitDust(new THREE.Vector3(position.x, position.y - RADIUS + 0.04, position.z), 12)
      audio.sfx('land')
    }
    wasGrounded.current = grounded.current
    lastVerticalSpeed.current = playerVelocity.y

    if (phase === PHASE.GAMEOVER) {
      rb.sleep()
      return
    }

    if (phase !== PHASE.PLAYING) {
      input.jumpQueued = false
      input.padJumpQueued = false
      boostingRef.current = false
      if (glow.current) glow.current.intensity = 4
      return
    }

    direction.current.set(
      (input.right ? 1 : 0) - (input.left ? 1 : 0) + input.padX,
      0,
      (input.back ? 1 : 0) - (input.forward ? 1 : 0) + input.padY,
    )

    const boosting = input.boost || input.padBoost
    const force = boosting ? BOOST_FORCE : FORCE
    const maxSpeed = boosting ? BOOST_MAX_SPEED : MAX_SPEED
    if (boosting && !boostingRef.current) audio.sfx('boost')
    boostingRef.current = boosting
    if (glow.current) glow.current.intensity = boosting ? 9 : 4

    if (direction.current.lengthSq() > 0) {
      if (direction.current.lengthSq() > 1) direction.current.normalize()
      rb.applyImpulse(
        {
          x: direction.current.x * force * delta,
          y: 0,
          z: direction.current.z * force * delta,
        },
        true,
      )
    }

    const current = rb.linvel()
    const horizontalSpeed = Math.hypot(current.x, current.z)
    if (horizontalSpeed > maxSpeed) {
      const scale = maxSpeed / horizontalSpeed
      rb.setLinvel({ x: current.x * scale, y: current.y, z: current.z * scale }, true)
    }

    if (input.jumpQueued || input.padJumpQueued) {
      if (grounded.current) {
        rb.applyImpulse({ x: 0, y: JUMP_IMPULSE, z: 0 }, true)
        audio.sfx('jump')
      }
      input.jumpQueued = false
      input.padJumpQueued = false
    }
  })

  return (
    <RigidBody
      ref={body}
      position={[SPAWN.x, SPAWN.y, SPAWN.z]}
      colliders={false}
      linearDamping={0.5}
      angularDamping={0.5}
      ccd
    >
      <BallCollider args={[RADIUS]} mass={1} friction={0.7} restitution={0.25} />
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[RADIUS, 32, 24]} />
        <meshStandardMaterial
          color="#3ec7ff"
          metalness={0.35}
          roughness={0.32}
          emissive="#0b6f8a"
          emissiveIntensity={0.6}
        />
      </mesh>
      <mesh rotation={[Math.PI * 0.5, 0, 0]}>
        <torusGeometry args={[0.47, 0.055, 10, 32]} />
        <meshStandardMaterial
          color="#eaf9ff"
          metalness={0.5}
          roughness={0.25}
          emissive="#9fe9ff"
          emissiveIntensity={0.5}
        />
      </mesh>
      <pointLight ref={glow} color="#63d8ff" intensity={4} distance={6} />
    </RigidBody>
  )
}
