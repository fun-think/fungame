import { useEffect, useMemo } from "react";
import Scene from "./three/Scene";
import { useGame } from "./game/useGame";
import { useT } from "./game/i18n";
import type { TetrisEngine } from "./game/engine";
import { audio } from "./game/audio";
import { COLORS, SHAPES, shapeCells, type PieceType } from "./game/pieces";

/** 包装操作并触发对应音效（落定 / 消行 / 暂停 / 结束由 useGame 的帧循环监听快照） */
function usePlayerActions(engine: TetrisEngine) {
  return useMemo(() => {
    const move = (dir: -1 | 1) => {
      const before = engine.getSnapshot();
      engine.move(dir);
      if (engine.getSnapshot().active !== before.active) audio.sfx("move");
    };
    const rotate = (dir: 1 | -1) => {
      const before = engine.getSnapshot();
      engine.rotate(dir);
      if (engine.getSnapshot().active !== before.active) audio.sfx("rotate");
    };
    const softDrop = () => {
      const before = engine.getSnapshot();
      engine.softDrop();
      if (engine.getSnapshot().active !== before.active) audio.sfx("softdrop");
    };
    const hardDrop = () => {
      const before = engine.getSnapshot();
      if (before.status !== "playing" || !before.active) return;
      engine.hardDrop();
      audio.sfx("harddrop");
    };
    const hold = () => {
      const before = engine.getSnapshot();
      if (before.status !== "playing" || !before.active || !before.canHold) return;
      engine.hold();
      audio.sfx("hold");
    };
    const togglePause = () => engine.togglePause();
    const start = () => {
      const before = engine.getSnapshot().status;
      engine.start();
      if (before === "playing") audio.sfx("start");
    };
    return { move, rotate, softDrop, hardDrop, hold, togglePause, start };
  }, [engine]);
}

type PlayerActions = ReturnType<typeof usePlayerActions>;

function useControls(actions: PlayerActions) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.code) {
        case "ArrowLeft":
          e.preventDefault();
          actions.move(-1);
          break;
        case "ArrowRight":
          e.preventDefault();
          actions.move(1);
          break;
        case "ArrowDown":
          e.preventDefault();
          actions.softDrop();
          break;
        case "ArrowUp":
        case "KeyX":
          e.preventDefault();
          actions.rotate(1);
          break;
        case "KeyZ":
        case "ControlLeft":
          e.preventDefault();
          actions.rotate(-1);
          break;
        case "Space":
          e.preventDefault();
          actions.hardDrop();
          break;
        case "KeyC":
        case "ShiftLeft":
          actions.hold();
          break;
        case "KeyP":
        case "Escape":
          actions.togglePause();
          break;
        case "KeyR":
          actions.start();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions]);
}

function MiniPiece({ type, cell = 15 }: { type: PieceType; cell?: number }) {
  const cells = shapeCells(SHAPES[type]);
  const xs = cells.map((c) => c.x);
  const ys = cells.map((c) => c.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const width = Math.max(...xs) - minX + 1;
  const height = Math.max(...ys) - minY + 1;

  return (
    <div
      className="mini"
      style={{
        gridTemplateColumns: `repeat(${width}, ${cell}px)`,
        gridTemplateRows: `repeat(${height}, ${cell}px)`,
      }}
    >
      {cells.map((c, i) => (
        <span
          key={i}
          style={{
            gridColumn: c.x - minX + 1,
            gridRow: c.y - minY + 1,
            background: COLORS[type],
            boxShadow: `0 0 10px ${COLORS[type]}88`,
          }}
        />
      ))}
    </div>
  );
}

export default function App() {
  const { state, engine } = useGame();
  const { locale, t } = useT();
  const actions = usePlayerActions(engine);
  useControls(actions);

  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const { status, score, lines, level, hold, queue, canHold } = state;
  const formatScore = (value: number) => value.toLocaleString(locale === "zh" ? "zh-CN" : "en-US");

  return (
    <div className="app">
      <Scene state={state} />

      <div className="hud">
        <header className="brand">
          <h1>{t("brand.title")}</h1>
          <p>{t("brand.subtitle")}</p>
        </header>

        <section className="side side-left">
          <div className={`panel ${canHold ? "" : "panel-dim"}`}>
            <span className="label">{t("hud.hold")}</span>
            <div className="preview">{hold ? <MiniPiece type={hold} /> : <span className="dash">—</span>}</div>
          </div>

          <div className="panel keys">
            <span className="label">{t("hud.controls")}</span>
            <ul>
              <li>
                <kbd>←</kbd>
                <kbd>→</kbd>
                <em>{t("keys.move")}</em>
              </li>
              <li>
                <kbd>↑</kbd>
                <kbd>Z</kbd>
                <em>{t("keys.rotate")}</em>
              </li>
              <li>
                <kbd>↓</kbd>
                <em>{t("keys.softDrop")}</em>
              </li>
              <li>
                <kbd>Space</kbd>
                <em>{t("keys.hardDrop")}</em>
              </li>
              <li>
                <kbd>C</kbd>
                <em>{t("keys.hold")}</em>
              </li>
              <li>
                <kbd>P</kbd>
                <em>{t("keys.pause")}</em>
              </li>
            </ul>
          </div>
        </section>

        <section className="side side-right">
          <div className="stats">
            <div className="stat">
              <span className="label">{t("hud.score")}</span>
              <strong>{formatScore(score)}</strong>
            </div>
            <div className="stat">
              <span className="label">{t("hud.lines")}</span>
              <strong>{lines}</strong>
            </div>
            <div className="stat">
              <span className="label">{t("hud.level")}</span>
              <strong>{level}</strong>
            </div>
          </div>

          <div className="panel">
            <span className="label">{t("hud.next")}</span>
            <div className="preview preview-next">
              {queue.slice(0, 3).map((type, i) => (
                <MiniPiece key={i} type={type} cell={i === 0 ? 15 : 11} />
              ))}
            </div>
          </div>
        </section>

        <footer className="touch">
          <button onPointerDown={() => actions.hold()} aria-label={t("aria.hold")}>
            {t("touch.hold")}
          </button>
          <button onPointerDown={() => actions.rotate(-1)} aria-label={t("aria.rotateLeft")}>
            ⟲
          </button>
          <button onPointerDown={() => actions.move(-1)} aria-label={t("aria.moveLeft")}>
            ←
          </button>
          <button onPointerDown={() => actions.softDrop()} aria-label={t("aria.softDrop")}>
            ↓
          </button>
          <button onPointerDown={() => actions.move(1)} aria-label={t("aria.moveRight")}>
            →
          </button>
          <button onPointerDown={() => actions.rotate(1)} aria-label={t("aria.rotateRight")}>
            ⟳
          </button>
          <button className="wide" onPointerDown={() => actions.hardDrop()} aria-label={t("aria.hardDrop")}>
            {t("touch.drop")}
          </button>
          <button onPointerDown={() => actions.togglePause()} aria-label={t("aria.pause")}>
            Ⅱ
          </button>
        </footer>

        {status !== "playing" && (
          <div className="overlay">
            <div className="dialog">
              <h2>{status === "paused" ? t("state.paused") : t("state.over")}</h2>
              {status === "over" ? (
                <p className="result">{t("over.result", { score: formatScore(score), lines })}</p>
              ) : (
                <p className="result">{t("paused.hint")}</p>
              )}
              <button
                className="primary"
                onPointerDown={() => (status === "paused" ? actions.togglePause() : actions.start())}
              >
                {status === "paused" ? t("action.resume") : t("action.retry")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
