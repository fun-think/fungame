/** 左右两家的悬浮名称牌：名字、身份（地主 / 农民 / 待定）、剩余张数与当前状态。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { comboName } from "../game/combos.ts";
import { i18n, useT } from "../game/i18n.ts";
import { seatName } from "../game/labels.ts";
import { useGame } from "../game/store.ts";
import { getBubbleTexture, getNameplateTexture, type NameplateInfo } from "./labelTextures.ts";
import { NAMEPLATE_POS, NAMEPLATE_SIZE } from "./layout.ts";

function computeStatus(round: ReturnType<typeof useGame.getState>["round"], seat: 1 | 2, thinking: boolean, revealing: boolean) {
  const isLandlord = round.landlord === seat;
  if (round.stage === "bidding") {
    const active = round.bidTurn === seat;
    const myBid = round.bids[seat];
    let status: string;
    if (active) status = thinking ? i18n.t("nameplate.thinkingBid") : i18n.t("nameplate.waitingBid");
    else if (myBid !== null && myBid !== undefined) status = myBid === 0 ? i18n.t("nameplate.noBid") : i18n.t("nameplate.bid", { value: myBid });
    else status = i18n.t("nameplate.waitingBid");
    return { status, active };
  }
  if (round.stage === "playing") {
    if (revealing) {
      return {
        status: isLandlord ? i18n.t("nameplate.takingBottom") : i18n.t("nameplate.waitingPlay"),
        active: false,
      };
    }
    const active = round.turn === seat;
    if (thinking) return { status: i18n.t("nameplate.thinking"), active: true };
    if (active) return { status: i18n.t("nameplate.playing"), active: true };
    const slot = round.trick[seat];
    if (slot?.kind === "pass") return { status: i18n.t("table.pass"), active: false };
    if (slot?.kind === "play") return { status: comboName(slot.combo), active: false };
    return { status: i18n.t("nameplate.waiting"), active: false };
  }
  // finished
  const winner = round.winner;
  const won = winner !== null && round.landlord !== null && (isLandlord === (winner === round.landlord));
  return { status: won ? i18n.t("nameplate.won") : i18n.t("nameplate.lost"), active: won };
}

export default function Nameplates() {
  return (
    <>
      <Nameplate seat={1} />
      <Nameplate seat={2} />
    </>
  );
}

function Nameplate({ seat }: { seat: 1 | 2 }) {
  const { locale } = useT();
  const round = useGame((s) => s.round);
  const thinkingSeat = useGame((s) => s.thinkingSeat);
  const revealing = useGame((s) => s.revealing);
  const ref = useRef<THREE.Group>(null);
  const texRef = useRef<THREE.Texture | null>(null);

  const isLandlord = round.landlord === seat;
  const role: NameplateInfo["role"] =
    round.landlord === null ? "pending" : isLandlord ? "landlord" : "farmer";
  const count = round.hands[seat].length;
  const { status, active } = computeStatus(round, seat, thinkingSeat === seat, revealing);
  const name = seatName(seat);

  const tex = useMemo(
    () => getNameplateTexture({ name, role, count, status, active }),
    [name, role, count, status, active, locale],
  );
  texRef.current = tex;

  const bidBubble = useMemo(() => {
    if (round.stage !== "bidding") return null;
    const myBid = round.bids[seat];
    if (myBid === null || myBid === undefined) return null;
    const text = myBid === 0 ? i18n.t("nameplate.noBid") : i18n.t("nameplate.bid", { value: myBid });
    return getBubbleTexture(text, myBid === 0 ? "dark" : "gold");
  }, [round.stage, round.bids, seat, locale]);

  useFrame(({ camera }, rawDt) => {
    const g = ref.current;
    if (!g) return;
    g.quaternion.copy(camera.quaternion);
    const t = (g.userData.t = (g.userData.t ?? 0) + Math.min(rawDt, 0.05));
    g.position.y = NAMEPLATE_POS[seat][1] + Math.sin(t * 1.4 + seat) * 0.03;
  });

  const [px, py, pz] = NAMEPLATE_POS[seat];
  return (
    <group ref={ref} position={[px, py, pz]} renderOrder={4}>
      <mesh renderOrder={4}>
        <planeGeometry args={[NAMEPLATE_SIZE.w, NAMEPLATE_SIZE.h]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      {bidBubble ? (
        <mesh position={[0, NAMEPLATE_SIZE.h / 2 + 0.36, 0.01]} renderOrder={5}>
          <planeGeometry args={[1.25, 0.52]} />
          <meshBasicMaterial map={bidBubble} transparent depthWrite={false} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}
