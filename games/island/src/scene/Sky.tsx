/** 天空穹顶：渐变天幕 + 太阳 + 程序化云层（随 ENV 时间变化）。 */
import { useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { ENV } from "./env";

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform float uTime;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += vnoise(p) * a;
    p = p * 2.03 + vec2(11.7, 3.1);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec3 dir = normalize(vDir);
  float h = clamp(dir.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(h, 0.58));
  col = mix(col, uHorizon * 0.9, smoothstep(0.02, -0.2, dir.y));
  float sd = max(dot(dir, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sd, 900.0) * 7.0 + pow(sd, 24.0) * 0.32 + pow(sd, 5.0) * 0.12);
  if (dir.y > 0.015) {
    vec2 cuv = dir.xz / (dir.y + 0.16) * 0.85 + vec2(uTime * 0.0045, uTime * 0.0012);
    float n = fbm(cuv * 1.15);
    float n2 = fbm(cuv * 2.9 + 7.3);
    float cloud = smoothstep(0.5, 0.78, n * 0.72 + n2 * 0.38);
    cloud *= smoothstep(0.02, 0.24, dir.y);
    vec3 cloudCol = mix(uHorizon * 1.04, vec3(1.0, 0.985, 0.95), 0.62) + uSunColor * pow(sd, 5.0) * 0.22;
    col = mix(col, cloudCol, cloud * 0.86);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function Sky() {
  const camera = useThree((s) => s.camera);
  const meshRef = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(
    () => ({
      uSunDir: ENV.uSunDir,
      uSunColor: ENV.uSunColor,
      uHorizon: ENV.uHorizon,
      uZenith: ENV.uZenith,
      uTime: ENV.uTime,
    }),
    [],
  );
  useFrame(() => {
    if (meshRef.current) meshRef.current.position.copy(camera.position);
  });
  return (
    <mesh ref={meshRef} renderOrder={-10} frustumCulled={false}>
      <sphereGeometry args={[1500, 32, 18]} />
      <shaderMaterial vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} side={THREE.BackSide} depthWrite={false} fog={false} />
    </mesh>
  );
}
