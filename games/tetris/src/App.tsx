import { useEffect } from "react";
import Scene from "./three/Scene";
import { useGame } from "./game/useGame";
import type { TetrisEngine } from "./game/engine";
import { unlockAudio } from "./game/audio";
import { COLORS, SHAPES, shapeCells, type PieceType } from "./game/pieces";

function useControls(engine: TetrisEngine) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      switch (e.code) {
        case "ArrowLeft":
          e.preventDefault();
          engine.move(-1);
          break;
        case "ArrowRight":
          e.preventDefault();
          engine.move(1);
          break;
        case "ArrowDown":
          e.preventDefault();
          engine.softDrop();
          break;
        case "ArrowUp":
        case "KeyX":
          e.preventDefault();
          engine.rotate(1);
          break;
        case "KeyZ":
        case "ControlLeft":
          e.preventDefault();
          engine.rotate(-1);
          break;
        case "Space":
          e.preventDefault();
          engine.hardDrop();
          break;
        case "KeyC":
        case "ShiftLeft":
          engine.hold();
          break;
        case "KeyP":
        case "Escape":
          engine.togglePause();
          break;
        case "KeyR":
          engine.start();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine]);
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
  useControls(engine);

  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  const { status, score, lines, level, hold, queue, canHold } = state;

  return (
    <div className="app">
      <Scene state={state} />

      <div className="hud">
        <header className="brand">
          <h1>CUBEFALL</h1>
          <p>3D BLOCK DROP</p>
        </header>

        <section className="side side-left">
          <div className={`panel ${canHold ? "" : "panel-dim"}`}>
            <span className="label">HOLD</span>
            <div className="preview">{hold ? <MiniPiece type={hold} /> : <span className="dash">—</span>}</div>
          </div>

          <div className="panel keys">
            <span className="label">操作</span>
            <ul>
              <li>
                <kbd>←</kbd>
                <kbd>→</kbd>
                <em>移动</em>
              </li>
              <li>
                <kbd>↑</kbd>
                <kbd>Z</kbd>
                <em>旋转</em>
              </li>
              <li>
                <kbd>↓</kbd>
                <em>软降</em>
              </li>
              <li>
                <kbd>Space</kbd>
                <em>硬降</em>
              </li>
              <li>
                <kbd>C</kbd>
                <em>暂存</em>
              </li>
              <li>
                <kbd>P</kbd>
                <em>暂停</em>
              </li>
            </ul>
          </div>
        </section>

        <section className="side side-right">
          <div className="stats">
            <div className="stat">
              <span className="label">SCORE</span>
              <strong>{score.toLocaleString()}</strong>
            </div>
            <div className="stat">
              <span className="label">LINES</span>
              <strong>{lines}</strong>
            </div>
            <div className="stat">
              <span className="label">LEVEL</span>
              <strong>{level}</strong>
            </div>
          </div>

          <div className="panel">
            <span className="label">NEXT</span>
            <div className="preview preview-next">
              {queue.slice(0, 3).map((type, i) => (
                <MiniPiece key={i} type={type} cell={i === 0 ? 15 : 11} />
              ))}
            </div>
          </div>
        </section>

        <footer className="touch">
          <button onPointerDown={() => engine.hold()}>HOLD</button>
          <button onPointerDown={() => engine.rotate(-1)}>⟲</button>
          <button onPointerDown={() => engine.move(-1)}>←</button>
          <button onPointerDown={() => engine.softDrop()}>↓</button>
          <button onPointerDown={() => engine.move(1)}>→</button>
          <button onPointerDown={() => engine.rotate(1)}>⟳</button>
          <button className="wide" onPointerDown={() => engine.hardDrop()}>
            DROP
          </button>
          <button onPointerDown={() => engine.togglePause()}>Ⅱ</button>
        </footer>

        {status !== "playing" && (
          <div className="overlay">
            <div className="dialog">
              <h2>{status === "paused" ? "已暂停" : "游戏结束"}</h2>
              {status === "over" ? (
                <p className="result">
                  得分 <strong>{score.toLocaleString()}</strong> · 消除 {lines} 行
                </p>
              ) : (
                <p className="result">按 P 或下方按钮继续</p>
              )}
              <button
                className="primary"
                onPointerDown={() => (status === "paused" ? engine.togglePause() : engine.start())}
              >
                {status === "paused" ? "继续游戏" : "再来一局"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
