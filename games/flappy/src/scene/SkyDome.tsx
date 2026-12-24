import { useEffect, useMemo } from "react";
import * as THREE from "three";

/** 天穹半径：远大于场景尺度即可，相机 far 必须比它大，否则会被远裁剪面切掉。 */
const SKY_RADIUS = 900;

const VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  // 天穹以世界原点为中心、半径远大于相机位移，直接用顶点方向当视线方向
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBelow;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  float up = clamp(d.y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, pow(up, 0.5));

  float sd = max(dot(d, normalize(uSunDir)), 0.0);
  // 日面 + 两层光晕，避免天空死板
  col += uSunColor * (pow(sd, 900.0) * 2.4 + pow(sd, 14.0) * 0.22 + pow(sd, 3.0) * 0.05);

  // 地平线以下渐变成地面雾色：与远处的草地/雾自然衔接，不留硬边
  col = mix(col, uBelow, smoothstep(0.0, -0.22, d.y));

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export interface SkyDomeProps {
  /** 天顶色 */
  top: string;
  /** 地平线色，必须与 fog 颜色一致，否则远山与天空交界处会出现色带 */
  horizon: string;
  /** 地平线以下（被雾吃掉的地面方向）的颜色 */
  below: string;
  /** 太阳方向（单位向量分量） */
  sunDir: readonly number[];
  sunColor: string;
}

/**
 * 渐变天穹：几十行着色器换来完全可控的天空配色，
 * 也避免「天空球比 far 还大被裁掉」这类隐蔽问题。
 * 不参与雾与色调映射，颜色所见即所得。
 */
export function SkyDome({ top, horizon, below, sunDir, sunColor }: SkyDomeProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        toneMapped: false,
        uniforms: {
          uTop: { value: new THREE.Color(top) },
          uHorizon: { value: new THREE.Color(horizon) },
          uBelow: { value: new THREE.Color(below) },
          uSunDir: {
            value: new THREE.Vector3(sunDir[0], sunDir[1], sunDir[2]).normalize(),
          },
          uSunColor: { value: new THREE.Color(sunColor) },
        },
      }),
    // 配色是常量，只在挂载时建一次
    [],
  );

  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );

  return (
    <mesh material={material} frustumCulled={false} renderOrder={-1000}>
      <sphereGeometry args={[SKY_RADIUS, 32, 16]} />
    </mesh>
  );
}
