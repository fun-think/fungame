// DOM 覆盖层：回合信息、力度条、旋转选择盘、比分与提示。
// 刻意不用 drei Text / troika，避免运行期去远端取字体。

import { useRef } from "react";
import { BALL_COLORS, type Vec2 } from "../game/config.ts";
import { playerName } from "../game/rules.ts";
import { useGame } from "../game/store.ts";

function BallChips({ ids, potted }: { ids: number[]; potted: Set<number> }) {
  return (
    <div className="chips">
      {ids.map((id) => (
        <span
          key={id}
          className={potted.has(id) ? "chip gone" : "chip"}
          style={{ background: BALL_COLORS[id - 1] }}
        >
          {id}
        </span>
      ))}
    </div>
  );
}

/** 旋转选择盘：横向为左右侧旋，纵向为高低杆 */
function SpinPad() {
  const spin = useGame((s) => s.spin);
  const setSpin = useGame((s) => s.setSpin);
  const dragging = useRef(false);

  const update = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
    const l = Math.hypot(nx, ny);
    const k = l > 1 ? 1 / l : 1;
    const next: Vec2 = { x: nx * k, z: -ny * k };
    setSpin(next);
  };

  return (
    <div
      className="spin-pad"
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        update(e);
      }}
      onPointerMove={(e) => {
        if (dragging.current) update(e);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
    >
      <span
        className="spin-dot"
        style={{ left: `${50 + spin.x * 42}%`, top: `${50 - spin.z * 42}%` }}
      />
    </div>
  );
}

export default function HUD() {
  const phase = useGame((s) => s.phase);
  const turn = useGame((s) => s.turn);
  const mode = useGame((s) => s.mode);
  const groups = useGame((s) => s.groups);
  const pocketed = useGame((s) => s.pocketed);
  const wins = useGame((s) => s.wins);
  const power = useGame((s) => s.power);
  const message = useGame((s) => s.message);
  const aiThinking = useGame((s) => s.aiThinking);
  const winner = useGame((s) => s.winner);
  const isBreak = useGame((s) => s.isBreak);
  const open = useGame((s) => s.open);
  const startGame = useGame((s) => s.startGame);
  const toMenu = useGame((s) => s.toMenu);

  if (phase === "menu") return null;

  const potted = new Set(pocketed);
  const groupLabel = (g: (typeof groups)[number]) =>
    g === null ? "未定" : g === "solids" ? "全色 1-7" : "花色 9-15";
  const showPower = phase === "aim" || phase === "charging" || phase === "ballInHand";

  return (
    <div className="hud">
      <div className="hud-top">
        <div className="players">
          {[0, 1].map((i) => (
            <div key={i} className={turn === i && phase !== "over" ? "player active" : "player"}>
              <b>{playerName(i as 0 | 1)}</b>
              <span>{mode === "ai" && i === 1 ? "AI" : "本地"}</span>
              <span>{groupLabel(groups[i])}</span>
              <span className="wins">{wins[i]} 胜</span>
            </div>
          ))}
        </div>
        <div className="table-state">
          <span>{isBreak ? "开球" : open ? "球局开放" : "已分组"}</span>
          <BallChips ids={[1, 2, 3, 4, 5, 6, 7]} potted={potted} />
          <BallChips ids={[8]} potted={potted} />
          <BallChips ids={[9, 10, 11, 12, 13, 14, 15]} potted={potted} />
        </div>
        <div className="hud-actions">
          <button onClick={() => startGame(mode, useGame.getState().difficulty)}>重新开局</button>
          <button onClick={toMenu}>返回菜单</button>
        </div>
      </div>

      <div className="hud-bottom">
        {showPower ? (
          <div className="power-wrap">
            <span className="power-label">力度</span>
            <div className="power-bar">
              <div className="power-fill" style={{ width: `${power * 100}%` }} />
            </div>
            <span className="power-value">{Math.round(power * 100)}</span>
          </div>
        ) : null}
        <div className="hud-foot">
          <SpinPad />
          <div className="tips">
            <p className="message">{aiThinking ? "AI 思考中…" : message}</p>
            <p className="hint">
              {phase === "ballInHand"
                ? "移动鼠标 / 手指选择母球位置并点击确认；开球只能在头线左侧放球"
                : phase === "over"
                  ? `${winner !== null ? playerName(winner) : ""} 获胜，点击「重新开局」再来一局`
                  : "移动鼠标 / 手指瞄准 · 按住并向后拖拽蓄力 · 松开出杆 · Esc 取消蓄力"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
