import { TRAY_CAPACITY } from "../game/engine";
import { TRAY_DEPTH, TRAY_SLOT_SPACING, TRAY_TOP_Y, TRAY_WIDTH, TRAY_Z, traySlotPosition } from "../game/layout";
import { CY, RB, TO } from "./primitives";

/** 房间前方的木质收纳盒：7 个圆形槽位 */
export function Tray() {
  const wood = "#c98d5e";
  const woodDark = "#b0774a";
  const rimY = TRAY_TOP_Y + 0.08;
  const slots = Array.from({ length: TRAY_CAPACITY }, (_, i) => i);
  return (
    <group>
      {/* 盒底 */}
      <RB p={[0, 0.08, TRAY_Z]} s={[TRAY_WIDTH, 0.16, TRAY_DEPTH]} r={0.06} color={wood} roughness={0.78} />
      {/* 后沿 / 两侧 / 前唇 */}
      <RB p={[0, rimY, TRAY_Z - TRAY_DEPTH / 2 + 0.05]} s={[TRAY_WIDTH, 0.2, 0.1]} r={0.04} color={woodDark} roughness={0.78} />
      <RB p={[-(TRAY_WIDTH / 2 - 0.05), rimY - 0.02, TRAY_Z]} s={[0.1, 0.16, TRAY_DEPTH]} r={0.04} color={woodDark} roughness={0.78} />
      <RB p={[TRAY_WIDTH / 2 - 0.05, rimY - 0.02, TRAY_Z]} s={[0.1, 0.16, TRAY_DEPTH]} r={0.04} color={woodDark} roughness={0.78} />
      <RB p={[0, TRAY_TOP_Y + 0.035, TRAY_Z + TRAY_DEPTH / 2 - 0.04]} s={[TRAY_WIDTH, 0.07, 0.08]} r={0.03} color={woodDark} roughness={0.78} />
      {/* 槽位软垫 */}
      {slots.map((index) => {
        const [x, , z] = traySlotPosition(index);
        return (
          <group key={index}>
            <CY p={[x, 0.17, z]} rt={0.29} h={0.02} seg={30} color="#f6e7cf" roughness={0.95} />
            <TO p={[x, 0.183, z]} r={0.285} t={0.011} rot={[Math.PI / 2, 0, 0]} color="#e0c8a4" roughness={0.9} noShadow />
          </group>
        );
      })}
      {/* 前沿居中木牌装饰 */}
      <RB p={[0, 0.085, TRAY_Z + TRAY_DEPTH / 2]} s={[TRAY_SLOT_SPACING * 2.2, 0.07, 0.04]} r={0.02} color="#a76d43" roughness={0.8} noShadow />
    </group>
  );
}
