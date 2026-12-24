import {
  BufferGeometry,
  CatmullRomCurve3,
  Float32BufferAttribute,
  TubeGeometry,
  Vector3,
} from "three";
import { PHYSICS } from "../game/constants";
import { profileHeight, type Rack } from "../game/track";

export interface TubeSpec {
  a: Vector3;
  b: Vector3;
  r: number;
}

const COLS = 13;

/** U-shaped flume shell: candy-striped top surface, darker underside and closed rims. */
export function buildTroughGeometry(rack: Rack): BufferGeometry {
  const rows = rack.frames.length;
  const hw = rack.halfWidth;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const verticesPerLayer = rows * COLS;

  for (let layer = 0; layer < 2; layer += 1) {
    for (let i = 0; i < rows; i += 1) {
      const f = rack.frames[i];
      for (let j = 0; j < COLS; j += 1) {
        const un = -1 + (2 * j) / (COLS - 1);
        const x = un * hw * (layer === 0 ? 1 : 0.98);
        const y = layer === 0 ? profileHeight(un) : -0.62;
        positions.push(
          f.p.x + f.r.x * x + f.u.x * y,
          f.p.y + f.r.y * x + f.u.y * y,
          f.p.z + f.r.z * x + f.u.z * y,
        );
        uvs.push((un + 1) / 2, f.s / 26);
        if (layer === 0) {
          colors.push(1, 1, 1);
        } else {
          colors.push(0.26, 0.3, 0.42);
        }
      }
    }
  }

  const top = (i: number, j: number) => i * COLS + j;
  const bottom = (i: number, j: number) => verticesPerLayer + i * COLS + j;

  for (let i = 0; i < rows - 1; i += 1) {
    for (let j = 0; j < COLS - 1; j += 1) {
      const a = top(i, j);
      const b = top(i, j + 1);
      const c = top(i + 1, j);
      const d = top(i + 1, j + 1);
      indices.push(a, c, b, b, c, d);

      const ba = bottom(i, j);
      const bb = bottom(i, j + 1);
      const bc = bottom(i + 1, j);
      const bd = bottom(i + 1, j + 1);
      indices.push(ba, bb, bc, bb, bd, bc);
    }

    // rim walls
    const lt = top(i, 0);
    const lt1 = top(i + 1, 0);
    const lb = bottom(i, 0);
    const lb1 = bottom(i + 1, 0);
    indices.push(lt, lb, lt1, lt1, lb, lb1);

    const rt = top(i, COLS - 1);
    const rt1 = top(i + 1, COLS - 1);
    const rb = bottom(i, COLS - 1);
    const rb1 = bottom(i + 1, COLS - 1);
    indices.push(rt, rt1, rb, rt1, rb1, rb);
  }

  // cap the two ends
  for (let j = 0; j < COLS - 1; j += 1) {
    indices.push(top(0, j), bottom(0, j), top(0, j + 1), top(0, j + 1), bottom(0, j), bottom(0, j + 1));
    const i = rows - 1;
    indices.push(top(i, j), top(i, j + 1), bottom(i, j), top(i, j + 1), bottom(i, j + 1), bottom(i, j));
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

const RAIL_RADIUS = 0.3;

export function buildRailGeometries(rack: Rack): TubeGeometry[] {
  const out: TubeGeometry[] = [];
  for (const side of [-1, 1]) {
    const points: Vector3[] = [];
    for (let i = 0; i < rack.frames.length; i += 2) {
      const f = rack.frames[i];
      const x = side * (rack.halfWidth + 0.06);
      points.push(
        new Vector3(
          f.p.x + f.r.x * x,
          f.p.y + f.r.y * x + f.u.y * PHYSICS.rimHeight,
          f.p.z + f.r.z * x,
        ),
      );
    }
    const curve = new CatmullRomCurve3(points, false, "centripetal", 0.5);
    out.push(new TubeGeometry(curve, points.length * 2, RAIL_RADIUS, 9, false));
  }
  return out;
}

/** Rack frame under the flume: two stringers, cross beams and zig-zag bracing. */
export function buildTrussTubes(rack: Rack): TubeSpec[] {
  const tubes: TubeSpec[] = [];
  const hw = rack.halfWidth;
  const frames = rack.frames;
  const sidePoints: Vector3[][] = [[], []];

  for (let i = 0; i < frames.length; i += 3) {
    const f = frames[i];
    for (let s = 0; s < 2; s += 1) {
      const x = (s === 0 ? -1 : 1) * hw * 0.72;
      sidePoints[s].push(
        new Vector3(
          f.p.x + f.r.x * x - f.u.x * 0.72,
          f.p.y + f.r.y * x - f.u.y * 0.72,
          f.p.z + f.r.z * x - f.u.z * 0.72,
        ),
      );
    }
  }

  for (let s = 0; s < 2; s += 1) {
    const pts = sidePoints[s];
    for (let i = 0; i < pts.length - 1; i += 1) {
      tubes.push({ a: pts[i], b: pts[i + 1], r: 0.13 });
    }
  }

  for (let i = 0; i < sidePoints[0].length; i += 3) {
    tubes.push({ a: sidePoints[0][i], b: sidePoints[1][i], r: 0.09 });
  }
  for (let i = 0; i < sidePoints[0].length - 1; i += 3) {
    tubes.push({ a: sidePoints[0][i], b: sidePoints[1][i + 1], r: 0.06 });
    tubes.push({ a: sidePoints[1][i], b: sidePoints[0][i + 1], r: 0.06 });
  }

  // hangers tying the flume rim to the frame
  for (let i = 0; i < frames.length; i += 12) {
    const f = frames[i];
    for (const s of [-1, 1]) {
      const x = s * hw * 0.9;
      tubes.push({
        a: new Vector3(f.p.x + f.r.x * x, f.p.y + f.r.y * x + f.u.y * PHYSICS.rimHeight, f.p.z + f.r.z * x),
        b: new Vector3(
          f.p.x + f.r.x * x - f.u.x * 0.72,
          f.p.y + f.r.y * x - f.u.y * 0.72,
          f.p.z + f.r.z * x - f.u.z * 0.72,
        ),
        r: 0.06,
      });
    }
  }

  return tubes;
}
