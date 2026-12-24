import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import {
  applyMove,
  createCubies,
  isSolved,
  moveGeometry,
  type Cubie,
  type Move,
} from "./model";

export type CubeHandle = {
  play: (move: Move, duration?: number) => Promise<void>;
  playMany: (moves: Move[], duration?: number) => Promise<void>;
  reset: () => Promise<void>;
  isSolved: () => boolean;
};

const SPACING = 1.06;
const BODY_SIZE = 0.97;
const BODY_RADIUS = 0.1;
const STICKER_SIZE = 0.78;
const STICKER_THICKNESS = 0.04;
const STICKER_OFFSET = BODY_SIZE / 2 + STICKER_THICKNESS / 2 - 0.006;
const DEFAULT_DURATION = 0.14;
const FORWARD = new THREE.Vector3(0, 0, 1);

type QueueItem = { move: Move; duration: number; resolve: () => void };

type AnimState = {
  move: Move;
  axisVec: THREE.Vector3;
  angle: number;
  duration: number;
  elapsed: number;
  affected: number[];
  startPos: THREE.Vector3[];
  startQuat: THREE.Quaternion[];
  spin: THREE.Quaternion;
  resolve: () => void;
};

const CubeView = forwardRef<CubeHandle>(function CubeView(_props, ref) {
  const cubies = useMemo<Cubie[]>(() => createCubies(), []);
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const queueRef = useRef<QueueItem[]>([]);
  const animRef = useRef<AnimState | null>(null);

  const stickers = useMemo(
    () =>
      cubies.map((cubie) =>
        cubie.stickers.map((sticker) => ({
          color: sticker.color,
          position: [
            sticker.normal.x * STICKER_OFFSET,
            sticker.normal.y * STICKER_OFFSET,
            sticker.normal.z * STICKER_OFFSET,
          ] as [number, number, number],
          quaternion: new THREE.Quaternion().setFromUnitVectors(FORWARD, sticker.normal),
        })),
      ),
    [cubies],
  );

  const syncCubie = (index: number) => {
    const group = groupRefs.current[index];
    if (!group) return;
    const cubie = cubies[index];
    group.position.set(cubie.pos.x * SPACING, cubie.pos.y * SPACING, cubie.pos.z * SPACING);
    group.quaternion.copy(cubie.quat);
  };

  useEffect(() => {
    // 初始同步一次即可，后续位置由动画循环直接写入
    cubies.forEach((_, index) => syncCubie(index));
  }, [cubies]);

  const enqueue = (move: Move, duration: number) =>
    new Promise<void>((resolve) => {
      queueRef.current.push({ move, duration, resolve });
    });

  const begin = (item: QueueItem): AnimState => {
    const geometry = moveGeometry(item.move);
    const affected: number[] = [];
    const startPos: THREE.Vector3[] = [];
    const startQuat: THREE.Quaternion[] = [];
    cubies.forEach((cubie, index) => {
      if (cubie.pos.getComponent(geometry.axis) !== geometry.layer) return;
      affected.push(index);
      startPos.push(cubie.pos.clone().multiplyScalar(SPACING));
      startQuat.push(cubie.quat.clone());
    });
    return {
      move: item.move,
      axisVec: geometry.axisVec,
      angle: geometry.angle,
      duration: item.duration,
      elapsed: 0,
      affected,
      startPos,
      startQuat,
      spin: new THREE.Quaternion(),
      resolve: item.resolve,
    };
  };

  useImperativeHandle(ref, () => ({
    play: (move, duration = DEFAULT_DURATION) => enqueue(move, duration),
    playMany: (moves, duration = DEFAULT_DURATION) =>
      Promise.all(moves.map((move) => enqueue(move, duration))).then(() => undefined),
    reset: async () => {
      queueRef.current.forEach((item) => item.resolve());
      queueRef.current = [];
      animRef.current = null;
      cubies.forEach((cubie) => {
        cubie.pos.copy(cubie.home);
        cubie.quat.identity();
      });
      cubies.forEach((_, index) => syncCubie(index));
    },
    isSolved: () => isSolved(cubies),
  }));

  useFrame((_, delta) => {
    let anim = animRef.current;
    if (!anim) {
      const item = queueRef.current.shift();
      if (!item) return;
      anim = begin(item);
      animRef.current = anim;
    }
    anim.elapsed += delta;
    const raw = Math.min(1, anim.elapsed / anim.duration);
    const eased = raw * raw * (3 - 2 * raw);
    anim.spin.setFromAxisAngle(anim.axisVec, anim.angle * eased);
    for (let i = 0; i < anim.affected.length; i += 1) {
      const group = groupRefs.current[anim.affected[i]];
      if (!group) continue;
      group.position.copy(anim.startPos[i]).applyQuaternion(anim.spin);
      group.quaternion.copy(anim.spin).multiply(anim.startQuat[i]);
    }
    if (raw < 1) return;
    applyMove(cubies, anim.move);
    anim.affected.forEach((index) => syncCubie(index));
    animRef.current = null;
    anim.resolve();
  });

  return (
    <group>
      {cubies.map((cubie, index) => (
        <group
          key={cubie.id}
          ref={(element) => {
            groupRefs.current[index] = element;
          }}
          position={[cubie.home.x * SPACING, cubie.home.y * SPACING, cubie.home.z * SPACING]}
        >
          <RoundedBox args={[BODY_SIZE, BODY_SIZE, BODY_SIZE]} radius={BODY_RADIUS} smoothness={3}>
            <meshStandardMaterial color="#111319" roughness={0.55} metalness={0.2} />
          </RoundedBox>
          {stickers[index].map((sticker, stickerIndex) => (
            <RoundedBox
              key={stickerIndex}
              args={[STICKER_SIZE, STICKER_SIZE, STICKER_THICKNESS]}
              radius={0.015}
              smoothness={2}
              position={sticker.position}
              quaternion={sticker.quaternion}
            >
              <meshStandardMaterial color={sticker.color} roughness={0.32} metalness={0.05} />
            </RoundedBox>
          ))}
        </group>
      ))}
    </group>
  );
});

export default CubeView;
