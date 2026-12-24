import { useMemo } from "react";
import { BackSide, Color, FrontSide, ShaderMaterial, type Side } from "three";
import { PHYSICS } from "../game/constants";

const SHELL_VERTEX = /* glsl */ `
varying vec3 vN;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = mv.xyz;
  vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}
`;

const SHELL_FRAGMENT = /* glsl */ `
uniform vec3 uTint;
uniform float uStrength;
varying vec3 vN;
varying vec3 vView;

void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(-vView);
  float ndv = abs(dot(n, v));
  float rim = pow(1.0 - ndv, 2.0);

  vec3 lightDir = normalize(vec3(-0.38, 0.72, 0.42));
  vec3 h = normalize(v + lightDir);
  float spec = pow(max(dot(n, h), 0.0), 110.0);
  float halo = pow(max(dot(n, h), 0.0), 12.0);

  // faint condensed streaks on the inside of the glass
  float streak = smoothstep(0.72, 1.0, sin(vView.y * 7.0 + sin(vView.x * 5.0) * 1.4));
  streak *= 0.05;

  vec3 col = uTint * (0.5 + rim * 1.4) + vec3(1.0) * (spec * 2.2 + halo * 0.25) + vec3(0.7, 0.9, 1.0) * streak;
  float alpha = clamp(rim * 0.6 + spec * 0.8 + halo * 0.16 + streak, 0.0, 0.95) * uStrength;

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function makeShellMaterial(alphaScale: number, side: Side): ShaderMaterial {
  const strength = { value: alphaScale };
  return new ShaderMaterial({
    uniforms: {
      uTint: { value: new Color("#d6f4ff") },
      uStrength: strength,
    } as unknown as Record<string, { value: unknown }>,
    vertexShader: SHELL_VERTEX,
    fragmentShader: SHELL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side,
  });
}

/**
 * Third-person glass ball: an environment-reflecting shell, a fresnel rim and a soft
 * inner glow — no transmission pass, so it stays cheap.
 */
export function GlassBall() {
  const r = PHYSICS.ballRadius;
  const glass = useMemo(
    () => makeShellMaterial(0.42, FrontSide),
    [],
  );
  const rim = useMemo(() => makeShellMaterial(1.15, FrontSide), []);
  const core = useMemo(() => new Color("#a9e9ff"), []);

  return (
    <group>
      {/* inner glow so the ball never reads as an empty bubble */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[r * 0.62, 24, 18]} />
        <meshStandardMaterial
          color="#f2fdff"
          emissive={core}
          emissiveIntensity={2.2}
          roughness={0.35}
          metalness={0}
          transparent
          opacity={0.95}
        />
      </mesh>
      <mesh>
        <sphereGeometry args={[r, 48, 32]} />
        <meshPhysicalMaterial
          color="#9ed6f0"
          roughness={0.03}
          metalness={0}
          transparent
          opacity={0.5}
          envMapIntensity={4}
          clearcoat={1}
          clearcoatRoughness={0.02}
          side={FrontSide}
          depthWrite={false}
        />
      </mesh>
      <mesh material={glass}>
        <sphereGeometry args={[r * 1.008, 48, 32]} />
      </mesh>
      <mesh material={rim} scale={[1.02, 1.02, 1.02]}>
        <sphereGeometry args={[r * 1.01, 40, 28]} />
      </mesh>
      {/* equator seam, like a real zorb ball */}
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[r * 0.998, 0.018, 6, 72]} />
        <meshBasicMaterial color="#dff6ff" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/** First-person view from inside the ball; transform is driven by the camera rig. */
export function BubbleShell({ shellRef }: { shellRef: React.RefObject<import("three").Mesh | null> }) {
  const material = useMemo(() => makeShellMaterial(0.75, BackSide), []);
  return (
    <mesh ref={shellRef} material={material} renderOrder={40} frustumCulled={false}>
      <sphereGeometry args={[0.92, 48, 32]} />
    </mesh>
  );
}
