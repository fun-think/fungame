import type { SceneRefs } from "./refs";

const WHITE = "#ffffff";
const INK = "#22232b";

/**
 * 低多边形小鸟：全部由图元拼成，无外部模型。
 * 前进方向是 +X，因此「抬头」= 绕 Z 轴正方向旋转。
 * 翅膀是独立的 pivot group，绕 X 轴旋转即可让翼尖上下摆动
 * （+Z 侧的翅膀取负角、-Z 侧取正角，方向才对称）。
 */
export function Bird({ refs }: { refs: SceneRefs }) {
  return (
    <group ref={(el) => { refs.bird = el; }}>
      <group ref={(el) => { refs.birdBody = el; }}>
        {/* 身体 */}
        <mesh castShadow scale={[1.15, 0.95, 0.92]}>
          <sphereGeometry args={[0.55, 24, 18]} />
          <meshStandardMaterial color="#ffd23f" roughness={0.52} />
        </mesh>
        {/* 肚皮 */}
        <mesh position={[0.06, -0.16, 0]} scale={[1, 0.82, 0.86]}>
          <sphereGeometry args={[0.45, 20, 14]} />
          <meshStandardMaterial color="#fff3c4" roughness={0.6} />
        </mesh>
        {/* 头 */}
        <mesh castShadow position={[0.5, 0.36, 0]}>
          <sphereGeometry args={[0.4, 22, 16]} />
          <meshStandardMaterial color="#ffd94f" roughness={0.5} />
        </mesh>
        {/* 头顶呆毛 */}
        <mesh position={[0.4, 0.74, 0]} scale={[0.8, 1.1, 0.8]}>
          <sphereGeometry args={[0.13, 12, 8]} />
          <meshStandardMaterial color="#ff9f1c" roughness={0.55} />
        </mesh>
        {/* 喙 */}
        <mesh position={[0.9, 0.3, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
          <coneGeometry args={[0.17, 0.42, 14]} />
          <meshStandardMaterial color="#ff8a1f" roughness={0.42} />
        </mesh>
        {/* 眼睛 */}
        {[0.19, -0.19].map((z) => (
          <group key={z}>
            <mesh position={[0.66, 0.5, z]} scale={[1, 1, 0.72]}>
              <sphereGeometry args={[0.16, 16, 12]} />
              <meshStandardMaterial color={WHITE} roughness={0.3} />
            </mesh>
            <mesh position={[0.78, 0.52, z * 1.16]}>
              <sphereGeometry args={[0.082, 12, 10]} />
              <meshStandardMaterial color={INK} roughness={0.25} />
            </mesh>
          </group>
        ))}
        {/* 尾巴 */}
        <mesh position={[-0.78, 0.14, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <coneGeometry args={[0.24, 0.5, 12]} />
          <meshStandardMaterial color="#ff9f1c" roughness={0.5} />
        </mesh>
      </group>

      {/* 左翼（+Z） */}
      <group ref={(el) => { refs.wingL = el; }} position={[0.02, 0.18, 0.3]}>
        <mesh position={[0, 0, 0.24]} castShadow>
          <boxGeometry args={[0.62, 0.13, 0.5]} />
          <meshStandardMaterial color="#ffb703" roughness={0.5} />
        </mesh>
        <mesh position={[-0.06, -0.01, 0.5]} castShadow>
          <boxGeometry args={[0.36, 0.11, 0.3]} />
          <meshStandardMaterial color="#ff8a1f" roughness={0.5} />
        </mesh>
      </group>

      {/* 右翼（-Z） */}
      <group ref={(el) => { refs.wingR = el; }} position={[0.02, 0.18, -0.3]}>
        <mesh position={[0, 0, -0.24]} castShadow>
          <boxGeometry args={[0.62, 0.13, 0.5]} />
          <meshStandardMaterial color="#ffb703" roughness={0.5} />
        </mesh>
        <mesh position={[-0.06, -0.01, -0.5]} castShadow>
          <boxGeometry args={[0.36, 0.11, 0.3]} />
          <meshStandardMaterial color="#ff8a1f" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}
