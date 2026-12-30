import { useMemo, type ReactNode } from "react";
import * as THREE from "three";
import type { ItemKind } from "../../game/items";
import { BX, CY, RB, SP, TO } from "../primitives";

/* ------------------------------ 物品模型 ------------------------------ */
/* 约定：原点在底部中心地面（y=0），正面朝 +Z。 */

function Pillow() {
  return (
    <>
      <RB p={[0, 0.115, 0]} s={[0.6, 0.21, 0.44]} r={0.09} color="#f29ca3" roughness={0.9} />
      <RB p={[0, 0.118, 0]} s={[0.15, 0.222, 0.448]} r={0.03} color="#fff1e0" roughness={0.9} />
      <RB p={[-0.21, 0.118, 0]} s={[0.05, 0.224, 0.45]} r={0.02} color="#fff1e0" roughness={0.9} />
      <SP p={[0, 0.224, 0]} r={0.024} s={[1, 0.6, 1]} color="#e8838c" />
    </>
  );
}

function Cushion() {
  return (
    <>
      <CY p={[0, 0.1, 0]} rt={0.26} rb={0.27} h={0.19} seg={28} color="#e7b24c" roughness={0.85} />
      <TO p={[0, 0.195, 0]} r={0.225} t={0.026} rot={[Math.PI / 2, 0, 0]} color="#d39a33" />
      <SP p={[0, 0.2, 0]} r={0.045} s={[1, 0.5, 1]} color="#b57f22" />
    </>
  );
}

function Book() {
  return (
    <>
      <RB p={[0, 0.06, 0.02]} s={[0.42, 0.09, 0.52]} r={0.015} color="#fff3da" roughness={0.9} />
      <RB p={[0, 0.018, 0]} s={[0.46, 0.035, 0.58]} r={0.012} color="#2f6f6b" />
      <RB p={[0, 0.112, 0]} s={[0.46, 0.035, 0.58]} r={0.012} color="#3f8f8a" />
      <RB p={[0, 0.065, -0.275]} s={[0.46, 0.13, 0.05]} r={0.018} color="#2f6f6b" />
      <BX p={[0.03, 0.131, 0.08]} s={[0.24, 0.006, 0.13]} color="#ffe9b8" />
      <BX p={[-0.01, 0.131, 0.21]} s={[0.16, 0.006, 0.028]} color="#ffe9b8" />
    </>
  );
}

function Sock() {
  return (
    <>
      <RB p={[0, 0.085, 0.08]} s={[0.2, 0.16, 0.4]} r={0.07} color="#9a86dd" roughness={0.92} />
      <RB p={[0, 0.085, 0.245]} s={[0.205, 0.165, 0.11]} r={0.05} color="#fff2dd" roughness={0.92} />
      <RB p={[0, 0.24, -0.1]} s={[0.2, 0.34, 0.22]} r={0.07} color="#9a86dd" roughness={0.92} />
      <BX p={[0, 0.25, -0.1]} s={[0.202, 0.045, 0.222]} color="#fff2dd" />
      <CY p={[0, 0.37, -0.1]} rt={0.112} h={0.095} color="#fff2dd" roughness={0.92} />
    </>
  );
}

function Clock() {
  return (
    <>
      <CY p={[0, 0.25, 0]} rt={0.2} h={0.13} rot={[Math.PI / 2, 0, 0]} seg={28} color="#f0a43a" />
      <TO p={[0, 0.25, 0.055]} r={0.2} t={0.024} color="#d8891f" />
      <CY p={[0, 0.25, 0.068]} rt={0.17} h={0.02} rot={[Math.PI / 2, 0, 0]} seg={28} color="#fff8e7" />
      <BX p={[0.025, 0.285, 0.083]} s={[0.022, 0.11, 0.012]} rot={[0, 0, -0.5]} color="#5b4636" />
      <BX p={[-0.02, 0.27, 0.083]} s={[0.02, 0.08, 0.012]} rot={[0, 0, 0.85]} color="#5b4636" />
      <SP p={[0, 0.25, 0.088]} r={0.024} color="#e05252" />
      <SP p={[-0.115, 0.46, 0]} r={0.06} s={[1, 0.85, 1]} color="#ffd166" metalness={0.25} roughness={0.4} />
      <SP p={[0.115, 0.46, 0]} r={0.06} s={[1, 0.85, 1]} color="#ffd166" metalness={0.25} roughness={0.4} />
      <CY p={[0, 0.485, 0]} rt={0.014} h={0.08} color="#d8891f" />
      <CY p={[-0.115, 0.52, 0]} rt={0.012} h={0.03} color="#d8891f" />
      <CY p={[0.115, 0.52, 0]} rt={0.012} h={0.03} color="#d8891f" />
      <CY p={[-0.11, 0.03, 0.02]} rt={0.03} h={0.07} rot={[0.35, 0, 0]} color="#d8891f" />
      <CY p={[0.11, 0.03, 0.02]} rt={0.03} h={0.07} rot={[0.35, 0, 0]} color="#d8891f" />
    </>
  );
}

function Pot() {
  return (
    <>
      <CY p={[0, 0.15, 0]} rt={0.27} rb={0.25} h={0.3} seg={28} color="#4a72d8" roughness={0.42} metalness={0.15} />
      <TO p={[0, 0.3, 0]} r={0.265} t={0.022} rot={[Math.PI / 2, 0, 0]} color="#395bb3" metalness={0.2} />
      <RB p={[-0.3, 0.22, 0]} s={[0.1, 0.055, 0.16]} r={0.025} color="#395bb3" metalness={0.15} />
      <RB p={[0.3, 0.22, 0]} s={[0.1, 0.055, 0.16]} r={0.025} color="#395bb3" metalness={0.15} />
      <CY p={[0, 0.33, 0]} rt={0.26} rb={0.28} h={0.06} seg={28} color="#f4e8d4" />
      <SP p={[0, 0.39, 0]} r={0.055} s={[1, 0.8, 1]} color="#4a72d8" roughness={0.42} metalness={0.15} />
    </>
  );
}

function Mug() {
  return (
    <>
      <CY p={[0, 0.16, 0]} rt={0.15} rb={0.132} h={0.32} seg={24} color="#35bfa0" roughness={0.4} />
      <CY p={[0, 0.305, 0]} rt={0.128} h={0.03} color="#6b4a35" roughness={0.6} />
      <TO p={[0, 0.32, 0]} r={0.146} t={0.016} rot={[Math.PI / 2, 0, 0]} color="#279d84" />
      <TO p={[0.19, 0.17, 0]} r={0.082} t={0.026} color="#279d84" roughness={0.4} />
    </>
  );
}

function Apple() {
  return (
    <>
      <SP p={[0, 0.19, 0]} r={0.19} s={[1, 0.92, 1]} color="#e5484d" roughness={0.32} metalness={0.04} />
      <SP p={[-0.07, 0.25, 0.135]} r={0.045} s={[0.55, 0.9, 0.4]} color="#ff9d9d" roughness={0.2} />
      <CY p={[0, 0.37, 0]} rt={0.016} h={0.095} rot={[0.15, 0, 0.18]} color="#7a5230" roughness={0.9} />
      <SP p={[0.065, 0.4, 0]} r={0.06} s={[1.15, 0.24, 0.6]} rot={[0, 0, -0.5]} color="#5da85c" roughness={0.7} />
    </>
  );
}

function Bottle() {
  return (
    <>
      <CY p={[0, 0.17, 0]} rt={0.11} h={0.34} seg={22} color="#f3e6cf" roughness={0.5} />
      <CY p={[0, 0.39, 0]} rt={0.055} rb={0.11} h={0.1} seg={22} color="#f3e6cf" roughness={0.5} />
      <CY p={[0, 0.5, 0]} rt={0.055} h={0.12} seg={18} color="#f3e6cf" roughness={0.5} />
      <CY p={[0, 0.585, 0]} rt={0.066} h={0.06} seg={18} color="#2a9d8f" roughness={0.45} />
      <CY p={[0, 0.18, 0]} rt={0.113} h={0.15} seg={22} color="#f08a6c" roughness={0.75} />
      <CY p={[0, 0.18, 0]} rt={0.115} h={0.035} seg={22} color="#fff3da" roughness={0.75} />
    </>
  );
}

function Plate() {
  const levels = [0.02, 0.062, 0.104];
  return (
    <>
      {levels.map((y, index) => (
        <group key={index}>
          <CY p={[0, y, 0]} rt={0.26} rb={0.24} h={0.036} seg={28} color="#fbf5ea" roughness={0.45} />
          <TO p={[0, y + 0.014, 0]} r={0.222} t={0.014} rot={[Math.PI / 2, 0, 0]} color="#e07a5f" roughness={0.5} />
        </group>
      ))}
    </>
  );
}

function Plant() {
  const leaves = [0, 1.05, 2.1, 3.15, 4.2, 5.25];
  return (
    <>
      <CY p={[0, 0.12, 0]} rt={0.17} rb={0.13} h={0.24} seg={22} color="#d17b55" roughness={0.85} />
      <CY p={[0, 0.235, 0]} rt={0.185} h={0.055} seg={22} color="#bf6a47" roughness={0.85} />
      <CY p={[0, 0.262, 0]} rt={0.15} h={0.028} color="#5a4030" roughness={0.95} />
      {leaves.map((angle, index) => (
        <group key={index} position={[0, 0.44 + (index % 2) * 0.05, 0]} rotation={[0, angle, 0]}>
          <mesh position={[0, 0, 0.13]} rotation={[0.72, 0, 0]} scale={[0.5, 1, 0.18]}>
            <sphereGeometry args={[0.13, 14, 12]} />
            <meshStandardMaterial color={index % 2 === 0 ? "#4f9d5d" : "#63b36f"} roughness={0.72} />
          </mesh>
        </group>
      ))}
      <SP p={[0, 0.52, 0]} r={0.09} s={[0.6, 1.2, 0.6]} color="#3f8a52" roughness={0.72} />
    </>
  );
}

function Vase() {
  const geometry = useMemo(() => {
    const points = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.1, 0),
      new THREE.Vector2(0.14, 0.06),
      new THREE.Vector2(0.17, 0.17),
      new THREE.Vector2(0.155, 0.28),
      new THREE.Vector2(0.1, 0.38),
      new THREE.Vector2(0.085, 0.45),
      new THREE.Vector2(0.1, 0.52),
      new THREE.Vector2(0.115, 0.56),
    ];
    return new THREE.LatheGeometry(points, 24);
  }, []);
  return (
    <>
      <mesh geometry={geometry}>
        <meshStandardMaterial color="#4f73dd" roughness={0.32} metalness={0.08} />
      </mesh>
      <CY p={[0, 0.17, 0]} rt={0.174} rb={0.174} h={0.065} seg={24} color="#ffe9c4" roughness={0.55} />
      <CY p={[0, 0.545, 0]} rt={0.09} h={0.02} color="#2d3f86" roughness={0.6} />
      <TO p={[0, 0.558, 0]} r={0.11} t={0.016} rot={[Math.PI / 2, 0, 0]} color="#3a55b0" />
    </>
  );
}

function Remote() {
  const rows = [0.13, 0.06, -0.01, -0.08, -0.15];
  const buttons: ReactNode[] = [];
  rows.forEach((z, row) => {
    for (const x of [-0.045, 0.045]) {
      const red = row === 0 && x < 0;
      buttons.push(
        <CY
          key={`${row}-${x}`}
          p={[x, 0.092, z]}
          rt={0.021}
          h={0.018}
          seg={14}
          color={red ? "#ef5350" : "#eef1f5"}
          roughness={0.5}
        />,
      );
    }
  });
  return (
    <>
      <RB p={[0, 0.045, 0]} s={[0.19, 0.08, 0.44]} r={0.03} color="#5b6678" roughness={0.55} />
      {buttons}
    </>
  );
}

function Car() {
  return (
    <>
      <RB p={[0, 0.17, 0]} s={[0.3, 0.14, 0.5]} r={0.06} color="#e05252" roughness={0.38} metalness={0.1} />
      <RB p={[0, 0.29, -0.03]} s={[0.26, 0.12, 0.26]} r={0.05} color="#c94444" roughness={0.38} metalness={0.1} />
      <BX p={[0, 0.3, 0.108]} s={[0.2, 0.08, 0.014]} rot={[-0.28, 0, 0]} color="#8fd3e8" roughness={0.2} />
      <BX p={[-0.133, 0.3, -0.03]} s={[0.014, 0.06, 0.2]} color="#8fd3e8" roughness={0.2} />
      <BX p={[0.133, 0.3, -0.03]} s={[0.014, 0.06, 0.2]} color="#8fd3e8" roughness={0.2} />
      {[-0.15, 0.15].map((z) =>
        [-0.152, 0.152].map((x) => (
          <group key={`${x}-${z}`}>
            <CY p={[x, 0.075, z]} rt={0.075} h={0.07} rot={[0, 0, Math.PI / 2]} seg={18} color="#333a45" roughness={0.85} />
            <CY p={[x + Math.sign(x) * 0.038, 0.075, z]} rt={0.034} h={0.018} rot={[0, 0, Math.PI / 2]} seg={14} color="#dfe3e8" roughness={0.4} metalness={0.3} />
          </group>
        )),
      )}
      <SP p={[-0.09, 0.17, 0.25]} r={0.026} color="#ffe9a8" roughness={0.3} />
      <SP p={[0.09, 0.17, 0.25]} r={0.026} color="#ffe9a8" roughness={0.3} />
    </>
  );
}

export function ItemModel({ kind }: { kind: ItemKind }) {
  switch (kind) {
    case "pillow":
      return <Pillow />;
    case "cushion":
      return <Cushion />;
    case "book":
      return <Book />;
    case "sock":
      return <Sock />;
    case "clock":
      return <Clock />;
    case "pot":
      return <Pot />;
    case "mug":
      return <Mug />;
    case "apple":
      return <Apple />;
    case "bottle":
      return <Bottle />;
    case "plate":
      return <Plate />;
    case "plant":
      return <Plant />;
    case "vase":
      return <Vase />;
    case "remote":
      return <Remote />;
    case "car":
      return <Car />;
  }
}
