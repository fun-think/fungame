import { create } from "zustand";
import { i18n } from "./i18n";
import type { BestRecord } from "./records";

export type Phase = "menu" | "playing" | "paused" | "over";

export interface CalloutInfo {
  id: number;
  title: string;
  sub: string;
  tone: "gold" | "cyan" | "coral" | "green";
}

export interface FlashInfo {
  id: number;
  kind: "speedup" | "hit" | "collect" | "duck" | "crash" | "start";
}

export interface ResultInfo {
  score: number;
  distance: number;
  starfish: number;
  ducks: number;
  maxCombo: number;
  best: number;
  prevBest: number;
  isRecord: boolean;
  /** 本局最高速度档索引 */
  tier: number;
  tierName: string;
  heartsLost: number;
}

interface GameStore {
  phase: Phase;
  score: number;
  distance: number;
  starfish: number;
  ducks: number;
  hearts: number;
  combo: number;
  mult: number;
  comboRatio: number;
  speedTier: number;
  speedTierName: string;
  tierProgress: number;
  maxCombo: number;
  best: BestRecord;
  muted: boolean;

  callout: CalloutInfo | null;
  flash: FlashInfo | null;
  result: ResultInfo | null;
  /** 撞击慢动作播完后才显示结算面板 */
  overReady: boolean;

  setPhase: (phase: Phase) => void;
  patch: (patch: Partial<GameStore>) => void;
  calloutId: () => number;
  flashId: () => number;
}

let calloutSeq = 0;
let flashSeq = 0;

export const useGameStore = create<GameStore>((set) => ({
  phase: "menu",
  score: 0,
  distance: 0,
  starfish: 0,
  ducks: 0,
  hearts: 3,
  combo: 0,
  mult: 1,
  comboRatio: 0,
  speedTier: 0,
  speedTierName: i18n.t("tier.0"),
  tierProgress: 0,
  maxCombo: 0,
  best: { score: 0, distance: 0, starfish: 0, maxCombo: 0 },
  muted: false,
  callout: null,
  flash: null,
  result: null,
  overReady: false,
  setPhase: (phase) => set({ phase }),
  patch: (patch) => set(patch),
  calloutId: () => ++calloutSeq,
  flashId: () => ++flashSeq,
}));

export function pushCallout(title: string, sub: string, tone: CalloutInfo["tone"] = "gold"): void {
  const s = useGameStore.getState();
  s.patch({ callout: { id: s.calloutId(), title, sub, tone } });
}

export function pushFlash(kind: FlashInfo["kind"]): void {
  const s = useGameStore.getState();
  s.patch({ flash: { id: s.flashId(), kind } });
}
