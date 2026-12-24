/** 由对局状态推导每一张牌的位置（纯函数，方便单测与 React 渲染）。 */
import type { Card } from "../game/cards";
import type { Combo } from "../game/combos";

/** 座位：0 = 我（6 点钟）、1 = 阿右（3 点钟）、2 = 阿左（9 点钟）。 */
export const SEAT_ANGLES = [Math.PI / 2, 0, Math.PI];
export const CARD_Y = 0.784;
export const TABLE_RADIUS = 1.15;

/** 俯视视角：由「牌桌直径撑满屏幕高度」反算相机距离。 */
export const CAMERA_FOV = 28;
export const CAMERA_DISTANCE = (TABLE_RADIUS * 2 * 0.985) / (2 * Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180));

export const HAND_CENTER_Z = 0.64;
/** 出牌区：我在中心正下方，左右两家在中心两侧偏上（避开桌心花徽和牌堆）。 */
const PLAY_Z = 0.42;
const PLAY_SIDE_X = 0.62;
const PLAY_SIDE_Z = -0.38;
/** 对家牌堆：留在桌面左右两侧 */
const OPPONENT_RADIUS = 0.9;
const BOTTOM_Z = -0.86;
const BOTTOM_Y = 0.808;

/** 手牌 2.8 倍、对家牌背 2.24 倍、桌面出牌 2.0 倍（不遮挡优先，出牌略小于手牌）。 */
const SCALE_HAND = 2.8;
const SCALE_OPPONENT = 2.24;
const SCALE_PLAYED = 2.0;
const SCALE_BOTTOM = 2.48;

/** 手牌水平平铺的最大总宽：再宽四个角就压到桌子边沿上了 */
const HAND_MAX_WIDTH = 1.3;
/** 出牌一排的最大总宽：自己可以铺得宽，左右两家只占中心到桌边这一段 */
const PLAY_MAX_WIDTH_SELF = 1.1;
const PLAY_MAX_WIDTH_SIDE = 0.66;

export interface Placement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  tiltX: number;
  scale: number;
  faceUp: boolean;
  visible: boolean;
  interactive: boolean;
}

export interface LayoutInput {
  hands: Card[][];
  bottom: Card[];
  bottomRevealed: boolean;
  landlord: number | null;
  played: (Combo | null)[];
  selected: Set<string>;
}

function hidden(): Placement {
  return { x: 0, y: CARD_Y - 0.6, z: 1.9, rotY: 0, tiltX: 0, scale: 0.6, faceUp: false, visible: false, interactive: false };
}

/** 手牌：一排水平平铺，居中放在桌子 6 点钟方向。 */
export function handTransform(index: number, count: number): { x: number; y: number; z: number; rotY: number } {
  const cardWidth = 0.063 * SCALE_HAND;
  // 总宽 = (count-1)*spacing + cardWidth，所以算 spacing 时要先把一张牌的宽度扣掉
  const spacing = count <= 1 ? 0 : Math.min(cardWidth * 1.02, (HAND_MAX_WIDTH - cardWidth) / (count - 1));
  const total = spacing * (count - 1);
  return {
    x: -total / 2 + index * spacing,
    y: CARD_Y + index * 0.0008,
    z: HAND_CENTER_Z,
    rotY: 0,
  };
}

export function computeLayout(input: LayoutInput): Map<string, Placement> {
  const layout = new Map<string, Placement>();

  // 1) 自己的手牌：6 点钟方向水平平铺
  const myHand = input.hands[0] ?? [];
  myHand.forEach((card, index) => {
    const t = handTransform(index, myHand.length);
    const selected = input.selected.has(card.id);
    layout.set(card.id, {
      x: t.x,
      y: t.y + (selected ? 0.05 : 0),
      z: t.z + (selected ? 0.04 : 0),
      rotY: t.rotY,
      tiltX: 0,
      scale: SCALE_HAND,
      faceUp: true,
      visible: true,
      interactive: true,
    });
  });

  // 2) 对家的牌：牌堆挪到桌子左右边沿（铜环上），8 张牌背表示数量
  for (const seat of [1, 2]) {
    const hand = input.hands[seat] ?? [];
    const angle = SEAT_ANGLES[seat];
    const baseX = Math.cos(angle) * OPPONENT_RADIUS;
    const baseZ = Math.sin(angle) * OPPONENT_RADIUS;
    const rotY = Math.PI / 2 - angle;
    const shown = Math.min(hand.length, 8);
    for (let i = 0; i < shown; i += 1) {
      const offset = (i - (shown - 1) / 2) * 0.016;
      layout.set(hand[i].id, {
        x: baseX + Math.cos(rotY) * offset,
        y: CARD_Y + i * 0.0018,
        z: baseZ - Math.sin(rotY) * offset,
        rotY,
        tiltX: 0,
        scale: SCALE_OPPONENT,
        faceUp: false,
        visible: true,
        interactive: false,
      });
    }
  }

  // 3) 桌面上打出的牌：正着摆、横向排开、彼此不遮挡；自己往中心上方出，左右两家在两侧
  input.played.forEach((combo, seat) => {
    if (!combo) return;
    const cx = seat === 0 ? 0 : seat === 1 ? PLAY_SIDE_X : -PLAY_SIDE_X;
    const cz = seat === 0 ? PLAY_Z : PLAY_SIDE_Z;
    const count = combo.cards.length;
    const cardWidth = 0.063 * SCALE_PLAYED;
    const gap = 0.012;
    const maxWidth = seat === 0 ? PLAY_MAX_WIDTH_SELF : PLAY_MAX_WIDTH_SIDE;
    const wanted = (count - 1) * (cardWidth + gap) + cardWidth;
    const step =
      count <= 1 ? 0 : wanted <= maxWidth ? cardWidth + gap : (maxWidth - cardWidth) / (count - 1);
    combo.cards.forEach((card, index) => {
      const offset = (index - (count - 1) / 2) * step;
      layout.set(card.id, {
        x: cx + offset,
        y: CARD_Y + index * 0.0012,
        z: cz,
        rotY: 0,
        tiltX: 0,
        scale: SCALE_PLAYED,
        faceUp: true,
        visible: true,
        interactive: false,
      });
    });
  });

  // 4) 底牌：叫分阶段扣在桌子远端；叫完地主后亮出来（地主是自己时已经进手牌，不再重复摆）
  if (input.landlord !== 0) {
    const faceUp = input.landlord !== null && input.bottomRevealed;
    input.bottom.forEach((card, index) => {
      layout.set(card.id, {
        x: (index - 1) * 0.085,
        y: BOTTOM_Y + index * 0.0016,
        z: BOTTOM_Z,
        rotY: 0,
        tiltX: 0,
        scale: SCALE_BOTTOM,
        faceUp,
        visible: true,
        interactive: false,
      });
    });
  }

  return layout;
}

/** 手牌里所有牌的摆放（隐藏的返回 hidden 模板）。 */
export function placementFor(layout: Map<string, Placement>, cardId: string): Placement {
  return layout.get(cardId) ?? hidden();
}



