/** 叠加层：回合横幅、超必杀切入、KO 闪屏、暂停菜单与结算面板 */
import { DIFFICULTY_LABEL, FIGHTERS, KEY_HINTS, P2_KEY_HINTS } from "../game/constants";
import { retryMatch, setMuted, startMatch, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { ART } from "../scene/assets";
import { BoltIcon, FlameIcon, HomeIcon, PauseIcon, PlayIcon, RestartIcon, SoundIcon, TrophyIcon } from "./icons";

export function BannerLayer() {
  const banner = useGameStore((s) => s.banner);
  if (!banner) return null;
  return (
    <div key={banner.id} className={`banner banner-${banner.kind}`} aria-live="polite">
      <div className="banner-text" data-text={banner.text}>{banner.text}</div>
      {banner.sub ? <div className="banner-sub">{banner.sub}</div> : null}
    </div>
  );
}

export function CutInLayer() {
  const cutIn = useGameStore((s) => s.cutIn);
  if (!cutIn) return null;
  const f = FIGHTERS[cutIn.fighter];
  const portrait = cutIn.fighter === "yan" ? ART.portraitYan : ART.portraitLei;
  const Icon = f.element === "fire" ? FlameIcon : BoltIcon;
  return (
    <div key={cutIn.id} className={`cutin cutin-${f.element} cutin-${cutIn.side === 0 ? "left" : "right"}`} style={{ ["--accent" as string]: f.accent, ["--accent2" as string]: f.accent2 }}>
      <div className="cutin-bg" aria-hidden="true" />
      <div className="cutin-lines" aria-hidden="true" />
      <div className="cutin-portrait" style={{ backgroundImage: `url(${portrait})` }} />
      <div className="cutin-text">
        <div className="cutin-kicker"><Icon size={18} /> 超必杀 <span>SUPER ART</span></div>
        <div className="cutin-name">{f.superName}</div>
        <div className="cutin-en">{f.superNameEn}</div>
        <div className="cutin-user">{f.name} · {f.en}</div>
      </div>
    </div>
  );
}

export function FlashLayer() {
  const flash = useGameStore((s) => s.flash);
  if (!flash) return null;
  return <div key={flash.id} className={`screen-flash flash-${flash.kind}`} aria-hidden="true" />;
}

function KeyRow({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="key-row">
      <span className="key-row-keys">{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>
      <span className="key-row-label">{label}</span>
    </div>
  );
}

export function PauseOverlay() {
  const phase = useGameStore((s) => s.phase);
  const muted = useGameStore((s) => s.muted);
  const mode = useGameStore((s) => s.mode);
  const difficulty = useGameStore((s) => s.difficulty);
  const playerId = useGameStore((s) => s.playerId);
  const opponentId = useGameStore((s) => s.opponentId);
  if (phase !== "paused") return null;
  const p1 = FIGHTERS[playerId];
  const p2 = FIGHTERS[opponentId];
  return (
    <div className="overlay pause-overlay">
      <div className="pause-card">
        <div className="pause-head">
          <span className="pause-kicker">PAUSED</span>
          <h2>暂停</h2>
          <p>{p1.name} vs {p2.name} · {mode === "cpu" ? `${DIFFICULTY_LABEL[difficulty].name}难度` : "本地双人"} · 三局两胜</p>
        </div>
        <div className="pause-actions">
          <button type="button" className="btn primary" onClick={() => togglePause()}><PlayIcon size={18} /> 继续对决 <kbd>Enter</kbd></button>
          <button type="button" className="btn" onClick={() => { togglePause(); retryMatch(); }}><RestartIcon size={18} /> 重新开始 <kbd>R</kbd></button>
          <button type="button" className="btn" onClick={() => setMuted(!muted)}><SoundIcon muted={muted} size={18} /> {muted ? "开启音效" : "静音"} <kbd>M</kbd></button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}><HomeIcon size={18} /> 返回主菜单 <kbd>Esc</kbd></button>
        </div>
        <div className="pause-controls">
          <div className="controls-col">
            <h3><span className="pc-dot p1" /> 玩家 1 · {p1.name}</h3>
            {KEY_HINTS.map((h) => <KeyRow key={h.label} keys={h.keys} label={h.label} />)}
            <p className="controls-note">连段：轻拳命中后接重拳 / 腿法，再取消成必杀或超必杀。向后拉也可以防御；蹲防挡下段，站防挡跳跃攻击。</p>
          </div>
          <div className="controls-col">
            {mode === "2p" ? (
              <>
                <h3><span className="pc-dot p2" /> 玩家 2 · {p2.name}</h3>
                {P2_KEY_HINTS.map((h) => <KeyRow key={h.label} keys={h.keys} label={h.label} />)}
              </>
            ) : (
              <>
                <h3><span className="pc-dot pad" /> 手柄与触屏</h3>
                <KeyRow keys={["左摇杆", "十字键"]} label="移动 / 跳跃 / 下蹲" />
                <KeyRow keys={["X", "Y", "B"]} label="轻拳 / 重拳 / 腿法" />
                <KeyRow keys={["A"]} label="必杀·气功波" />
                <KeyRow keys={["RB"]} label="升龙破（对空）" />
                <KeyRow keys={["RT"]} label="超必杀（满气）" />
                <KeyRow keys={["LB", "LT"]} label="防御" />
                <KeyRow keys={["Start"]} label="暂停" />
                <p className="controls-note">触屏设备：左下方向键移动/跳跃/下蹲，右下六个按钮出招；按住“后”或下蹲可防御。</p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResultOverlay() {
  const phase = useGameStore((s) => s.phase);
  const result = useGameStore((s) => s.result);
  const resultReady = useGameStore((s) => s.resultReady);
  const mode = useGameStore((s) => s.mode);
  if (phase !== "over" || !result || !resultReady) return null;
  const winId = result.winner === 0 ? result.playerId : result.opponentId;
  const winF = FIGHTERS[winId];
  const face = winId === "yan" ? ART.faceYan : ART.faceLei;
  const Icon = winF.element === "fire" ? FlameIcon : BoltIcon;
  const title = mode === "2p"
    ? `${result.winner === 0 ? "P1" : "P2"} ${winF.name} 获胜`
    : result.playerWon ? "胜 利" : "败 北";
  const subtitle = mode === "2p"
    ? `${winF.en} WINS · ${result.roundsWon[0]} : ${result.roundsWon[1]}`
    : result.playerWon
      ? `YOU WIN · ${result.roundsWon[0]} : ${result.roundsWon[1]}`
      : `YOU LOSE · ${result.roundsWon[0]} : ${result.roundsWon[1]}`;

  return (
    <div className={`overlay result-overlay ${result.playerWon ? "is-win" : "is-lose"}`}>
      <div className="result-card" style={{ ["--accent" as string]: winF.accent, ["--accent2" as string]: winF.accent2 }}>
        <div className="result-top">
          <div className="result-face" style={{ backgroundImage: `url(${face})` }}>
            <span className="result-face-tag"><Icon size={15} /> {winF.name} · {winF.en}</span>
          </div>
          <div className="result-heading">
            <div className="result-kicker">{result.perfect ? "★ PERFECT VICTORY ★" : "MATCH RESULT"}</div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
            <div className="result-score-row">
              <span className="result-score-label">{mode === "2p" ? "胜者得分" : "本局得分"}</span>
              <b className="result-score">{result.score.toLocaleString("en-US")}</b>
            </div>
            {result.perfect ? <span className="perfect-badge">无伤完胜 PERFECT +800</span> : null}
          </div>
        </div>

        <div className="result-stats">
          <div><span>回合比分</span><b>{result.roundsWon[0]} : {result.roundsWon[1]}</b></div>
          <div><span>最高连击</span><b>{result.maxCombo} HITS</b></div>
          <div><span>{mode === "2p" ? "P1 造成伤害" : "造成伤害"}</span><b>{result.damageDealt}</b></div>
          <div><span>剩余体力</span><b>{result.hpLeft}</b></div>
          <div><span>用时</span><b>{result.timeUsed}s</b></div>
          <div><span>{mode === "cpu" ? "对手难度" : "对战模式"}</span><b>{mode === "cpu" ? `${DIFFICULTY_LABEL[result.difficulty].name} +${DIFFICULTY_LABEL[result.difficulty].bonus}` : "本地双人"}</b></div>
        </div>

        <div className="result-actions">
          <button type="button" className="btn primary big" onClick={() => startMatch()}><RestartIcon size={19} /> 再战一场 <kbd>Enter</kbd></button>
          <button type="button" className="btn" onClick={() => toMenu()}><HomeIcon size={18} /> 更换斗士 / 主菜单 <kbd>Esc</kbd></button>
        </div>
        <div className="result-foot"><TrophyIcon size={15} /> {mode === "2p" ? "本地双人友谊赛 · 三局两胜" : "分数已提交 · 挑战更高难度可获得额外加分"}</div>
      </div>
    </div>
  );
}

export { PauseIcon };
