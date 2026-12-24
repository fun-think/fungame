import * as THREE from 'three'

const MAX_SPARKS = 500
const MAX_DUST = 300

export const sparkParticles = []
export const dustParticles = []

const tint = new THREE.Color()

function pushParticle(list, max, particle) {
  list.push(particle)
  if (list.length > max) list.splice(0, list.length - max)
}

function emitSparkBurst(origin, count, hex, options) {
  const { speed = 4, life = 0.3, size = 0.08, gravity = 9 } = options || {}
  tint.set(hex)
  for (let i = 0; i < count; i++) {
    let dx = Math.random() * 2 - 1
    let dy = Math.random() * 2 - 1
    let dz = Math.random() * 2 - 1
    const len = Math.hypot(dx, dy, dz) || 1
    dx /= len
    dy /= len
    dz /= len
    const power = speed * (0.45 + Math.random() * 0.75)
    pushParticle(sparkParticles, MAX_SPARKS, {
      x: origin.x,
      y: origin.y,
      z: origin.z,
      vx: dx * power,
      vy: Math.abs(dy) * power * 0.8 + 0.8,
      vz: dz * power,
      life,
      maxLife: life,
      size: size * (0.7 + Math.random() * 0.8),
      gravity,
      drag: 1.2,
      r: tint.r,
      g: tint.g,
      b: tint.b,
    })
  }
}

export function emitCoinSparkle(origin) {
  emitSparkBurst(origin, 20, '#ffd451', { speed: 3.4, life: 0.4, size: 0.09, gravity: 5 })
}

export function emitDust(origin, count = 12) {
  tint.set('#d5dde6')
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4
    const speed = 1.4 + Math.random() * 1.6
    pushParticle(dustParticles, MAX_DUST, {
      x: origin.x,
      y: origin.y,
      z: origin.z,
      vx: Math.cos(angle) * speed,
      vy: 0.5 + Math.random() * 1.2,
      vz: Math.sin(angle) * speed,
      life: 0.5,
      maxLife: 0.5,
      size: 0.14 + Math.random() * 0.1,
      gravity: 2.5,
      drag: 2.4,
      r: tint.r,
      g: tint.g,
      b: tint.b,
    })
  }
}
