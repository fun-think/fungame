import { RANK_LABEL } from "../game/cards";
import { COUNTER_ORDER } from "../game/counter";
import type { GameEvent, Phase, PlayerState } from "../game/engine";

type OverEvent = Extract<GameEvent, { type: "over" }>;

export interface SeatNote {
  text: string;
  kind: "bid" | "play" | "pass" | "bomb";
}

export interface HudProps {
  players: PlayerState[];
  landlord: number | null;
  turn: number;
  multiplier: number;
  round: number;
  status: string;
  phase: Phase;
  maxBid: number;
  selectedCount: number;
  /** 选牌实时校验结果：合法显示牌型名，不合法显示原因 */
  selection: { ok: boolean; label: string } | null;
  canPass: boolean;
  bubble: { seat: number; text: string } | null;
  toast: { text: string; tone: "info" | "warn" } | null;
  seatNotes: (SeatNote | null)[];
  result: OverEvent | null;
  totals: number[];
  stats: { games: number; wins: number };
  remaining: Map<number, number>;
  counterOpen: boolean;
  muted: boolean;
  onPlay: () => void;
  onPass: () => void;
  onHint: () => void;
  onBid: (score: number) => void;
  onRestart: () => void;
  onToggleCounter: () => void;
  onToggleMute: () => void;
}

const NAMES = ["你", "阿右", "阿左"];
const AVA = ["我", "右", "左"];

function RoleBadge({ seat, landlord }: { seat: number; landlord: number | null }) {
  if (landlord === null) return null;
  return <em className={`badge ${landlord === seat ? "" : "farmer"}`}>{landlord === seat ? "地主" : "农民"}</em>;
}

function SeatPanel({ players, seat, landlord, turn, bubble, note }: {
  players: PlayerState[];
  seat: number;
  landlord: number | null;
  turn: number;
  bubble: HudProps["bubble"];
  note: SeatNote | null;
}) {
  const player = players[seat];
  const position = seat === 1 ? "seat-right" : "seat-left";
  const roleClass = landlord === seat ? "is-landlord" : landlord !== null ? "is-farmer" : "";
  return (
    <section className={`seat ${position} ${turn === seat ? "active" : ""} ${player.hand.length === 0 ? "out" : ""} ${roleClass}`}>
      <div className="ava" data-ava={seat}>{AVA[seat]}</div>
      <div className="seat-body">
        <div className="seat-name">
          {NAMES[seat]}
          <RoleBadge seat={seat} landlord={landlord} />
        </div>
        <div className="seat-cards">
          <span className="count">{player.hand.length}</span> 张
        </div>
        {note && <div className={`seat-note ${note.kind}`}>{note.text}</div>}
      </div>
      <div className={`bubble ${bubble && bubble.seat === seat ? "show" : ""}`}>{bubble && bubble.seat === seat ? bubble.text : ""}</div>
    </section>
  );
}

export function Hud(props: HudProps) {
  const {
    players, landlord, turn, multiplier, round, status, phase, maxBid, selectedCount, selection, canPass, toast, result,
    seatNotes, totals, stats, remaining, counterOpen, muted,
  } = props;
  const me = players[0];
  const myTurnToPlay = phase === "playing" && turn === 0;
  const myTurnToBid = phase === "bidding" && turn === 0;
  const myRole = landlord === 0 ? "is-landlord" : landlord !== null ? "is-farmer" : "";
  const totalTone = totals[0] > 0 ? "up" : totals[0] < 0 ? "down" : "";
  const winRate = stats.games > 0 ? Math.round((stats.wins / stats.games) * 100) : 0;

  return (
    <div className="hud">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">♠</span> 三人斗地主
        </div>
        <div className="stats">
          <span>第 {round} 局</span>
          <span>倍数 ×{multiplier}</span>
          <span className={`my-total ${totalTone}`} title="跨局累计胜负分">
            累计 {totals[0] > 0 ? "+" : ""}
            {totals[0]}
          </span>
        </div>
        <span className="status">{status}</span>
        <div className="top-actions">
          <button
            type="button"
            className={`ghost tool ${counterOpen ? "on" : ""}`}
            aria-pressed={counterOpen}
            title="记牌器 (B)"
            onClick={props.onToggleCounter}
          >
            记牌器
          </button>
          <button
            type="button"
            className={`ghost tool ${muted ? "" : "on"}`}
            aria-pressed={!muted}
            title={muted ? "打开音效" : "关闭音效"}
            onClick={props.onToggleMute}
          >
            {muted ? "静音" : "音效"}
          </button>
          <button id="btn-restart" className="ghost" type="button" title="重开 (R)" onClick={props.onRestart}>
            重开
          </button>
        </div>
      </header>

      <SeatPanel players={players} seat={1} landlord={landlord} turn={turn} bubble={props.bubble} note={seatNotes[1]} />
      <SeatPanel players={players} seat={2} landlord={landlord} turn={turn} bubble={props.bubble} note={seatNotes[2]} />

      <section className={`seat seat-me ${turn === 0 ? "active" : ""} ${myRole} ${me.hand.length === 0 ? "out" : ""}`}>
        <div className="ava me" data-ava={0}>{AVA[0]}</div>
        <div className="seat-body">
          <div className="seat-name">
            你
            <RoleBadge seat={0} landlord={landlord} />
          </div>
          <div className="seat-cards">
            <span className="count">{me.hand.length}</span> 张
          </div>
          {seatNotes[0] && <div className={`seat-note ${seatNotes[0].kind}`}>{seatNotes[0].text}</div>}
        </div>
      </section>

      {myTurnToBid && (
        <div className="bidbar">
          <span className="bid-label">叫地主{maxBid > 0 ? ` · 当前最高 ${maxBid} 分` : ""}</span>
          {[0, 1, 2, 3].map((score) => (
            <button
              key={score}
              className="bid"
              type="button"
              disabled={score > 0 && score <= maxBid}
              title={`快捷键 ${score}`}
              onClick={() => props.onBid(score)}
            >
              {score === 0 ? "不叫" : `${score} 分`}
            </button>
          ))}
        </div>
      )}

      {myTurnToPlay && (
        <div className="actionbar">
          {selection && (
            <span className={`combo-preview ${selection.ok ? "" : "bad"}`} title={selection.label}>
              {selection.label}
            </span>
          )}
          <button className="action hint" type="button" title="提示 (H)，可连续点击切换" onClick={props.onHint}>
            提示
          </button>
          <button className="action pass" type="button" disabled={!canPass} title="不要 (P)" onClick={props.onPass}>
            不要
          </button>
          <button
            className="action play"
            type="button"
            disabled={!selection?.ok}
            title={selection && !selection.ok ? selection.label : "出牌 (空格)"}
            onClick={props.onPlay}
          >
            {selectedCount > 0 ? `出牌 (${selectedCount})` : "出牌"}
          </button>
        </div>
      )}

      {counterOpen && (
        <aside className="counter" aria-label="记牌器">
          <div className="counter-head">
            记牌器 <span>未出现的牌</span>
          </div>
          <div className="counter-grid">
            {COUNTER_ORDER.map((rank) => {
              const left = remaining.get(rank) ?? 0;
              return (
                <div key={rank} className={`counter-cell ${left === 0 ? "zero" : ""}`}>
                  <b>{RANK_LABEL[rank]}</b>
                  <span>{left}</span>
                </div>
              );
            })}
          </div>
        </aside>
      )}

      <div className={`toast ${toast ? "show" : ""} ${toast?.tone === "warn" ? "warn" : ""}`}>{toast?.text ?? ""}</div>

      {result && (
        <div className="modal" role="dialog" aria-modal="true" aria-label="本局结算">
          <div className="modal-card">
            <h2>{result.scores[0] > 0 ? "你赢了" : result.scores[0] < 0 ? "你输了" : "平局"}</h2>
            <p className="sub">
              {result.landlordWin ? "地主获胜" : "农民获胜"}
              {result.reason ? ` · ${result.reason}` : ""} · 倍数 ×{result.multiplier}
            </p>
            <ul className="scores">
              {result.scores.map((score, seat) => (
                <li key={seat} className={landlord === seat ? "landlord" : ""}>
                  <span>{NAMES[seat]}{landlord === seat ? " · 地主" : ""}</span>
                  <b className={score >= 0 ? "up" : "down"}>
                    {score > 0 ? "+" : ""}
                    {score}
                  </b>
                  <small>
                    累计 {totals[seat] > 0 ? "+" : ""}
                    {totals[seat]}
                  </small>
                </li>
              ))}
            </ul>
            {stats.games > 0 && (
              <p className="record">
                生涯战绩：{stats.games} 局 · 胜 {stats.wins} 局 · 胜率 {winRate}%
              </p>
            )}
            <button className="action play" type="button" onClick={props.onRestart}>
              再来一局 (R)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
