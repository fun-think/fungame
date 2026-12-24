import { GEMS_NEEDED, MAX_HEARTS, useGameStore } from "../game/store";

function Heart({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`heart ${filled ? "filled" : ""}`} aria-hidden="true">
      <path d="M12 21s-7.2-4.5-9.4-8.4C.4 8.7 2.3 4.9 6.1 4.9c2 0 3.4 1.1 4.4 2.4l1.5 1.9 1.5-1.9c1-1.3 2.4-2.4 4.4-2.4 3.8 0 5.7 3.8 3.5 7.7C19.2 16.5 12 21 12 21z" />
    </svg>
  );
}

function CoinIcon() {
  return (
    <svg viewBox="0 0 24 24" className="coin-icon" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5.4" className="coin-inner" />
    </svg>
  );
}

function GemIcon() {
  return (
    <svg viewBox="0 0 24 24" className="gem-icon" aria-hidden="true">
      <path d="M12 2.5 20.5 9 12 21.5 3.5 9z" />
      <path d="M12 2.5 7.2 9H12zM12 2.5 16.8 9H12z" className="gem-facet" />
    </svg>
  );
}

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function HUD() {
  const phase = useGameStore((s) => s.phase);
  const hearts = useGameStore((s) => s.hearts);
  const coins = useGameStore((s) => s.coins);
  const gems = useGameStore((s) => s.gems);
  const elapsed = useGameStore((s) => s.elapsed);
  const toast = useGameStore((s) => s.toast);
  const toastId = useGameStore((s) => s.toastId);

  if (phase === "menu") return null;

  return (
    <div className="hud">
      <div className="hud-row">
        <div className="capsule hearts">
          {Array.from({ length: MAX_HEARTS }, (_, i) => (
            <Heart key={i} filled={i < hearts} />
          ))}
        </div>
        <div className="capsule timer">{formatTime(elapsed)}</div>
        <div className="capsule counters">
          <span className="stat">
            <CoinIcon />
            {coins}
          </span>
          <span className="divider" />
          <span className={`stat ${gems >= GEMS_NEEDED ? "done" : ""}`}>
            <GemIcon />
            {gems}/{GEMS_NEEDED}
          </span>
        </div>
      </div>

      <div className="objective">
        <span className={gems >= GEMS_NEEDED ? "dot on" : "dot"} />
        {gems >= GEMS_NEEDED ? "旗门已开启，前往终点" : `收集宝石 ${gems}/${GEMS_NEEDED}`}
      </div>

      {toast && (
        <div key={toastId} className="toast">
          {toast}
        </div>
      )}

      {phase === "playing" && (
        <div className="hint">WASD 移动 · 空格跳跃 / 二段跳 · Shift 冲刺 · E 互动 · 拖拽旋转视角 · Esc 暂停 · 手柄 左摇杆移动 / A 跳跃 / B 互动</div>
      )}
    </div>
  );
}
