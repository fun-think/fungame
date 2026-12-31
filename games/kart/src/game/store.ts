/** 全局 UI 状态（zustand）：菜单配置、阶段、HUD 快照、横幅、结算与纪录。 */
import { create } from "zustand";
import { CUPS, CUP_ORDER, CC_BY_VALUE } from "./data";
import { DEFAULT_RECORDS, loadMuted, loadRecords } from "./records";
import type {
  CcClass,
  CupId,
  CupStanding,
  FinalResultInfo,
  HudSnapshot,
  Mode,
  Phase,
  RaceResultInfo,
  RaceScreen,
  Records,
} from "./types";

export interface Setup {
  mode: Mode;
  cupId: CupId;
  trackId: string;
  cc: CcClass;
  characterId: string;
  autoAccel: boolean;
}

export type BannerTone = "gold" | "cyan" | "red" | "green" | "purple" | "white";

export interface BannerInfo {
  id: number;
  kind: "countdown" | "go" | "lap" | "finalLap" | "finish" | "info" | "warn" | "boost" | "star" | "bolt" | "meteor" | "horn" | "item" | "overtake" | "rocket";
  title: string;
  sub?: string;
  tone: BannerTone;
}

export interface ToastInfo {
  id: number;
  text: string;
  tone: BannerTone;
}

export interface SessionStats {
  drifts: number;
  tricks: number;
  hits: number;
  coins: number;
  topSpeed: number;
  bestLap: number;
  actionScore: number;
}

export interface GameStore {
  phase: Phase;
  screen: RaceScreen;
  setup: Setup;
  records: Records;
  muted: boolean;
  isTouch: boolean;

  raceIndex: number;
  raceCount: number;
  raceIds: string[];
  /** 每场新比赛自增，用于让 3D 场景重新挂载 */
  raceNonce: number;
  cupStandings: CupStanding[];
  totalScore: number;
  /** 宿主实时分数（当前累计 + 本场已得动作分） */
  liveScore: number;
  scoreBeforeRace: number;

  hud: HudSnapshot | null;
  banner: BannerInfo | null;
  toast: ToastInfo | null;
  raceResult: RaceResultInfo | null;
  finalResult: FinalResultInfo | null;

  /* actions */
  patch: (patch: Partial<GameStore>) => void;
  setSetup: (patch: Partial<Setup>) => void;
  bannerId: () => number;
  toastId: () => number;
  clearBanner: (id: number) => void;
  clearToast: (id: number) => void;
  setRecords: (records: Records) => void;
}

let bannerSeq = 0;
let toastSeq = 0;

function initialSetup(): Setup {
  const r = loadRecords();
  const cupId: CupId = "lime";
  return {
    mode: "gp",
    cupId,
    trackId: CUPS[0].tracks[0],
    cc: r.cc,
    characterId: r.characterId,
    autoAccel: r.autoAccel,
  };
}

export const useGame = create<GameStore>((set) => ({
  phase: "menu",
  screen: "countdown",
  setup: initialSetup(),
  records: typeof window !== "undefined" ? loadRecords() : { ...DEFAULT_RECORDS },
  muted: typeof window !== "undefined" ? loadMuted() : false,
  isTouch: false,

  raceIndex: 0,
  raceCount: CUPS[0].tracks.length,
  raceIds: [...CUPS[0].tracks],
  raceNonce: 0,
  cupStandings: [],
  totalScore: 0,
  liveScore: 0,
  scoreBeforeRace: 0,

  hud: null,
  banner: null,
  toast: null,
  raceResult: null,
  finalResult: null,

  patch: (patch) => set(patch),
  setSetup: (patch) => set((s) => ({ setup: { ...s.setup, ...patch } })),
  bannerId: () => ++bannerSeq,
  toastId: () => ++toastSeq,
  clearBanner: (id) => set((s) => (s.banner?.id === id ? { banner: null } : {})),
  clearToast: (id) => set((s) => (s.toast?.id === id ? { toast: null } : {})),
  setRecords: (records) => set({ records }),
}));

export function pushBanner(b: Omit<BannerInfo, "id">): void {
  const id = useGame.getState().bannerId();
  useGame.getState().patch({ banner: { ...b, id } });
}

export function pushToast(text: string, tone: BannerTone = "gold"): void {
  const id = useGame.getState().toastId();
  useGame.getState().patch({ toast: { id, text, tone } });
}

/** 所有可选赛道（按奖杯顺序） */
export function allTrackIds(): string[] {
  return CUP_ORDER.flatMap((id) => CUPS.find((c) => c.id === id)!.tracks);
}

export function ccDef(cc: CcClass) {
  return CC_BY_VALUE[cc];
}
