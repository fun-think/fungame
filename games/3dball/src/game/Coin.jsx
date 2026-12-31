import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CylinderCollider, RigidBody } from '@react-three/rapier'
import * as THREE from 'three'
import { PHASE, useGame } from './store'
import { audio } from './audio'
import { playerPosition } from './shared'
import { emitCoinSparkle } from './particles'

const PICKUP_TIME = 0.25
const SPIN_SPEED = Math.PI
const BOB_AMPLITUDE = 0.15
const BOB_SPEED = (Math.PI * 2) / 1.5

function easeOutBack(t) {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

export default function Coin({ position }) {
  const visual = useRef()
  const anim = useRef({
    phase: Math.random() * Math.PI * 2,
    picked: false,
    done: false,
    elapsed: 0,
    bob: 0,
  })
  const worldPos = useRef(new THREE.Vector3(position[0], position[1], position[2]))

  const collect = () => {
    const state = anim.current
    if (state.picked || state.done) return
    if (useGame.getState().phase !== PHASE.PLAYING) return
    if (playerPosition.distanceTo(worldPos.current) > 1.4) return
    state.picked = true
    state.bob = visual.current ? visual.current.position.y : 0
    useGame.getState().addCoin()
    audio.sfx('coin')
    emitCoinSparkle(worldPos.current)
  }

  useFrame((state, rawDelta) => {
    const group = visual.current
    if (!group) return
    const item = anim.current
    const time = state.clock.elapsedTime

    if (!item.picked) {
      group.rotation.y = time * SPIN_SPEED + item.phase
      group.position.y = Math.sin(time * BOB_SPEED + item.phase) * BOB_AMPLITUDE
      return
    }
    if (item.done) return

    item.elapsed += Math.min(rawDelta, 0.05)
    const progress = Math.min(item.elapsed / PICKUP_TIME, 1)
    group.rotation.y = time * SPIN_SPEED + item.phase
    group.position.y = item.bob + easeOutBack(progress) * 1.5
    group.scale.setScalar(Math.max(0, 1 - progress))
    if (progress >= 1) {
      item.done = true
      group.visible = false
    }
  })

  return (
    <RigidBody type="fixed" colliders={false} position={position}>
      <CylinderCollider args={[0.05, 0.4]} sensor onIntersectionEnter={collect} />
      <group ref={visual}>
        <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
          <cylinderGeometry args={[0.4, 0.4, 0.1, 32]} />
          <meshStandardMaterial
            color="#ffcf3f"
            metalness={0.9}
            roughness={0.2}
            emissive="#ffb300"
            emissiveIntensity={1.2}
          />
        </mesh>
        <mesh>
          <torusGeometry args={[0.4, 0.03, 8, 32]} />
          <meshStandardMaterial
            color="#fff3b0"
            metalness={0.4}
            roughness={0.25}
            emissive="#ffd451"
            emissiveIntensity={2}
          />
        </mesh>
      </group>
    </RigidBody>
  )
}
