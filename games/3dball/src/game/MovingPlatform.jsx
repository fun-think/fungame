import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import { playerPosition } from './shared'
import {
  getPlatformGlowGeometry,
  getPlatformRingGeometry,
  getTilePalette,
  getTileTexture,
} from './tiles'

const MOVE_SPEED = 2.5
const MOVE_RANGE = 1.2
const FLASH_DURATION = 0.35

export default function MovingPlatform({ segment, lane }) {
  const body = useRef()
  const runtime = useRef({ offset: 0, direction: 1 })
  const glow = useRef()
  const glowProgress = useRef(1)
  const wasOnDeck = useRef(false)
  const center = (segment.near + segment.far) / 2
  const halfLength = segment.length / 2
  const halfWidth = lane.halfWidth
  const palette = getTilePalette(segment.id * 3 + lane.index)
  const tileMap = getTileTexture(palette)
  const outlineGeometry = getPlatformRingGeometry(halfWidth * 2 - 0.18, segment.length - 0.18)
  const glowGeometry = getPlatformGlowGeometry(halfWidth * 2 - 0.08, segment.length - 0.08)

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const mover = runtime.current
    mover.offset += mover.direction * MOVE_SPEED * delta
    if (mover.offset > MOVE_RANGE) {
      mover.offset = MOVE_RANGE
      mover.direction = -1
    } else if (mover.offset < -MOVE_RANGE) {
      mover.offset = -MOVE_RANGE
      mover.direction = 1
    }

    if (!body.current) return
    body.current.setNextKinematicTranslation({
      x: lane.x,
      y: 0,
      z: center + mover.offset,
    })

    const translation = body.current.translation()
    const onDeck =
      playerPosition.y > 0.2 &&
      playerPosition.y < 0.75 &&
      Math.abs(playerPosition.x - translation.x) < halfWidth &&
      Math.abs(playerPosition.z - translation.z) < halfLength

    if (onDeck && !wasOnDeck.current && glow.current) {
      glowProgress.current = 0
      glow.current.visible = true
    }
    wasOnDeck.current = onDeck

    if (glowProgress.current < 1 && glow.current) {
      glowProgress.current = Math.min(1, glowProgress.current + delta / FLASH_DURATION)
      const progress = glowProgress.current
      const scale = 1 + progress * 0.05
      glow.current.scale.set(scale, scale, 1)
      glow.current.material.opacity = (1 - progress) * 0.55
      if (progress >= 1) glow.current.visible = false
    }
  })

  return (
    <RigidBody
      ref={body}
      type="kinematicPosition"
      colliders={false}
      position={[lane.x, 0, center]}
    >
      <CuboidCollider
        args={[halfWidth, 0.5, halfLength]}
        position={[0, -0.5, 0]}
        friction={0.9}
      />

      <RoundedBox
        args={[halfWidth * 2, 1, segment.length]}
        radius={0.2}
        smoothness={4}
        position={[0, -0.5, 0]}
        castShadow
        receiveShadow
      >
        <meshPhysicalMaterial
          map={tileMap}
          color="#ffffff"
          emissive={palette.dark}
          emissiveIntensity={0.4}
          metalness={0.2}
          roughness={0.22}
          clearcoat={1}
          clearcoatRoughness={0.08}
        />
      </RoundedBox>

      <mesh geometry={outlineGeometry} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <meshBasicMaterial
          color="#fff4d6"
          transparent
          opacity={0.85}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      <mesh
        ref={glow}
        geometry={glowGeometry}
        position={[0, 0.015, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </RigidBody>
  )
}
