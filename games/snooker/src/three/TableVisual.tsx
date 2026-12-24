// 球桌视觉：全部按 config 的米制尺寸程序化生成（不再读 GLB），保证视觉与碰撞体同源。
// 木框外轮廓带圆角，库边袋角是斜切的圆角面，袋口是真正的圆形开孔，
// 下面接袋井：落袋的球留在井里，看得见、也会和同袋的球互相碰撞。

import { useMemo } from "react";
import * as THREE from "three";
import {
  POCKETS,
  POCKET_OFFSET,
  POCKET_R,
  TABLE,
} from "../game/config.ts";
import {
  applyWorldUV,
  pocketNetTexture,
  tableMaps,
  type TableMaps,
  woodMaps,
  type WoodMaps,
} from "./tableTextures.ts";

type P2 = [number, number];

const HX = TABLE.halfLength;
const HZ = TABLE.halfWidth;
const T = TABLE.cushionWidth;
/** 库边外沿（也是木框内沿） */
const IX = HX + T;
const IZ = HZ + T;
/** 木框外沿 */
const OX = IX + TABLE.railWidth;
const OZ = IZ + TABLE.railWidth;
const OFF = POCKET_OFFSET;
const R = POCKET_R;
/** 木框上的袋口切口比台呢开孔略大，留给袋口皮圈 */
const R_RAIL = R + 0.006;
/** 袋心：角袋与中袋分别在内沿外偏移 OFF */
const CX = HX + OFF;
const CZ = HZ + OFF;
/** 木框内沿与袋口圆相交的半弦长 */
const RAIL_CHORD = Math.sqrt(R_RAIL ** 2 - OFF ** 2);
/** 木框外圆角半径：必须小到让角袋的袋井完整落在桌面轮廓内 */
const CORNER_R = 0.03;
const RAIL_H = TABLE.railHeight - TABLE.railBottom;
const RAIL_Y = TABLE.railBottom;
const FLOOR_Y = -(TABLE.skirtDepth + TABLE.legHeight + 0.012);
const WOOD_TILE = 0.55;

/** 木纹材质：胡桃木贴图 + 清漆 */
function woodMaterial(maps: WoodMaps): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: "#a2703f",
    map: maps.map,
    roughnessMap: maps.rough,
    normalMap: maps.normal,
    roughness: 1,
    metalness: 0.05,
    clearcoat: 0.18,
    clearcoatRoughness: 0.4,
    envMapIntensity: 0.5,
    side: THREE.DoubleSide,
  });
  m.normalScale.set(0.6, 0.6);
  return m;
}

/** 台呢/库边：哑光，不吃环境反射；靠方向光提供极轻的绒面明暗 */
function clothMaterial(maps: TableMaps, tint: string): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: tint,
    map: maps.cloth,
    normalMap: maps.clothNormal,
    roughness: 1,
    metalness: 0,
    sheen: 0,
    envMapIntensity: 0,
    side: THREE.DoubleSide,
  });
  m.normalScale.set(0.6, 0.6);
  return m;
}

let netMat: THREE.MeshStandardMaterial | null = null;

/** 球网材质：绿色网线 + alphaTest 镂空，六个袋共用一份 */
function netMaterial(): THREE.MeshStandardMaterial {
  if (netMat) return netMat;
  netMat = new THREE.MeshStandardMaterial({
    color: "#3f9b63",
    map: pocketNetTexture(),
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 0,
  });
  return netMat;
}

/** 圆角矩形轮廓（世界 x,z），按逆时针返回 */
function roundedRect(hx: number, hz: number, r: number, seg = 7): P2[] {
  const pts: P2[] = [];
  const corners: { cx: number; cz: number; a0: number }[] = [
    { cx: hx - r, cz: hz - r, a0: 0 },
    { cx: -hx + r, cz: hz - r, a0: Math.PI / 2 },
    { cx: -hx + r, cz: -hz + r, a0: Math.PI },
    { cx: hx - r, cz: -hz + r, a0: Math.PI * 1.5 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= seg; i++) {
      const a = c.a0 + (i / seg) * (Math.PI / 2);
      pts.push([c.cx + Math.cos(a) * r, c.cz + Math.sin(a) * r]);
    }
  }
  return pts;
}

/** 世界 (x,z) -> 形状平面 (x,-z)：ExtrudeGeometry 绕 X 轴 -90° 后正好回到 (x,z) */
const toShapePoint = ([x, z]: P2): P2 => [x, -z];

function signedArea(pts: P2[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}

/** 去掉相邻重复点（圆弧采样与直线端点会重叠） */
function dedupe(points: P2[]): P2[] {
  const out: P2[] = [];
  const near = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-7;
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && near(p, last)) continue;
    out.push(p);
  }
  if (out.length > 1 && near(out[0], out[out.length - 1])) out.pop();
  return out;
}

/** 世界坐标轮廓 -> THREE.Shape，保证逆时针（挤出的侧面朝外） */
function shapeFromWorld(points: P2[]): THREE.Shape {
  const pts = dedupe(points).map(toShapePoint);
  if (signedArea(pts) < 0) pts.reverse();
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i === 0 ? s.moveTo(x, y) : s.lineTo(x, y)));
  s.closePath();
  return s;
}

/** 世界坐标轮廓 -> THREE.Path（用作 holes） */
function pathFromWorld(points: P2[]): THREE.Path {
  const pts = dedupe(points).map(toShapePoint);
  const p = new THREE.Path();
  pts.forEach(([x, y], i) => (i === 0 ? p.moveTo(x, y) : p.lineTo(x, y)));
  p.closePath();
  return p;
}

/** 圆弧上从 from 到 to、并经过 through 一侧的采样点 */
function arcThrough(
  cx: number,
  cz: number,
  r: number,
  from: P2,
  to: P2,
  through: P2,
  seg = 12,
): P2[] {
  const TAU = Math.PI * 2;
  const a0 = Math.atan2(from[1] - cz, from[0] - cx);
  const a1 = Math.atan2(to[1] - cz, to[0] - cx);
  const at = Math.atan2(through[1] - cz, through[0] - cx);
  const mod = (a: number) => ((a % TAU) + TAU) % TAU;
  const ccw = mod(a1 - a0);
  const toThrough = mod(at - a0);
  const sweep = toThrough <= ccw ? ccw : ccw - TAU;
  const out: P2[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + (sweep * i) / seg;
    out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
  }
  return out;
}

/** 木框内沿：沿库边外沿走一圈，在每个袋口向外绕袋口圆收口 */
function railInnerPath(): P2[] {
  const pts: P2[] = [];
  const push = (...ps: P2[]) => {
    for (const p of ps) pts.push(p);
  };
  const sideThrough: P2 = [0, CZ + R_RAIL];
  const cornerThrough = (sx: number, sz: number): P2 => {
    const l = Math.hypot(CX, CZ);
    return [sx * (CX + (R_RAIL * CX) / l), sz * (CZ + (R_RAIL * CZ) / l)];
  };

  // 底边：从左侧角袋切口之后开始
  push([-CX + RAIL_CHORD, IZ]);
  push(...arcThrough(0, CZ, R_RAIL, [-RAIL_CHORD, IZ], [RAIL_CHORD, IZ], sideThrough));
  push([CX - RAIL_CHORD, IZ]);
  // 右下角袋：从底边绕到右边
  push(
    ...arcThrough(
      CX,
      CZ,
      R_RAIL,
      [CX - RAIL_CHORD, IZ],
      [IX, CZ - RAIL_CHORD],
      cornerThrough(1, 1),
    ),
  );
  // 右边向下
  push([IX, -CZ + RAIL_CHORD]);
  // 右下角袋（z 负侧）
  push(
    ...arcThrough(
      CX,
      -CZ,
      R_RAIL,
      [IX, -CZ + RAIL_CHORD],
      [CX - RAIL_CHORD, -IZ],
      cornerThrough(1, -1),
    ),
  );
  // 顶边向左，先绕中袋（z 负侧）
  push(
    ...arcThrough(
      0,
      -CZ,
      R_RAIL,
      [RAIL_CHORD, -IZ],
      [-RAIL_CHORD, -IZ],
      [0, -CZ - R_RAIL],
    ),
  );
  push([-CX + RAIL_CHORD, -IZ]);
  // 左上角袋
  push(
    ...arcThrough(
      -CX,
      -CZ,
      R_RAIL,
      [-CX + RAIL_CHORD, -IZ],
      [-IX, -CZ + RAIL_CHORD],
      cornerThrough(-1, -1),
    ),
  );
  // 左边向上
  push([-IX, CZ - RAIL_CHORD]);
  // 左下角袋
  push(
    ...arcThrough(
      -CX,
      CZ,
      R_RAIL,
      [-IX, CZ - RAIL_CHORD],
      [-CX + RAIL_CHORD, IZ],
      cornerThrough(-1, 1),
    ),
  );
  return pts;
}

/** 绿色球网：洞口一圈短布套 + 垂到井底的网袋，alphaTest 抠出菱形网眼 */
function PocketNet() {
  const geo = useMemo(() => {
    const profile = [
      new THREE.Vector2(0.07, -0.024),
      new THREE.Vector2(0.072, -0.04),
      new THREE.Vector2(0.07, -0.055),
      new THREE.Vector2(0.062, -0.07),
      new THREE.Vector2(0.05, -0.08),
      new THREE.Vector2(0.03, -0.09),
      new THREE.Vector2(0.0, -0.094),
    ];
    return new THREE.LatheGeometry(profile, 32);
  }, []);
  const mat = useMemo(() => netMaterial(), []);
  const collarMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1f6b46",
        roughness: 1,
        metalness: 0,
        envMapIntensity: 0,
        side: THREE.DoubleSide,
      }),
    [],
  );
  return (
    <group>
      {/* 洞口绿色布套：盖住木框切口（避免木纹清漆反光像金属），下沿接网口 */}
      <mesh position={[0, 0.007, 0]} material={collarMat}>
        <cylinderGeometry args={[R + 0.0065, 0.07, 0.062, 28, 1, true]} />
      </mesh>
      <mesh geometry={geo} material={mat} />
      {/* 网内补光：只提亮落袋球，灯放低减少网线高光 */}
      <pointLight
        position={[0, -0.055, 0]}
        intensity={0.06}
        distance={0.22}
        decay={2}
        color="#d8efe0"
      />
    </group>
  );
}

export default function TableVisual() {
  const geo = useMemo(() => {
    const clothShape = shapeFromWorld(roundedRect(OX, OZ, CORNER_R));
    clothShape.holes = POCKETS.map((p) => {
      const hole = new THREE.Path();
      hole.arc(p.x, -p.z, R, 0, Math.PI * 2, true);
      return hole;
    });
    const cloth = new THREE.ShapeGeometry(clothShape, 24);
    cloth.rotateX(-Math.PI / 2);
    applyWorldUV(cloth);

    const railShape = shapeFromWorld(roundedRect(OX, OZ, CORNER_R));
    railShape.holes = [pathFromWorld(railInnerPath())];
    const rail = new THREE.ExtrudeGeometry(railShape, {
      depth: RAIL_H - 0.008,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 24,
    });
    rail.rotateX(-Math.PI / 2);
    rail.translate(0, RAIL_Y + 0.004, 0);
    applyWorldUV(rail, WOOD_TILE);

    return {
      cloth,
      rail,
      leg: applyWorldUV(new THREE.BoxGeometry(0.09, TABLE.legHeight, 0.09), WOOD_TILE),
      floor: new THREE.PlaneGeometry(10, 7),
    };
  }, []);

  const mat = useMemo(() => {
    const maps = tableMaps();
    return {
      wood: woodMaterial(woodMaps()),
      cloth: clothMaterial(maps, "#ffffff"),
      netRim: new THREE.MeshStandardMaterial({
        color: "#1f6b46",
        roughness: 1,
        metalness: 0,
        envMapIntensity: 0,
      }),
      floor: new THREE.MeshStandardMaterial({ color: "#1b1d22", roughness: 0.85 }),
    };
  }, []);

  return (
    <group>
      {/* 台呢（整块圆角面，6 个真实开孔） */}
      <mesh geometry={geo.cloth} material={mat.cloth} receiveShadow />

      {/* 木框：外轮廓圆角 + 内缘沿袋口绕开的环形板 */}
      <mesh geometry={geo.rail} material={mat.wood} castShadow receiveShadow />

      {/* 袋口：绿色布圈收口 + 垂到井底的绿色球网 */}
      {POCKETS.map((p, i) => (
        <group key={`pocket-${i}`} position={[p.x, 0, p.z]}>
          <mesh
            rotation-x={-Math.PI / 2}
            position-y={0.0025}
            material={mat.netRim}
            renderOrder={2}
          >
            <ringGeometry args={[R - 0.0015, R + 0.0095, 40]} />
          </mesh>
          <PocketNet />
        </group>
      ))}

      {/* 围板与桌腿：围板不做整块底板，否则会从袋口下面挡住袋井 */}
      {[1, -1].flatMap((sx) =>
        [1, -1].map((sz) => (
          <mesh
            key={`leg-${sx}-${sz}`}
            geometry={geo.leg}
            material={mat.wood}
            position={[
              sx * HX * 0.72,
              TABLE.railBottom - TABLE.skirtDepth - TABLE.legHeight / 2,
              sz * HZ * 0.62,
            ]}
            castShadow
          />
        )),
      )}
      <mesh
        geometry={geo.floor}
        material={mat.floor}
        position={[0, FLOOR_Y, 0]}
        rotation-x={-Math.PI / 2}
        receiveShadow
      />
    </group>
  );
}
