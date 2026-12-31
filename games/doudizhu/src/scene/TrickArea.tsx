/** 牌桌中央出牌区：每家最近一手牌、牌型标签与「不出」气泡。 */
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { comboName } from "../game/combos.ts";
import { SEATS, type Seat } from "../game/engine.ts";
import { useT } from "../game/i18n.ts";
import { useGame } from "../game/store.ts";
import { MiniCardRow } from "./Hands.tsx";
import { getBubbleTexture, getComboTagTexture } from "./labelTextures.ts";
import { COMBO_TAG_POS, PLAY_ANCHOR, PLAY_FROM, PLAY_MAX_W } from "./layout.ts";

function PassBubble({ seat, dealSeq }: { seat: Seat; dealSeq: number }) {
  const { locale, t } = useT();
  const ref = useRef<THREE.Group>(null);
  const age = useRef(0);
  const tex = useMemo(() => getBubbleTexture(t("table.pass"), "dark"), [locale, t]);
  const [x, z] = PLAY_ANCHOR[seat];
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    age.current += dt;
    const g = ref.current;
    if (!g) return;
    const t = Math.min(1, age.current / 0.22);
    const eased = 1 - Math.pow(1 - t, 3);
    const s = 0.55 + 0.45 * eased + Math.sin(t * Math.PI) * 0.06;
    g.scale.setScalar(s);
    g.position.set(x, 0.1 + (1 - eased) * 0.22, z);
  });
  return (
    <group ref={ref} position={[x, 0.1, z]} key={`${dealSeq}-${seat}-pass`}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.5, 0.62]} />
        <meshStandardMaterial
          map={tex}
          transparent
          alphaTest={0.05}
          roughness={0.7}
          metalness={0.05}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function ComboTag({ seat, text }: { seat: Seat; text: string }) {
  const tex = useMemo(() => getComboTagTexture(text), [text]);
  const [x, z] = COMBO_TAG_POS[seat];
  return (
    <mesh position={[x, 0.085, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[1.5, 0.45]} />
      <meshStandardMaterial
        map={tex}
        transparent
        alphaTest={0.05}
        roughness={0.7}
        metalness={0.05}
        depthWrite={false}
      />
    </mesh>
  );
}

export default function TrickArea() {
  useT();
  const round = useGame((s) => s.round);
  const dealSeq = useGame((s) => s.dealSeq);

  return (
    <group>
      {SEATS.map((seat) => {
        const slot = round.trick[seat];
        if (!slot) return null;
        if (slot.kind === "pass") {
          return <PassBubble key={`${dealSeq}-${seat}-pass`} seat={seat} dealSeq={dealSeq} />;
        }
        const [x, z] = PLAY_ANCHOR[seat];
        return (
          <group key={`${dealSeq}-${seat}-play`}>
            <MiniCardRow
              cards={slot.combo.cards}
              centerX={x}
              z={z}
              maxW={PLAY_MAX_W[seat]}
              dealSeq={dealSeq}
              from={PLAY_FROM[seat]}
            />
            <ComboTag key={slot.combo.type + slot.combo.mainRank + slot.combo.size} seat={seat} text={comboName(slot.combo)} />
          </group>
        );
      })}
    </group>
  );
}
