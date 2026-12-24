import { useMemo, useRef } from "react";
import type { RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { ParticleSystem, QuarksProvider } from "quarks.r3f";
import {
  ApplyForce,
  Bezier,
  ColorOverLife,
  ConeEmitter,
  ConstantValue,
  Gradient,
  Noise,
  PiecewiseBezier,
  RenderMode,
  SizeOverLife,
  Vector3 as VfxVector3,
} from "three.quarks";

interface CarModelProps {
  color: string;
  steerRef?: RefObject<number>;
  speedRef?: RefObject<number>;
  nitroRef?: RefObject<boolean>;
}

const WHEELS: Array<{ x: number; z: number; front: boolean }> = [
  { x: -0.95, z: 1.35, front: true },
  { x: 0.95, z: 1.35, front: true },
  { x: -0.95, z: -1.35, front: false },
  { x: 0.95, z: -1.35, front: false },
];

/** 车尾排气口位置（车头朝 +z）：移到后包围下方，火焰从管口喷出 */
const EXHAUST_X = 0.55;
const EXHAUST_Y = 0.02;
/** 管口端面位置，粒子与焰体都从这里起燃 */
const EXHAUST_Z = -2.25;
/** 排气尾管长度与半径 */
const NOZZLE_LENGTH = 0.26;
const NOZZLE_RADIUS = 0.15;
/** 满强度时单个喷口的每秒粒子数 */
const FLAME_RATE = 260;
const SPARK_RATE = 80;
/** 外焰与白热内焰的基准长度（米），运行时按点火强度拉伸 */
const PLUME_LENGTH = 3.2;
const CORE_LENGTH = 1.6;

let nitroSprite: THREE.CanvasTexture | null = null;

/** 圆形柔光精灵图，避免默认的方形粒子硬边 */
function getNitroSprite(): THREE.CanvasTexture {
  if (nitroSprite) return nitroSprite;

  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, "rgba(255,255,255,1)");
    glow.addColorStop(0.3, "rgba(255,222,150,0.85)");
    glow.addColorStop(1, "rgba(255,96,16,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 64, 64);
  }

  nitroSprite = new THREE.CanvasTexture(canvas);
  return nitroSprite;
}

const PLUME_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

/**
 * 尾焰着色器：程序化湍流替代静态贴图，火焰沿轴翻卷、焰尖消散、侧缘虚化；
 * 叠加马赫环（喷口后的驻波亮斑）与黑体配色，加法混合下自然发光。
 */
const PLUME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uOpacity;
  uniform float uCore;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    // 0 = nozzle, 1 = plume tip
    float t = vUv.y;
    float ang = vUv.x * 6.2831853;
    vec2 ring = vec2(cos(ang), sin(ang));
    float flow = uTime * 3.4 + uPhase;

    // circular noise sampling keeps the seam continuous around the axis;
    // two counter-scrolling layers make the flame tongues curl
    float n1 = noise(ring * 1.7 + vec2(0.0, t * 6.0 - flow));
    float n2 = noise(ring * 3.9 + vec2(t * 12.0 - flow * 1.6, flow * 0.7));
    float turb = n1 * 0.68 + n2 * 0.32;

    // longer path through the plume when facing the camera, so the sides fade out
    float facing = abs(dot(normalize(vNormalView), normalize(vViewDir)));
    float body = mix(0.3, 1.0, pow(facing, 1.2));

    // shock diamonds: bright standing-wave bands right after the nozzle
    float rings = 0.5 + 0.5 * cos(t * 46.0 + uPhase * 5.0);
    float diamonds = mix(0.5 + 0.9 * pow(rings, 6.0), 1.0, smoothstep(0.06, 0.42, t));

    vec3 col;
    float fade;
    if (uCore > 0.5) {
      col = mix(vec3(1.0), vec3(0.45, 0.72, 1.0), smoothstep(0.0, 0.9, t));
      fade = 1.0 - smoothstep(0.25, 1.0, t);
    } else {
      col = mix(vec3(0.88, 0.94, 1.0), vec3(1.0, 0.92, 0.7), smoothstep(0.0, 0.16, t));
      col = mix(col, vec3(1.0, 0.62, 0.16), smoothstep(0.14, 0.46, t));
      col = mix(col, vec3(1.0, 0.22, 0.03), smoothstep(0.42, 0.8, t));
      col = mix(col, vec3(0.28, 0.015, 0.0), smoothstep(0.76, 1.0, t));
      fade = 1.0 - smoothstep(0.55, 1.0, t);
    }

    float alpha = body * fade * mix(0.42, 1.0, turb) * diamonds * uOpacity;
    // extra white-hot density right at the nozzle
    alpha += (1.0 - smoothstep(0.0, 0.05, t)) * 0.3 * uOpacity;
    alpha = min(alpha, 1.0);

    gl_FragColor = vec4(col * (0.55 + 0.75 * alpha), alpha);
    #include <colorspace_fragment>
  }
`;

/** 内外焰共用一套着色器，靠 uCore 切换配色 */
function createPlumeMaterial(core: boolean, phase: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPhase: { value: phase },
      uOpacity: { value: 0 },
      uCore: { value: core ? 1 : 0 },
    },
    vertexShader: PLUME_VERTEX,
    fragmentShader: PLUME_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/** 把半径序列沿轴排成旋转体母线：喷口 → 焰尖 */
function plumeProfile(length: number, radii: number[]): THREE.Vector2[] {
  return radii.map(
    (radius, index) => new THREE.Vector2(radius, (index / (radii.length - 1)) * length)
  );
}

/** 喷口辉光精灵：让火焰根部有柔和的过曝光团，与粒子、灯光的强度变化一致 */
function createNozzleGlowMaterial(): THREE.SpriteMaterial {
  return new THREE.SpriteMaterial({
    map: getNitroSprite(),
    color: "#ffd6a0",
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}

let nitroMaterial: THREE.MeshBasicMaterial | null = null;

/** 粒子共用材质：加法混合下多层叠加成火光，柔光贴图顺带抹掉广告牌粒子的方边 */
function getNitroMaterial(): THREE.MeshBasicMaterial {
  if (nitroMaterial) return nitroMaterial;

  nitroMaterial = new THREE.MeshBasicMaterial({
    map: getNitroSprite(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
  return nitroMaterial;
}

/**
 * 火焰生命周期：蓝白热喷口 → 橙黄 → 橙红 → 暗红熄灭，alpha 同步收束；
 * 尺寸先撑开再缩没，叠上噪声抖动让拉伸广告牌形成翻卷的火舌。
 * 每个发射器要各自的生成器实例，所以做成工厂而不是常量。
 */
function flameBehaviors() {
  return [
    new ColorOverLife(
      new Gradient(
        [
          [new VfxVector3(0.72, 0.88, 1), 0],
          [new VfxVector3(1, 0.97, 0.84), 0.18],
          [new VfxVector3(1, 0.8, 0.38), 0.35],
          [new VfxVector3(1, 0.33, 0.06), 0.68],
          [new VfxVector3(0.35, 0.02, 0), 1],
        ],
        [
          [0.92, 0],
          [0.85, 0.3],
          [0.55, 0.6],
          [0.18, 0.85],
          [0, 1],
        ]
      )
    ),
    new SizeOverLife(new PiecewiseBezier([[new Bezier(0.65, 1.05, 0.85, 0.02), 1]])),
    new Noise(new ConstantValue(6), new ConstantValue(0.16), new ConstantValue(1)),
  ];
}

/** 火星生命周期：亮黄到暗红，尺寸逐渐缩没，受重力下坠并带轻微飘散 */
function sparkBehaviors() {
  return [
    new ColorOverLife(
      new Gradient(
        [
          [new VfxVector3(1, 0.9, 0.55), 0],
          [new VfxVector3(1, 0.45, 0.08), 0.45],
          [new VfxVector3(0.45, 0.06, 0), 1],
        ],
        [
          [1, 0],
          [0.7, 0.5],
          [0, 1],
        ]
      )
    ),
    new SizeOverLife(new PiecewiseBezier([[new Bezier(1, 0.8, 0.35, 0.04), 1]])),
    new ApplyForce(new VfxVector3(0, -11, 0), new ConstantValue(1)),
    new Noise(new ConstantValue(4), new ConstantValue(0.22), new ConstantValue(1)),
  ];
}

export default function CarModel({ color, steerRef, speedRef, nitroRef }: CarModelProps) {
  const wheelRefs = useRef<Array<THREE.Group | null>>([]);
  const spinRefs = useRef<Array<THREE.Mesh | null>>([]);
  const spin = useRef(0);
  /**
   * 发射率生成器可以逐帧改写 value，用尾焰强度包络驱动就能平滑点火与熄灭；
   * 两个喷口共用同一份生成器，所以必须挂在实例上而不是模块级（各车氮气状态不同）。
   */
  const flameRate = useMemo(() => new ConstantValue(0), []);
  const sparkRate = useMemo(() => new ConstantValue(0), []);
  /**
   * 内外焰都用旋转体：出喷口后逐渐张开，焰尖没有硬边；
   * 内焰是更短更细的白热核心，叠在外焰上形成层次。
   */
  const plume = useMemo(
    () => ({
      outer: new THREE.LatheGeometry(
        plumeProfile(PLUME_LENGTH, [0.1, 0.16, 0.19, 0.24, 0.31, 0.4]),
        28
      ),
      core: new THREE.LatheGeometry(
        plumeProfile(CORE_LENGTH, [0.05, 0.095, 0.11, 0.08, 0.02]),
        20
      ),
    }),
    []
  );
  /** 左右喷口各一套内外焰材质，相位错开避免两团火同步翻滚 */
  const plumeMaterials = useMemo(
    () =>
      [0, 1].map((side) => ({
        outer: createPlumeMaterial(false, side * 2.7),
        core: createPlumeMaterial(true, side * 2.7 + 1.1),
      })),
    []
  );
  const glowMaterial = useMemo(() => createNozzleGlowMaterial(), []);
  const flames = useRef<Array<THREE.Group | null>>([]);
  const exhaustLight = useRef<THREE.PointLight>(null);
  const flamePower = useRef(0);

  useFrame((frameState, delta) => {
    const speed = speedRef?.current ?? 0;
    const steer = (steerRef?.current ?? 0) * 0.42;
    spin.current += (speed * delta) / 0.36;

    const nitroOn = nitroRef?.current === true;

    /** 尾焰随点燃/松开渐长渐消，再叠两组不同频率的正弦做火焰湍流抖动 */
    flamePower.current +=
      ((nitroOn ? 1 : 0) - flamePower.current) * (1 - Math.exp(-delta * (nitroOn ? 15 : 11)));
    const power = flamePower.current;
    const time = frameState.clock.elapsedTime;
    const length = power * (1 + Math.sin(time * 41) * 0.15 + Math.sin(time * 27.6 + 1.7) * 0.1);
    const girth = power * (1 + Math.sin(time * 33 + 0.7) * 0.14);

    flameRate.value = power > 0.02 ? FLAME_RATE * power : 0;
    sparkRate.value = power > 0.02 ? SPARK_RATE * power : 0;

    /** 喷口灯光与辉光跟着火焰强度闪烁，能照亮车尾和地面 */
    const light = exhaustLight.current;
    if (light) {
      const flicker = 0.72 + 0.28 * Math.sin(time * 53) * Math.sin(time * 31.7 + 1.3);
      light.visible = power > 0.03;
      light.intensity = power * 26 * flicker;
    }
    glowMaterial.opacity = power * 0.55;

    for (let i = 0; i < flames.current.length; i++) {
      const group = flames.current[i];
      if (!group) continue;
      group.visible = power > 0.03;
      group.scale.set(girth, girth, length);
      /** 焰体轻微甩动，喷射不是一根死直的管子 */
      group.rotation.x = Math.sin(time * 29 + i * 1.7) * 0.05 * power;
      group.rotation.y = Math.cos(time * 23 + i * 2.3) * 0.06 * power;
      const materials = plumeMaterials[i];
      materials.outer.uniforms.uTime.value = time;
      materials.core.uniforms.uTime.value = time;
      materials.outer.uniforms.uOpacity.value = power;
      materials.core.uniforms.uOpacity.value = power;
    }

    WHEELS.forEach((wheel, index) => {
      const group = wheelRefs.current[index];
      if (group) group.rotation.y = wheel.front ? steer : 0;
      const mesh = spinRefs.current[index];
      if (mesh) mesh.rotation.y = spin.current;
    });
  });

  return (
    <group>
      <RoundedBox
        args={[1.9, 0.5, 4.1]}
        radius={0.16}
        smoothness={4}
        position={[0, 0.16, 0]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial color={color} metalness={0.55} roughness={0.26} />
      </RoundedBox>

      <RoundedBox
        args={[1.52, 0.46, 1.85]}
        radius={0.14}
        smoothness={4}
        position={[0, 0.56, -0.26]}
        castShadow
      >
        <meshStandardMaterial color="#0e141b" metalness={0.85} roughness={0.14} />
      </RoundedBox>

      <mesh position={[0, 0.8, -0.36]} castShadow>
        <boxGeometry args={[1.36, 0.06, 1.25]} />
        <meshStandardMaterial color={color} metalness={0.45} roughness={0.4} />
      </mesh>

      <mesh position={[0, 0.73, -2.02]} castShadow>
        <boxGeometry args={[1.76, 0.07, 0.46]} />
        <meshStandardMaterial color="#1a1d22" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[-0.62, 0.63, -1.98]} castShadow>
        <boxGeometry args={[0.08, 0.22, 0.3]} />
        <meshStandardMaterial color="#1a1d22" metalness={0.4} roughness={0.5} />
      </mesh>
      <mesh position={[0.62, 0.63, -1.98]} castShadow>
        <boxGeometry args={[0.08, 0.22, 0.3]} />
        <meshStandardMaterial color="#1a1d22" metalness={0.4} roughness={0.5} />
      </mesh>

      <mesh position={[-0.58, 0.2, 2.06]}>
        <boxGeometry args={[0.42, 0.1, 0.06]} />
        <meshStandardMaterial color="#fff6d8" emissive="#ffd98a" emissiveIntensity={2.4} />
      </mesh>
      <mesh position={[0.58, 0.2, 2.06]}>
        <boxGeometry args={[0.42, 0.1, 0.06]} />
        <meshStandardMaterial color="#fff6d8" emissive="#ffd98a" emissiveIntensity={2.4} />
      </mesh>

      <mesh position={[-0.58, 0.26, -2.06]}>
        <boxGeometry args={[0.4, 0.09, 0.05]} />
        <meshStandardMaterial color="#ff3b2f" emissive="#ff2a1f" emissiveIntensity={2} />
      </mesh>
      <mesh position={[0.58, 0.26, -2.06]}>
        <boxGeometry args={[0.4, 0.09, 0.05]} />
        <meshStandardMaterial color="#ff3b2f" emissive="#ff2a1f" emissiveIntensity={2} />
      </mesh>

      {[-1, 1].map((side, index) => (
        <group
          key={index}
          position={[side * EXHAUST_X, EXHAUST_Y, EXHAUST_Z + NOZZLE_LENGTH / 2]}
          rotation-x={Math.PI / 2}
        >
          <mesh castShadow>
            <cylinderGeometry
              args={[NOZZLE_RADIUS * 0.82, NOZZLE_RADIUS, NOZZLE_LENGTH, 18, 1, true]}
            />
            <meshStandardMaterial
              color="#1b1f26"
              metalness={0.9}
              roughness={0.32}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      <QuarksProvider>
        {[-1, 1].map((side, index) => (
          /** 发射形状统一沿发射器局部 +z，所以转 180° 让 +z 指向车尾 */
          <group
            key={index}
            position={[side * EXHAUST_X, EXHAUST_Y, EXHAUST_Z]}
            rotation-y={Math.PI}
          >
            <ParticleSystem
              looping
              material={getNitroMaterial()}
              shape={new ConeEmitter({ radius: 0.08, angle: 0.03 })}
              startLife={[0.1, 0.2]}
              startSpeed={[18, 30]}
              startSize={[0.1, 0.22]}
              emissionOverTime={flameRate}
              renderMode={RenderMode.StretchedBillBoard}
              rendererEmitterSettings={{ speedFactor: 0.04, lengthFactor: 4 }}
              behaviors={flameBehaviors()}
            />
            <ParticleSystem
              looping
              worldSpace
              material={getNitroMaterial()}
              shape={new ConeEmitter({ radius: 0.07, angle: 0.1 })}
              startLife={[0.3, 0.65]}
              startSpeed={[14, 28]}
              startSize={[0.02, 0.06]}
              emissionOverTime={sparkRate}
              renderMode={RenderMode.BillBoard}
              behaviors={sparkBehaviors()}
            />
          </group>
        ))}
      </QuarksProvider>

      <pointLight
        ref={exhaustLight}
        position={[0, EXHAUST_Y, EXHAUST_Z - 0.6]}
        color="#ff8a33"
        distance={9}
        decay={2}
        intensity={0}
        visible={false}
      />

      {[-1, 1].map((side, index) => (
        <group
          key={index}
          position={[side * EXHAUST_X, EXHAUST_Y, EXHAUST_Z]}
          ref={(el) => {
            flames.current[index] = el;
          }}
        >
          <mesh
            geometry={plume.outer}
            material={plumeMaterials[index].outer}
            rotation-x={-Math.PI / 2}
            frustumCulled={false}
          />
          <mesh
            geometry={plume.core}
            material={plumeMaterials[index].core}
            rotation-x={-Math.PI / 2}
            frustumCulled={false}
          />
          <sprite material={glowMaterial} position={[0, 0, -0.02]} scale={[0.5, 0.5, 1]} />
        </group>
      ))}

      {WHEELS.map((wheel, index) => (
        <group
          key={index}
          position={[wheel.x, -0.14, wheel.z]}
          ref={(el) => {
            wheelRefs.current[index] = el;
          }}
        >
          <group rotation-z={Math.PI / 2}>
            <mesh
              ref={(el) => {
                spinRefs.current[index] = el;
              }}
              castShadow
            >
              <cylinderGeometry args={[0.36, 0.36, 0.3, 16]} />
              <meshStandardMaterial color="#121418" roughness={0.85} />
            </mesh>
            <mesh>
              <cylinderGeometry args={[0.2, 0.2, 0.32, 12]} />
              <meshStandardMaterial color="#c9ced6" metalness={0.85} roughness={0.3} />
            </mesh>
          </group>
        </group>
      ))}
    </group>
  );
}
