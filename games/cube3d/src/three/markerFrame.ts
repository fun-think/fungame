/**
 * 选中 / 悬停描边的几何体：**12 根细条拼成一个框**（模块级拼一次，全场共用一份），不是实心盒。
 *
 * 为什么不是盒子（Task 15 评审 I2 的裁定）：spec §8 要的是「描边壳（`BackSide` 放大 1.12×，
 * `depthTest` 关闭以便永远可见）」。这两条放一起其实互相拆台 —— 常见做法里那圈「边框」是靠深度测试
 * 把壳被宝石挡住的部分剔掉、只留露出来的一圈边；而 `depthTest: false` 正是 spec 为了「体积正中央也
 * 看得见」亲手把深度测试关掉的。关掉之后 `BackSide` 只能给出**一整块等透明度实心剪影**，于是被玩家
 * 正在端详的那一格被糊住（还与 Task 13「悬停那格淡出必须为 0」对着干），`spread = 1.00` 时还会啃掉
 * 邻格 12%。裁定保留 `depthTest: false` / `renderOrder` / 一个 mesh / 一个缩放，只把几何体换成框。
 *
 * 拼法：三条轴各 4 条，每条是长度 1、截面 `BAR_THICKNESS` 的 `BoxGeometry`，平移到该轴四条棱的位置后
 * `mergeGeometries` 成一份（`BufferGeometryUtils` 是 `three` 自带的 examples 模块，**不是**新依赖，
 * 也没有任何网络请求）。角上两条轴会重叠一小块体积 —— 材质不透明（`opacity 1`）时重叠不可见，所以
 * 不做斜接（miter），少一层复杂度。
 */
import { BoxGeometry, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** 棱边粗细，单位框（边长 1）的 6%：乘上描边的 1.12 后约为一格宽的 6.7%。 */
export const BAR_THICKNESS = 0.06;

/** 单位框的半边长。棱边是**外壁齐平**地摆到 `±(HALF - thickness/2)` 的，所以缩放值正好等于框的外边长。 */
const HALF = 0.5;

/**
 * 拼一个边长 1 的立方框。`thickness` 参数只为测试能单独验几何形状，线上用默认值。
 *
 * `mergeGeometries` 只在各部的属性布局不一致时返回 null，这里 12 份都是 `BoxGeometry`，不可能发生 ——
 * 真发生了就是拼法写错，宁可在模块加载时炸掉，也不要悄悄退回实心盒（那正是本文件要避免的东西）。
 */
export function buildFrameGeometry(thickness: number = BAR_THICKNESS): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (let axis = 0; axis < 3; axis++) {
    const size: [number, number, number] = [thickness, thickness, thickness];
    size[axis] = 1;
    const o1 = (axis + 1) % 3;
    const o2 = (axis + 2) % 3;
    const inset = HALF - thickness / 2; // 外壁齐平：棱边的外侧面正好落在 ±HALF 上
    for (const s1 of [-inset, inset]) {
      for (const s2 of [-inset, inset]) {
        const bar = new BoxGeometry(size[0], size[1], size[2]);
        const p: [number, number, number] = [0, 0, 0];
        p[o1] = s1;
        p[o2] = s2;
        bar.translate(p[0], p[1], p[2]);
        parts.push(bar);
      }
    }
  }
  const merged = mergeGeometries(parts);
  for (const bar of parts) bar.dispose(); // 拼完就放掉 12 份临时几何体（合并结果是新拷贝）
  if (merged === null) throw new Error("描边框拼合失败：12 根棱边的属性布局必须一致");
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** 全场唯一那份描边框（同 `gems.ts` 的几何体规矩：模块级 new 一次，组件里绝不 new）。 */
export const FRAME_GEOMETRY = buildFrameGeometry();
