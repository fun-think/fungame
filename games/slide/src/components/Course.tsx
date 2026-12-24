import { useMemo } from "react";
import { Color, Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import type { Course as CourseData } from "../game/course";
import { getMetalMaterial, getRailMaterial } from "../render/materials";
import { makeBannerTexture } from "../render/textures";
import type { TubeSpec } from "../render/rackGeometry";
import { InstancedTubes } from "./InstancedTubes";
import { SlideRack } from "./SlideRack";

const WORLD_UP = new Vector3(0, 1, 0);

function StartDeck({ course }: { course: CourseData }) {
  const rack = course.racks[0];
  const frame = rack.frames[0];
  const railMaterial = getRailMaterial();
  const metal = getMetalMaterial();
  const banner = useMemo(() => makeBannerTexture(), []);
  const deckMaterial = useMemo(
    () => new MeshStandardMaterial({ color: "#e6eef7", roughness: 0.62, metalness: 0.08 }),
    [],
  );
  const lightMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#fff6cf",
        emissive: new Color("#ffd21f"),
        emissiveIntensity: 1.6,
        roughness: 0.4,
      }),
    [],
  );

  const deck = useMemo(
    () => ({
      center: rack.entry.clone().addScaledVector(frame.u, -2.4),
      radius: 10,
    }),
    [rack, frame],
  );

  const supports = useMemo<TubeSpec[]>(() => {
    const tubes: TubeSpec[] = [];
    for (let i = 0; i < 4; i += 1) {
      const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const top = new Vector3(
        deck.center.x + Math.cos(angle) * deck.radius * 0.8,
        deck.center.y,
        deck.center.z + Math.sin(angle) * deck.radius * 0.8,
      );
      const bottom = top.clone();
      bottom.y -= 34;
      tubes.push({ a: top, b: bottom, r: 0.55 });
      tubes.push({
        a: top,
        b: new Vector3(
          deck.center.x + Math.cos(angle + 0.7) * deck.radius * 0.45,
          deck.center.y - 13,
          deck.center.z + Math.sin(angle + 0.7) * deck.radius * 0.45,
        ),
        r: 0.2,
      });
    }
    return tubes;
  }, [deck]);

  const bannerQuat = useMemo(() => {
    const normal = rack.entryDir.clone().negate();
    const right = new Vector3().crossVectors(WORLD_UP, normal).normalize();
    const up = new Vector3().crossVectors(normal, right).normalize();
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, up, normal));
  }, [rack]);
  const bannerPos = useMemo(
    () => rack.entry.clone().addScaledVector(frame.u, rack.halfWidth + 8.5).addScaledVector(rack.entryDir, -4.5),
    [rack, frame],
  );

  return (
    <group>
      <mesh position={deck.center} material={deckMaterial}>
        <cylinderGeometry args={[deck.radius, deck.radius * 0.92, 1.6, 40, 1]} />
      </mesh>
      <mesh
        position={[deck.center.x, deck.center.y + 0.7, deck.center.z]}
        rotation-x={Math.PI / 2}
        material={railMaterial}
      >
        <torusGeometry args={[deck.radius - 0.5, 0.4, 8, 48]} />
      </mesh>
      <InstancedTubes tubes={supports} material={metal} radialSegments={6} />
      {Array.from({ length: 12 }, (_, i) => {
        const angle = (i / 12) * Math.PI * 2;
        return (
          <mesh
            key={i}
            position={[
              deck.center.x + Math.cos(angle) * (deck.radius - 0.9),
              deck.center.y + 1.5,
              deck.center.z + Math.sin(angle) * (deck.radius - 0.9),
            ]}
            material={lightMaterial}
          >
            <sphereGeometry args={[0.16, 8, 6]} />
          </mesh>
        );
      })}
      <mesh position={bannerPos} quaternion={bannerQuat}>
        <planeGeometry args={[17, 4.25]} />
        <meshBasicMaterial map={banner} transparent side={2} toneMapped={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function Course({ course }: { course: CourseData }) {
  return (
    <group>
      {course.racks.map((rack) => (
        <SlideRack key={rack.index} rack={rack} />
      ))}
      <StartDeck course={course} />
    </group>
  );
}
