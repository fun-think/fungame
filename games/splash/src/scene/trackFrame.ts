/** 弯道滑道的世界坐标映射：把「沿滑道里程 s」换算成连续世界坐标、朝向与基向量。 */
import * as THREE from "three";
import { TRACK_DROP, TRACK_PERIOD, bankAt, curveXAt, headingAt, heightAt, slopeAt } from "../game/track";

export interface TrackFrame {
  /** 当前所在模块副本与圈内里程 */
  k: number;
  r: number;
  /** 中心线（滑道底面中心）世界坐标 */
  x: number;
  y: number;
  z: number;
  /** 单位切向（前进方向，约 −Z） */
  fx: number;
  fy: number;
  fz: number;
  /** 水平右向量（不随弯道倾斜，用于竖直物体 / 岛屿 / 支柱） */
  hx: number;
  hz: number;
  /** 弯道倾斜后的右 / 上向量 */
  rx: number;
  ry: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  /** 水平航向角：物体 rotation.y = yaw 时其 −Z 指向滑道前方 */
  yaw: number;
  /** 下坡倾角（弧度）与弯道倾斜角（弧度） */
  pitch: number;
  bank: number;
}

export function createFrame(): TrackFrame {
  return {
    k: 0,
    r: 0,
    x: 0,
    y: 0,
    z: 0,
    fx: 0,
    fy: 0,
    fz: -1,
    hx: 1,
    hz: 0,
    rx: 1,
    ry: 0,
    rz: 0,
    ux: 0,
    uy: 1,
    uz: 0,
    yaw: 0,
    pitch: 0,
    bank: 0,
  };
}

/** 写入（或返回新的）TrackFrame。默认写入内部复用对象，连续调用会互相覆盖 */
const SCRATCH: TrackFrame = createFrame();
export function frameAt(s: number, out: TrackFrame = SCRATCH): TrackFrame {
  const k = Math.floor(s / TRACK_PERIOD);
  const r = s - k * TRACK_PERIOD;
  const hx = headingAt(r);
  const slope = slopeAt(r);
  const bank = bankAt(r);

  // 切向 F = normalize(hx, −slope, −1)
  const fn = Math.hypot(hx, slope, 1);
  const fx = hx / fn;
  const fy = -slope / fn;
  const fz = -1 / fn;

  // 水平右向量 R0 = normalize(1, 0, hx)
  const hn = Math.hypot(1, hx);
  const r0x = 1 / hn;
  const r0z = hx / hn;

  // 未倾斜的上向量 U0 = R0 × F
  const u0x = -r0z * fy;
  const u0y = r0z * fx - r0x * fz;
  const u0z = r0x * fy;

  // 绕 F 倾斜 bank：R = R0·cos + U0·sin，U = U0·cos − R0·sin
  const cb = Math.cos(bank);
  const sb = Math.sin(bank);

  out.k = k;
  out.r = r;
  out.x = curveXAt(r);
  out.y = heightAt(r) - k * TRACK_DROP;
  out.z = -s;
  out.fx = fx;
  out.fy = fy;
  out.fz = fz;
  out.hx = r0x;
  out.hz = r0z;
  out.rx = r0x * cb + u0x * sb;
  out.ry = u0y * sb;
  out.rz = r0z * cb + u0z * sb;
  out.ux = u0x * cb - r0x * sb;
  out.uy = u0y * cb;
  out.uz = u0z * cb - r0z * sb;
  out.yaw = -Math.atan(hx);
  out.pitch = Math.atan(slope);
  out.bank = bank;
  return out;
}

const _f = createFrame();
const _m = new THREE.Matrix4();

/** (frame-local 坐标) = lateral·Right + up·Up + 0·Back，叠加到 frame 世界坐标 */
export function framePoint(f: TrackFrame, lateral: number, up: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(f.x + f.rx * lateral + f.ux * up, f.y + f.ry * lateral + f.uy * up, f.z + f.rz * lateral + f.uz * up);
}

/** 帧的朝向矩阵（基：Right / Up / Back = −Forward）与平移 */
export function frameMatrix(f: TrackFrame, out: THREE.Matrix4): THREE.Matrix4 {
  return out.set(
    f.rx, f.ux, -f.fx, f.x,
    f.ry, f.uy, -f.fy, f.y,
    f.rz, f.uz, -f.fz, f.z,
    0, 0, 0, 1,
  );
}

/** 帧的旋转四元数（局部 X=右、Y=上、Z=后） */
export function frameQuaternion(f: TrackFrame, out: THREE.Quaternion): THREE.Quaternion {
  frameMatrix(f, _m);
  return out.setFromRotationMatrix(_m);
}

/** 便捷：里程 s 处的世界点 */
export function worldPoint(s: number, lateral: number, up: number, out: THREE.Vector3): THREE.Vector3 {
  frameAt(s, _f);
  return framePoint(_f, lateral, up, out);
}

/** 便捷：里程 s 处的世界朝向四元数 */
export function worldQuaternion(s: number, out: THREE.Quaternion): THREE.Quaternion {
  frameAt(s, _f);
  return frameQuaternion(_f, out);
}
