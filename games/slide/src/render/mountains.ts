import { BufferAttribute, BufferGeometry, Color, PlaneGeometry } from "three";

/**
 * Procedural alpine terrain: domain-warped ridged multifractal noise with slope and
 * altitude driven colouring (meadow → forest → rock → snow). Everything is baked into
 * vertex colours and smooth normals, so the whole range is a single draw call.
 */

function hash2(x: number, y: number): number {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    value += amp * vnoise(fx, fy);
    fx *= 2.02;
    fy = fy * 2.02 + 13.7;
    amp *= 0.5;
  }
  return value;
}

/** Ridged multifractal: sharp crests where the noise crosses its midpoint. */
function ridged(x: number, y: number, octaves = 5): number {
  let value = 0;
  let amp = 0.55;
  let weight = 1;
  let fx = x;
  let fy = y;
  for (let i = 0; i < octaves; i += 1) {
    let n = vnoise(fx, fy);
    n = 1 - Math.abs(n * 2 - 1);
    n *= n;
    value += n * amp * weight;
    weight = Math.min(1, n * 2.2);
    fx *= 2.07;
    fy = fy * 2.07 - 7.3;
    amp *= 0.48;
  }
  return value;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export interface MountainOptions {
  centerX: number;
  centerZ: number;
  /** Ground plane of the massif (world Y of the lowest valley). */
  baseY: number;
  /** Peak height above the base. */
  relief: number;
  size: number;
  segments: number;
}

/** Height above the massif base, in metres. */
export function mountainHeight(x: number, z: number, relief: number): number {
  // where the range exists at all (broad, ~25 km wavelength)
  const range = smoothstep(0.3, 0.66, fbm(x * 0.000032 + 3.1, z * 0.000032 - 8.4, 3));

  // domain warp gives the crests their eroded, meandering shape
  const wx = (fbm(x * 0.00013 + 11.3, z * 0.00013 - 4.7, 4) - 0.5) * 2600;
  const wz = (fbm(x * 0.00013 - 7.1, z * 0.00013 + 9.2, 4) - 0.5) * 2600;
  const cx = x + wx;
  const cz = z + wz;

  // main crests, ~3 km wavelength, sharpened
  let crest = ridged(cx * 0.00042, cz * 0.00042, 6);
  crest = Math.pow(crest, 1.25);

  // secondary summits and crags
  const crags = ridged(cx * 0.0011 + 41.7, cz * 0.0011 - 22.3, 4) * 0.2;
  const crags2 = ridged(cx * 0.0036 - 18.4, cz * 0.0036 + 6.9, 3) * 0.075;
  const texture = fbm(x * 0.0022, z * 0.0022, 4) * 0.05;

  // broad glacial valleys cutting through the massif
  const valley = smoothstep(0.18, 0.82, fbm(x * 0.0002 - 13.7, z * 0.0002 + 27.1, 3));

  let h = (crest * 0.86 + crags + crags2 + texture) * (0.22 + 0.78 * range);
  h *= 0.38 + 0.62 * valley;
  h = Math.pow(Math.max(0, h), 1.12);

  return Math.max(0, h) * relief;
}

export function buildMountainGeometry(opts: MountainOptions): BufferGeometry {
  const { centerX, centerZ, baseY, relief, size, segments } = opts;
  const geometry = new PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position as BufferAttribute;
  const count = position.count;
  const cols = segments + 1;
  const heights = new Float32Array(count);

  for (let i = 0; i < count; i += 1) {
    const x = centerX + position.getX(i);
    const z = centerZ + position.getZ(i);
    const h = mountainHeight(x, z, relief);
    heights[i] = h;
    position.setY(i, h);
  }

  const colors = new Float32Array(count * 3);
  const haze = new Color("#bacde0");
  const snow = new Color("#f4f8fc");
  const snowShade = new Color("#dbe6f2");
  const rock = new Color("#6d6558");
  const rockDark = new Color("#4b463d");
  const scree = new Color("#8b8271");
  const meadow = new Color("#7d9757");
  const forest = new Color("#38502f");
  const forestDark = new Color("#26381f");
  const tmp = new Color();
  const cell = size / segments;

  for (let i = 0; i < count; i += 1) {
    const h = heights[i];
    const hx = heights[Math.min(count - 1, i + 1)] - heights[Math.max(0, i - 1)];
    const hz = heights[Math.min(count - 1, i + cols)] - heights[Math.max(0, i - cols)];
    const slope = Math.hypot(hx, hz) / (cell * 2);
    const x = centerX + position.getX(i);
    const z = centerZ + position.getZ(i);
    const t = h / relief;

    // cavity darkening: valleys and gullies sit in their own shadow
    const neighbour =
      (heights[Math.min(count - 1, i + 2)] +
        heights[Math.max(0, i - 2)] +
        heights[Math.min(count - 1, i + cols * 2)] +
        heights[Math.max(0, i - cols * 2)]) /
      4;
    const cavity = Math.min(1, Math.max(0, (neighbour - h) / (cell * 2.5)));
    if (t < 0.06) {
      tmp.copy(meadow).lerp(forest, smoothstep(0.01, 0.06, t));
    } else if (t < 0.22) {
      tmp.copy(forest).lerp(forestDark, smoothstep(0.06, 0.22, t));
    } else if (t < 0.46) {
      tmp.copy(forestDark).lerp(rock, smoothstep(0.22, 0.46, t));
    } else {
      tmp.copy(rock).lerp(scree, smoothstep(0.46, 0.7, t));
    }

    // steep faces expose bare rock
    const bare = smoothstep(0.35, 1.0, slope);
    tmp.lerp(rockDark, bare * 0.75);

    // snow above the snow line, thinner on steep faces
    const snowLine = 0.62 + (fbm(x * 0.0008 + 5, z * 0.0008 - 9, 3) - 0.5) * 0.1;
    const snowAmount = smoothstep(snowLine, snowLine + 0.1, t) * (1 - smoothstep(0.7, 1.4, slope) * 0.85);
    tmp.lerp(snow, Math.min(1, snowAmount));
    tmp.lerp(snowShade, Math.min(1, snowAmount * 0.35));

    // subtle per-vertex albedo variation
    const grain = fbm(x * 0.006, z * 0.006, 3) - 0.5;
    tmp.offsetHSL(0, grain * 0.03, grain * 0.06);

    // cavity shading keeps gullies and cirques readable without shadow maps
    tmp.multiplyScalar(1 - cavity * 0.42);

    // baked aerial perspective: distant slopes wash out towards the sky
    const dist = Math.hypot(x - centerX, z - centerZ);
    tmp.lerp(haze, smoothstep(8000, 22000, dist) * 0.8);

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.translate(0, baseY, 0);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}
