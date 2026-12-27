import { useEffect, useState } from "react";
import { useGameStore } from "../game/store";
import type { Settings } from "../game/types";

interface ScreensProps {
  onStart: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  lockError: string | null;
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function SettingsPanel({ onClose }: { onClose: () => void }) {
  const settings = useGameStore((state) => state.settings);
  const setSettings = useGameStore((state) => state.setSettings);

  const update = (patch: Partial<Settings>) => setSettings(patch);

  return (
    <div className="settings-panel">
      <div className="panel-heading">
        <div>
          <div className="eyebrow">SYSTEM CONFIG</div>
          <h2>设置</h2>
        </div>
        <button className="icon-button" onClick={onClose} aria-label="关闭设置">
          CLOSE
        </button>
      </div>
      <div className="settings-grid">
        <label className="setting-row">
          <span>鼠标灵敏度</span>
          <span className="setting-value">{settings.sensitivity.toFixed(2)}</span>
          <input
            type="range"
            min="0.2"
            max="2"
            step="0.05"
            value={settings.sensitivity}
            onChange={(event) => update({ sensitivity: Number(event.target.value) })}
          />
        </label>
        <label className="setting-row">
          <span>视野 FOV</span>
          <span className="setting-value">{settings.fov}</span>
          <input
            type="range"
            min="70"
            max="90"
            step="1"
            value={settings.fov}
            onChange={(event) => update({ fov: Number(event.target.value) })}
          />
        </label>
        <label className="setting-row">
          <span>主音量</span>
          <span className="setting-value">{settings.masterVolume}</span>
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={settings.masterVolume}
            onChange={(event) => update({ masterVolume: Number(event.target.value) })}
          />
        </label>
        <label className="setting-row checkbox-row">
          <span>Y 轴反转</span>
          <input
            type="checkbox"
            checked={settings.invertY}
            onChange={(event) => update({ invertY: event.target.checked })}
          />
        </label>
        <label className="setting-row checkbox-row">
          <span>镜头晃动</span>
          <input
            type="checkbox"
            checked={settings.cameraShake}
            onChange={(event) => update({ cameraShake: event.target.checked })}
          />
        </label>
      </div>
      <div className="settings-footer">
        设置立即生效并自动保存。按 Esc 返回游戏菜单。
      </div>
    </div>
  );
}

function ControlsPanel() {
  return (
    <div className="controls-panel">
      <div className="controls-title">操作说明</div>
      <div className="control-row"><span>移动</span><b>W A S D</b></div>
      <div className="control-row"><span>视角</span><b>鼠标</b></div>
      <div className="control-row"><span>射击 / 瞄准</span><b>左键 / 右键</b></div>
      <div className="control-row"><span>换弹</span><b>R</b></div>
      <div className="control-row"><span>切换武器</span><b>1 2 3 / 滚轮</b></div>
      <div className="control-row"><span>冲刺 / 跳跃</span><b>Shift / Space</b></div>
      <div className="control-row"><span>暂停</span><b>Esc</b></div>
      <div className="gamepad-hint">
        手柄：左/右摇杆移动视角 · RT/LT 射击瞄准 · A 跳跃 · X 换弹 · Y 切枪 · LB 冲刺 · Start 暂停
        <br />
        首次进入需鼠标点击一次以获取鼠标锁定并启用音频；之后可完全使用手柄。
      </div>
    </div>
  );
}

export function Screens({ onStart, onResume, onRestart, onReturnTitle, lockError }: ScreensProps) {
  const phase = useGameStore((state) => state.phase);
  const result = useGameStore((state) => state.result);
  const bestScore = useGameStore((state) => state.bestScore);
  const score = useGameStore((state) => state.score);
  const countdownValue = useGameStore((state) => state.countdownValue);
  const stats = useGameStore((state) => state.stats);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  useEffect(() => {
    setSettingsOpen(false);
    setConfirmExit(false);
  }, [phase]);

  useEffect(() => {
    if (!settingsOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [settingsOpen]);

  if (phase === "playing" || phase === "results") {
    if (settingsOpen) {
      return (
        <div className="screen settings-screen">
          <SettingsPanel onClose={() => setSettingsOpen(false)} />
        </div>
      );
    }
  }

  // 入口页：标题、简介、最高分、操作说明常驻，点击「进入仓库」后原地切到 3-2-1 倒计时
  if (phase === "title" || phase === "countdown") {
    if (settingsOpen) {
      return (
        <div className="screen settings-screen">
          <SettingsPanel onClose={() => setSettingsOpen(false)} />
        </div>
      );
    }
    const counting = phase === "countdown";
    return (
      <div className={`screen entry-screen ${counting ? "is-counting" : ""}`}>
        <div className="title-grid-overlay" />
        <div className="title-content">
          {counting && (
            <div className="entry-countdown" aria-live="polite">
              <div className="countdown-label">进入仓库</div>
              <div key={countdownValue} className="countdown-value">
                {countdownValue > 0 ? countdownValue : "GO"}
              </div>
            </div>
          )}
          <div className="title-eyebrow">SECTOR 07 // NIGHT SHIFT</div>
          <h1 className="game-title">
            LAST <span>SHIFT</span>
          </h1>
          <div className="game-subtitle">最后一班</div>
          <p className="title-copy">
            仓库防线已失守。利用掩体、武器与地形，撑过十轮失控机械的进攻。
          </p>
          {!counting && (
            <>
              <div className="title-actions">
                <button className="primary-button" onClick={onStart}>
                  进入仓库
                </button>
                <button className="secondary-button" onClick={() => setSettingsOpen(true)}>
                  设置
                </button>
              </div>
              {lockError && <div className="lock-error">{lockError}</div>}
            </>
          )}
          <div className="title-meta">
            <div>
              <div className="eyebrow">BEST SCORE</div>
              <div className="best-score">{bestScore.toLocaleString("en-US")}</div>
            </div>
            <ControlsPanel />
          </div>
        </div>
        {!counting && <div className="scanlines" />}
      </div>
    );
  }

  if (phase === "paused") {
    if (settingsOpen) {
      return (
        <div className="screen settings-screen">
          <SettingsPanel onClose={() => setSettingsOpen(false)} />
        </div>
      );
    }
    return (
      <div className="screen pause-screen">
        <div className="pause-panel">
          <div className="eyebrow">SHIFT SUSPENDED</div>
          <h2>暂 停</h2>
          <div className="pause-stats">
            <span>生命 {Math.ceil(useGameStore.getState().health)}</span>
            <span>得分 {score.toLocaleString("en-US")}</span>
          </div>
          {confirmExit ? (
            <div className="confirm-block">
              <div className="confirm-text">放弃本局并返回标题？</div>
              <div className="pause-actions">
                <button className="danger-button" onClick={onReturnTitle}>确认放弃</button>
                <button className="secondary-button" onClick={() => setConfirmExit(false)}>继续游戏</button>
              </div>
            </div>
          ) : (
            <div className="pause-actions">
              <button className="primary-button" onClick={onResume}>继续</button>
              <button className="secondary-button" onClick={() => setSettingsOpen(true)}>设置</button>
              <button className="ghost-button" onClick={() => setConfirmExit(true)}>返回标题</button>
            </div>
          )}
          {lockError && <div className="lock-error">{lockError}</div>}
          <div className="pause-hint">
            鼠标玩家点击「继续」重新锁定鼠标；手柄玩家按 Start 直接继续。
          </div>
        </div>
      </div>
    );
  }

  if (phase === "results") {
    const victory = result === "victory";
    const accuracy = stats.shotsFired > 0 ? ((stats.shotsHit / stats.shotsFired) * 100).toFixed(1) : "0.0";
    return (
      <div className={`screen results-screen ${victory ? "victory" : "defeat"}`}>
        <div className="results-panel">
          <div className="results-kicker">{victory ? "SECTOR SECURED" : "SIGNAL LOST"}</div>
          <h2>{victory ? "防线守住了" : "防线失守"}</h2>
          <p className="results-copy">
            {victory
              ? "最后一波机械单位已被清除。记录归档，下一次班次仍会到来。"
              : "生命信号中断。仓库里只剩下机械运转的回声。"}
          </p>
          <div className="result-score">
            <span className="eyebrow">FINAL SCORE</span>
            <strong>{score.toLocaleString("en-US")}</strong>
            <span className="best-line">历史最高 {Math.max(bestScore, score).toLocaleString("en-US")}</span>
          </div>
          <div className="result-stats">
            <div><span>存活时间</span><b>{formatTime(stats.elapsedSeconds)}</b></div>
            <div><span>击杀</span><b>{stats.kills}</b></div>
            <div><span>爆头击杀</span><b>{stats.headshotKills}</b></div>
            <div><span>命中率</span><b>{accuracy}%</b></div>
          </div>
          {lockError && <div className="lock-error">{lockError}</div>}
          <div className="results-actions">
            <button className="primary-button" onClick={onRestart}>再次进入</button>
            <button className="secondary-button" onClick={onReturnTitle}>返回标题</button>
          </div>
          <div className="gamepad-hint">手柄玩家按 Start 重新进入。</div>
        </div>
      </div>
    );
  }

  return null;
}
