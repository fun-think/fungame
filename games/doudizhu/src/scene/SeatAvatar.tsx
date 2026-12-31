/** 3D 卡通牌友：阿福（右家，草帽大叔）与小翠（左家，双髻姑娘），成为地主时戴上金红地主帽。 */
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { useGame } from "../game/store.ts";
import { AVATAR_POS, AVATAR_SCALE, AVATAR_YAW } from "./layout.ts";

function LandlordCap({ y }: { y: number }) {
  return (
    <group position={[0, y, -0.02]} rotation={[0.08, 0, -0.06]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.3, 0.34, 0.26, 28]} />
        <meshStandardMaterial color="#b3231f" roughness={0.5} metalness={0.08} />
      </mesh>
      <mesh position={[0, -0.11, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.33, 0.045, 12, 28]} />
        <meshStandardMaterial color="#f2c14e" roughness={0.25} metalness={0.9} />
      </mesh>
      <mesh position={[0, 0.17, 0]} castShadow>
        <sphereGeometry args={[0.085, 18, 14]} />
        <meshStandardMaterial color="#ffd35c" roughness={0.2} metalness={0.92} />
      </mesh>
      <mesh position={[0, 0.0, 0.325]}>
        <boxGeometry args={[0.17, 0.17, 0.04]} />
        <meshStandardMaterial color="#f6d27a" roughness={0.3} metalness={0.85} />
      </mesh>
    </group>
  );
}

function AfuHead({ isLandlord }: { isLandlord: boolean }) {
  const skin = "#f2c29b";
  const dark = "#2a1a12";
  return (
    <group>
      {/* 身体：黄色对襟褂子 */}
      <mesh position={[0, 0.62, 0]} scale={[0.62, 0.56, 0.5]} castShadow>
        <sphereGeometry args={[1, 24, 18]} />
        <meshStandardMaterial color="#e7b13c" roughness={0.72} />
      </mesh>
      <mesh position={[-0.5, 0.68, 0.12]} rotation={[0, 0, 0.5]} scale={[0.16, 0.3, 0.16]} castShadow>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#e7b13c" roughness={0.72} />
      </mesh>
      <mesh position={[0.5, 0.68, 0.12]} rotation={[0, 0, -0.5]} scale={[0.16, 0.3, 0.16]} castShadow>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#e7b13c" roughness={0.72} />
      </mesh>
      {/* 肩上的白毛巾 */}
      <mesh position={[0.3, 0.82, 0.34]} rotation={[0.2, 0, -0.35]}>
        <boxGeometry args={[0.16, 0.42, 0.06]} />
        <meshStandardMaterial color="#f3ead8" roughness={0.9} />
      </mesh>
      {/* 头 */}
      <mesh position={[0, 1.24, 0.02]} scale={[1, 0.95, 0.95]} castShadow>
        <sphereGeometry args={[0.44, 28, 22]} />
        <meshStandardMaterial color={skin} roughness={0.62} />
      </mesh>
      {/* 耳朵 */}
      <mesh position={[-0.43, 1.22, 0]} scale={[0.55, 1, 0.7]}>
        <sphereGeometry args={[0.17, 16, 12]} />
        <meshStandardMaterial color={skin} roughness={0.62} />
      </mesh>
      <mesh position={[0.43, 1.22, 0]} scale={[0.55, 1, 0.7]}>
        <sphereGeometry args={[0.17, 16, 12]} />
        <meshStandardMaterial color={skin} roughness={0.62} />
      </mesh>
      {/* 眼睛：眯眼笑 */}
      <mesh position={[-0.16, 1.3, 0.4]} rotation={[0, 0, 0.5]}>
        <boxGeometry args={[0.11, 0.03, 0.03]} />
        <meshStandardMaterial color={dark} roughness={0.5} />
      </mesh>
      <mesh position={[0.16, 1.3, 0.4]} rotation={[0, 0, -0.5]}>
        <boxGeometry args={[0.11, 0.03, 0.03]} />
        <meshStandardMaterial color={dark} roughness={0.5} />
      </mesh>
      {/* 眉毛 */}
      <mesh position={[-0.16, 1.42, 0.38]} rotation={[0, 0, 0.18]}>
        <boxGeometry args={[0.14, 0.045, 0.03]} />
        <meshStandardMaterial color="#3a2518" roughness={0.7} />
      </mesh>
      <mesh position={[0.16, 1.42, 0.38]} rotation={[0, 0, -0.18]}>
        <boxGeometry args={[0.14, 0.045, 0.03]} />
        <meshStandardMaterial color="#3a2518" roughness={0.7} />
      </mesh>
      {/* 红鼻头 + 腮红 */}
      <mesh position={[0, 1.21, 0.42]}>
        <sphereGeometry args={[0.075, 16, 12]} />
        <meshStandardMaterial color="#e89c7a" roughness={0.55} />
      </mesh>
      <mesh position={[-0.28, 1.13, 0.35]} scale={[1, 0.7, 0.4]}>
        <sphereGeometry args={[0.085, 14, 10]} />
        <meshStandardMaterial color="#f09a86" roughness={0.7} transparent opacity={0.8} />
      </mesh>
      <mesh position={[0.28, 1.13, 0.35]} scale={[1, 0.7, 0.4]}>
        <sphereGeometry args={[0.085, 14, 10]} />
        <meshStandardMaterial color="#f09a86" roughness={0.7} transparent opacity={0.8} />
      </mesh>
      {/* 八字胡 */}
      <mesh position={[-0.12, 1.1, 0.412]} rotation={[0, 0, 0.28]}>
        <capsuleGeometry args={[0.035, 0.13, 6, 10]} />
        <meshStandardMaterial color="#3a2518" roughness={0.8} />
      </mesh>
      <mesh position={[0.12, 1.1, 0.412]} rotation={[0, 0, -0.28]}>
        <capsuleGeometry args={[0.035, 0.13, 6, 10]} />
        <meshStandardMaterial color="#3a2518" roughness={0.8} />
      </mesh>
      {/* 笑口 */}
      <mesh position={[0, 1.02, 0.4]} scale={[1.25, 0.55, 0.35]}>
        <sphereGeometry args={[0.085, 16, 12]} />
        <meshStandardMaterial color="#7c2a22" roughness={0.6} />
      </mesh>
      {/* 草帽：向后掀起，露出笑脸 */}
      <group position={[0, 1.63, -0.2]} rotation={[-0.62, 0, 0.05]}>
        <mesh castShadow>
          <coneGeometry args={[0.68, 0.32, 36]} />
          <meshStandardMaterial color="#e4bc64" roughness={0.86} />
        </mesh>
        <mesh position={[0, -0.15, 0]} castShadow>
          <cylinderGeometry args={[0.72, 0.74, 0.045, 36]} />
          <meshStandardMaterial color="#d9ae56" roughness={0.88} />
        </mesh>
        <mesh position={[0, -0.075, 0]}>
          <cylinderGeometry args={[0.38, 0.43, 0.07, 32]} />
          <meshStandardMaterial color="#9c3d27" roughness={0.8} />
        </mesh>
      </group>
      {isLandlord ? <LandlordCap y={1.76} /> : null}
    </group>
  );
}

function XiaocuiHead({ isLandlord }: { isLandlord: boolean }) {
  const skin = "#f6cdb0";
  const hair = "#1d1414";
  return (
    <group>
      {/* 身体：红底碎花小袄 */}
      <mesh position={[0, 0.6, 0]} scale={[0.54, 0.55, 0.44]} castShadow>
        <sphereGeometry args={[1, 24, 18]} />
        <meshStandardMaterial color="#cf3b45" roughness={0.7} />
      </mesh>
      <mesh position={[-0.44, 0.66, 0.1]} rotation={[0, 0, 0.55]} scale={[0.14, 0.28, 0.14]} castShadow>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#cf3b45" roughness={0.7} />
      </mesh>
      <mesh position={[0.44, 0.66, 0.1]} rotation={[0, 0, -0.55]} scale={[0.14, 0.28, 0.14]} castShadow>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#cf3b45" roughness={0.7} />
      </mesh>
      {/* 盘扣与小花点缀 */}
      <mesh position={[0, 0.78, 0.43]}>
        <sphereGeometry args={[0.045, 12, 10]} />
        <meshStandardMaterial color="#f6d27a" roughness={0.4} metalness={0.5} />
      </mesh>
      <mesh position={[0, 0.58, 0.45]}>
        <sphereGeometry args={[0.045, 12, 10]} />
        <meshStandardMaterial color="#f6d27a" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* 头 */}
      <mesh position={[0, 1.22, 0.02]} scale={[1, 0.97, 0.95]} castShadow>
        <sphereGeometry args={[0.42, 28, 22]} />
        <meshStandardMaterial color={skin} roughness={0.6} />
      </mesh>
      {/* 头发：后脑发帽 */}
      <mesh position={[0, 1.3, -0.05]} scale={[1.03, 0.96, 1.0]} castShadow>
        <sphereGeometry args={[0.435, 28, 22]} />
        <meshStandardMaterial color={hair} roughness={0.45} />
      </mesh>
      {/* 刘海 */}
      <mesh position={[0, 1.5, 0.3]} rotation={[0.35, 0, 0]} scale={[1.25, 0.38, 0.5]}>
        <sphereGeometry args={[0.26, 20, 14]} />
        <meshStandardMaterial color={hair} roughness={0.45} />
      </mesh>
      {/* 双髻 + 红花 */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.4, 1.6, -0.08]}>
          <mesh castShadow>
            <sphereGeometry args={[0.2, 22, 16]} />
            <meshStandardMaterial color={hair} roughness={0.45} />
          </mesh>
          <mesh position={[s * 0.06, 0.02, 0.17]}>
            <sphereGeometry args={[0.085, 14, 10]} />
            <meshStandardMaterial color="#e2333a" roughness={0.5} />
          </mesh>
          <mesh position={[s * 0.06, 0.02, 0.235]}>
            <sphereGeometry args={[0.035, 10, 8]} />
            <meshStandardMaterial color="#ffd35c" roughness={0.3} metalness={0.8} />
          </mesh>
        </group>
      ))}
      {/* 耳朵 */}
      <mesh position={[-0.41, 1.2, 0]} scale={[0.55, 1, 0.7]}>
        <sphereGeometry args={[0.15, 16, 12]} />
        <meshStandardMaterial color={skin} roughness={0.6} />
      </mesh>
      <mesh position={[0.41, 1.2, 0]} scale={[0.55, 1, 0.7]}>
        <sphereGeometry args={[0.15, 16, 12]} />
        <meshStandardMaterial color={skin} roughness={0.6} />
      </mesh>
      {/* 大眼睛 */}
      <mesh position={[-0.15, 1.26, 0.385]}>
        <sphereGeometry args={[0.052, 16, 12]} />
        <meshStandardMaterial color="#221614" roughness={0.35} />
      </mesh>
      <mesh position={[0.15, 1.26, 0.385]}>
        <sphereGeometry args={[0.052, 16, 12]} />
        <meshStandardMaterial color="#221614" roughness={0.35} />
      </mesh>
      <mesh position={[-0.165, 1.28, 0.425]}>
        <sphereGeometry args={[0.016, 8, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <mesh position={[0.135, 1.28, 0.425]}>
        <sphereGeometry args={[0.016, 8, 8]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      {/* 腮红 + 鼻子 + 微笑 */}
      <mesh position={[-0.26, 1.11, 0.34]} scale={[1, 0.65, 0.4]}>
        <sphereGeometry args={[0.075, 14, 10]} />
        <meshStandardMaterial color="#f29a94" roughness={0.7} transparent opacity={0.8} />
      </mesh>
      <mesh position={[0.26, 1.11, 0.34]} scale={[1, 0.65, 0.4]}>
        <sphereGeometry args={[0.075, 14, 10]} />
        <meshStandardMaterial color="#f29a94" roughness={0.7} transparent opacity={0.8} />
      </mesh>
      <mesh position={[0, 1.16, 0.41]}>
        <sphereGeometry args={[0.045, 12, 10]} />
        <meshStandardMaterial color="#e9a98a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.06, 0.395]} rotation={[0, 0, Math.PI]} scale={[1.3, 0.55, 0.35]}>
        <torusGeometry args={[0.075, 0.022, 8, 18, Math.PI]} />
        <meshStandardMaterial color="#b6323a" roughness={0.55} />
      </mesh>
      {isLandlord ? <LandlordCap y={1.66} /> : null}
    </group>
  );
}

export default function SeatAvatar({ seat }: { seat: 1 | 2 }) {
  const group = useRef<THREE.Group>(null);
  const landlord = useGame((s) => s.round.landlord);
  const thinkingSeat = useGame((s) => s.thinkingSeat);
  const winner = useGame((s) => s.round.winner);
  const isLandlord = landlord === seat;

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const thinking = thinkingSeat === seat;
    const speed = thinking ? 3.4 : 1.35;
    const amp = thinking ? 0.055 : 0.028;
    let y = AVATAR_POS[seat][1] + Math.sin(t * speed + seat * 1.9) * amp;
    if (winner !== null) {
      if (winner === seat) y += Math.abs(Math.sin(t * 5.2)) * 0.1;
    }
    g.position.y = y;
    g.rotation.z = Math.sin(t * speed * 0.5 + seat * 1.3) * (thinking ? 0.045 : 0.016);
  });

  return (
    <group
      ref={group}
      position={AVATAR_POS[seat]}
      rotation={[0, AVATAR_YAW[seat], 0]}
      scale={AVATAR_SCALE}
    >
      {seat === 1 ? <AfuHead isLandlord={isLandlord} /> : <XiaocuiHead isLandlord={isLandlord} />}
    </group>
  );
}
