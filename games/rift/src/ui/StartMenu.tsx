/** 主菜单：ComfyUI 主视觉 + 初始武器 / 视角选择 + 难度 + 元进度升级（核心）+ 操作说明 + 灵敏度设置。 */
import { audio } from "../game/audio";
import { DIFFICULTIES, FLOORS, META_UPGRADES, ROOM_META, WEAPONS, WEAPON_ORDER } from "../game/config";
import { metaUpgradeCost } from "../game/meta";
import { buyUpgrade, setCameraMode, setDifficulty, setInvertY, setMuted, setSensitivity, setStarterWeapon, startFromMenu } from "../game/session";
import { useGameStore } from "../game/store";
import { TEX } from "../scene/assets";
import { IS_TOUCH } from "../scene/layout";

export function StartMenu() {
  const cameraMode = useGameStore((s) => s.cameraMode);
  const sensitivity = useGameStore((s) => s.sensitivity);
  const invertY = useGameStore((s) => s.invertY);
  const muted = useGameStore((s) => s.muted);
  const best = useGameStore((s) => s.best);
  const bestKills = useGameStore((s) => s.bestKills);
  const starter = useGameStore((s) => s.starterWeapon);
  const meta = useGameStore((s) => s.meta);
  const difficulty = useGameStore((s) => s.difficulty);

  const pickMode = (mode: "fps" | "tps") => {
    audio.unlock();
    audio.play("ui");
    setCameraMode(mode);
  };

  return (
    <div className="menu">
      <div className="menu__bg" style={{ backgroundImage: `url(${TEX.keyart})` }} aria-hidden="true" />
      <div className="menu__shade" aria-hidden="true" />
      <div className="menu__inner">
        <header className="menu__head">
          <div className="menu__eyebrow">SECTOR 01–03 · 三层回廊 · Roguelike 射击</div>
          <h1 className="menu__title">
            <span className="menu__title-cn">裂隙突袭</span>
            <span className="menu__title-en">RIFT RAID 3D</span>
          </h1>
          <p className="menu__tagline">穿越 3 层回廊、18 个房间，用芯片与词缀武器搭出流派，击破三位首领</p>
        </header>

        <div className="menu__grid">
          <section className="menu__card menu__card--cta">
            <div className="menu__best">
              <span className="menu__best-label">最高分</span>
              <b>{best.toLocaleString()}</b>
              <span className="menu__best-sep">·</span>
              <span className="menu__best-label">最多击杀</span>
              <b>{bestKills}</b>
            </div>
            <div>
              <div className="menu__label">初始武器</div>
              <div className="menu__weapons" role="group" aria-label="初始武器">
                {WEAPON_ORDER.map((id) => {
                  const def = WEAPONS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`weapon-pick${starter === id ? " is-active" : ""}`}
                      onClick={() => {
                        audio.unlock();
                        audio.play("ui");
                        setStarterWeapon(id);
                      }}
                    >
                      <i>{def.glyph}</i>
                      <b>{def.name}</b>
                      <small>{def.blurb}</small>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="menu__modes" role="group" aria-label="默认视角">
              <button type="button" className={cameraMode === "fps" ? "is-active" : ""} onClick={() => pickMode("fps")}>
                第一人称 <small>FPS</small>
              </button>
              <button type="button" className={cameraMode === "tps" ? "is-active" : ""} onClick={() => pickMode("tps")}>
                第三人称 <small>TPS</small>
              </button>
            </div>
            <div>
              <div className="menu__label">难度</div>
              <div className="menu__modes menu__modes--3" role="group" aria-label="难度">
                {DIFFICULTIES.map((d) => {
                  const locked = d.level > meta.maxDifficulty;
                  return (
                    <button
                      key={d.level}
                      type="button"
                      disabled={locked}
                      className={`${difficulty === d.level ? "is-active" : ""}${locked ? " is-locked" : ""}`}
                      onClick={() => {
                        audio.unlock();
                        audio.play("ui");
                        setDifficulty(d.level);
                      }}
                    >
                      {d.name} <small>{d.nameEn}</small>
                    </button>
                  );
                })}
              </div>
              <div className="menu__hint">
                {difficulty > 1 ? `敌人生命 ×${DIFFICULTIES[difficulty - 1].hp} · 伤害 ×${DIFFICULTIES[difficulty - 1].dmg} · 得分 ×${DIFFICULTIES[difficulty - 1].score}` : "通关一局解锁更高难度"}
              </div>
            </div>
            <button type="button" className="menu__cta" onClick={startFromMenu}>
              <span>进入裂隙</span>
              <i>▶</i>
            </button>
            <div className="menu__hint">
              {IS_TOUCH
                ? "触屏：左侧摇杆移动 · 滑动屏幕转视角 · 右侧按钮开火 / 瞄准"
                : "点击后锁定鼠标 · V 切换视角 · Q 切枪 · E 拾取 / 购买 · Esc 暂停"}
            </div>
          </section>

          <section className="menu__card">
            <h2>操作</h2>
            <ul className="keys">
              <li>
                <kbd>W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd>
                <span>移动</span>
                <kbd>鼠标</kbd>
                <span>视角</span>
              </li>
              <li>
                <kbd>左键</kbd>
                <span>射击</span>
                <kbd>右键</kbd>
                <span>瞄准</span>
                <kbd>R</kbd>
                <span>换弹</span>
              </li>
              <li>
                <kbd>Shift</kbd>
                <span>冲刺（无敌帧）</span>
                <kbd>Space</kbd>
                <span>跳跃</span>
              </li>
              <li>
                <kbd>Q</kbd>
                <kbd>滚轮</kbd>
                <span>切换武器</span>
                <kbd>E</kbd>
                <span>拾取 / 购买</span>
              </li>
              <li>
                <kbd>V</kbd>
                <span>切换 FPS / TPS</span>
                <kbd>1</kbd>
                <kbd>2</kbd>
                <kbd>3</kbd>
                <span>选芯片 / 事件</span>
              </li>
              <li>
                <kbd>Esc</kbd>
                <kbd>P</kbd>
                <span>暂停</span>
                <kbd>M</kbd>
                <span>静音</span>
              </li>
              <li>
                <kbd>左摇杆</kbd>
                <span>移动</span>
                <kbd>右摇杆</kbd>
                <span>视角</span>
                <kbd>RT</kbd>
                <span>射击</span>
                <kbd>LT</kbd>
                <span>瞄准</span>
              </li>
              <li>
                <kbd>手柄A</kbd>
                <span>跳跃 / 确认</span>
                <kbd>B</kbd>
                <span>冲刺 / 取消</span>
                <kbd>X</kbd>
                <span>换弹</span>
                <kbd>Y</kbd>
                <span>切枪</span>
                <kbd>RB</kbd>
                <span>互动</span>
                <kbd>LB</kbd>
                <span>视角</span>
                <kbd>Start</kbd>
                <span>暂停</span>
              </li>
            </ul>
            <div className="menu__hint">触屏设备自动显示虚拟摇杆与动作键；手柄热插拔即用，三选一 / 事件用十字键选择。</div>
            <h2 className="menu__subhead">三层回廊</h2>
            <ol className="floors">
              {FLOORS.map((f) => (
                <li key={f.floor} style={{ borderColor: `${f.accent}55` }}>
                  <i style={{ color: f.accent }}>{f.floor}</i>
                  <div>
                    <b>{f.name}</b>
                    <small>
                      首领：{ROOM_META.boss.glyph} {f.boss === "sentinel" ? "哨兵" : f.boss === "reaper" ? "收割者" : "裂隙主脑"}
                    </small>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="menu__card">
            <h2>房间与词缀</h2>
            <div className="menu__roomlist">
              {(["combat", "elite", "supply", "shop", "event", "rest", "boss"] as const).map((t) => (
                <span key={t} className={`chip chip--${ROOM_META[t].tone}`}>
                  {ROOM_META[t].glyph} {ROOM_META[t].name}
                </span>
              ))}
            </div>
            <p className="menu__goal">
              每层 6 间：清场拿<b>芯片三选一</b>；<b>补给</b>与<b>商店</b>可获得带 <b>稀有度</b>（普通 / 稀有 / 史诗 / 传说）与 <b>词缀</b>（疾速、贯穿、爆裂弹、汲血弹……）的武器；<b>事件</b>终端以风险换收益。
            </p>
            <div className="menu__chips">
              <span className="chip chip--amber">◈ 合金：击杀与清场获得，商店消费</span>
              <span className="chip chip--violet">✦ 核心：结算获得，永久升级</span>
            </div>
            <p className="menu__tip">爆头双倍伤害 · 击杀首领进入下一层 · 阵亡后可看广告复活一次</p>
          </section>
        </div>

        <section className="menu__meta">
          <div className="menu__meta-head">
            <div>
              <h2>永久强化 · 研究终端</h2>
              <span className="menu__cores">
                <i>✦</i> 核心 <b>{meta.cores}</b> · 通关 {meta.wins} 次 · 已解锁难度 {meta.maxDifficulty}/3
              </span>
            </div>
          </div>
          <div className="meta-grid">
            {META_UPGRADES.map((u) => {
              const level = meta.upgrades[u.id];
              const cost = metaUpgradeCost(u.id, level);
              const canBuy = cost !== null && meta.cores >= cost;
              return (
                <div key={u.id} className={`meta-upgrade meta-upgrade--${u.tone}`}>
                  <span className="meta-upgrade__glyph">{u.glyph}</span>
                  <div className="meta-upgrade__body">
                    <b>
                      {u.name} <em>{u.nameEn}</em>
                    </b>
                    <small>{u.desc}</small>
                    <div className="pips" aria-label={`等级 ${level}/${u.costs.length}`}>
                      {u.costs.map((_, i) => (
                        <i key={i} className={i < level ? "is-on" : ""} />
                      ))}
                    </div>
                  </div>
                  <button type="button" className="meta-buy" disabled={!canBuy} onClick={() => buyUpgrade(u.id)}>
                    {cost === null ? "已满级" : `升级 · ${cost} 核心`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <footer className="menu__foot">
          <label className="sens">
            鼠标灵敏度
            <input type="range" min={0.3} max={2.5} step={0.05} value={sensitivity} onChange={(e) => setSensitivity(parseFloat(e.target.value))} />
            <span>{sensitivity.toFixed(2)}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={invertY} onChange={(e) => setInvertY(e.target.checked)} />
            反转 Y 轴
          </label>
          <button
            type="button"
            className="menu__mute"
            onClick={() => {
              audio.unlock();
              setMuted(!muted);
            }}
          >
            {muted ? "🔇 音效：关" : "🔊 音效：开"}
          </button>
          <span className="menu__credit">美术资产本地 ComfyUI 生成 · ACE-Step 原创配乐</span>
        </footer>
      </div>
    </div>
  );
}
