/** 牌桌上的手牌与底牌：玩家明牌手牌（可点选）、左右两家暗牌、三张底牌。 */
import { useMemo } from "react";
import { HUMAN, type RoundState } from "../game/engine.ts";
import { useT } from "../game/i18n.ts";
import { useGame } from "../game/store.ts";
import Card3D from "./Card3D.tsx";
import { getCaptionTexture } from "./labelTextures.ts";
import {
  BOTTOM_LABEL_Z,
  BOTTOM_SPACING,
  BOTTOM_Z,
  CARD_W,
  DEAL_FROM,
  HAND_SPACING,
  HUMAN_MAX_W,
  HUMAN_Z,
  OPP_MAX_LEN,
  OPP_X,
  OPP_Z,
  PLAY_SCALE,
  SELECT_LIFT,
} from "./layout.ts";

export function HumanHand() {
  const phase = useGame((s) => s.phase);
  const round = useGame((s) => s.round);
  const selected = useGame((s) => s.selected);
  const dealSeq = useGame((s) => s.dealSeq);
  const dealing = useGame((s) => s.dealing);
  const revealing = useGame((s) => s.revealing);
  const settling = useGame((s) => s.settling);
  const auto = useGame((s) => s.auto);
  const thinkingSeat = useGame((s) => s.thinkingSeat);

  const cards = round.hands[HUMAN];
  const interactive =
    phase === "playing" &&
    !dealing &&
    !revealing &&
    !settling &&
    !auto &&
    round.stage === "playing" &&
    round.turn === HUMAN &&
    thinkingSeat === null;

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const bottomIds = useMemo(() => new Set(round.bottom.map((c) => c.id)), [round.bottom]);

  const n = cards.length;
  // 手牌紧密叠放：间距恰好只露出左上角点数与花色（牌多时按最大宽度收窄）；
  // 触屏设备稍微放宽间距，保证每张牌露出的条带足够手指点选。
  const coarse = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);
  const preferred = coarse ? Math.max(HAND_SPACING, 0.4) : HAND_SPACING;
  const spacing = n > 1 ? Math.min(preferred, (HUMAN_MAX_W - CARD_W) / (n - 1)) : 0;
  const total = spacing * (n - 1) + CARD_W;
  const humanLandlord = round.landlord === HUMAN;

  return (
    <group>
      {cards.map((card, i) => {
        // 平铺成一条直线，不加弧度与倾角；仅按顺序微微抬高，保证右侧牌压在上层
        const x = -total / 2 + CARD_W / 2 + i * spacing;
        const isBottomCard = humanLandlord && bottomIds.has(card.id);
        const isSelected = selectedSet.has(card.id);
        // 选中牌整张向屏幕上方（-z）平移，高度层级不变，因此仍按原顺序叠放、不遮挡邻牌
        const z = HUMAN_Z - (isSelected ? SELECT_LIFT : 0);
        const y = 0.09 + i * 0.003;
        const spawnFrom: [number, number, number] = isBottomCard
          ? [x * 0.12, 0.3, BOTTOM_Z]
          : DEAL_FROM;
        const delay = isBottomCard ? 0.04 * i : 0.34 + i * 0.022;
        return (
          <group key={`${dealSeq}-${card.id}`}>
            <Card3D
              card={card}
              position={[x, y, z]}
              interactive={interactive}
              onClick={() => useGame.getState().toggleCard(card.id)}
              spawnFrom={spawnFrom}
              spawnDelay={delay}
            />
          </group>
        );
      })}
    </group>
  );
}

interface OpponentHandProps {
  seat: 1 | 2;
  round: RoundState;
  dealSeq: number;
}

export function OpponentHand({ seat, round, dealSeq }: OpponentHandProps) {
  const cards = round.hands[seat];
  const n = cards.length;
  const spacing = n > 1 ? Math.min(0.26, (OPP_MAX_LEN - CARD_W) / (n - 1)) : 0;
  const total = spacing * (n - 1) + CARD_W;
  const sign = seat === 1 ? 1 : -1;
  const yaw = seat === 1 ? Math.PI / 2 : -Math.PI / 2;
  return (
    <group>
      {cards.map((card, i) => {
        const z = OPP_Z - total / 2 + CARD_W / 2 + i * spacing;
        return (
          <Card3D
            key={`${dealSeq}-${card.id}`}
            card={card}
            position={[sign * OPP_X, 0.09 + i * 0.002, z]}
            yaw={yaw}
            faceDown
            spawnFrom={DEAL_FROM}
            spawnDelay={0.32 + i * 0.024}
          />
        );
      })}
    </group>
  );
}

export function BottomCards() {
  const { locale, t } = useT();
  const round = useGame((s) => s.round);
  const dealSeq = useGame((s) => s.dealSeq);
  const revealed = round.landlord !== null;
  const caption = useMemo(
    () => getCaptionTexture(t(revealed ? "table.bottomRevealed" : "table.bottom")),
    [revealed, locale, t],
  );

  return (
    <group>
      {round.bottom.map((card, i) => (
        <Card3D
          key={`${dealSeq}-${card.id}`}
          card={card}
          position={[(i - 1) * BOTTOM_SPACING, 0.095, BOTTOM_Z]}
          yaw={0}
          faceDown={!revealed}
          spawnFrom={DEAL_FROM}
          spawnDelay={0.28 + i * 0.05}
        />
      ))}
      <mesh position={[0, 0.079, BOTTOM_LABEL_Z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.9, 0.59]} />
        <meshBasicMaterial map={caption} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** 逐张出牌的小尺寸牌组（结算展示等复用） */
export function MiniCardRow({
  cards,
  centerX,
  z,
  maxW,
  dealSeq,
  from,
}: {
  cards: RoundState["hands"][number];
  centerX: number;
  z: number;
  maxW: number;
  dealSeq: number;
  from: [number, number, number];
}) {
  const n = cards.length;
  const w = CARD_W * PLAY_SCALE;
  const spacing = n > 1 ? Math.min(0.56, (maxW - w) / (n - 1)) : 0;
  const total = spacing * (n - 1) + w;
  return (
    <group>
      {cards.map((card, i) => (
        <Card3D
          key={`${dealSeq}-${card.id}`}
          card={card}
          position={[centerX - total / 2 + w / 2 + i * spacing, 0.092 + i * 0.0022, z]}
          scale={PLAY_SCALE}
          spawnFrom={from}
          spawnDelay={i * 0.022}
        />
      ))}
    </group>
  );
}
