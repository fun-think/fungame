/** 骨骼绑定解析 + 角色空间 FK/IK 求解器（A-pose 静止姿势 -> 任意格斗姿态） */
import * as THREE from "three";

export const BONE_NAMES = [
  "Hips", "Spine", "Chest", "Neck", "Head",
  "Shoulder.L", "UpperArm.L", "LowerArm.L", "Hand.L",
  "Shoulder.R", "UpperArm.R", "LowerArm.R", "Hand.R",
  "UpperLeg.L", "LowerLeg.L", "Foot.L",
  "UpperLeg.R", "LowerLeg.R", "Foot.R",
] as const;

export const TAIL_BONES = ["Tail", "TailTip"] as const;

export type BoneName = (typeof BONE_NAMES)[number] | (typeof TAIL_BONES)[number];
export type Vec3 = [number, number, number];

export interface Pose {
  /** 髋部相对静止位置的偏移（单位：身高 H） */
  hip: Vec3;
  /** 躯干/头部的角色空间欧拉角（度）：[pitch 前倾+, yaw 左转+, roll 右倾+] */
  hips: Vec3;
  spine: Vec3;
  chest: Vec3;
  neck: Vec3;
  head: Vec3;
  shoulderL?: Vec3;
  shoulderR?: Vec3;
  /** 手腕 IK 目标（单位：H，角色根空间） */
  handL: Vec3;
  handR: Vec3;
  handLRot?: Vec3;
  handRRot?: Vec3;
  elbowL?: Vec3;
  elbowR?: Vec3;
  /** 脚踝 IK 目标（单位：H，角色根空间） */
  footL: Vec3;
  footR: Vec3;
  footLRot?: Vec3;
  footRRot?: Vec3;
  kneeL?: Vec3;
  kneeR?: Vec3;
  /** 马尾附加旋转（度） */
  tail?: Vec3;
  tailTip?: Vec3;
}

const PARENT: Record<string, string | null> = {
  Hips: null, Spine: "Hips", Chest: "Spine", Neck: "Chest", Head: "Neck",
  "Shoulder.L": "Chest", "UpperArm.L": "Shoulder.L", "LowerArm.L": "UpperArm.L", "Hand.L": "LowerArm.L",
  "Shoulder.R": "Chest", "UpperArm.R": "Shoulder.R", "LowerArm.R": "UpperArm.R", "Hand.R": "LowerArm.R",
  "UpperLeg.L": "Hips", "LowerLeg.L": "UpperLeg.L", "Foot.L": "LowerLeg.L",
  "UpperLeg.R": "Hips", "LowerLeg.R": "UpperLeg.R", "Foot.R": "LowerLeg.R",
  Tail: "Head", TailTip: "Tail",
};

const ALL_BONES = [...BONE_NAMES, ...TAIL_BONES];
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);

const _qa = new THREE.Quaternion();
const _qc = new THREE.Quaternion();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _v7 = new THREE.Vector3();

/** 角色空间欧拉角（度）：先 roll(Z)，再 pitch(X)，最后 yaw(Y) */
function eulerDeg(out: THREE.Quaternion, e: Vec3 | undefined): THREE.Quaternion {
  if (!e) return out.identity();
  out.setFromAxisAngle(AXIS_Y, THREE.MathUtils.degToRad(e[1]));
  _qa.setFromAxisAngle(AXIS_X, THREE.MathUtils.degToRad(e[0]));
  out.multiply(_qa);
  _qa.setFromAxisAngle(AXIS_Z, THREE.MathUtils.degToRad(e[2]));
  out.multiply(_qa);
  return out;
}

function setV3(out: THREE.Vector3, a: Vec3): THREE.Vector3 {
  return out.set(a[0], a[1], a[2]);
}

/** 两骨 IK：返回肘/膝位置（outMid），end 为夹紧后的末端目标 */
function solveTwoBone(start: THREE.Vector3, target: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, outMid: THREE.Vector3, outEnd: THREE.Vector3): void {
  _v2.subVectors(target, start);
  let d = _v2.length();
  const maxD = l1 + l2 - 0.004;
  const minD = Math.abs(l1 - l2) + 0.004;
  if (d < 1e-5) { _v2.set(0, -1, 0); d = 1e-5; }
  _v2.divideScalar(d);
  const cd = THREE.MathUtils.clamp(d, minD, maxD);
  outEnd.copy(start).addScaledVector(_v2, cd);
  const a = (l1 * l1 - l2 * l2 + cd * cd) / (2 * cd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _v3.copy(pole).addScaledVector(_v2, -pole.dot(_v2));
  if (_v3.lengthSq() < 1e-8) _v3.set(0, -1, 0).addScaledVector(_v2, _v2.y);
  if (_v3.lengthSq() < 1e-8) _v3.set(1, 0, 0);
  _v3.normalize();
  outMid.copy(start).addScaledVector(_v2, a).addScaledVector(_v3, h);
}

export class FighterRig {
  readonly model: THREE.Object3D;
  readonly bones: Partial<Record<BoneName, THREE.Bone>> = {};
  private restLocalQ = new Map<string, THREE.Quaternion>();
  private restGlobalQ = new Map<string, THREE.Quaternion>();
  private restOffset = new Map<string, THREE.Vector3>();
  private restDir = new Map<string, THREE.Vector3>();
  private restLocalP = new Map<string, THREE.Vector3>();
  private length = new Map<string, number>();
  private hasTail = false;
  readonly restHip = new THREE.Vector3();
  readonly height: number;
  private pos = new Map<string, THREE.Vector3>();
  /** 每帧求解后的关节位置（角色空间，米） */
  readonly joints: Record<string, THREE.Vector3> = {};

  constructor(model: THREE.Object3D, height: number) {
    this.model = model;
    this.height = height;
    model.updateMatrixWorld(true);
    for (const name of ALL_BONES) {
      const b = (model.getObjectByName(name) ?? model.getObjectByName(name.replace(/\./g, ""))) as THREE.Bone | undefined;
      if (!b) continue;
      this.bones[name as BoneName] = b;
      this.restLocalQ.set(name, b.quaternion.clone());
      this.restLocalP.set(name, b.position.clone());
      const gq = new THREE.Quaternion();
      const gp = new THREE.Vector3();
      b.getWorldQuaternion(gq);
      b.getWorldPosition(gp);
      this.restGlobalQ.set(name, gq);
      const par = PARENT[name];
      const rp = new THREE.Vector3();
      if (par && this.bones[par as BoneName]) this.bones[par as BoneName]!.getWorldPosition(rp);
      this.restOffset.set(name, gp.clone().sub(rp));
      this.pos.set(name, gp.clone());
      this.joints[name] = gp.clone();
    }
    if (this.bones.Tail) this.hasTail = true;
    if (this.bones.Hips) this.restHip.copy(this.joints.Hips);
    // 肢体段方向与长度（基于子关节位置）
    const pairs: [string, string][] = [
      ["UpperArm.L", "LowerArm.L"], ["LowerArm.L", "Hand.L"],
      ["UpperArm.R", "LowerArm.R"], ["LowerArm.R", "Hand.R"],
      ["UpperLeg.L", "LowerLeg.L"], ["LowerLeg.L", "Foot.L"],
      ["UpperLeg.R", "LowerLeg.R"], ["LowerLeg.R", "Foot.R"],
    ];
    for (const [a, b] of pairs) {
      const pa = this.joints[a], pb = this.joints[b];
      if (!pa || !pb) continue;
      const d = pb.clone().sub(pa);
      this.length.set(a, d.length());
      this.restDir.set(a, d.clone().normalize());
    }
    // 手与脚的末端方向（骨骼局部 Y 轴 = 骨骼延伸方向）
    for (const s of ["L", "R"]) {
      const hb = this.bones[`Hand.${s}` as BoneName];
      if (hb) {
        this.restDir.set(`Hand.${s}`, new THREE.Vector3(0, 1, 0).applyQuaternion(this.restGlobalQ.get(`Hand.${s}`)!).normalize());
        this.length.set(`Hand.${s}`, (this.length.get(`LowerArm.${s}`) ?? 0.24) * 0.38);
      }
      const fb = this.bones[`Foot.${s}` as BoneName];
      if (fb) {
        this.restDir.set(`Foot.${s}`, new THREE.Vector3(0, 1, 0).applyQuaternion(this.restGlobalQ.get(`Foot.${s}`)!).normalize());
        this.length.set(`Foot.${s}`, (this.length.get(`LowerLeg.${s}`) ?? 0.34) * 0.5);
      }
    }
  }

  private p(name: string): THREE.Vector3 {
    let v = this.pos.get(name);
    if (!v) { v = new THREE.Vector3(); this.pos.set(name, v); this.joints[name] = v; }
    return v;
  }

  /** 求解姿态并写回骨骼；hipExtra 为额外的髋部偏移（H 单位，用于程序化起伏） */
  applyPose(pose: Pose, hipExtra?: Vec3): void {
    const H = this.height;
    const names = this.hasTail ? ALL_BONES : BONE_NAMES;
    const D: Record<string, THREE.Quaternion> = {};
    D.Hips = new THREE.Quaternion().copy(eulerDeg(_qc, pose.hips));
    D.Spine = D.Hips.clone().multiply(eulerDeg(_qc, pose.spine));
    D.Chest = D.Spine.clone().multiply(eulerDeg(_qc, pose.chest));
    D.Neck = D.Chest.clone().multiply(eulerDeg(_qc, pose.neck));
    D.Head = D.Neck.clone().multiply(eulerDeg(_qc, pose.head));
    D["Shoulder.L"] = D.Chest.clone().multiply(eulerDeg(_qc, pose.shoulderL));
    D["Shoulder.R"] = D.Chest.clone().multiply(eulerDeg(_qc, pose.shoulderR));

    // 髋部与躯干位置
    const hipPos = this.p("Hips");
    hipPos.copy(this.restHip);
    hipPos.x += (pose.hip[0] + (hipExtra?.[0] ?? 0)) * H;
    hipPos.y += (pose.hip[1] + (hipExtra?.[1] ?? 0)) * H;
    hipPos.z += (pose.hip[2] + (hipExtra?.[2] ?? 0)) * H;
    const chain: [string, string][] = [["Spine", "Hips"], ["Chest", "Spine"], ["Neck", "Chest"], ["Head", "Neck"]];
    for (const [child, parent] of chain) {
      this.p(child).copy(this.p(parent)).add(_v1.copy(this.restOffset.get(child)!).applyQuaternion(D[parent]));
    }
    for (const s of ["L", "R"]) {
      const sname = `Shoulder.${s}`;
      this.p(sname).copy(this.p("Chest")).add(_v1.copy(this.restOffset.get(sname)!).applyQuaternion(D.Chest));
      const uname = `UpperArm.${s}`;
      this.p(uname).copy(this.p(sname)).add(_v1.copy(this.restOffset.get(uname)!).applyQuaternion(D[sname]));
    }

    // 手臂 IK
    for (const s of ["L", "R"]) {
      const up = `UpperArm.${s}`, lo = `LowerArm.${s}`, hand = `Hand.${s}`;
      const S = this.p(up);
      const ha = pose[s === "L" ? "handL" : "handR"];
      const target = _v4.set(ha[0] * H, ha[1] * H, ha[2] * H);
      const poleDef: Vec3 = s === "L" ? [0.9, -0.7, 0.15] : [-0.9, -0.7, 0.15];
      const pa = pose[s === "L" ? "elbowL" : "elbowR"] ?? poleDef;
      const pole = _v5.copy(setV3(_v1, pa)).applyQuaternion(D.Chest);
      const T = this.p(hand);
      solveTwoBone(S, target, this.length.get(up) ?? 0.36, this.length.get(lo) ?? 0.32, pole, _v6, T);
      const dirU = _v2.subVectors(_v6, S).normalize();
      _v7.copy(this.restDir.get(up)!).applyQuaternion(D[`Shoulder.${s}`]).normalize();
      const qSwing = new THREE.Quaternion().setFromUnitVectors(_v7, dirU);
      D[up] = qSwing.clone().multiply(D[`Shoulder.${s}`]);
      const dirL = _v2.subVectors(T, _v6).normalize();
      _v7.copy(this.restDir.get(lo)!).applyQuaternion(D[up]).normalize();
      qSwing.setFromUnitVectors(_v7, dirL);
      D[lo] = qSwing.clone().multiply(D[up]);
      D[hand] = D[lo].clone().multiply(eulerDeg(_qc, pose[s === "L" ? "handLRot" : "handRRot"]));
    }

    // 腿部 IK
    for (const s of ["L", "R"]) {
      const up = `UpperLeg.${s}`, lo = `LowerLeg.${s}`, foot = `Foot.${s}`;
      this.p(up).copy(this.p("Hips")).add(_v1.copy(this.restOffset.get(up)!).applyQuaternion(D.Hips));
      const S = this.p(up);
      const fa = pose[s === "L" ? "footL" : "footR"];
      const target = _v4.set(fa[0] * H, fa[1] * H, fa[2] * H);
      const poleDef: Vec3 = s === "L" ? [0.18, 0, 1] : [-0.18, 0, 1];
      const ka = pose[s === "L" ? "kneeL" : "kneeR"] ?? poleDef;
      const pole = _v5.copy(setV3(_v1, ka)).applyQuaternion(D.Hips);
      const T = this.p(lo);
      solveTwoBone(S, target, this.length.get(up) ?? 0.4, this.length.get(lo) ?? 0.36, pole, _v6, T);
      const dirU = _v2.subVectors(_v6, S).normalize();
      _v7.copy(this.restDir.get(up)!).applyQuaternion(D.Hips).normalize();
      const qSwing = new THREE.Quaternion().setFromUnitVectors(_v7, dirU);
      D[up] = qSwing.clone().multiply(D.Hips);
      const dirL = _v2.subVectors(T, _v6).normalize();
      _v7.copy(this.restDir.get(lo)!).applyQuaternion(D[up]).normalize();
      qSwing.setFromUnitVectors(_v7, dirL);
      D[lo] = qSwing.clone().multiply(D[up]);
      D[foot] = eulerDeg(new THREE.Quaternion(), pose[s === "L" ? "footLRot" : "footRRot"]);
      this.p(foot).copy(T);
    }
    if (this.hasTail) {
      D.Tail = D.Head.clone().multiply(eulerDeg(_qc, pose.tail));
      D.TailTip = D.Tail.clone().multiply(eulerDeg(_qc, pose.tailTip));
    }

    // 写回局部四元数：目标全局旋转 W_b = D_b * G_b；局部 = W_parent^-1 * W_b
    const W: Record<string, THREE.Quaternion> = {};
    for (const name of names) {
      const bone = this.bones[name as BoneName];
      const Db = D[name];
      const Gb = this.restGlobalQ.get(name);
      if (!bone || !Db || !Gb) continue;
      const wb = new THREE.Quaternion().copy(Db).multiply(Gb);
      W[name] = wb;
      const parent = PARENT[name];
      if (!parent || !W[parent]) {
        bone.quaternion.copy(wb);
      } else {
        bone.quaternion.copy(W[parent]).invert().multiply(wb);
      }
    }

    // 拳/脚尖锚点（给特效与镜头用）
    for (const s of ["L", "R"]) {
      const wrist = this.p(`Hand.${s}`);
      const jh = this.joints[`Fist.${s}`] ?? (this.joints[`Fist.${s}`] = new THREE.Vector3());
      jh.copy(wrist).add(_v1.copy(this.restDir.get(`Hand.${s}`)!).applyQuaternion(D[`Hand.${s}`]).multiplyScalar((this.length.get(`Hand.${s}`) ?? 0.08) * 0.85));
      const ankle = this.p(`Foot.${s}`);
      const jf = this.joints[`Toe.${s}`] ?? (this.joints[`Toe.${s}`] = new THREE.Vector3());
      jf.copy(ankle).add(_v1.copy(this.restDir.get(`Foot.${s}`)!).applyQuaternion(D[`Foot.${s}`]).multiplyScalar((this.length.get(`Foot.${s}`) ?? 0.15) * 0.8));
    }
    for (const name of names) {
      const j = this.joints[name] ?? (this.joints[name] = new THREE.Vector3());
      j.copy(this.p(name));
    }
  }

  /** 恢复静止姿态 */
  applyRest(): void {
    for (const name of ALL_BONES) {
      const b = this.bones[name as BoneName];
      const q = this.restLocalQ.get(name);
      const p = this.restLocalP.get(name);
      if (b && q && p) { b.quaternion.copy(q); b.position.copy(p); }
    }
  }

  /** 读取某关节在角色空间的坐标并乘上高度（米） */
  jointMeters(name: string, out: THREE.Vector3): THREE.Vector3 {
    const j = this.joints[name];
    if (!j) return out.set(0, 0, 0);
    return out.copy(j);
  }
}
