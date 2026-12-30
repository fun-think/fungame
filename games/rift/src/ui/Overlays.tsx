/** 覆盖层：芯片三选一、事件终端、层末过渡、暂停面板、胜负结算（含广告复活）。 */
import { useState } from "react";
import { audio } from "../game/audio";
import { CHIPS, DIFFICULTIES, EVENTS, FLOORS, ROOM_META, floorDef } from "../game/config";
import { chooseChip, chooseEventOption, nextFloor, resumeRun, retryRun, reviveWithAd, setInvertY, setMuted, setSensitivity, toMenu } from "../game/session";
import { useGameStore } from "../game/store";
import type { ChipId } from "../game/types";

function ChipModal() {
  const options = useGameStore((s) => s.chipOptions);
  const room = useGameStore((s) => s.room);
  const chips = useGameStore((s) => s.chips);
  if (!options) return null;
  const counts = new Map<ChipId, number>();
  for (const c of chips) counts.set(c, (counts.get(c) ?? 0) + 1);
  return (
    <div className="overlay overlay--chips" role="dialog" aria-modal="true" aria-label="选择芯片">
      <div className="chips-modal">
        <div className="panel__eyebrow">房间 {room} 肃清 · CHOOSE A CHIP</div>
        <h2 className="chips-modal__title">选择一枚芯片</h2>
        <p className="chips-modal__sub">
          点击卡片或按 <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 选择 · 手柄十字键 <kbd>左</kbd> <kbd>上</kbd> <kbd>右</kbd> · 相同芯片可叠加
        </p>
        <div className="chip-cards">
          {options.map((id, i) => {
            const def = CHIPS[id];
            const owned = counts.get(id) ?? 0;
            return (
              <button key={id} type="button" className={`chip-card chip-card--${def.tone}`} onClick={() => chooseChip(id)}>
                <span className="chip-card__key">{i + 1}</span>
                <span className="chip-card__glyph">{def.glyph}</span>
                <span className="chip-card__name">{def.name}</span>
                <span className="chip-card__en">{def.nameEn}</span>
                <span className="chip-card__desc">{def.desc}</span>
                {owned > 0 ? <span className="chip-card__owned">已持有 ×{owned}</span> : <span className="chip-card__owned chip-card__owned--new">新芯片</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function EventModal() {
  const eventId = useGameStore((s) => s.event);
  const floor = useGameStore((s) => s.floor);
  if (!eventId) return null;
  const def = EVENTS[eventId];
  return (
    <div className="overlay overlay--chips" role="dialog" aria-modal="true" aria-label="事件终端">
      <div className={`event-modal event-modal--${def.tone}`}>
        <div className="panel__eyebrow">第 {floor} 层 · 未知终端 · EVENT</div>
        <div className="event-modal__head">
          <span className="event-modal__glyph">{def.glyph}</span>
          <div>
            <h2 className="chips-modal__title">{def.title}</h2>
            <div className="event-modal__en">{def.titleEn}</div>
          </div>
        </div>
        <p className="event-modal__body">{def.body}</p>
        <div className="event-choices">
          {def.options.map((opt, i) => (
            <button key={i} type="button" className="event-choice" onClick={() => chooseEventOption(i)}>
              <span className="chip-card__key">{i + 1}</span>
              <b>{opt.label}</b>
              <small>{opt.desc}</small>
            </button>
          ))}
        </div>
        <p className="chips-modal__sub">
          点击选项或按 <kbd>1</kbd> <kbd>2</kbd> 决定 · 手柄十字键 <kbd>左</kbd> <kbd>右</kbd>
        </p>
      </div>
    </div>
  );
}

function FloorClearModal() {
  const cleared = useGameStore((s) => s.floorClear);
  const floorTotal = useGameStore((s) => s.floorTotal);
  const score = useGameStore((s) => s.score);
  if (cleared === null) return null;
  const def = floorDef(cleared);
  const next = cleared < floorTotal ? floorDef(cleared + 1) : null;
  return (
    <div className="overlay overlay--chips" role="dialog" aria-modal="true" aria-label="楼层完成">
      <div className="floor-modal">
        <div className="panel__eyebrow">第 {cleared} 层 · {def.nameEn} CLEARED</div>
        <h2 className="chips-modal__title">第 {cleared} 层 · {def.name} 已肃清</h2>
        <p className="chips-modal__sub">
          首领已被击破 · 当前得分 <b>{score.toLocaleString()}</b> · 回复 25 生命并进入下一层
        </p>
        {next ? (
          <div className="floor-modal__next" style={{ borderColor: `${next.accent}66` }}>
            <span style={{ color: next.accent }}>{next.floor}</span>
            <div>
              <b>第 {next.floor} 层 · {next.name}</b>
              <small>{next.desc}</small>
            </div>
          </div>
        ) : null}
        <div className="panel__actions" style={{ justifyContent: "center" }}>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              audio.unlock();
              nextFloor();
            }}
          >
            {next ? `进入第 ${next.floor} 层` : "完成"} <kbd>Enter / A</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}

function PausePanel() {
  const sensitivity = useGameStore((s) => s.sensitivity);
  const invertY = useGameStore((s) => s.invertY);
  const muted = useGameStore((s) => s.muted);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const chips = useGameStore((s) => s.chips);
  const floor = useGameStore((s) => s.floor);
  const room = useGameStore((s) => s.room);
  const roomType = useGameStore((s) => s.roomType);
  const theme = FLOORS[Math.min(FLOORS.length, Math.max(1, floor)) - 1] ?? FLOORS[0];
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="暂停">
      <div className="panel panel--pause">
        <div className="panel__eyebrow">SYSTEM PAUSED</div>
        <h2 className="panel__title">已暂停</h2>
        <p className="panel__sub">
          第 {floor} 层 · {theme.name} · 房间 {room}/6（{ROOM_META[roomType].name}） · 当前视角：{cameraMode === "fps" ? "第一人称 FPS" : "第三人称 TPS"}（游戏中按 V 可随时切换）
        </p>
        {chips.length > 0 ? (
          <div className="panel__chips">
            {chips.map((id, i) => (
              <span key={i} className={`chip chip--${CHIPS[id].tone}`}>
                {CHIPS[id].glyph} {CHIPS[id].name}
              </span>
            ))}
          </div>
        ) : null}
        <div className="panel__settings">
          <label className="sens">
            鼠标灵敏度
            <input type="range" min={0.3} max={2.5} step={0.05} value={sensitivity} onChange={(e) => setSensitivity(parseFloat(e.target.value))} />
            <span>{sensitivity.toFixed(2)}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={invertY} onChange={(e) => setInvertY(e.target.checked)} />
            反转 Y 轴
          </label>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setMuted(!muted)}>
            {muted ? "🔇 音效：关" : "🔊 音效：开"}
          </button>
        </div>
        <div className="panel__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              audio.unlock();
              audio.play("ui");
              resumeRun();
            }}
          >
            继续战斗 <kbd>Esc</kbd>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              audio.unlock();
              retryRun();
            }}
          >
            重新开始
          </button>
          <button type="button" className="btn btn--ghost" onClick={toMenu}>
            返回主菜单
          </button>
        </div>
        <div className="panel__keys">
          <span>
            <kbd>WASD</kbd> 移动
          </span>
          <span>
            <kbd>左键</kbd> 射击
          </span>
          <span>
            <kbd>右键</kbd> 瞄准
          </span>
          <span>
            <kbd>R</kbd> 换弹
          </span>
          <span>
            <kbd>Shift</kbd> 冲刺
          </span>
          <span>
            <kbd>Space</kbd> 跳跃
          </span>
          <span>
            <kbd>Q</kbd> 切枪
          </span>
          <span>
            <kbd>E</kbd> 拾取 / 购买
          </span>
          <span>
            <kbd>V</kbd> 切换视角
          </span>
        </div>
      </div>
    </div>
  );
}

function ResultPanel() {
  const result = useGameStore((s) => s.result);
  const canRevive = useGameStore((s) => s.canRevive);
  const [busy, setBusy] = useState(false);
  if (!result) return null;
  const win = result.type === "victory";
  const accuracy = Math.round(result.accuracy * 100);
  const time = result.time;
  const mm = Math.floor(time / 60);
  const ss = Math.floor(time % 60)
    .toString()
    .padStart(2, "0");
  const diff = DIFFICULTIES[Math.min(3, Math.max(1, result.difficulty)) - 1] ?? DIFFICULTIES[0];
  const onRevive = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await reviveWithAd();
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="结算">
      <div className={`panel panel--result${win ? " is-win" : " is-lose"}`}>
        <div className="panel__eyebrow">
          {win ? "RIFT CORE SILENCED · ALL FLOORS CLEARED" : `SIGNAL LOST · FLOOR ${result.floor}`}
        </div>
        <h2 className="panel__title">{win ? "裂隙肃清" : "突袭失败"}</h2>
        <p className="panel__sub">
          {win
            ? `三位首领全部击破 —— ${diff.name}难度通关，裂隙暂时沉寂。`
            : `你在第 ${result.floor} 层的第 ${result.room} 个房间倒下了，换一种武器词缀或芯片组合再试一次。`}
        </p>
        <div className="panel__record-row">
          {result.newBest ? <div className="panel__record">★ 新纪录！</div> : null}
          <div className="panel__cores">
            ✦ 核心 <b>+{result.coresGained}</b>
          </div>
          {result.revived ? <div className="panel__revived">已使用复活</div> : null}
        </div>
        <div className="result-grid">
          <div className="result-grid__cell result-grid__cell--main">
            <span>得分</span>
            <b>{result.score.toLocaleString()}</b>
            <em>
              最高 {result.best.toLocaleString()} · 难度 {diff.name}
            </em>
          </div>
          <div className="result-grid__cell">
            <span>击杀</span>
            <b>{result.kills}</b>
          </div>
          <div className="result-grid__cell">
            <span>爆头</span>
            <b>{result.headshots}</b>
          </div>
          <div className="result-grid__cell">
            <span>命中率</span>
            <b>{accuracy}%</b>
          </div>
          <div className="result-grid__cell">
            <span>用时</span>
            <b>
              {mm}:{ss}
            </b>
          </div>
          <div className="result-grid__cell">
            <span>到达</span>
            <b>
              {result.floor}层 · {result.room}/6
            </b>
          </div>
        </div>
        {result.chips.length > 0 ? (
          <div className="result-chips">
            <span className="result-chips__label">芯片构筑</span>
            <div className="result-chips__list">
              {result.chips.map((id, i) => (
                <span key={i} className={`chip chip--${CHIPS[id].tone}`}>
                  {CHIPS[id].glyph} {CHIPS[id].name}
                </span>
              ))}
            </div>
          </div>
        ) : null}
        <div className="panel__actions">
          {!win && canRevive ? (
            <button type="button" className="btn btn--revive" disabled={busy} onClick={onRevive}>
              {busy ? "广告播放中…" : "📺 看广告复活（本局一次）"}
            </button>
          ) : null}
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              audio.unlock();
              retryRun();
            }}
          >
            再来一次 <kbd>R</kbd>
          </button>
          <button type="button" className="btn btn--ghost" onClick={toMenu}>
            返回主菜单 <kbd>Space</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const chipOptions = useGameStore((s) => s.chipOptions);
  const eventId = useGameStore((s) => s.event);
  const floorClear = useGameStore((s) => s.floorClear);
  if (phase === "paused") return <PausePanel />;
  if (phase === "over") return <ResultPanel />;
  if (phase === "playing" && floorClear !== null) return <FloorClearModal />;
  if (phase === "playing" && eventId) return <EventModal />;
  if (phase === "playing" && chipOptions) return <ChipModal />;
  return null;
}
