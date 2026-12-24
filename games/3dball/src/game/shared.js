import * as THREE from 'three'

export const SPAWN = new THREE.Vector3(0, 1, -2)
export const FALL_Y = -5
export const JUMP_IMPULSE = 7

export const playerPosition = SPAWN.clone()
export const playerVelocity = new THREE.Vector3()
export const playerBody = { current: null }

export const cameraShake = {
  remaining: 0,
  duration: 0.15,
  intensity: 0.2,
}

export function TriggerShake(intensity = 0.2, duration = 0.15) {
  cameraShake.intensity = intensity
  cameraShake.duration = duration
  cameraShake.remaining = duration
}
