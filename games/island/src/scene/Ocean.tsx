/** 海面：波浪顶点位移 + 基于水深图的浅滩渐变 / 岸边泡沫 / 菲涅尔 / 太阳高光。 */
import { useMemo } from "react";
import { ENV } from "./env";
import { LOW_QUALITY } from "./layout";
import { getHeightGrid } from "./terrainGrid";
import { makeDepthTexture } from "./textures";
import { GRID_N, WORLD_HALF } from "./layout";

const VERT = /* glsl */ `
uniform float uTime;
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float t = uTime;
  float w = sin(wp.x * 0.045 + t * 0.72) * 0.22
          + sin(wp.z * 0.062 - t * 0.55 + wp.x * 0.022) * 0.17
          + sin((wp.x + wp.z) * 0.12 + t * 1.15) * 0.07;
  wp.y += w;
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
uniform float uTime;
uniform sampler2D uDepth;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uHorizon;
uniform vec3 uZenith;
uniform vec3 uDeep;
uniform vec3 uShallow;
varying vec3 vWorld;

void main() {
  vec2 uv = (vWorld.xz + 180.0) / 360.0;
  float h = texture2D(uDepth, clamp(uv, 0.0, 1.0)).r * 20.0 - 12.0;
  float depth = max(0.0, -h);
  float shallow = exp(-depth * 0.55);
  float veryShallow = exp(-depth * 2.1);
  vec3 col = mix(uDeep, uShallow, clamp(shallow * 0.95 + veryShallow * 0.3, 0.0, 1.0));
  col = mix(col, vec3(0.56, 0.74, 0.6), veryShallow * 0.22);

  float t = uTime;
  float nx = sin(vWorld.x * 0.09 + t * 1.2) * 0.06 + sin(vWorld.z * 0.13 - t * 0.9) * 0.05;
  float nz = sin(vWorld.z * 0.08 + t * 1.05) * 0.06 + sin(vWorld.x * 0.12 - t * 1.3) * 0.05;
  vec3 n = normalize(vec3(nx, 1.0, nz));
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float fres = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);
  vec3 skyCol = mix(uHorizon, uZenith, 0.3);
  col = mix(col, skyCol, clamp(fres * 0.62, 0.0, 0.58));

  vec3 refl = reflect(-uSunDir, n);
  float spec = pow(max(dot(refl, viewDir), 0.0), 80.0);
  col += uSunColor * spec * 1.35;

  float foamNoise = sin(vWorld.x * 0.35 + t * 1.6) * 0.5 + sin(vWorld.z * 0.31 - t * 1.3) * 0.5;
  float foam = smoothstep(0.85, 0.0, depth) * (0.55 + 0.45 * foamNoise);
  foam += smoothstep(0.3, 0.0, depth) * 0.75 * (0.55 + 0.45 * sin(depth * 30.0 - t * 2.4));
  foam = clamp(foam, 0.0, 1.0);
  col = mix(col, vec3(0.96, 0.99, 1.0), foam * 0.9);

  float d = length(cameraPosition - vWorld);
  col = mix(col, uHorizon, smoothstep(170.0, 760.0, d) * 0.94);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function Ocean() {
  const grid = useMemo(() => getHeightGrid(), []);
  const depthTex = useMemo(() => makeDepthTexture(grid, GRID_N, WORLD_HALF, LOW_QUALITY ? 96 : 128), [grid]);
  const uniforms = useMemo(
    () => ({
      uTime: ENV.uTime,
      uDepth: { value: depthTex },
      uSunDir: ENV.uSunDir,
      uSunColor: ENV.uSunColor,
      uHorizon: ENV.uHorizon,
      uZenith: ENV.uZenith,
      uDeep: ENV.uDeep,
      uShallow: ENV.uShallow,
    }),
    [depthTex],
  );
  const segs = LOW_QUALITY ? 72 : 120;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} frustumCulled={false}>
      <planeGeometry args={[1900, 1900, segs, segs]} />
      <shaderMaterial vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} fog={false} />
    </mesh>
  );
}
