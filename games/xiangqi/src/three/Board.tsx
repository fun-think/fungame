/** 棋盘本体：黄花梨棋盘面（ComfyUI 木纹 + 代码刻线/书法/朱印）、紫檀木外框、黄铜嵌线与包角。 */
import { useTexture } from "@react-three/drei";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { asset } from "../asset.ts";
import { BOARD_Y, FACE_HD, FACE_HW, FRAME_HD, FRAME_HW } from "./layout.ts";
import { getBoardFaceTexture, tiledTexture } from "./textures.ts";
import { useCheapMaterial } from "./QualityContext.tsx";

function roundedRect(hw: number, hd: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  return s;
}

function rectHole(hw: number, hd: number): THREE.Path {
  const p = new THREE.Path();
  p.moveTo(-hw, -hd);
  p.lineTo(-hw, hd);
  p.lineTo(hw, hd);
  p.lineTo(hw, -hd);
  p.closePath();
  return p;
}

/** 圆角木框（中空挤出 + 倒角） */
function buildFrameGeometry(): THREE.ExtrudeGeometry {
  const shape = roundedRect(FRAME_HW, FRAME_HD, 0.42);
  shape.holes.push(rectHole(FACE_HW - 0.03, FACE_HD - 0.03));
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.4,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 3,
    curveSegments: 14,
    steps: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** 底座（圆角厚板） */
function buildPlinthGeometry(): THREE.ExtrudeGeometry {
  const shape = roundedRect(FRAME_HW + 0.36, FRAME_HD + 0.36, 0.3);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 10,
    steps: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export default function Board() {
  const cheap = useCheapMaterial();
  const wood = useTexture(asset("tex/board_wood.jpg"));
  const roseRaw = useTexture(asset("tex/rosewood.jpg"));

  const frameGeo = useMemo(() => buildFrameGeometry(), []);
  const plinthGeo = useMemo(() => buildPlinthGeometry(), []);

  const faceTex = useMemo(() => {
    const img = wood.image as CanvasImageSource | undefined;
    return img ? getBoardFaceTexture(img) : null;
  }, [wood]);

  const roseFrame = useMemo(() => tiledTexture(roseRaw, 0.17, 0.17), [roseRaw]);
  const rosePlinth = useMemo(() => tiledTexture(roseRaw, 0.2, 0.2), [roseRaw]);

  const materials = useMemo(() => {
    if (cheap) {
      const frame = new THREE.MeshLambertMaterial({ map: roseFrame, color: new THREE.Color("#f0d6bd") });
      const plinth = new THREE.MeshLambertMaterial({ map: rosePlinth, color: new THREE.Color("#a88772") });
      const brass = new THREE.MeshLambertMaterial({ color: new THREE.Color("#e2b25c") });
      const face = new THREE.MeshLambertMaterial({ map: faceTex ?? undefined, color: new THREE.Color("#ffffff") });
      return { frame, plinth, brass, face };
    }
    const frame = new THREE.MeshPhysicalMaterial({
      map: roseFrame,
      color: new THREE.Color("#f0d6bd"),
      roughness: 0.4,
      metalness: 0.05,
      clearcoat: 0.55,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.8,
    });
    const plinth = new THREE.MeshPhysicalMaterial({
      map: rosePlinth,
      color: new THREE.Color("#a88772"),
      roughness: 0.52,
      metalness: 0.03,
      clearcoat: 0.25,
      clearcoatRoughness: 0.5,
      envMapIntensity: 0.5,
    });
    const brass = new THREE.MeshStandardMaterial({
      color: new THREE.Color("#d0a04c"),
      metalness: 0.92,
      roughness: 0.28,
      envMapIntensity: 1.25,
    });
    const face = new THREE.MeshPhysicalMaterial({
      map: faceTex ?? undefined,
      color: new THREE.Color("#ffffff"),
      roughness: 0.48,
      metalness: 0.0,
      clearcoat: 0.28,
      clearcoatRoughness: 0.4,
      envMapIntensity: 0.38,
    });
    return { frame, plinth, brass, face };
  }, [cheap, roseFrame, rosePlinth, faceTex]);

  useEffect(() => {
    return () => {
      frameGeo.dispose();
      plinthGeo.dispose();
      materials.frame.dispose();
      materials.plinth.dispose();
      materials.brass.dispose();
      materials.face.dispose();
      roseFrame.dispose();
      rosePlinth.dispose();
    };
  }, [frameGeo, plinthGeo, materials, roseFrame, rosePlinth]);

  const fw = FRAME_HW;
  const fd = FRAME_HD;
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];

  return (
    <group name="board">
      {/* 底座 */}
      <mesh geometry={plinthGeo} material={materials.plinth} position={[0, 0.035, 0]} castShadow receiveShadow />
      {/* 中空紫檀外框：挤出体顶面在 y≈0.23+0.435 */}
      <mesh geometry={frameGeo} material={materials.frame} position={[0, 0.235, 0]} castShadow receiveShadow />
      {/* 棋盘面 */}
      <mesh
        rotation-x={-Math.PI / 2}
        position={[0, BOARD_Y, 0]}
        receiveShadow
        material={materials.face}
      >
        <planeGeometry args={[FACE_HW * 2, FACE_HD * 2]} />
      </mesh>
      {/* 棋盘面与木框之间的黄铜嵌线 */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={materials.brass} position={[s * (FACE_HW + 0.065), 0.669, 0]}>
            <boxGeometry args={[0.045, 0.016, FACE_HD * 2 + 0.24]} />
          </mesh>
          <mesh material={materials.brass} position={[0, 0.669, s * (FACE_HD + 0.065)]}>
            <boxGeometry args={[FACE_HW * 2 + 0.24, 0.016, 0.045]} />
          </mesh>
        </group>
      ))}
      {/* 四角黄铜包角（L 形） */}
      {corners.map(([sx, sz]) => (
        <group key={`${sx}:${sz}`}>
          <mesh material={materials.brass} position={[sx * (fw - 0.34), 0.671, sz * (fd - 0.045)]}>
            <boxGeometry args={[0.84, 0.014, 0.075]} />
          </mesh>
          <mesh material={materials.brass} position={[sx * (fw - 0.045), 0.671, sz * (fd - 0.34)]}>
            <boxGeometry args={[0.075, 0.014, 0.84]} />
          </mesh>
          <mesh material={materials.brass} position={[sx * (fw - 0.085), 0.673, sz * (fd - 0.085)]}>
            <boxGeometry args={[0.15, 0.02, 0.15]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
