import type { GameEvent, Phase, PlayerState } from "../game/engine";

type OverEvent = Extract<GameEvent, { type: "over" }>;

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
  canPass: boolean;
  bubble: { seat: number; text: string } | null;
  toast: { text: string; tone: "info" | "warn" } | null;
  result: OverEvent | null;
  onPlay: () => void;
  onPass: () => void;
  onHint: () => void;
  onBid: (score: number) => void;
  onRestart: () => void;
}

const NAMES = ["你", "阿右", "阿左"];
const AVA = ["我", "右", "左"];

function SeatPanel({ players, seat, landlord, turn, bubble }: {
  players: PlayerState[];
  seat: number;
  landlord: number | null;
  turn: number;
  bubble: HudProps["bubble"];
}) {
  const player = players[seat];
  const position = seat === 1 ? "seat-right" : "seat-left";
  return (
    <section className={`seat ${position} ${turn === seat ? "active" : ""} ${player.hand.length === 0 ? "out" : ""} ${landlord === seat ? "is-landlord" : ""}`}>
      <div className="ava" data-ava={seat}>{AVA[seat]}</div>
      <div className="seat-body">
        <div className="seat-name">
          {NAMES[seat]}
          <em className="badge">地主</em>
        </div>
        <div className="seat-cards">
          <span className="count">{player.hand.length}</span> 张
        </div>
      </div>
      <div className={`bubble ${bubble && bubble.seat === seat ? "show" : ""}`}>{bubble && bubble.seat === seat ? bubble.text : ""}</div>
    </section>
  );
}

export function Hud(props: HudProps) {
  const { players, landlord, turn, multiplier, round, status, phase, maxBid, selectedCount, canPass, toast, result } = props;
  const me = players[0];
  const myTurnToPlay = phase === "playing" && turn === 0;
  const myTurnToBid = phase === "bidding" && turn === 0;

  return (
    <div className="hud">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">♠</span> 三人斗地主
        </div>
        <div className="stats">
          <span>第 {round} 局</span>
          <span>{multiplier > 0 ? `倍数 ×${multiplier}` : "底分 —"}</span>
        </div>
        <span className="status">{status}</span>
        <button id="btn-restart" className="ghost" type="button" onClick={props.onRestart}>
          重开
        </button>
      </header>

      <SeatPanel players={players} seat={1} landlord={landlord} turn={turn} bubble={props.bubble} />
      <SeatPanel players={players} seat={2} landlord={landlord} turn={turn} bubble={props.bubble} />

      <section className={`seat seat-me ${turn === 0 ? "active" : ""} ${landlord === 0 ? "is-landlord" : ""} ${me.hand.length === 0 ? "out" : ""}`}>
        <div className="ava me" data-ava={0}>{AVA[0]}</div>
        <div className="seat-body">
          <div className="seat-name">
            你
            <em className="badge">地主</em>
          </div>
          <div className="seat-cards">
            <span className="count">{me.hand.length}</span> 张
          </div>
        </div>
      </section>

      {myTurnToBid && (
        <div className="bidbar">
          <span className="bid-label">叫地主</span>
          {[0, 1, 2, 3].map((score) => (
            <button
              key={score}
              className="bid"
              type="button"
              disabled={score > 0 && score <= maxBid}
              onClick={() => props.onBid(score)}
            >
              {score === 0 ? "不叫" : `${score} 分`}
            </button>
          ))}
        </div>
      )}

      {myTurnToPlay && (
        <div className="actionbar">
          <button className="action hint" type="button" onClick={props.onHint}>
            提示
          </button>
          <button className="action pass" type="button" disabled={!canPass} onClick={props.onPass}>
            不要
          </button>
          <button className="action play" type="button" disabled={selectedCount === 0} onClick={props.onPlay}>
            {selectedCount > 0 ? `出牌 (${selectedCount})` : "出牌"}
          </button>
        </div>
      )}

      <div className={`toast ${toast ? "show" : ""} ${toast?.tone === "warn" ? "warn" : ""}`}>{toast?.text ?? ""}</div>

      {result && (
        <div className="modal">
          <div className="modal-card">
            <h2>{result.scores[0] > 0 ? "你赢了" : result.scores[0] < 0 ? "你输了" : "平局"}</h2>
            <p className="sub">
              {result.landlordWin ? "地主获胜" : "农民获胜"}
              {result.reason ? ` · ${result.reason}` : ""} · 倍数 ×{result.multiplier}
            </p>
            <ul className="scores">
              {result.scores.map((score, seat) => (
                <li key={seat}>
                  <span>{NAMES[seat]}</span>
                  <b className={score >= 0 ? "up" : "down"}>
                    {score > 0 ? "+" : ""}
                    {score}
                  </b>
                </li>
              ))}
            </ul>
            <button className="action play" type="button" onClick={props.onRestart}>
              再来一局
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
