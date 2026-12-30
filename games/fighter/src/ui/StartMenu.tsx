/** 开屏主菜单：ComfyUI 主视觉 + 斗士选择 + 难度/模式 + 操作速查 */
import { audio } from "../game/audio";
import { DIFFICULTY_LABEL, DIFFICULTY_ORDER, FIGHTERS } from "../game/constants";
import { startMatch, toggleMuted } from "../game/session";
import { useGameStore } from "../game/store";
import type { Difficulty, FighterId } from "../game/types";
import { ART } from "../scene/assets";
import { ArrowRightIcon, BoltIcon, CpuIcon, FlameIcon, ShieldIcon, SoundIcon, SwordIcon, TrophyIcon, UsersIcon } from "./icons";

const STAT_LABEL: Record<keyof typeof FIGHTERS.yan.stats, string> = { power: "力量", speed: "速度", qi: "气功", defense: "防御" };

function FighterCard({ id, selected, side, onPick }: { id: FighterId; selected: boolean; side: "p1" | "p2"; onPick?: () => void }) {
  const f = FIGHTERS[id];
  const Icon = f.element === "fire" ? FlameIcon : BoltIcon;
  const portrait = id === "yan" ? ART.portraitYan : ART.portraitLei;
  return (
    <button
      type="button"
      className={`fighter-card element-${f.element} ${selected ? "selected" : ""}`}
      onClick={() => { if (onPick) { audio.unlock(); audio.sfx("ui_select"); onPick(); } }}
      aria-pressed={selected}
      style={{ ["--accent" as string]: f.accent, ["--accent2" as string]: f.accent2 }}
    >
      <div className="fc-art" style={{ backgroundImage: `url(${portrait})` }}>
        <span className="fc-tag">{side === "p1" ? "PLAYER 1" : "RIVAL"}</span>
        <span className="fc-elem"><Icon size={15} /> {f.element === "fire" ? "烈焰" : "惊雷"}</span>
      </div>
      <div className="fc-body">
        <div className="fc-name-row">
          <div>
            <div className="fc-name">{f.name}</div>
            <div className="fc-en">{f.en}</div>
          </div>
          <div className="fc-title">{f.title}</div>
        </div>
        <div className="fc-stats">
          {(Object.keys(f.stats) as (keyof typeof f.stats)[]).map((k) => (
            <div className="fc-stat" key={k}>
              <span>{STAT_LABEL[k]}</span>
              <div className="fc-pips">{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n <= f.stats[k] ? "on" : ""} />)}</div>
            </div>
          ))}
        </div>
        <p className="fc-quote">“{f.quote}”</p>
      </div>
      <span className="fc-check">{selected ? "已选择" : "点击选择"}</span>
    </button>
  );
}

export function StartMenu() {
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const mode = useGameStore((s) => s.mode);
  const difficulty = useGameStore((s) => s.difficulty);
  const playerId = useGameStore((s) => s.playerId);
  const opponentId = useGameStore((s) => s.opponentId);
  const setConfig = useGameStore((s) => s.setConfig);

  const pickFighter = (id: FighterId) => {
    setConfig({ playerId: id, opponentId: id === "yan" ? "lei" : "yan" });
  };
  const pickDifficulty = (d: Difficulty) => {
    audio.unlock();
    audio.sfx("ui");
    setConfig({ difficulty: d });
  };
  const pickMode = (m: "cpu" | "2p") => {
    audio.unlock();
    audio.sfx("ui");
    setConfig({ mode: m });
  };
  const launch = () => {
    audio.unlock();
    audio.sfx("ui_select");
    startMatch();
  };

  const p1 = FIGHTERS[playerId];
  const p2 = FIGHTERS[opponentId];

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${ART.keyart})` }}>
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-embers" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} style={{ left: `${6 + ((i * 41) % 88)}%`, top: `${20 + ((i * 57) % 68)}%`, animationDelay: `${(i * 0.63) % 5}s`, animationDuration: `${4 + (i % 5) * 0.9}s`, ["--c" as string]: i % 2 === 0 ? "#ffb347" : "#5fe6ff" }} />
        ))}
      </div>

      <header className="menu-top">
        <div className="brand-chip">
          <span className="brand-dot" />
          <span>FUNGAME 原创 · 3D 街机格斗</span>
        </div>
        <div className="menu-top-right">
          <div className="best-chip">
            <TrophyIcon size={16} />
            <span className="best-label">最高分</span>
            <b>{best > 0 ? best.toLocaleString("en-US") : "—"}</b>
          </div>
          <button type="button" className="icon-btn" onClick={() => { audio.unlock(); toggleMuted(); }} aria-label={muted ? "开启音效" : "静音"} title={muted ? "开启音效 [M]" : "静音 [M]"}>
            <SoundIcon muted={muted} size={18} />
          </button>
        </div>
      </header>

      <main className="menu-grid">
        <section className="menu-hero">
          <div className="hero-kicker"><span className="kicker-line" /><span>龙港擂台 · 黄昏宿命对决</span></div>
          <h1 className="hero-title" aria-label="焰雷对决 BLAZE & THUNDER">
            <span className="title-cn">焰雷</span>
            <span className="title-cn title-vs">对决</span>
            <span className="title-burst" aria-hidden="true">✦</span>
          </h1>
          <p className="hero-en"><span className="en-fire">BLAZE</span> <em>&amp;</em> <span className="en-thunder">THUNDER</span> <small>3D</small></p>
          <p className="hero-desc">
            烈焰拳豪 <b className="fire">凌焰</b> 对决 惊雷腿姬 <b className="thunder">苍雷</b>。轻重拳脚、下段扫堂、对空升龙、气功波，还有满气释放的
            <span className="hl">超必杀连打</span>！三档 AI 或本地双人，三局两胜制霸黄昏擂台。
          </p>

          <div className="feature-row">
            <div className="feature-chip tone-fire"><FlameIcon size={18} /><span><b>凌焰</b><small>烈焰掌 · 炎龙升天</small></span></div>
            <div className="feature-chip tone-thunder"><BoltIcon size={18} /><span><b>苍雷</b><small>苍雷破 · 惊雷升龙</small></span></div>
            <div className="feature-chip tone-gold"><SwordIcon size={18} /><span><b>连段取消</b><small>轻拳→重拳→必杀</small></span></div>
            <div className="feature-chip tone-violet"><ShieldIcon size={18} /><span><b>攻防博弈</b><small>下段 / 跳跃 / 防御</small></span></div>
          </div>

          <div className="menu-actions">
            <button type="button" className="cta" onClick={launch}>
              <span className="cta-glow" aria-hidden="true" />
              <span className="cta-main"><SwordIcon size={22} /> 开始对决</span>
              <span className="cta-sub">PRESS ENTER · BEST OF 3</span>
              <ArrowRightIcon className="cta-arrow" size={22} />
            </button>
            <div className="menu-quickkeys">
              <span><kbd>A</kbd><kbd>D</kbd> 移动</span>
              <span><kbd>W</kbd> 跳</span>
              <span><kbd>S</kbd> 蹲</span>
              <span><kbd>J</kbd><kbd>K</kbd><kbd>L</kbd> 拳脚</span>
              <span><kbd>空格</kbd> 气功</span>
              <span><kbd>U</kbd> 升龙</span>
              <span><kbd>I</kbd> 超杀</span>
              <span><kbd>Shift</kbd> 防御</span>
            </div>
          </div>
        </section>

        <section className="menu-panel">
          <div className="panel-head">
            <div>
              <h2>选择你的斗士</h2>
              <p>单人对战中，对手会自动使用另一位斗士</p>
            </div>
            <span className="panel-vs"><b className="fire">{p1.name}</b> <em>VS</em> <b className="thunder">{p2.name}</b></span>
          </div>

          <div className="fighter-grid">
            <FighterCard id="yan" selected={playerId === "yan"} side="p1" onPick={() => pickFighter("yan")} />
            <FighterCard id="lei" selected={playerId === "lei"} side="p1" onPick={() => pickFighter("lei")} />
          </div>

          <div className="option-rows">
            <div className="option-row">
              <span className="option-label">对战模式</span>
              <div className="seg-group">
                <button type="button" className={`seg-btn ${mode === "cpu" ? "active" : ""}`} onClick={() => pickMode("cpu")}><CpuIcon size={16} /> 单人对战</button>
                <button type="button" className={`seg-btn ${mode === "2p" ? "active" : ""}`} onClick={() => pickMode("2p")}><UsersIcon size={16} /> 本地双人</button>
              </div>
            </div>
            <div className={`option-row ${mode === "2p" ? "dim" : ""}`}>
              <span className="option-label">对手难度</span>
              <div className="seg-group diff-group">
                {DIFFICULTY_ORDER.map((d) => (
                  <button key={d} type="button" disabled={mode === "2p"} className={`seg-btn diff-${d} ${difficulty === d && mode === "cpu" ? "active" : ""}`} onClick={() => pickDifficulty(d)} title={DIFFICULTY_LABEL[d].desc}>
                    {DIFFICULTY_LABEL[d].name}
                  </button>
                ))}
              </div>
            </div>
            <p className="option-hint">
              {mode === "cpu" ? <><b>{DIFFICULTY_LABEL[difficulty].name}</b> · {DIFFICULTY_LABEL[difficulty].desc}（胜利额外 +{DIFFICULTY_LABEL[difficulty].bonus} 分）</> : <>双人同屏：P1 用 <kbd>A</kbd><kbd>D</kbd><kbd>W</kbd><kbd>S</kbd> + <kbd>J</kbd><kbd>K</kbd><kbd>L</kbd><kbd>空格</kbd><kbd>U</kbd><kbd>I</kbd>，P2 用方向键 + 小键盘 <kbd>1</kbd><kbd>2</kbd><kbd>3</kbd><kbd>5</kbd><kbd>4</kbd><kbd>6</kbd><kbd>0</kbd>；也支持双人手柄。</>}
            </p>
          </div>

          <button type="button" className="cta cta-panel" onClick={launch}>
            <span className="cta-glow" aria-hidden="true" />
            <span className="cta-main"><FlameIcon size={20} /> {mode === "2p" ? "双人对决" : `挑战${p2.name}`}</span>
            <span className="cta-sub">{mode === "2p" ? "LOCAL VERSUS · BEST OF 3" : `${DIFFICULTY_LABEL[difficulty].en} CPU · BEST OF 3`}</span>
            <ArrowRightIcon className="cta-arrow" size={20} />
          </button>
        </section>
      </main>

      <footer className="menu-foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI Z-IMAGE → TRELLIS.2</span>
        <span>ACE-STEP 1.5</span>
        <span>IK 程序化骨骼动画</span>
      </footer>
    </div>
  );
}
