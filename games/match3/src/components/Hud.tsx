import { useEffect, useRef, useState } from "react";
import { COMBO_WINDOW_MS, ROOM_CLEAR_BONUS, TRAY_CAPACITY } from "../game/engine";
import { LEVELS } from "../game/rooms";
import { useGameStore } from "../game/store";
import * as sound from "../game/sound";

function PauseIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4.5" width="4.2" height="15" rx="1.6" />
      <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.6" />
    </svg>
  );
}

function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5H4Z" fill="currentColor" stroke="none" />
      {muted ? (
        <>
          <path d="m15.5 9.5 5 5" />
          <path d="m20.5 9.5-5 5" />
        </>
      ) : (
        <>
          <path d="M15.4 9.2a4 4 0 0 1 0 5.6" />
          <path d="M18.2 6.8a7.6 7.6 0 0 1 0 10.4" />
        </>
      )}
    </svg>
  );
}

function TopBar() {
  const phase = useGameStore((s) => s.game.phase);
  const roomIndex = useGameStore((s) => s.game.roomIndex);
  const roomCount = useGameStore((s) => s.game.roomCount);
  const title = useGameStore((s) => s.game.level.title);
  const cleared = useGameStore((s) => s.game.cleared);
  const total = useGameStore((s) => s.game.level.items.length);
  const score = useGameStore((s) => s.game.score);
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const pause = useGameStore((s) => s.pause);
  const toggleMuted = useGameStore((s) => s.toggleMuted);

  const ratio = total > 0 ? Math.min(1, cleared / total) : 0;
  const playing = phase === "playing";

  return (
    <div className="topbar">
      <div className="card room-card">
        <div className="room-head">
          <span className="room-step">
            房间 {roomIndex + 1}/{roomCount}
          </span>
          <span className="room-name">{title}</span>
        </div>
        <div className="progress-row">
          <span className="progress-track" aria-hidden="true">
            <span className="progress-fill" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </span>
          <span className="progress-text">
            已归位 {cleared}/{total}
          </span>
        </div>
      </div>

      <div className="topbar-right">
        <div className="card score-card">
          <div className="score-block">
            <span className="score-label">得分</span>
            <span className="score-value">{score.toLocaleString("zh-CN")}</span>
          </div>
          {best > 0 && (
            <div className="score-best">
              最高
              <br />
              {best.toLocaleString("zh-CN")}
            </div>
          )}
        </div>
        {playing && (
          <button type="button" className="icon-btn" onClick={pause} aria-label="暂停">
            <PauseIcon />
          </button>
        )}
        <button
          type="button"
          className="icon-btn"
          onClick={() => {
            sound.unlockAudio();
            toggleMuted();
          }}
          aria-label={muted ? "开启音效" : "关闭音效"}
          aria-pressed={muted}
        >
          <SoundIcon muted={muted} />
        </button>
      </div>
    </div>
  );
}

function ComboBadge() {
  const phase = useGameStore((s) => s.game.phase);
  const combo = useGameStore((s) => s.game.combo);
  const lastClearAt = useGameStore((s) => s.game.lastClearAt);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (phase !== "playing" || combo < 2 || lastClearAt === null) {
      setVisible(false);
      return;
    }
    const remaining = COMBO_WINDOW_MS - (Date.now() - lastClearAt);
    if (remaining <= 0) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), remaining);
    return () => window.clearTimeout(timer);
  }, [phase, combo, lastClearAt]);

  if (!visible) return null;
  return (
    <div className="combo-badge" key={lastClearAt ?? 0}>
      连击 ×{combo}
    </div>
  );
}

function RoomTip() {
  const phase = useGameStore((s) => s.game.phase);
  const roomIndex = useGameStore((s) => s.game.roomIndex);
  const blurb = useGameStore((s) => s.game.level.blurb);
  const [tip, setTip] = useState<{ key: string; text: string } | null>(null);

  useEffect(() => {
    if (phase !== "playing") return;
    const key = `${roomIndex}:${blurb}`;
    setTip((prev) => (prev?.key === key ? prev : { key, text: blurb }));
  }, [phase, roomIndex, blurb]);

  useEffect(() => {
    if (!tip) return;
    const timer = window.setTimeout(() => setTip(null), 4000);
    return () => window.clearTimeout(timer);
  }, [tip]);

  if (!tip || !tip.text) return null;
  return (
    <div className="room-tip" key={tip.key}>
      {tip.text}
    </div>
  );
}

function ToastView() {
  const toast = useGameStore((s) => s.toast);
  const dismissToast = useGameStore((s) => s.dismissToast);
  if (!toast) return null;
  return (
    <button type="button" className="toast" key={toast.id} onClick={() => dismissToast(toast.id)}>
      {toast.text}
    </button>
  );
}

function FloaterLayer() {
  const floaters = useGameStore((s) => s.floaters);
  return (
    <div className="floaters" aria-hidden="true">
      {floaters.map((floater) => (
        <span key={floater.id} className="floater" data-tone={floater.tone}>
          {floater.text}
        </span>
      ))}
    </div>
  );
}

function MenuOverlay() {
  const best = useGameStore((s) => s.best);
  const startGame = useGameStore((s) => s.startGame);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="overlay overlay--menu">
      <div className="panel panel--menu">
        <div className="menu-badge">3D 房间收纳三消</div>
        <h1 className="menu-title">归位小屋</h1>
        <p className="menu-sub">卧室、厨房、客厅一团乱麻？把每件物品收回它该在的地方。</p>

        <div className="room-route" aria-hidden="true">
          {LEVELS.map((level, index) => (
            <span key={level.roomId} className="route-item">
              <span className="route-dot">{index + 1}</span>
              <span>{level.name}</span>
              {index < LEVELS.length - 1 && <span className="route-arrow">→</span>}
            </span>
          ))}
        </div>

        <ul className="rule-list">
          <li>
            <span className="rule-icon">👆</span>
            <span>
              点击<strong>没有被压住</strong>的物品，它会被收进下方的收纳盒
            </span>
          </li>
          <li>
            <span className="rule-icon">✨</span>
            <span>
              同一种物品凑齐 <strong>3 件</strong>自动归位消除，连续消除还有连击加成
            </span>
          </li>
          <li>
            <span className="rule-icon">📦</span>
            <span>
              收纳盒只有 <strong>{TRAY_CAPACITY} 格</strong>，放满且凑不成三连就失败啦
            </span>
          </li>
        </ul>

        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={startGame}>
            开始整理
          </button>
        </div>
        {best > 0 && <div className="menu-best">历史最高分：{best.toLocaleString("zh-CN")}</div>}
      </div>
    </div>
  );
}

function PauseOverlay() {
  const title = useGameStore((s) => s.game.level.title);
  const cleared = useGameStore((s) => s.game.cleared);
  const total = useGameStore((s) => s.game.level.items.length);
  const resume = useGameStore((s) => s.resume);
  const retryRoom = useGameStore((s) => s.retryRoom);
  const restartGame = useGameStore((s) => s.restartGame);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="overlay">
      <div className="panel">
        <div className="panel-emoji">☕</div>
        <h2 className="panel-title">休息一下</h2>
        <p className="panel-sub">
          {title} · 已归位 {cleared}/{total}
        </p>
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary" onClick={resume}>
            继续整理
          </button>
          <button type="button" className="btn btn-ghost" onClick={retryRoom}>
            重开本间
          </button>
          <button type="button" className="btn btn-ghost" onClick={restartGame}>
            重新开始
          </button>
        </div>
      </div>
    </div>
  );
}

function RoomClearOverlay() {
  const roomIndex = useGameStore((s) => s.game.roomIndex);
  const title = useGameStore((s) => s.game.level.title);
  const score = useGameStore((s) => s.game.score);
  const nextRoom = useGameStore((s) => s.nextRoom);
  const nextTitle = LEVELS[roomIndex + 1]?.title ?? "";
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="overlay">
      <div className="panel">
        <div className="panel-emoji">✨</div>
        <h2 className="panel-title">{title}整理完成！</h2>
        <p className="panel-sub">焕然一新，整整齐齐真舒服。整理奖励 +{ROOM_CLEAR_BONUS}</p>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-label">当前得分</span>
            <span className="stat-value">{score.toLocaleString("zh-CN")}</span>
          </div>
        </div>
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={nextRoom}>
            下一间：{nextTitle} →
          </button>
        </div>
      </div>
    </div>
  );
}

function WonOverlay() {
  const score = useGameStore((s) => s.game.score);
  const best = useGameStore((s) => s.best);
  const isRecord = useGameStore((s) => s.isRecord);
  const restartGame = useGameStore((s) => s.restartGame);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="overlay">
      <div className="panel">
        <div className="panel-emoji">🎉</div>
        <h2 className="panel-title">三间小屋全部归位！</h2>
        <p className="panel-sub">卧室、厨房、客厅都变得井井有条，你真是收纳达人。</p>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-label">本局得分</span>
            <span className="stat-value">{score.toLocaleString("zh-CN")}</span>
          </div>
          <div className="stat">
            <span className="stat-label">历史最高</span>
            <span className="stat-value">{best.toLocaleString("zh-CN")}</span>
          </div>
        </div>
        {isRecord && <div className="record-badge">🏆 新纪录！</div>}
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={restartGame}>
            再整理一次
          </button>
        </div>
      </div>
    </div>
  );
}

function LostOverlay() {
  const title = useGameStore((s) => s.game.level.title);
  const score = useGameStore((s) => s.game.score);
  const cleared = useGameStore((s) => s.game.cleared);
  const total = useGameStore((s) => s.game.level.items.length);
  const retryRoom = useGameStore((s) => s.retryRoom);
  const restartGame = useGameStore((s) => s.restartGame);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="overlay">
      <div className="panel">
        <div className="panel-emoji">📦</div>
        <h2 className="panel-title">收纳盒放满了！</h2>
        <p className="panel-sub">
          {title}还有 {total - cleared} 件没归位，下次先凑齐同类再拿新物品吧。
        </p>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-label">当前得分</span>
            <span className="stat-value">{score.toLocaleString("zh-CN")}</span>
          </div>
        </div>
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={retryRoom}>
            重开本间
          </button>
          <button type="button" className="btn btn-ghost" onClick={restartGame}>
            从头开始
          </button>
        </div>
      </div>
    </div>
  );
}

function Overlay() {
  const phase = useGameStore((s) => s.game.phase);
  switch (phase) {
    case "menu":
      return <MenuOverlay />;
    case "paused":
      return <PauseOverlay />;
    case "roomClear":
      return <RoomClearOverlay />;
    case "won":
      return <WonOverlay />;
    case "lost":
      return <LostOverlay />;
    default:
      return null;
  }
}

export function Hud() {
  // 键盘快捷键：Esc / P 暂停与继续，M 静音
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const store = useGameStore.getState();
      const phase = store.game.phase;
      if (event.code === "Escape" || event.code === "KeyP") {
        if (phase === "playing") store.pause();
        else if (phase === "paused") store.resume();
      } else if (event.code === "KeyM") {
        store.toggleMuted();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="hud">
      <TopBar />
      <RoomTip />
      <ComboBadge />
      <ToastView />
      <FloaterLayer />
      <Overlay />
    </div>
  );
}
