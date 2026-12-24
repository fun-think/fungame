import { memo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { RoundedBox } from '@react-three/drei'
import * as THREE from 'three'
import Coin from './Coin'
import MovingPlatform from './MovingPlatform'
import SpringPlatform from './SpringPlatform'
import {
  getPlatformGlowGeometry,
  getPlatformRingGeometry,
  getTilePalette,
  getTileTexture,
} from './tiles'
import { playerPosition } from './shared'

const LANE_X = [-5, 0, 5]
const LANE_HALF_WIDTH = 1.9
const GAP_MIN = 4
const GAP_MAX = 5
const LENGTH_MIN = 6
const LENGTH_MAX = 9
const AHEAD = 90
const BEHIND = 18
const BREAK_DELAY = 1
const FLASH_DURATION = 0.35

let nextSegmentId = 0

function randomRange(min, max) {
  return min + Math.random() * (max - min)
}

function pickLaneIndex(previous) {
  const roll = Math.random()
  if (roll < 0.5) return previous
  if (roll < 0.75) return Math.max(0, previous - 1)
  return Math.min(LANE_X.length - 1, previous + 1)
}

function makeSegment(near, previousLane = 1) {
  const id = nextSegmentId++
  const length = randomRange(LENGTH_MIN, LENGTH_MAX)
  const far = near - length
  const isFirst = near > -1

  const laneIndex = isFirst ? 1 : pickLaneIndex(previousLane)
  let type = 'normal'
  if (!isFirst) {
    const roll = Math.random()
    if (roll < 0.16) type = 'timed'
    else if (roll < 0.3) type = 'spring'
    else if (roll < 0.44) type = 'moving'
  }

  const lane = {
    key: `${id}-${laneIndex}`,
    index: laneIndex,
    x: LANE_X[laneIndex],
    halfWidth: LANE_HALF_WIDTH,
    type,
  }

  if (type !== 'moving' && Math.random() > 0.45) {
    lane.coin = {
      key: `${lane.key}-c`,
      z: near - 2.5 - Math.random() * (length - 5),
    }
  }

  return { id, near, far, length, lanes: [lane], laneIndex }
}

function createInitialSegments() {
  const segments = []
  let near = 2
  let laneIndex = 1
  do {
    const segment = makeSegment(near, laneIndex)
    segments.push(segment)
    laneIndex = segment.laneIndex
    near = segment.far - randomRange(GAP_MIN, GAP_MAX)
  } while (near > -AHEAD)
  return segments
}

const Lane = memo(function Lane({ segment, lane }) {
  const { x, halfWidth, type } = lane
  const center = (segment.near + segment.far) / 2
  const halfLength = segment.length / 2
  const [timedState, setTimedState] = useState('idle')
  const timer = useRef(0)
  const glow = useRef()
  const glowProgress = useRef(1)
  const wasOnDeck = useRef(false)

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)

    const onDeck =
      playerPosition.y > 0.2 &&
      playerPosition.y < 0.75 &&
      Math.abs(playerPosition.x - x) < halfWidth &&
      playerPosition.z < segment.near &&
      playerPosition.z > segment.far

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

    if (type !== 'timed' || timedState === 'broken') return
    if (timedState === 'idle') {
      if (
        playerPosition.y < 1.4 &&
        Math.abs(playerPosition.x - x) < halfWidth + 0.2 &&
        playerPosition.z < segment.near &&
        playerPosition.z > segment.far
      ) {
        timer.current = BREAK_DELAY
        setTimedState('warning')
      }
      return
    }
    timer.current -= delta
    if (timer.current <= 0) setTimedState('broken')
  })

  if (type === 'moving') return <MovingPlatform segment={segment} lane={lane} />

  const broken = timedState === 'broken'
  const warning = timedState === 'warning'
  const palette = getTilePalette(segment.id * 3 + lane.index)
  const tileMap = getTileTexture(palette)
  const outlineGeometry = getPlatformRingGeometry(halfWidth * 2 - 0.18, segment.length - 0.18)
  const glowGeometry = getPlatformGlowGeometry(halfWidth * 2 - 0.08, segment.length - 0.08)

  return (
    <group>
      <RoundedBox
        args={[halfWidth * 2, 1, segment.length]}
        radius={0.2}
        smoothness={4}
        position={[x, -0.5, center]}
        castShadow
        receiveShadow
        visible={!broken}
      >
        <meshPhysicalMaterial
          map={warning ? null : tileMap}
          color={warning ? '#e0532f' : '#ffffff'}
          emissive={warning ? '#ff4a1a' : palette.dark}
          emissiveIntensity={warning ? 1 : 0.4}
          metalness={0.2}
          roughness={0.22}
          clearcoat={1}
          clearcoatRoughness={0.08}
        />
      </RoundedBox>

      <mesh
        geometry={outlineGeometry}
        position={[x, 0.02, center]}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={!broken}
      >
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
        position={[x, 0.015, center]}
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

      {!broken && (
        <RigidBody type="fixed" colliders={false}>
          <CuboidCollider args={[halfWidth, 0.5, halfLength]} position={[x, -0.5, center]} friction={0.9} />
        </RigidBody>
      )}

      {lane.coin && !broken && (
        <Coin key={lane.coin.key} position={[x, 0.8, lane.coin.z]} />
      )}

      {type === 'spring' && <SpringPlatform segment={segment} lane={lane} />}
    </group>
  )
})

const Platform = memo(function Platform({ segment }) {
  return (
    <group>
      {segment.lanes.map((lane) => (
        <Lane key={lane.key} segment={segment} lane={lane} />
      ))}
    </group>
  )
})

export default function Track() {
  const [segments, setSegments] = useState(createInitialSegments)
  const lastCheck = useRef(2)

  useFrame(() => {
    const z = playerPosition.z
    if (Math.abs(z - lastCheck.current) < 1) return
    lastCheck.current = z

    setSegments((prev) => {
      let list = prev.filter((segment) => segment.near <= z + BEHIND)
      let changed = list.length !== prev.length
      if (changed) list = [...list]

      let furthest = list[list.length - 1]
      while (furthest && furthest.far > z - AHEAD) {
        const next = makeSegment(
          furthest.far - randomRange(GAP_MIN, GAP_MAX),
          furthest.laneIndex,
        )
        list.push(next)
        furthest = next
        changed = true
      }

      return changed ? list : prev
    })
  })

  return (
    <group>
      {segments.map((segment) => (
        <Platform key={segment.id} segment={segment} />
      ))}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, -2]}>
        <ringGeometry args={[0.72, 0.92, 40]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.55} />
      </mesh>
    </group>
  )
}
