import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { DoubleSide } from "three";
import type { Group, Mesh, MeshBasicMaterial } from "three";
import type { Platform } from "../game/types";

interface PlatformProps {
  platform: Platform;
  isNext: boolean;
}

const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/**
 * 一块浮空跳台。顶面固定在世界 y=0，生长动画以顶面为锚点，
 * 因此新平台出现时不会把玩家“顶”起来。
 */
export function Platform({ platform, isNext }: PlatformProps) {
  const group = useRef<Group>(null);
  const growth = useRef(0);
  const ring = useRef<Mesh>(null);
  const ringMaterial = useRef<MeshBasicMaterial>(null);
  const gem = useRef<Group>(null);

  useFrame(({ clock }, delta) => {
    if (growth.current < 1) {
      growth.current = Math.min(1, growth.current + delta / 0.52);
      if (group.current) {
        const scale = Math.max(0.001, easeOutBack(growth.current));
        group.current.scale.setScalar(scale);
      }
    }

    if (!isNext) return;
    const t = clock.elapsedTime;
    if (ring.current) {
      const pulse = 1 + Math.sin(t * 2.6) * 0.055;
      ring.current.scale.setScalar(pulse);
    }
    if (ringMaterial.current) {
      ringMaterial.current.opacity = 0.34 + (Math.sin(t * 2.6) + 1) * 0.09;
    }
    if (gem.current) {
      gem.current.rotation.y = t * 1.35;
      gem.current.position.y = 1.38 + Math.sin(t * 2) * 0.08;
    }
  });

  const square = platform.shape === "box" || platform.shape === "gift";
  const round = !square;
  const segments =
    platform.shape === "octagon" ? 8 : platform.shape === "stack" ? 48 : 64;
  const r = platform.radius;
  const height = platform.height;
  const isGift = platform.shape === "gift";

  const topCap = square ? (
    <RoundedBox
      args={[r * 1.88, 0.06, r * 1.88]}
      radius={0.025}
      smoothness={3}
      position={[0, -0.03, 0]}
      receiveShadow
      castShadow
    >
      <meshStandardMaterial
        color={platform.topColor}
        roughness={0.58}
        metalness={0.02}
      />
    </RoundedBox>
  ) : (
    <mesh
      position={[0, -0.012, 0]}
      receiveShadow
      castShadow
    >
      <cylinderGeometry args={[r * 0.985, r * 0.985, 0.024, segments]} />
      <meshStandardMaterial
        color={platform.topColor}
        roughness={0.56}
        metalness={0.02}
        flatShading={platform.shape === "octagon"}
      />
    </mesh>
  );

  return (
    <group ref={group} position={[platform.x, 0, platform.z]}>
      {square ? (
        <RoundedBox
          args={[r * 2, height, r * 2]}
          radius={0.14}
          smoothness={4}
          position={[0, -height / 2 - 0.012, 0]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial
            color={platform.color}
            roughness={0.68}
            metalness={0.03}
          />
        </RoundedBox>
      ) : (
        <mesh
          position={[0, -height / 2 - 0.012, 0]}
          castShadow
          receiveShadow
        >
          <cylinderGeometry args={[r, r * 1.01, height, segments]} />
          <meshStandardMaterial
            color={platform.color}
            roughness={0.7}
            metalness={0.02}
            flatShading={platform.shape === "octagon"}
          />
        </mesh>
      )}

      {platform.shape === "stack" && (
        <mesh position={[0, -height - 0.11, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[r + 0.16, r + 0.16, 0.22, segments]} />
          <meshStandardMaterial
            color={platform.color}
            roughness={0.74}
            metalness={0.02}
          />
        </mesh>
      )}
      {topCap}

      {/* 顶面下沿的彩色细带 */}
      {square ? (
        <RoundedBox
          args={[r * 2.01, 0.045, r * 2.01]}
          radius={0.018}
          smoothness={3}
          position={[0, -0.045, 0]}
        >
          <meshStandardMaterial
            color={platform.accent}
            roughness={0.55}
            metalness={0.05}
          />
        </RoundedBox>
      ) : (
        <mesh position={[0, -0.045, 0]}>
          <cylinderGeometry args={[r * 1.004, r * 1.004, 0.045, segments]} />
          <meshStandardMaterial
            color={platform.accent}
            roughness={0.55}
            metalness={0.05}
            flatShading={platform.shape === "octagon"}
          />
        </mesh>
      )}

      {round && platform.shape !== "octagon" && (
        <mesh position={[0, -0.075, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow={false}>
          <torusGeometry args={[r * 0.997, 0.016, 8, 64]} />
          <meshStandardMaterial
            color={platform.topColor}
            roughness={0.5}
            transparent
            opacity={0.7}
          />
        </mesh>
      )}

      {isGift && (
        <group position={[0, 0.008, 0]}>
          <mesh position={[0, 0, 0]} castShadow={false} receiveShadow>
            <boxGeometry args={[r * 1.7, 0.014, 0.17]} />
            <meshStandardMaterial color={platform.accent} roughness={0.5} />
          </mesh>
          <mesh position={[0, 0.002, 0]} castShadow={false} receiveShadow>
            <boxGeometry args={[0.17, 0.016, r * 1.7]} />
            <meshStandardMaterial color={platform.accent} roughness={0.5} />
          </mesh>
        </group>
      )}

      {/* 中心落点圈：帮助判断完美落点 */}
      <mesh
        position={[0, 0.012, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        renderOrder={1}
      >
        <ringGeometry
          args={[r * 0.33, r * 0.365, square ? 4 : 64]}
        />
        <meshBasicMaterial
          color="#D8A44F"
          transparent
          opacity={0.3}
          depthWrite={false}
          side={DoubleSide}
        />
      </mesh>

      {/* 浮空底座 */}
      <mesh
        position={[0, -height - 0.48, 0]}
        castShadow
        receiveShadow
      >
        <cylinderGeometry
          args={[
            r * (square ? 0.7 : 0.62),
            r * 0.16,
            0.96,
            square ? 4 : 32,
            1,
            true,
          ]}
        />
        <meshStandardMaterial
          color={platform.color}
          roughness={0.82}
          metalness={0.02}
          side={2}
          flatShading={square}
        />
      </mesh>
      <mesh
        position={[0, -height - 1.0, 0]}
        rotation={[0, platform.ornament, 0]}
      >
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial
          color={platform.accent}
          emissive={platform.accent}
          emissiveIntensity={0.55}
          roughness={0.34}
          metalness={0.2}
        />
      </mesh>

      {isNext && (
        <>
          <mesh
            ref={ring}
            position={[0, 0.018, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            renderOrder={2}
          >
            <ringGeometry args={[r * 0.52, r * 0.585, square ? 4 : 64]} />
            <meshBasicMaterial
              ref={ringMaterial}
              color="#E9B65D"
              transparent
              opacity={0.5}
              depthWrite={false}
              side={DoubleSide}
            />
          </mesh>
          <group ref={gem} position={[0, 1.38, 0]}>
            <mesh>
              <octahedronGeometry args={[0.12, 0]} />
              <meshStandardMaterial
                color="#EFC163"
                emissive="#E8A93C"
                emissiveIntensity={1.5}
                roughness={0.2}
                metalness={0.35}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.28, 0]}>
              <ringGeometry args={[0.16, 0.19, 32]} />
              <meshBasicMaterial
                color="#E9B65D"
                transparent
                opacity={0.26}
                depthWrite={false}
                side={DoubleSide}
              />
            </mesh>
          </group>
        </>
      )}
    </group>
  );
}
