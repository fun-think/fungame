import { isTouchDevice } from "@fungame/game-sdk";
import { MAG_SIZE, MAX_HP, useGameStore } from "../store/gameStore";
import { initAudio } from "../game/audio";

function lockPointer() {
  // 触屏设备不支持 Pointer Lock，由 Player 里的虚拟摇杆 / 拖动视角接管
  if (isTouchDevice()) return;
  const canvas = document.querySelector("canvas");
  if (!canvas) return;
  Promise.resolve(canvas.requestPointerLock()).catch(() => {});
}

export function HUD() {
  const phase = useGameStore((state) => state.phase);
  const hp = useGameStore((state) => state.hp);
  const ammo = useGameStore((state) => state.ammo);
  const reloading = useGameStore((state) => state.reloading);
  const score = useGameStore((state) => state.score);
  const wave = useGameStore((state) => state.wave);
  const kills = useGameStore((state) => state.kills);
  const enemiesLeft = useGameStore((state) => state.enemiesLeft);
  const banner = useGameStore((state) => state.banner);
  const bannerId = useGameStore((state) => state.bannerId);
  const hitMarkerId = useGameStore((state) => state.hitMarkerId);
  const headshotMarkerId = useGameStore((state) => state.headshotMarkerId);
  const damageId = useGameStore((state) => state.damageId);
  const muted = useGameStore((state) => state.muted);
  const weapon = useGameStore((state) => state.weapon);
  const start = useGameStore((state) => state.start);
  const resume = useGameStore((state) => state.resume);
  const toggleMuted = useGameStore((state) => state.toggleMuted);

  const playing = phase === "playing";
  const hpRatio = Math.max(0, Math.min(1, hp / MAX_HP));

  const handleStart = () => {
    initAudio();
    start();
    lockPointer();
  };

  const handleResume = () => {
    initAudio();
    resume();
    lockPointer();
  };

  return (
    <div className="hud">
      <div className={`play-layer ${playing ? "" : "hidden"}`}>
        <div className="top-left">
          <div className="brand">
            <span className="brand-mark" />
            DEAD ESTATE
          </div>
          <div className="brand-sub">废弃别墅 · 清剿行动</div>
        </div>

        <div className="top-center">
          <div className="pill">WAVE {wave.toString().padStart(2, "0")}</div>
          <div className="pill muted">敌军 {enemiesLeft}</div>
        </div>

        <div className="top-right">
          <div className="score-label">SCORE</div>
          <div className="score-value">{score.toLocaleString("en-US")}</div>
          <div className="score-sub">击杀 {kills}</div>
        </div>

        <div className="crosshair">
          <span className="tick top" />
          <span className="tick bottom" />
          <span className="tick left" />
          <span className="tick right" />
          <span className="dot" />
        </div>

        {hitMarkerId > 0 && (
          <div key={`hit-${hitMarkerId}`} className={`hitmarker ${headshotMarkerId === hitMarkerId ? "head" : ""}`} />
        )}

        {banner && <div key={`banner-${bannerId}`} className="banner">{banner}</div>}

        <div className="panel health-panel">
          <div className="panel-label">VITALS</div>
          <div className="hp-value">
            {Math.ceil(hp)}
            <span>/ {MAX_HP}</span>
          </div>
          <div className="hp-track">
            <div className={`hp-fill ${hpRatio < 0.3 ? "low" : ""}`} style={{ width: `${hpRatio * 100}%` }} />
          </div>
        </div>

        <div className="panel ammo-panel">
          <div className="panel-label">{weapon === "pistol" ? "SIDEARM" : "ASSAULT RIFLE"}</div>
          <div className="ammo-value">
            {ammo.toString().padStart(2, "0")}
            <span>/ {MAG_SIZE}</span>
          </div>
          {reloading ? (
            <div className="reload-box">
              <div className="reload-track">
                <div className="reload-fill" />
              </div>
              <div className="reload-text">RELOADING</div>
            </div>
          ) : (
            <div className="ammo-hint">R 换弹 · F 近战 · 爆头双倍伤害</div>
          )}
        </div>
      </div>

      {damageId > 0 && <div key={`damage-${damageId}`} className="damage-flash" />}

      <button className="mute-button" onClick={toggleMuted}>
        {muted ? "音效 OFF" : "音效 ON"}
      </button>

      {phase === "menu" && (
        <div className="screen">
          <div className="screen-card">
            <div className="eyebrow">ABANDONED VILLA · NIGHT RAID</div>
            <h1>DEAD ESTATE</h1>
            <p className="tagline">3D 第三人称射击 · 从门廊闯入废弃独立别墅，清剿盘踞其中的敌人</p>

            <div className="controls">
              <div><kbd>W A S D</kbd><span>移动</span></div>
              <div><kbd>鼠标</kbd><span>视角 / 瞄准</span></div>
              <div><kbd>左键</kbd><span>射击</span></div>
              <div><kbd>右键</kbd><span>格挡</span></div>
              <div><kbd>F</kbd><span>近战攻击</span></div>
              <div><kbd>V</kbd><span>闪避</span></div>
              <div><kbd>C</kbd><span>蹲伏</span></div>
              <div><kbd>1 / 2</kbd><span>步枪 / 手枪</span></div>
              <div><kbd>Shift</kbd><span>冲刺</span></div>
              <div><kbd>Space</kbd><span>跳跃</span></div>
              <div><kbd>R</kbd><span>换弹</span></div>
              <div><kbd>Esc</kbd><span>暂停</span></div>
            </div>
            <p className="hint">
              手柄：左摇杆移动 · 右摇杆视角 · RT 射击 · LT 格挡 · A 跳跃 · B 近战 · LB 闪避 · Y 换枪 · X 换弹
            </p>

            <button className="primary" onClick={handleStart}>开始行动</button>
            <p className="hint">点击后浏览器会锁定鼠标指针，按 Esc 暂停并释放</p>
          </div>
        </div>
      )}

      {phase === "paused" && (
        <div className="screen">
          <div className="screen-card compact">
            <div className="eyebrow">SIMULATION PAUSED</div>
            <h2>行动暂停</h2>
            <div className="stats-row">
              <div><span>波次</span><strong>{wave}</strong></div>
              <div><span>得分</span><strong>{score.toLocaleString("en-US")}</strong></div>
              <div><span>击杀</span><strong>{kills}</strong></div>
            </div>
            <div className="button-row">
              <button className="primary" onClick={handleResume}>继续行动</button>
              <button className="ghost" onClick={handleStart}>重新开始</button>
            </div>
            <p className="hint">若鼠标未被锁定，请再次点击“继续行动”</p>
          </div>
        </div>
      )}

      {phase === "dead" && (
        <div className="screen">
          <div className="screen-card compact danger">
            <div className="eyebrow danger">SIGNAL LOST</div>
            <h2>行动失败</h2>
            <p className="tagline">生命体征归零，废弃别墅的夜色将你吞没。</p>
            <div className="stats-row">
              <div><span>最终波次</span><strong>{wave}</strong></div>
              <div><span>总得分</span><strong>{score.toLocaleString("en-US")}</strong></div>
              <div><span>击杀数</span><strong>{kills}</strong></div>
            </div>
            <button className="primary" onClick={handleStart}>再次出击</button>
            <p className="hint">重新开始将重置战场与波次</p>
          </div>
        </div>
      )}
    </div>
  );
}
