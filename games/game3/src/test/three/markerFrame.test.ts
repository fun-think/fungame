import { describe, it, expect } from "vitest";
import { BoxGeometry } from "three";
import { BAR_THICKNESS, buildFrameGeometry } from "../../three/markerFrame";

/** 逐三角形取质心（合并后的几何体是带索引的，只能按索引读）。 */
function centroids(g: BoxGeometry | ReturnType<typeof buildFrameGeometry>): number[][] {
  const pos = g.getAttribute("position");
  const index = g.getIndex();
  const out: number[][] = [];
  if (index === null) return out;
  for (let t = 0; t + 2 < index.count; t += 3) {
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let k = 0; k < 3; k++) {
      const v = index.getX(t + k);
      sx += pos.getX(v);
      sy += pos.getY(v);
      sz += pos.getZ(v);
    }
    out.push([sx / 3, sy / 3, sz / 3]);
  }
  return out;
}

/** 「贴着两条外边界」的三角形占比（0.4 远小于 0.5 - BAR_THICKNESS/2，留出棱边厚度的余量）。 */
const hugging = (c: readonly number[]): boolean => c.filter((v) => Math.abs(v) >= 0.4).length >= 2;

describe("buildFrameGeometry（选中描边的几何体）", () => {
  it("是 12 根棱边拼的一次性几何体：顶点 / 索引数对得上，包围盒正好是单位立方", () => {
    const g = buildFrameGeometry();
    const box = g.boundingBox;
    expect(box).not.toBeNull();
    expect(box!.min.toArray()).toEqual([-0.5, -0.5, -0.5]);
    expect(box!.max.toArray()).toEqual([0.5, 0.5, 0.5]);
    expect(g.getAttribute("position").count).toBe(12 * 24); // 12 个 BoxGeometry 合并，各自的 24 顶点都留着
    expect(g.getIndex()?.count).toBe(12 * 36);
  });

  it("是**框**不是**板**：每个三角形都贴着两条外边界；同样一条判据在实心盒上是假的", () => {
    const frame = centroids(buildFrameGeometry());
    expect(frame.length).toBe(12 * 12); // 每个 BoxGeometry 12 个三角形
    expect(frame.every(hugging)).toBe(true);
    // 反向对照：实心盒 6 个面的面心三角形只贴一条边界 —— 哪天有人把描边换回盒子，这条就会红
    expect(centroids(new BoxGeometry(1, 1, 1)).every(hugging)).toBe(false);
  });

  it("棱边外壁与单位框齐平、内侧正好薄一个 thickness（缩放值 = 框的外边长这条才成立）", () => {
    const pos = buildFrameGeometry().getAttribute("position");
    // 全场 |y| 只有两档：外壁 0.5（沿 Y 那 4 根棱边的两端、其余 8 根的外侧面）与棱边内壁 0.5 - t。
    // 棱边的中心平面（0.5 - t/2）不会出现顶点，因为盒形顶点只落在长轴两端。
    const absYs = new Set<number>();
    for (let i = 0; i < pos.count; i++) absYs.add(Number(Math.abs(pos.getY(i)).toFixed(6)));
    const tiers = [...absYs].sort((a, b) => b - a);
    expect(tiers).toHaveLength(2);
    expect(tiers[0]).toBeCloseTo(0.5, 9);
    expect(tiers[1]).toBeCloseTo(0.5 - BAR_THICKNESS, 9);
  });
});
