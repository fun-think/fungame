import { SpriteMaterial, Vector3 } from "three";
import { useMemo } from "react";
import type { Course } from "../game/course";
import { makeCloudTexture } from "../render/textures";
import { Rng } from "../game/util";
import { WORLD } from "../game/constants";

interface Puff {
  x: number;
  y: number;
  z: number;
  size: number;
  bucket: number;
}

/** Brighter tints on top, cooler tints on the shaded undersides. */
const TINTS = ["#ffffff", "#f3f9ff", "#dcebf9", "#c2d8ec"];

export function Clouds({ course }: { course: Course }) {
  const textures = useMemo(
    () => [makeCloudTexture(0), makeCloudTexture(1), makeCloudTexture(2)],
    [],
  );

  const materials = useMemo(() => {
    const list: SpriteMaterial[] = [];
    for (let t = 0; t < textures.length; t += 1) {
      for (let k = 0; k < TINTS.length; k += 1) {
        list.push(
          new SpriteMaterial({
            map: textures[t],
            color: TINTS[k],
            transparent: true,
            depthWrite: false,
            opacity: 0.5 + k * 0.04,
            fog: true,
          }),
        );
      }
    }
    return list;
  }, [textures]);

  const puffs = useMemo<Puff[]>(() => {
    const rng = new Rng(7717);
    const out: Puff[] = [];
    const gate = course.racks[0].entry;
    const centre = new Vector3();
    let count = 0;
    for (const rack of course.racks) {
      for (const frame of rack.frames) {
        centre.add(frame.p);
        count += 1;
      }
    }
    centre.divideScalar(Math.max(1, count));

    // banks drifting alongside the tower
    for (const rack of course.racks) {
      const clusters = 4;
      for (let c = 0; c < clusters; c += 1) {
        const f = rack.frames[rng.int(4, rack.frames.length - 6)];
        const angle = rng.range(0, Math.PI * 2);
        const dist = rng.range(240, 960);
        const cx = f.p.x + Math.cos(angle) * dist;
        const cz = f.p.z + Math.sin(angle) * dist;
        const cy = f.p.y + rng.range(-170, 220);
        if (Math.hypot(cx - gate.x, cz - gate.z) < 260) continue;
        const blobCount = rng.int(4, 7);
        for (let i = 0; i < blobCount; i += 1) {
          const size = rng.range(70, 260);
          const x = cx + rng.range(-90, 90);
          const y = cy + rng.range(-45, 60);
          const z = cz + rng.range(-90, 90);
          const dx = x - f.p.x;
          const dy = y - f.p.y;
          const dz = z - f.p.z;
          if (Math.hypot(dx, dy, dz) < 280 + size * 0.8) continue;
          const shade = y > cy ? rng.int(0, 1) : rng.int(1, 3);
          out.push({ x, y, z, size, bucket: rng.int(0, 2) * 4 + shade });
        }
      }
    }

    // cumulus clustering around the summits, never on the flight line
    const peakY = WORLD.groundLevel + WORLD.relief * 0.86;
    for (let i = 0; i < 46; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const dist = rng.range(1400, 5600);
      const cx = centre.x + Math.cos(angle) * dist;
      const cz = centre.z + Math.sin(angle) * dist;
      const cy = peakY + rng.range(-180, 240);
      const dx = cx - centre.x;
      const dz = cz - centre.z;
      if (Math.hypot(dx, dz) < 700) continue;
      const blobs = rng.int(5, 9);
      for (let b = 0; b < blobs; b += 1) {
        const size = rng.range(180, 520);
        out.push({
          x: cx + rng.range(-260, 260),
          y: cy + rng.range(-70, 110),
          z: cz + rng.range(-260, 260),
          size,
          bucket: rng.int(0, 2) * 4 + rng.int(1, 3),
        });
      }
    }

    // thin valley mist, well below the course
    for (let i = 0; i < 70; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const dist = Math.sqrt(rng.next()) * 5200;
      out.push({
        x: centre.x + Math.cos(angle) * dist,
        y: rng.range(WORLD.groundLevel + 120, WORLD.groundLevel + 340),
        z: centre.z + Math.sin(angle) * dist,
        size: rng.range(260, 620),
        bucket: rng.int(0, 2) * 4 + rng.int(1, 2),
      });
    }

    // thin high wisps above the tower
    const top = Math.max(...course.racks.map((r) => r.entry.y));
    for (let i = 0; i < 30; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const dist = rng.range(500, 3000);
      out.push({
        x: centre.x + Math.cos(angle) * dist,
        y: top + rng.range(90, 520),
        z: centre.z + Math.sin(angle) * dist,
        size: rng.range(260, 700),
        bucket: rng.int(0, 2) * 4 + rng.int(0, 1),
      });
    }

    // never let a puff grow into an opaque wall around the flume
    const trackPoints: { x: number; y: number; z: number }[] = [];
    for (const rack of course.racks) {
      for (let i = 0; i < rack.frames.length; i += 6) trackPoints.push(rack.frames[i].p);
    }
    for (const puff of out) {
      let nearest = Infinity;
      for (const p of trackPoints) {
        const dx = p.x - puff.x;
        const dy = p.y - puff.y;
        const dz = p.z - puff.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < nearest) nearest = d2;
      }
      puff.size = Math.min(puff.size, Math.max(40, Math.sqrt(nearest) * 1.05));
    }

    return out;
  }, [course]);

  const buckets = useMemo(() => {
    const groups: Puff[][] = Array.from({ length: 12 }, () => []);
    for (const puff of puffs) groups[puff.bucket].push(puff);
    return groups;
  }, [puffs]);

  return (
    <group>
      {buckets.map((group, index) =>
        group.map((puff, i) => (
          <sprite
            key={`${index}-${i}`}
            position={[puff.x, puff.y, puff.z]}
            scale={[puff.size, puff.size * 0.72, 1]}
            material={materials[index]}
          />
        )),
      )}
    </group>
  );
}
