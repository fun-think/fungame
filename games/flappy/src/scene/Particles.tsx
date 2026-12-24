import type { FxSystem } from "./fx";

/** 两套 InstancedMesh：拍翅气团 + 羽毛。几何体/材质都极小，阴影关闭。 */
export function Particles({ fx }: { fx: FxSystem }) {
  return (
    <>
      <instancedMesh
        ref={(el) => {
          fx.attachPuff(el);
        }}
        args={[undefined, undefined, fx.puffCap]}
        receiveShadow={false}
      >
        <sphereGeometry args={[0.17, 10, 8]} />
        <meshStandardMaterial
          color="#ffffff"
          roughness={1}
          transparent
          opacity={0.5}
          depthWrite={false}
        />
      </instancedMesh>

      <instancedMesh
        ref={(el) => {
          fx.attachFeather(el);
        }}
        args={[undefined, undefined, fx.featherCap]}
      >
        <boxGeometry args={[0.16, 0.05, 0.11]} />
        <meshStandardMaterial color="#ffffff" roughness={0.7} />
      </instancedMesh>
    </>
  );
}
