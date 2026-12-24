import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { playerPosition, playerVelocity } from './shared'
import {
  dustParticles,
  sparkParticles,
} from './particles'

const TRAIL_LIFE = 0.4
const MAX_TRAIL = 28
const UP = new THREE.Vector3(0, 1, 0)
const tangent = new THREE.Vector3()
const side = new THREE.Vector3()
const trailColor = new THREE.Color('#34d5ff')

function BallTrail() {
  const mesh = useRef()
  const samples = useRef([])

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_TRAIL * 6), 3))
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_TRAIL * 6), 3))
    const indices = []
    for (let i = 0; i < MAX_TRAIL - 1; i++) {
      const a = i * 2
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    geo.setIndex(indices)
    geo.setDrawRange(0, 0)
    return geo
  }, [])

  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  )

  useFrame((state) => {
    const now = state.clock.elapsedTime
    const speed = Math.hypot(playerVelocity.x, playerVelocity.z)
    const list = samples.current

    if (speed > 2) {
      list.unshift({ x: playerPosition.x, y: playerPosition.y, z: playerPosition.z, t: now })
    }
    while (list.length && now - list[list.length - 1].t > TRAIL_LIFE) list.pop()
    if (list.length > MAX_TRAIL) list.length = MAX_TRAIL

    const count = list.length
    if (count < 2) {
      geometry.setDrawRange(0, 0)
      if (mesh.current) mesh.current.visible = false
      return
    }
    if (mesh.current) mesh.current.visible = true

    const positions = geometry.attributes.position.array
    const colors = geometry.attributes.color.array
    const headFade = THREE.MathUtils.clamp((speed - 1) / 3, 0, 1)

    for (let i = 0; i < count; i++) {
      const point = list[i]
      const prev = list[Math.max(0, i - 1)]
      const next = list[Math.min(count - 1, i + 1)]
      tangent.set(next.x - prev.x, next.y - prev.y, next.z - prev.z)
      if (tangent.lengthSq() < 1e-6) tangent.set(0, 0, 1)
      tangent.normalize()
      side.crossVectors(UP, tangent)
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
      side.normalize()

      const age = THREE.MathUtils.clamp((now - point.t) / TRAIL_LIFE, 0, 1)
      const fade = 1 - age
      const halfWidth = 0.6 * (1 - i / count) * fade * 0.5
      const index = i * 6

      positions[index] = point.x + side.x * halfWidth
      positions[index + 1] = point.y + side.y * halfWidth
      positions[index + 2] = point.z + side.z * halfWidth
      positions[index + 3] = point.x - side.x * halfWidth
      positions[index + 4] = point.y - side.y * halfWidth
      positions[index + 5] = point.z - side.z * halfWidth

      const glow = fade * headFade
      colors[index] = trailColor.r * glow
      colors[index + 1] = trailColor.g * glow
      colors[index + 2] = trailColor.b * glow
      colors[index + 3] = trailColor.r * glow
      colors[index + 4] = trailColor.g * glow
      colors[index + 5] = trailColor.b * glow
    }

    geometry.attributes.position.needsUpdate = true
    geometry.attributes.color.needsUpdate = true
    geometry.setDrawRange(0, (count - 1) * 6)
  })

  return <mesh ref={mesh} geometry={geometry} material={material} frustumCulled={false} />
}

const PARTICLE_VERTEX = `
uniform float uScale;
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(-mvPosition.z, 0.1);
  gl_Position = projectionMatrix * mvPosition;
}
`

const PARTICLE_FRAGMENT = `
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float dist = length(uv);
  if (dist > 0.5) discard;
  float alpha = smoothstep(0.5, 0.12, dist) * vAlpha;
  gl_FragColor = vec4(vColor, alpha);
}
`

function ParticleField({ particles, capacity, blending }) {
  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3))
    geo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(capacity * 3), 3))
    geo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(capacity), 1))
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(capacity), 1))
    geo.setDrawRange(0, 0)
    return geo
  }, [capacity])

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uScale: { value: 600 } },
        vertexShader: PARTICLE_VERTEX,
        fragmentShader: PARTICLE_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending,
      }),
    [blending],
  )

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)

    for (let i = particles.length - 1; i >= 0; i--) {
      if (particles[i].life <= 0) {
        particles[i] = particles[particles.length - 1]
        particles.pop()
      }
    }

    const count = Math.min(particles.length, capacity)
    const positions = geometry.attributes.position.array
    const colors = geometry.attributes.aColor.array
    const sizes = geometry.attributes.aSize.array
    const alphas = geometry.attributes.aAlpha.array

    for (let i = 0; i < count; i++) {
      const p = particles[i]
      p.life -= delta
      if (p.life < 0) p.life = 0
      p.vy -= p.gravity * delta
      const damp = Math.max(0, 1 - p.drag * delta)
      p.vx *= damp
      p.vz *= damp
      p.x += p.vx * delta
      p.y += p.vy * delta
      p.z += p.vz * delta
      if (p.y < 0.03) {
        p.y = 0.03
        p.vy *= -0.25
        p.vx *= 0.75
        p.vz *= 0.75
      }

      const ratio = p.life / p.maxLife
      const index = i * 3
      positions[index] = p.x
      positions[index + 1] = p.y
      positions[index + 2] = p.z
      colors[index] = p.r
      colors[index + 1] = p.g
      colors[index + 2] = p.b
      sizes[i] = p.size * ratio
      alphas[i] = ratio
    }

    material.uniforms.uScale.value =
      (state.size.height * state.gl.getPixelRatio()) /
      (2 * Math.tan((state.camera.fov * Math.PI) / 360))

    geometry.attributes.position.needsUpdate = true
    geometry.attributes.aColor.needsUpdate = true
    geometry.attributes.aSize.needsUpdate = true
    geometry.attributes.aAlpha.needsUpdate = true
    geometry.setDrawRange(0, count)
  })

  return <points geometry={geometry} material={material} frustumCulled={false} />
}

const AMBIENT_COUNT = 100

function AmbientDust() {
  const group = useRef()
  const dust = useMemo(() => {
    const positions = new Float32Array(AMBIENT_COUNT * 3)
    const base = []
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const x = (Math.random() - 0.5) * 11
      const y = 0.4 + Math.random() * 5.5
      const z = -Math.random() * 60
      positions[i * 3] = x
      positions[i * 3 + 1] = y
      positions[i * 3 + 2] = z
      base.push({
        x,
        y,
        z,
        phase: Math.random() * Math.PI * 2,
        speed: 0.1 + Math.random() * 0.2,
      })
    }
    return { positions, base }
  }, [])

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(dust.positions, 3))
    return geo
  }, [dust])

  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        color: '#a9e4ff',
        size: 0.09,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  )

  useFrame((state) => {
    const now = state.clock.elapsedTime
    const positions = dust.positions
    for (let i = 0; i < AMBIENT_COUNT; i++) {
      const item = dust.base[i]
      positions[i * 3] = item.x + Math.sin(now * item.speed + item.phase) * 0.6
      positions[i * 3 + 1] = item.y + Math.sin(now * item.speed * 0.7 + item.phase) * 0.35
      positions[i * 3 + 2] = item.z
    }
    geometry.attributes.position.needsUpdate = true
    if (group.current) {
      group.current.position.z = Math.floor(playerPosition.z / 30) * 30
    }
  })

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}

export default function Vfx() {
  return (
    <>
      <BallTrail />
      <ParticleField particles={sparkParticles} capacity={500} blending={THREE.AdditiveBlending} />
      <ParticleField particles={dustParticles} capacity={300} blending={THREE.NormalBlending} />
      <AmbientDust />
    </>
  )
}
