/** 开屏菜单：全屏月夜山水挂画 + 棋力 / 执子 / 模式选择，点击「开始对弈」进入 3D 棋局。 */
import { useEffect, useState } from "react";
import { asset } from "../asset.ts";
import { DIFFICULTY_META } from "../game/labels.ts";
import { useGame } from "../game/store.ts";
import { RED, BLACK, type Difficulty, type Mode, type Side } from "../game/types.ts";
import { Icon } from "./Icons.tsx";

export default function StartMenu() {
  const phase = useGame((s) => s.phase);
  const startGame = useGame((s) => s.startGame);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const stats = useGame((s) => s.stats);

  const [mode, setMode] = useState<Mode>("ai");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [side, setSide] = useState<Side>(RED);

  const start = () => {
    startGame({ mode, difficulty, playerSide: mode === "ai" ? side : RED });
  };

  // 从对局返回菜单时，保留上次的选择
  useEffect(() => {
    if (phase !== "menu") return;
    const s = useGame.getState();
    setMode(s.mode);
    setDifficulty(s.difficulty);
    setSide(s.playerSide);
  }, [phase]);

  // Enter 直接开局（焦点在某个选项按钮上时交给按钮自身处理，避免误触）
  useEffect(() => {
    if (phase !== "menu") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.repeat) return;
      const el = document.activeElement;
      if (el instanceof HTMLButtonElement && !el.classList.contains("start-btn")) return;
      e.preventDefault();
      start();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, mode, difficulty, side]);

  if (phase !== "menu") return null;

  const hasRecord = stats.wins + stats.losses + stats.draws > 0;

  return (
    <div
      className="menu-screen"
      style={{ backgroundImage: `url(${asset("art/backdrop.jpg")})` }}
    >
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-grain" aria-hidden="true" />

      <div className="menu-inner">
        <section className="menu-hero">
          <div className="hero-eyebrow">
            <span className="eyebrow-line" />
            <span>中国象棋 · 三维对弈</span>
          </div>
          <h1 className="hero-title">
            <span>楚河</span>
            <span>汉界</span>
          </h1>
          <div className="hero-sub">
            <span className="hero-seal" aria-hidden="true">弈</span>
            <div>
              <p className="hero-poem">一枰落子定乾坤，月下清风弈古今</p>
              <p className="hero-desc">
                紫檀棋案、黄花梨棋盘与精雕木子，在月夜棋轩中与三档棋力的 AI 手谈，或与好友同屏对坐。
              </p>
            </div>
          </div>
          <ul className="hero-features">
            <li>
              <b>三档棋力</b>
              <span>从初识规则到五层推演</span>
            </li>
            <li>
              <b>锦囊妙计</b>
              <span>每局三次 AI 支招</span>
            </li>
            <li>
              <b>完整规则</b>
              <span>将死 · 困毙 · 飞将 · 三次重复</span>
            </li>
          </ul>
        </section>

        <section className="menu-panel" aria-label="开局设置">
          <span className="panel-corner tl" />
          <span className="panel-corner tr" />
          <span className="panel-corner bl" />
          <span className="panel-corner br" />

          <header className="panel-head">
            <div>
              <span className="panel-kicker">开枰</span>
              <h2>择局落子</h2>
            </div>
            <span className="panel-stamp" aria-hidden="true">对弈</span>
          </header>

          <div className="field">
            <div className="field-label">
              <span>对弈方式</span>
            </div>
            <div className="mode-grid" role="radiogroup" aria-label="对弈方式">
              <button
                type="button"
                role="radio"
                aria-checked={mode === "ai"}
                className={`mode-card ${mode === "ai" ? "is-on" : ""}`}
                onClick={() => setMode("ai")}
              >
                <span className="mode-icon">
                  <Icon name="cpu" size={20} />
                </span>
                <span className="mode-text">
                  <b>人机对弈</b>
                  <small>挑战三档棋力 AI</small>
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === "local"}
                className={`mode-card ${mode === "local" ? "is-on" : ""}`}
                onClick={() => setMode("local")}
              >
                <span className="mode-icon">
                  <Icon name="user" size={20} />
                </span>
                <span className="mode-text">
                  <b>双人对弈</b>
                  <small>同屏轮流落子</small>
                </span>
              </button>
            </div>
          </div>

          {mode === "ai" ? (
            <>
              <div className="field">
                <div className="field-label">
                  <span>棋力对手</span>
                  <small>{DIFFICULTY_META.find((d) => d.id === difficulty)?.desc}</small>
                </div>
                <div className="diff-grid" role="radiogroup" aria-label="棋力">
                  {DIFFICULTY_META.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      role="radio"
                      aria-checked={difficulty === d.id}
                      className={`diff-card ${difficulty === d.id ? "is-on" : ""}`}
                      onClick={() => setDifficulty(d.id)}
                    >
                      <span className="diff-pips" aria-hidden="true">
                        {[0, 1, 2].map((i) => (
                          <i key={i} className={i < d.pips ? "on" : ""} />
                        ))}
                      </span>
                      <b>{d.name}</b>
                      <small>{d.tag}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <div className="field-label">
                  <span>执子</span>
                  <small>{side === RED ? "红方先行，掌握主动" : "黑方后手，后发制人"}</small>
                </div>
                <div className="side-grid" role="radiogroup" aria-label="执子">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={side === RED}
                    className={`side-card red ${side === RED ? "is-on" : ""}`}
                    onClick={() => setSide(RED)}
                  >
                    <span className="side-seal">帥</span>
                    <span>
                      <b>执红</b>
                      <small>先行</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={side === BLACK}
                    className={`side-card black ${side === BLACK ? "is-on" : ""}`}
                    onClick={() => setSide(BLACK)}
                  >
                    <span className="side-seal">將</span>
                    <span>
                      <b>执黑</b>
                      <small>后行</small>
                    </span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="local-note">
              <span className="side-seal red">帥</span>
              <p>
                <b>红方先行</b>
                <small>两位棋手轮流在同一设备上落子，共享一块棋盘。</small>
              </p>
            </div>
          )}

          <button type="button" className="start-btn" onClick={start}>
            <span className="start-btn-glow" aria-hidden="true" />
            <span className="start-btn-main">开始对弈</span>
            <span className="start-btn-sub">
              {mode === "ai"
                ? `人机 · ${DIFFICULTY_META.find((d) => d.id === difficulty)?.name} · ${side === RED ? "执红" : "执黑"}`
                : "双人同屏 · 红方先行"}
            </span>
          </button>

          <footer className="panel-foot">
            <div className="record">
              {hasRecord ? (
                <>
                  <span>
                    胜 <b>{stats.wins}</b>
                  </span>
                  <span>
                    和 <b>{stats.draws}</b>
                  </span>
                  <span>
                    负 <b>{stats.losses}</b>
                  </span>
                </>
              ) : (
                <span className="record-empty">初入棋道 · 尚无战绩</span>
              )}
            </div>
            <button
              type="button"
              className="sound-toggle"
              onClick={toggleMute}
              aria-label={muted ? "开启音效" : "静音"}
            >
              <Icon name={muted ? "mute" : "sound"} size={16} />
              <span>{muted ? "静音中" : "音效开"}</span>
            </button>
          </footer>
          <p className="panel-tip">
            左键落子 · 右键拖动旋转视角 · 滚轮缩放 · 按 Enter 直接开局
          </p>
        </section>
      </div>

      <div className="menu-footnote">
        <span>月下棋轩 · 实时 3D 渲染</span>
        <span className="vertical-poem" aria-hidden="true">棋虽小道 · 品德最尊</span>
      </div>
    </div>
  );
}
