import { BoxGeometry, PlaneGeometry } from "three";

type Tile = number | [number, number];

function tilePair(tile: Tile): [number, number] {
  return typeof tile === "number" ? [tile, tile] : tile;
}

/**
 * 以真实米为单位重写基础几何体的 UV：贴图在物体表面按固定米制尺寸平铺
 * （U / V 方向各每 tile 米重复一次），方便所有表面共用同一份 PBR 材质。
 */
export function worldBoxGeometry(size: [number, number, number], tile: Tile): BoxGeometry {
  const [tileU, tileV] = tilePair(tile);
  const geometry = new BoxGeometry(size[0], size[1], size[2]);
  const hx = size[0] / 2;
  const hy = size[1] / 2;
  const hz = size[2] / 2;
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    const nx = Math.abs(normal.getX(i));
    const ny = Math.abs(normal.getY(i));
    const x = position.getX(i) + hx;
    const y = position.getY(i) + hy;
    const z = position.getZ(i) + hz;
    let u: number;
    let v: number;
    if (nx > 0.5) {
      u = z;
      v = y;
    } else if (ny > 0.5) {
      u = x;
      v = z;
    } else {
      u = x;
      v = y;
    }
    uv.setXY(i, u / tileU, v / tileV);
  }
  uv.needsUpdate = true;
  return geometry;
}

/** 平面（位于 XY 平面，朝 +Z）按世界尺寸重写 UV，tile 为贴图平铺的米制边长 */
export function worldPlaneGeometry(width: number, height: number, tile: Tile): PlaneGeometry {
  const [tileU, tileV] = tilePair(tile);
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * width) / tileU, (uv.getY(i) * height) / tileV);
  }
  uv.needsUpdate = true;
  return geometry;
}

/** 门扇平面：使用整张双开门贴图的一半（left=true 取左半扇） */
export function doorLeafGeometry(width: number, height: number, left: boolean): PlaneGeometry {
  const geometry = new PlaneGeometry(width, height);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 0.5 + (left ? 0 : 0.5), uv.getY(i));
  }
  uv.needsUpdate = true;
  return geometry;
}
