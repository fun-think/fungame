import { useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { cameraShake, playerPosition } from './shared'

const OFFSET = new THREE.Vector3(0, 4.5, 7.0)
const LOOK_AHEAD = new THREE.Vector3(0, 0.4, -1.5)
const SMOOTH_TIME = 0.12

export default function CameraRig() {
  const { camera } = useThree()
  const basePosition = useRef(new THREE.Vector3())
  const smoothedLook = useRef(new THREE.Vector3())
  const desiredPosition = useRef(new THREE.Vector3())
  const desiredLook = useRef(new THREE.Vector3())
  const initialized = useRef(false)

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    desiredPosition.current.copy(playerPosition).add(OFFSET)
    desiredLook.current.copy(playerPosition).add(LOOK_AHEAD)

    if (!initialized.current) {
      basePosition.current.copy(desiredPosition.current)
      smoothedLook.current.copy(desiredLook.current)
      initialized.current = true
    } else {
      const factor = 1 - Math.exp(-delta / SMOOTH_TIME)
      basePosition.current.lerp(desiredPosition.current, factor)
      smoothedLook.current.lerp(desiredLook.current, factor)
    }

    camera.position.copy(basePosition.current)
    camera.lookAt(smoothedLook.current)

    if (cameraShake.remaining > 0) {
      cameraShake.remaining = Math.max(0, cameraShake.remaining - delta)
      const falloff = cameraShake.duration > 0 ? cameraShake.remaining / cameraShake.duration : 0
      const strength = cameraShake.intensity * falloff
      const t = state.clock.elapsedTime
      camera.position.x += Math.sin(t * 97) * strength
      camera.position.y += Math.cos(t * 83) * strength * 0.7
      camera.position.z += Math.sin(t * 71) * strength * 0.5
    }
  })

  return null
}
