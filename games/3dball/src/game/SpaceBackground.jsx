import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'

const STAR_COUNT = 7000
const BAND_NORMAL = new THREE.Vector3(0.45, -0.75, 0.48).normalize()

const SKY_VERTEX = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const SKY_FRAGMENT = `
uniform float uTime;
varying vec3 vDir;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(
      mix(hash(i + vec3(0.0, 0.0, 0.0)), hash(i + vec3(1.0, 0.0, 0.0)), f.x),
      mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x),
      f.y
    ),
    mix(
      mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x),
      mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x),
      f.y
    ),
    f.z
  );
}

float fbm3(vec3 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 3; i++) {
    value += amplitude * noise(p);
    p = p * 2.07 + vec3(11.3, 7.1, 5.7);
    amplitude *= 0.5;
  }
  return value;
}

float fbm4(vec3 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p);
    p = p * 2.07 + vec3(11.3, 7.1, 5.7);
    amplitude *= 0.5;
  }
  return value;
}

void main() {
  float angle = uTime * 0.0025;
  float c = cos(angle);
  float s = sin(angle);
  vec3 dir = vec3(vDir.x * c - vDir.z * s, vDir.y, vDir.x * s + vDir.z * c);

  vec3 bandNormal = normalize(vec3(0.45, -0.75, 0.48));
  float warp = fbm3(dir * 1.9 + 4.0) - 0.5;
  float d = dot(dir, bandNormal) + warp * 0.2;
  float bandD = d / 0.17;
  float haloD = d / 0.4;
  float band = exp(-bandD * bandD);
  float halo = exp(-haloD * haloD);

  float clouds = fbm4(dir * 3.6 + 2.0);
  float dust = smoothstep(0.52, 0.78, fbm3(dir * 6.4 + 9.0));

  vec3 deep = vec3(0.002, 0.003, 0.007);
  vec3 blue = vec3(0.016, 0.024, 0.05);
  vec3 violet = vec3(0.034, 0.02, 0.05);
  vec3 warm = vec3(0.06, 0.045, 0.034);

  float coreGlow = smoothstep(0.25, 0.95, -d);
  vec3 nebula = mix(blue, violet, smoothstep(0.35, 0.72, clouds));
  nebula = mix(nebula, warm, coreGlow * 0.5 * halo);

  float density = band * (0.35 + 0.85 * clouds) + halo * 0.18;
  density *= 1.0 - dust * 0.8 * band;

  vec3 color = deep + nebula * density * 1.05;
  color += vec3(0.01, 0.014, 0.028) * band * band * (1.0 - dust);

  gl_FragColor = vec4(pow(color, vec3(0.4545)), 1.0);
}
`

const STAR_VERTEX = `
uniform float uTime;
uniform float uScale;
attribute float aPhase;
attribute float aSize;
attribute float aSpeed;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vColor = aColor;
  float twinkle = 0.85 + 0.15 * sin(uTime * aSpeed + aPhase);
  vAlpha = 0.45 + 0.55 * twinkle;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(-mvPosition.z, 0.1);
  gl_Position = projectionMatrix * mvPosition;
}
`

const STAR_FRAGMENT = `
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float dist = length(uv);
  if (dist > 0.5) discard;
  float core = smoothstep(0.5, 0.0, dist);
  gl_FragColor = vec4(vColor, core * core * vAlpha);
}
`

function createStarGeometry() {
  const positions = new Float32Array(STAR_COUNT * 3)
  const colors = new Float32Array(STAR_COUNT * 3)
  const phases = new Float32Array(STAR_COUNT)
  const sizes = new Float32Array(STAR_COUNT)
  const speeds = new Float32Array(STAR_COUNT)
  const tint = new THREE.Color()
  const direction = new THREE.Vector3()

  for (let i = 0; i < STAR_COUNT; i++) {
    direction.set(
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
    )
    if (direction.lengthSq() < 0.0001) direction.set(0, 1, 0)
    direction.normalize()

    if (Math.random() < 0.35) {
      const offset = direction.dot(BAND_NORMAL)
      direction.addScaledVector(BAND_NORMAL, -offset * 0.92).normalize()
    }

    const radius = 130 + Math.random() * 20
    positions[i * 3] = direction.x * radius
    positions[i * 3 + 1] = direction.y * radius
    positions[i * 3 + 2] = direction.z * radius

    const roll = Math.random()
    if (roll < 0.08) {
      tint.setHSL(0.07 + Math.random() * 0.03, 0.3, 0.86)
    } else {
      tint.setHSL(0.57 + Math.random() * 0.06, 0.12 + Math.random() * 0.28, 0.84 + Math.random() * 0.14)
    }
    colors[i * 3] = tint.r
    colors[i * 3 + 1] = tint.g
    colors[i * 3 + 2] = tint.b

    const bright = Math.random() < 0.02
    phases[i] = Math.random() * Math.PI * 2
    sizes[i] = bright ? 0.3 + Math.random() * 0.25 : 0.06 + Math.random() * 0.12
    speeds[i] = 0.15 + Math.random() * 0.45
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3))
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1))
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1))
  geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1))
  return geometry
}

let cachedGeometry = null

function getStarGeometry() {
  if (!cachedGeometry) cachedGeometry = createStarGeometry()
  return cachedGeometry
}

function TwinklingStars() {
  const group = useRef()
  const geometry = useMemo(() => getStarGeometry(), [])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uScale: { value: 600 },
        },
        vertexShader: STAR_VERTEX,
        fragmentShader: STAR_FRAGMENT,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    [],
  )

  useFrame((state) => {
    const time = state.clock.elapsedTime
    material.uniforms.uTime.value = time
    material.uniforms.uScale.value =
      (state.size.height * state.gl.getPixelRatio()) /
      (2 * Math.tan((state.camera.fov * Math.PI) / 360))
    if (group.current) {
      group.current.rotation.y = time * 0.0025
    }
  })

  return (
    <group ref={group}>
      <points geometry={geometry} material={material} frustumCulled={false} />
    </group>
  )
}

export default function SpaceBackground() {
  const root = useRef()
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  )

  useFrame((state) => {
    if (root.current) {
      root.current.position.copy(state.camera.position)
    }
    material.uniforms.uTime.value = state.clock.elapsedTime
  })

  return (
    <group ref={root}>
      <mesh material={material} renderOrder={-10}>
        <sphereGeometry args={[180, 64, 32]} />
      </mesh>
      <TwinklingStars />
    </group>
  )
}
