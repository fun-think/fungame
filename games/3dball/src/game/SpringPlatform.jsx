import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { PHASE, useGame } from './store'
import { audio } from './audio'
import { JUMP_IMPULSE, TriggerShake, playerBody, playerPosition } from './shared'

const LAUNCH_SPEED = JUMP_IMPULSE * 1.5

export default function SpringPlatform({ segment, lane }) {
  const padMaterial = useRef()
  const armed = useRef(true)

  useFrame((state) => {
    if (padMaterial.current) {
      padMaterial.current.emissiveIntensity = 0.8 + Math.sin(state.clock.elapsedTime * 4) * 0.2
    }

    const inside =
      Math.abs(playerPosition.x - lane.x) < lane.halfWidth &&
      playerPosition.z < segment.near &&
      playerPosition.z > segment.far

    if (!inside || playerPosition.y > 1.8) {
      armed.current = true
      return
    }

    if (
      armed.current &&
      playerPosition.y > 0.1 &&
      playerPosition.y < 1 &&
      useGame.getState().phase === PHASE.PLAYING &&
      playerBody.current
    ) {
      const body = playerBody.current
      const velocity = body.linvel()
      body.setLinvel({ x: velocity.x, y: LAUNCH_SPEED, z: velocity.z }, true)
      TriggerShake(0.15, 0.15)
      audio.sfx('spring')
      armed.current = false
    }
  })

  const center = (segment.near + segment.far) / 2
  const padWidth = lane.halfWidth * 2 - 0.8
  const padLength = segment.length - 0.8

  return (
    <group>
      <mesh position={[lane.x, 0.02, center]} receiveShadow>
        <boxGeometry args={[padWidth, 0.04, padLength]} />
        <meshStandardMaterial
          ref={padMaterial}
          color="#0d3f3a"
          emissive="#2af0d0"
          emissiveIntensity={0.8}
          metalness={0.4}
          roughness={0.45}
        />
      </mesh>

      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz]) => {
        const x = lane.x + sx * (lane.halfWidth - 0.8)
        const z = center + sz * (segment.length / 2 - 1.2)
        return (
          <group key={`${sx}-${sz}`} position={[x, 0.04, z]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.28, 0.32, 0.18, 16]} />
              <meshStandardMaterial color="#1f2f3d" metalness={0.6} roughness={0.4} />
            </mesh>
            <mesh position={[0, 0.16, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
              <torusGeometry args={[0.24, 0.05, 8, 16]} />
              <meshStandardMaterial color="#39f5d0" emissive="#1de8c0" emissiveIntensity={1} />
            </mesh>
            <mesh position={[0, 0.26, 0]} castShadow>
              <cylinderGeometry args={[0.3, 0.3, 0.08, 16]} />
              <meshStandardMaterial
                color="#0f3b40"
                emissive="#2af0d0"
                emissiveIntensity={0.6}
                metalness={0.5}
                roughness={0.35}
              />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}
