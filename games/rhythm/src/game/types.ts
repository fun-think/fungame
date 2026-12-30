/** 节奏星球 · 数据模型（谱面 / 引擎结果 / 事件）。 */

export type Lane = 0 | 1 | 2 | 3;
export type Difficulty = "easy" | "hard";
export type NoteType = "tap" | "hold" | "slide" | "star";
export type Judgment = "perfect" | "great" | "good" | "miss";
export type PointKind = "tap" | "holdHead" | "holdTail" | "slideHead" | "slideAnchor" | "star";
export type EngineStatus = "playing" | "cleared" | "failed";
export type Rank = "S+" | "S" | "A" | "B" | "C" | "D" | "-";

export interface RawAnchor {
  /** 相对滑动起点的时间（秒） */
  t: number;
  lane: number;
}

export interface RawNote {
  /** 绝对时间（秒，从歌曲 0 秒起算） */
  t: number;
  type: NoteType;
  lane?: number;
  dur?: number;
  anchors?: RawAnchor[];
}

export interface ChartMeta {
  difficulty: Difficulty;
  label: string;
  labelEn: string;
  level: number;
  file: string;
  maxScore: number;
  noteCount: number;
  starCount: number;
  holds: number;
  slides: number;
}

export interface SongMeta {
  id: string;
  title: string;
  titleEn: string;
  subtitle: string;
  desc: string;
  bpm: number;
  bars: number;
  key: string;
  difficultyHint: string;
  audio: string;
  cover: string;
  duration: number;
  charts: ChartMeta[];
}

export interface SongManifest {
  songs: SongMeta[];
}

export interface Chart {
  songId: string;
  difficulty: Difficulty;
  label: string;
  labelEn: string;
  level: number;
  bpm: number;
  offset: number;
  duration: number;
  maxScore: number;
  noteCount: number;
  starCount: number;
  notes: RawNote[];
}

/** 引擎内部的可变谱面音符 */
export interface RtAnchor {
  /** 相对滑动起点的秒数 */
  rel: number;
  /** 绝对时间（秒） */
  abs: number;
  lane: number;
  judged: boolean;
}

export interface RtNote {
  id: number;
  type: NoteType;
  lane: number;
  t: number;
  end: number;
  dur: number;
  anchors: RtAnchor[];
  /** pending：未判定；active：长按 / 滑动进行中；done：已结束（命中或失误） */
  status: "pending" | "active" | "done";
  headJudged: boolean;
  headJudgment: Judgment | null;
  tailJudged: boolean;
  tailJudgment: Judgment | null;
  /** 下一个待判定的滑动锚点下标；长按为 1 */
  nextAnchor: number;
  /** 滑动链 / 长按尾被中断 */
  broken: boolean;
  /** 最近一次被判定命中的渲染脉冲（秒，歌曲时间） */
  hitAt: number;
}

export interface EngineEvent {
  kind: "judge" | "feverStart" | "feverEnd" | "cleared" | "failed";
  judgment?: Judgment;
  point?: PointKind;
  noteType?: NoteType;
  lane?: number;
  value?: number;
  score?: number;
  combo?: number;
  t?: number;
  noteId?: number;
}

export interface EngineResult {
  songId: string;
  difficulty: Difficulty;
  status: EngineStatus;
  failReason: "energy" | null;
  score: number;
  maxScore: number;
  baseScore: number;
  accuracy: number;
  rank: Rank;
  combo: number;
  maxCombo: number;
  perfect: number;
  great: number;
  good: number;
  miss: number;
  totalPoints: number;
  judgedPoints: number;
  feverCount: number;
  starHits: number;
  starTotal: number;
  fullCombo: boolean;
  allPerfect: boolean;
  progress: number;
  time: number;
  duration: number;
}
