import { useEffect, useRef, useState } from "react";
import { COMBO_WINDOW_MS, ROOM_CLEAR_BONUS, TRAY_CAPACITY } from "../game/engine";
import { useT } from "../game/i18n";
import { LEVELS } from "../game/rooms";
import { useGameStore } from "../game/store";
import * as sound from "../game/sound";

function formatScore(value: number, locale: string): string {
  return value.toLocaleString(locale === "en" ? "en-US" : "zh-CN");
}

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
  const { t, locale } = useT();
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
            {t("hud.room", { current: roomIndex + 1, total: roomCount })}
          </span>
          <span className="room-name">{t(title)}</span>
        </div>
        <div className="progress-row">
          <span className="progress-track" aria-hidden="true">
            <span className="progress-fill" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </span>
          <span className="progress-text">
            {t("hud.progress", { cleared, total })}
          </span>
        </div>
      </div>

      <div className="topbar-right">
        <div className="card score-card">
          <div className="score-block">
            <span className="score-label">{t("hud.score")}</span>
            <span className="score-value">{formatScore(score, locale)}</span>
          </div>
          {best > 0 && (
            <div className="score-best">
              {t("hud.best")}
              <br />
              {formatScore(best, locale)}
            </div>
          )}
        </div>
        {playing && (
          <button
            type="button"
            className="icon-btn"
            onClick={pause}
            aria-label={t("hud.pause")}
          >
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
          aria-label={muted ? t("hud.soundOn") : t("hud.soundOff")}
          aria-pressed={muted}
        >
          <SoundIcon muted={muted} />
        </button>
      </div>
    </div>
  );
}

function ComboBadge() {
  const { t } = useT();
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
      {t("hud.combo", { combo })}
    </div>
  );
}

function RoomTip() {
  const { t } = useT();
  const phase = useGameStore((s) => s.game.phase);
  const roomIndex = useGameStore((s) => s.game.roomIndex);
  const blurb = useGameStore((s) => s.game.level.blurb);
  const [tip, setTip] = useState<{ key: string; textKey: string } | null>(null);

  useEffect(() => {
    if (phase !== "playing") return;
    const key = `${roomIndex}:${blurb}`;
    setTip((prev) => (prev?.key === key ? prev : { key, textKey: blurb }));
  }, [phase, roomIndex, blurb]);

  useEffect(() => {
    if (!tip) return;
    const timer = window.setTimeout(() => setTip(null), 4000);
    return () => window.clearTimeout(timer);
  }, [tip]);

  if (!tip || !tip.textKey) return null;
  return (
    <div className="room-tip" key={tip.key}>
      {t(tip.textKey)}
    </div>
  );
}

function ToastView() {
  const { t } = useT();
  const toast = useGameStore((s) => s.toast);
  const dismissToast = useGameStore((s) => s.dismissToast);
  if (!toast) return null;
  return (
    <button type="button" className="toast" key={toast.id} onClick={() => dismissToast(toast.id)}>
      {t(toast.key)}
    </button>
  );
}

function FloaterLayer() {
  const { t } = useT();
  const floaters = useGameStore((s) => s.floaters);
  return (
    <div className="floaters" aria-hidden="true">
      {floaters.map((floater) => (
        <span key={floater.id} className="floater" data-tone={floater.tone}>
          {t(floater.key, floater.vars)}
        </span>
      ))}
    </div>
  );
}

function MenuOverlay() {
  const { t, locale } = useT();
  const best = useGameStore((s) => s.best);
  const startGame = useGameStore((s) => s.startGame);
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="overlay overlay--menu">
      <div className="panel panel--menu">
        <div className="menu-badge">{t("brand.subtitle")}</div>
        <h1 className="menu-title">{t("brand.title")}</h1>
        <p className="menu-sub">{t("menu.sub")}</p>

        <div className="room-route" aria-hidden="true">
          {LEVELS.map((level, index) => (
            <span key={level.roomId} className="route-item">
              <span className="route-dot">{index + 1}</span>
              <span>{t(level.name)}</span>
              {index < LEVELS.length - 1 && <span className="route-arrow">→</span>}
            </span>
          ))}
        </div>

        <ul className="rule-list">
          <li>
            <span className="rule-icon">👆</span>
            <span>
              {t("menu.rule1.before")}
              <strong>{t("menu.rule1.strong")}</strong>
              {t("menu.rule1.after")}
            </span>
          </li>
          <li>
            <span className="rule-icon">✨</span>
            <span>
              {t("menu.rule2.before")}
              <strong>{t("menu.rule2.strong")}</strong>
              {t("menu.rule2.after")}
            </span>
          </li>
          <li>
            <span className="rule-icon">📦</span>
            <span>
              {t("menu.rule3.before")}
              <strong>{t("menu.rule3.strong", { capacity: TRAY_CAPACITY })}</strong>
              {t("menu.rule3.after")}
            </span>
          </li>
        </ul>

        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={startGame}>
            {t("menu.start")}
          </button>
        </div>
        {best > 0 && (
          <div className="menu-best">{t("menu.best", { best: formatScore(best, locale) })}</div>
        )}
      </div>
    </div>
  );
}

function PauseOverlay() {
  const { t } = useT();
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
        <h2 className="panel-title">{t("pause.title")}</h2>
        <p className="panel-sub">
          {t("pause.sub", { title: t(title), cleared, total })}
        </p>
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary" onClick={resume}>
            {t("pause.resume")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={retryRoom}>
            {t("pause.retryRoom")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={restartGame}>
            {t("pause.restart")}
          </button>
        </div>
      </div>
    </div>
  );
}

function RoomClearOverlay() {
  const { t, locale } = useT();
  const roomIndex = useGameStore((s) => s.game.roomIndex);
  const title = useGameStore((s) => s.game.level.title);
  const score = useGameStore((s) => s.game.score);
  const nextRoom = useGameStore((s) => s.nextRoom);
  const nextTitleKey = LEVELS[roomIndex + 1]?.title ?? "";
  const primaryRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div className="overlay">
      <div className="panel">
        <div className="panel-emoji">✨</div>
        <h2 className="panel-title">{t("roomClear.title", { title: t(title) })}</h2>
        <p className="panel-sub">{t("roomClear.sub", { bonus: ROOM_CLEAR_BONUS })}</p>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-label">{t("stat.currentScore")}</span>
            <span className="stat-value">{formatScore(score, locale)}</span>
          </div>
        </div>
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={nextRoom}>
            {t("roomClear.next", { next: t(nextTitleKey) })}
          </button>
        </div>
      </div>
    </div>
  );
}

function WonOverlay() {
  const { t, locale } = useT();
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
        <h2 className="panel-title">{t("won.title")}</h2>
        <p className="panel-sub">{t("won.sub")}</p>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-label">{t("won.score")}</span>
            <span className="stat-value">{formatScore(score, locale)}</span>
          </div>
          <div className="stat">
            <span className="stat-label">{t("won.best")}</span>
            <span className="stat-value">{formatScore(best, locale)}</span>
          </div>
        </div>
        {isRecord && <div className="record-badge">{t("won.record")}</div>}
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={restartGame}>
            {t("won.again")}
          </button>
        </div>
      </div>
    </div>
  );
}

function LostOverlay() {
  const { t, locale } = useT();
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
        <h2 className="panel-title">{t("lost.title")}</h2>
        <p className="panel-sub">
          {t("lost.sub", { title: t(title), remaining: total - cleared })}
        </p>
        <div className="stat-grid">
          <div className="stat">
            <span className="stat-label">{t("stat.currentScore")}</span>
            <span className="stat-value">{formatScore(score, locale)}</span>
          </div>
        </div>
        <div className="btn-row">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-lg" onClick={retryRoom}>
            {t("lost.retryRoom")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={restartGame}>
            {t("lost.restart")}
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
