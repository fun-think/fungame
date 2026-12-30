/** 全屏浮层：升级三选一、暂停菜单、胜利 / 失败结算。 */
import { PASSIVE_MAX, RUN_DURATION, UPGRADE_DEFS, WEAPON_IDS, WEAPON_MAX, type PassiveId, type UpgradeId, type WeaponId } from "../game/constants";
import { chooseCard, retryRun, setMuted, toMenu, togglePause } from "../game/session";
import { useGameStore } from "../game/store";
import { ArrowRightIcon, BurstIcon, HomeIcon, RestartIcon, SoundIcon } from "./icons";

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function fmtNum(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

function isWeapon(id: UpgradeId): id is WeaponId {
  return (WEAPON_IDS as UpgradeId[]).includes(id);
}

function maxLevelOf(id: UpgradeId): number {
  return isWeapon(id) ? WEAPON_MAX : PASSIVE_MAX[id as PassiveId];
}

function CardPips({ level, max, color }: { level: number; max: number; color: string }) {
  return (
    <span className="pips card-pips" aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <i key={i} style={{ background: i < level ? color : undefined }} />
      ))}
    </span>
  );
}

function LevelUpOverlay() {
  const cards = useGameStore((s) => s.cards);
  const level = useGameStore((s) => s.level);
  const pending = useGameStore((s) => s.pendingLevelUps);

  return (
    <div className="overlay levelup" role="dialog" aria-modal="true" aria-label="选择强化">
      <div className="levelup-glow" aria-hidden="true" />
      <div className="levelup-inner">
        <div className="levelup-head">
          <div className="levelup-kicker">
            <span className="kicker-line" />
            LEVEL UP · 等级 {level}
            <span className="kicker-line" />
          </div>
          <h2>选择一项强化</h2>
          <p>
            按 <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> 或点击卡牌
            {pending > 1 ? <span className="pending-chip">还有 {pending - 1} 次强化待选</span> : null}
          </p>
        </div>

        <div className="cards">
          {cards.map((card, i) => {
            const def = UPGRADE_DEFS[card.id];
            const weapon = isWeapon(card.id);
            const max = maxLevelOf(card.id);
            return (
              <button
                key={`${card.id}-${card.level}`}
                type="button"
                className={`pick-card ${weapon ? "weapon" : "passive"} ${card.isNew ? "is-new" : ""} ${card.level >= max ? "is-max" : ""}`}
                style={{ ["--cc" as string]: def.color, animationDelay: `${i * 70}ms` }}
                onClick={() => chooseCard(i)}
              >
                <span className="pick-key">{i + 1}</span>
                <span className="pick-tag">{card.isNew ? "NEW · 新解锁" : weapon ? "武器强化" : "被动强化"}</span>
                <span className="pick-ico">
                  <span>{def.icon}</span>
                </span>
                <span className="pick-name">{def.name}</span>
                <span className="pick-en">{def.en}</span>
                <CardPips level={card.level} max={max} color={def.color} />
                <span className="pick-desc">{def.desc(card.level)}</span>
                <span className="pick-foot">
                  {card.isNew ? "解锁武器" : `等级 ${card.level - 1} → ${card.level}`}
                  {card.level >= max ? " · MAX" : ""}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const CONTROL_ROWS: [string, string][] = [
  ["WASD / 方向键 / 左摇杆", "移动星割机（武器全自动开火）"],
  ["空格 / Shift / 右键 / 手柄 B", "旋风冲刺：无敌穿越、撞伤并击退敌群"],
  ["E / F / Q / 手柄 A", "星爆清场：充能满后释放全屏冲击波"],
  ["1 / 2 / 3", "升级时三选一（也可点击卡牌）"],
  ["Esc / P / 手柄 Start", "暂停 / 继续"],
  ["M", "静音开关"],
];

function PauseOverlay() {
  const muted = useGameStore((s) => s.muted);
  const level = useGameStore((s) => s.level);
  const time = useGameStore((s) => s.time);
  const score = useGameStore((s) => s.score);
  const kills = useGameStore((s) => s.kills);
  const weapons = useGameStore((s) => s.weapons);
  const passives = useGameStore((s) => s.passives);
  const passiveEntries = (Object.entries(passives) as [PassiveId, number][]).filter(([, v]) => v > 0);

  return (
    <div className="overlay pause" role="dialog" aria-modal="true" aria-label="暂停">
      <div className="panel pause-panel">
        <div className="panel-kicker">PAUSED · 暂停</div>
        <h2 className="panel-title">歇口气，再割</h2>
        <p className="panel-sub">
          LV {level} · 已战斗 {fmtTime(time)} · 击破 {kills} · 得分 {fmtNum(score)}
        </p>

        <div className="pause-build">
          <span className="build-label">当前构筑</span>
          <div className="build-items">
            {WEAPON_IDS.filter((id) => weapons[id] > 0).map((id) => (
              <span key={id} className="build-chip" style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
                <i>{UPGRADE_DEFS[id].icon}</i>
                {UPGRADE_DEFS[id].name} <b>Lv.{weapons[id]}</b>
              </span>
            ))}
            {passiveEntries.map(([id, lv]) => (
              <span key={id} className="build-chip passive" style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
                <i>{UPGRADE_DEFS[id].icon}</i>
                {UPGRADE_DEFS[id].name} <b>Lv.{lv}</b>
              </span>
            ))}
          </div>
        </div>

        <div className="pause-actions">
          <button type="button" className="btn primary" onClick={() => togglePause()}>
            <ArrowRightIcon size={18} />
            继续割草
            <kbd>Esc</kbd>
          </button>
          <button type="button" className="btn" onClick={() => retryRun()}>
            <RestartIcon size={17} />
            重新开始
            <kbd>R</kbd>
          </button>
          <button type="button" className="btn ghost" onClick={() => toMenu()}>
            <HomeIcon size={17} />
            返回主菜单
          </button>
          <button type="button" className="btn ghost" onClick={() => setMuted(!muted)}>
            <SoundIcon size={17} muted={muted} />
            {muted ? "开启音效" : "静音"}
            <kbd>M</kbd>
          </button>
        </div>

        <div className="pause-controls">
          {CONTROL_ROWS.map(([k, v]) => (
            <div key={k} className="ctrl-row">
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ResultOverlay() {
  const result = useGameStore((s) => s.result);
  if (!result) return null;
  const victory = result.victory;
  const title = victory ? "草海清空！" : "星能耗尽";
  const kicker = victory ? "STAGE CLEAR · 星野重归宁静" : "RUN OVER · 止步于虫潮";
  const reason =
    result.reason === "boss"
      ? "吞星大王轰然倒下，星野花园迎来久违的宁静。"
      : result.reason === "dawn"
        ? "你撑过了整夜，第一缕晨光洒满割净的草场。"
        : `你坚持了 ${fmtTime(result.time)}，下一次一定能割得更远。`;
  const passiveEntries = (Object.entries(result.passives) as [PassiveId, number][]).filter(([, v]) => v > 0);
  const remaining = Math.max(0, RUN_DURATION - result.time);

  return (
    <div className={`overlay result ${victory ? "win" : "lose"}`} role="dialog" aria-modal="true" aria-label="结算">
      <div className="panel result-panel">
        <div className="result-burst" aria-hidden="true">
          <BurstIcon size={46} />
        </div>
        <div className="panel-kicker">{kicker}</div>
        <h2 className="result-title">{title}</h2>
        <p className="result-reason">{reason}</p>

        <div className="result-score-wrap">
          <span className="result-score-label">本局得分</span>
          <div className="result-score">{fmtNum(result.score)}</div>
          <div className="result-score-meta">
            {result.newBest ? <span className="record-badge">NEW RECORD · 新纪录</span> : <span>历史最高 {fmtNum(result.best)}</span>}
            {victory && result.reason === "boss" ? <span className="bonus-chip">提前击破 +{fmtNum(Math.round(remaining * 12))}</span> : null}
          </div>
        </div>

        <div className="result-stats">
          <div><span>击破敌人</span><b>{result.kills}</b></div>
          <div><span>最高连击</span><b>{result.maxCombo}</b></div>
          <div><span>存活时间</span><b>{fmtTime(result.time)}</b></div>
          <div><span>最终等级</span><b>LV {result.level}</b></div>
          <div><span>伤害输出</span><b>{fmtNum(result.damageDealt)}</b></div>
          <div><span>星爆次数</span><b>{result.ultUses}</b></div>
        </div>

        <div className="result-extra">
          <span>精英击破 <b>{result.elitesKilled}</b></span>
          <span>首领击破 <b>{result.bossesKilled}</b></span>
          <span>承受伤害 <b>{fmtNum(result.damageTaken)}</b></span>
          <span>强化次数 <b>{result.cardsTaken}</b></span>
        </div>

        <div className="result-build">
          {WEAPON_IDS.filter((id) => result.weapons[id] > 0).map((id) => (
            <span key={id} className={`build-chip ${result.weapons[id] >= WEAPON_MAX ? "maxed" : ""}`} style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
              <i>{UPGRADE_DEFS[id].icon}</i>
              {UPGRADE_DEFS[id].name} <b>Lv.{result.weapons[id]}</b>
            </span>
          ))}
          {passiveEntries.map(([id, lv]) => (
            <span key={id} className="build-chip passive" style={{ ["--bc" as string]: UPGRADE_DEFS[id].color }}>
              <i>{UPGRADE_DEFS[id].icon}</i>
              {UPGRADE_DEFS[id].name} <b>Lv.{lv}</b>
            </span>
          ))}
        </div>

        <div className="result-actions">
          <button type="button" className="btn primary big" onClick={() => retryRun()}>
            <RestartIcon size={19} />
            再来一局
            <kbd>Enter</kbd>
          </button>
          <button type="button" className="btn ghost big" onClick={() => toMenu()}>
            <HomeIcon size={18} />
            返回主菜单
            <kbd>Esc</kbd>
          </button>
        </div>
      </div>
    </div>
  );
}

export function Overlays() {
  const phase = useGameStore((s) => s.phase);
  const levelUpOpen = useGameStore((s) => s.levelUpOpen);

  if (phase === "playing" && levelUpOpen) return <LevelUpOverlay />;
  if (phase === "paused") return <PauseOverlay />;
  if (phase === "over") return <ResultOverlay />;
  return null;
}
