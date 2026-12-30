/** 战斗 HUD：生命 / 冲刺 / 芯片、楼层与房间、首领血条、分数与合金、动态准星、横幅、双武器槽（稀有度 + 词缀）、交互提示。 */
import { AFFIXES, CHIPS, FLOORS, RARITY_META, ROOM_META } from "../game/config";
import { useGameStore } from "../game/store";
import type { BossType } from "../game/types";
import { IS_TOUCH } from "../scene/layout";

const BOSS_PHASE_LABEL: Record<BossType, string> = { sentinel: "过热", reaper: "相位分裂", core: "过载" };

function Crosshair() {
  const ads = useGameStore((s) => s.ads);
  const reloading = useGameStore((s) => s.reloading);
  const reloadProgress = useGameStore((s) => s.reloadProgress);
  const hit = useGameStore((s) => s.hitmarker);
  const phase = useGameStore((s) => s.phase);
  const weaponId = useGameStore((s) => s.weaponId);
  if (phase === "over") return null;
  const scoped = weaponId === "rail_sniper" && ads;
  if (scoped) {
    return (
      <>
        <div className="scope-overlay" aria-hidden="true">
          <i className="scope-overlay__h" />
          <i className="scope-overlay__v" />
          <i className="scope-overlay__ring" />
        </div>
        <div className={`xh xh--scope${reloading ? " xh--reload" : ""}`} aria-hidden="true">
          <i className="xh__dot" />
          {hit.id > 0 ? (
            <div key={hit.id} className={`hitmarker${hit.crit ? " hitmarker--crit" : ""}`}>
              <i />
              <i />
              <i />
              <i />
            </div>
          ) : null}
        </div>
      </>
    );
  }
  const gap = ads ? 4 : weaponId === "scatter_shotgun" ? 13 : 8;
  const len = ads ? 6 : 9;
  return (
    <div className={`xh${ads ? " xh--ads" : ""}${reloading ? " xh--reload" : ""}`} aria-hidden="true">
      <i className="xh__line xh__line--t" style={{ transform: `translate(-50%, ${-gap - len}px)`, height: len }} />
      <i className="xh__line xh__line--b" style={{ transform: `translate(-50%, ${gap}px)`, height: len }} />
      <i className="xh__line xh__line--l" style={{ transform: `translate(${-gap - len}px, -50%)`, width: len }} />
      <i className="xh__line xh__line--r" style={{ transform: `translate(${gap}px, -50%)`, width: len }} />
      <i className="xh__dot" />
      {reloading ? (
        <div className="xh__reload">
          <i style={{ width: `${Math.round(reloadProgress * 100)}%` }} />
        </div>
      ) : null}
      {hit.id > 0 ? (
        <div key={hit.id} className={`hitmarker${hit.crit ? " hitmarker--crit" : ""}`}>
          <i />
          <i />
          <i />
          <i />
        </div>
      ) : null}
    </div>
  );
}

function ChipList() {
  const chips = useGameStore((s) => s.chips);
  if (!chips.length) return null;
  const counts = new Map<string, number>();
  for (const c of chips) counts.set(c, (counts.get(c) ?? 0) + 1);
  const entries = Array.from(counts.entries());
  return (
    <div className="hud__chips">
      {entries.map(([id, n]) => {
        const def = CHIPS[id as keyof typeof CHIPS];
        return (
          <span key={id} className={`chipchip chipchip--${def.tone}`} title={def.desc}>
            <i>{def.glyph}</i>
            {def.name}
            {n > 1 ? <b>×{n}</b> : null}
          </span>
        );
      })}
    </div>
  );
}

function BossBar() {
  const boss = useGameStore((s) => s.boss);
  if (!boss) return null;
  const pct = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
  return (
    <div className={`bossbar${boss.phase2 ? " is-rage" : ""}`}>
      <div className="bossbar__head">
        <span className="bossbar__glyph">{boss.glyph}</span>
        <b>{boss.name}</b>
        <em>{boss.nameEn}</em>
        <span className="bossbar__phase">{boss.phase2 ? `第二阶段 · ${BOSS_PHASE_LABEL[boss.boss]}` : "第一阶段"}</span>
      </div>
      <div className="bossbar__bar">
        <i style={{ width: `${pct * 100}%` }} />
      </div>
      <div className="bossbar__nums">
        {boss.hp.toLocaleString()} / {boss.maxHp.toLocaleString()}
      </div>
    </div>
  );
}

export function Hud() {
  const phase = useGameStore((s) => s.phase);
  const hp = useGameStore((s) => s.hp);
  const maxHp = useGameStore((s) => s.maxHp);
  const magSize = useGameStore((s) => s.magSize);
  const reloading = useGameStore((s) => s.reloading);
  const reloadProgress = useGameStore((s) => s.reloadProgress);
  const floor = useGameStore((s) => s.floor);
  const floorTotal = useGameStore((s) => s.floorTotal);
  const room = useGameStore((s) => s.room);
  const roomTotal = useGameStore((s) => s.roomTotal);
  const roomType = useGameStore((s) => s.roomType);
  const roomPhase = useGameStore((s) => s.roomPhase);
  const wave = useGameStore((s) => s.wave);
  const waveTotal = useGameStore((s) => s.waveTotal);
  const enemiesLeft = useGameStore((s) => s.enemiesLeft);
  const weapons = useGameStore((s) => s.weapons);
  const activeSlot = useGameStore((s) => s.activeSlot);
  const chipOptions = useGameStore((s) => s.chipOptions);
  const eventId = useGameStore((s) => s.event);
  const floorClear = useGameStore((s) => s.floorClear);
  const interactPrompt = useGameStore((s) => s.interactPrompt);
  const credits = useGameStore((s) => s.credits);
  const score = useGameStore((s) => s.score);
  const best = useGameStore((s) => s.best);
  const dashCd = useGameStore((s) => s.dashCd);
  const dashCdMax = useGameStore((s) => s.dashCdMax);
  const cameraMode = useGameStore((s) => s.cameraMode);
  const pointerLocked = useGameStore((s) => s.pointerLocked);
  const padConnected = useGameStore((s) => s.padConnected);
  const callout = useGameStore((s) => s.callout);

  if (phase === "menu") return null;

  const hpPct = Math.max(0, Math.min(1, hp / maxHp));
  const dashPct = Math.max(0, Math.min(1, 1 - dashCd / Math.max(0.01, dashCdMax)));
  const theme = FLOORS[Math.min(FLOORS.length, Math.max(1, floor)) - 1] ?? FLOORS[0];
  const meta = ROOM_META[roomType];
  const choosing = chipOptions !== null;
  const modalOpen = choosing || eventId !== null || floorClear !== null;
  const roomSub = choosing
    ? "选择一枚芯片"
    : eventId !== null
      ? "在终端前做出选择"
      : floorClear !== null
        ? "首领已击破"
        : roomPhase === "cleared"
          ? roomType === "supply"
            ? "拾取武器后走向传送门"
            : roomType === "shop"
              ? "按 E 购买 · 走向传送门离开"
              : roomType === "rest"
                ? "休整完毕 · 走向传送门"
                : "走向传送门选择下一间"
          : roomPhase === "intro"
            ? roomType === "boss"
              ? "首领即将出现…"
              : "敌人即将来袭…"
            : roomPhase === "break"
              ? "下一波即将来袭…"
              : enemiesLeft > 0
                ? `第 ${wave}/${waveTotal} 波 · 剩余敌人 ${enemiesLeft}`
                : "区域肃清";
  const showHud = phase === "playing" || phase === "paused";

  return (
    <div className={`hud${showHud ? "" : " hud--hidden"}`}>
      <div className="hud__top">
        <div className="hud__vitals">
          <div className="hud__vital-head">
            <span>生命</span>
            <b>{hp}</b>
            <em>/{maxHp}</em>
          </div>
          <div className={`hud__bar${hpPct <= 0.3 ? " is-low" : ""}`}>
            <i style={{ width: `${hpPct * 100}%` }} />
          </div>
          <div className="hud__dash" title="Shift 冲刺">
            <span>冲刺</span>
            <div className={`hud__dashbar${dashPct >= 1 ? " is-ready" : ""}`}>
              <i style={{ width: `${dashPct * 100}%` }} />
            </div>
          </div>
          <ChipList />
        </div>

        <div className="hud__center">
          <div className={`hud__wave hud__wave--${meta.tone}`}>
            <div className="hud__wave-main">
              <span className="hud__floor" style={{ color: theme.accent }}>
                第 {floor}/{floorTotal} 层
              </span>
              <span className="hud__room-glyph">{meta.glyph}</span>
              <span>房间</span>
              <b>{room}</b>
              <em>/{roomTotal}</em>
              <span className="hud__room-name">· {meta.name}</span>
            </div>
            <div className="hud__wave-sub">{roomSub}</div>
          </div>
          <BossBar />
        </div>

        <div className="hud__score">
          <div className="hud__score-num">{score.toLocaleString()}</div>
          <div className="hud__score-sub">最高 {Math.max(best, score).toLocaleString()}</div>
          <div className="hud__credits" title="合金：击杀与清场获得，商店消费">
            <i>◈</i> <b>{credits}</b> 合金
          </div>
        </div>
      </div>

      <Crosshair />

      {callout ? (
        <div key={callout.id} className="callout" role="status">
          <div className="callout__title">{callout.title}</div>
          <div className="callout__sub">{callout.sub}</div>
        </div>
      ) : null}

      {interactPrompt && !modalOpen ? (
        <div className="interact" role="status">
          <kbd>E</kbd> {interactPrompt}
        </div>
      ) : null}

      <div className="hud__bottom">
        <div className="hud__hints">
          <span>
            <kbd>V</kbd> {cameraMode === "fps" ? "第三人称" : "第一人称"}
          </span>
          <span>
            <kbd>R</kbd> 换弹
          </span>
          <span>
            <kbd>Shift</kbd> 冲刺
          </span>
          <span>
            <kbd>Q</kbd> 切枪
          </span>
          <span>
            <kbd>E</kbd> 互动
          </span>
        </div>

        <div className="hud__mode">
          <b>{cameraMode === "fps" ? "FPS" : "TPS"}</b>
          <span>{cameraMode === "fps" ? "第一人称" : "第三人称"}</span>
          {padConnected ? (
            <em className="hud__pad" title="已连接手柄">
              🎮
            </em>
          ) : null}
        </div>

        <div className="hud__weapon">
          <div className="hud__slots">
            {[0, 1].map((i) => {
              const slot = weapons[i];
              const active = activeSlot === i;
              if (!slot) {
                return (
                  <div key={i} className="hud__slot hud__slot--empty">
                    <span>副手空位</span>
                    <small>补给 / 商店可获取第二把武器</small>
                  </div>
                );
              }
              const rm = RARITY_META[slot.rarity];
              return (
                <div key={i} className={`hud__slot${active ? " is-active" : ""}`} style={{ borderColor: active ? rm.color : `${rm.color}55` }}>
                  <div className="hud__slot-name">
                    <i style={{ color: rm.color }}>{slot.glyph}</i>
                    {slot.name}
                    <em className="hud__rarity" style={{ color: rm.color }}>
                      {rm.name}
                    </em>
                  </div>
                  {slot.affixes.length > 0 ? (
                    <div className="hud__slot-affixes">
                      {slot.affixes.map((a) => (
                        <span key={a} title={`${AFFIXES[a].name}：${AFFIXES[a].desc}`}>
                          {AFFIXES[a].glyph} {AFFIXES[a].name}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {active ? (
                    <div className="hud__ammo">
                      <b className={slot.ammo <= Math.max(1, Math.floor(magSize * 0.2)) ? "is-low" : ""}>{slot.ammo}</b>
                      <em>/{slot.reserve}</em>
                      <small>弹匣 {magSize}</small>
                    </div>
                  ) : (
                    <div className="hud__slot-mini">
                      {slot.ammo} / {slot.reserve}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {reloading ? (
            <div className="hud__reload">
              <i style={{ width: `${Math.round(reloadProgress * 100)}%` }} />
              <span>换弹中…</span>
            </div>
          ) : null}
        </div>
      </div>

      {phase === "playing" && !IS_TOUCH && !pointerLocked && !modalOpen ? (
        <div className="lock-hint">{padConnected ? "点击画面锁定鼠标视角 · 也可直接使用手柄" : "点击画面锁定鼠标视角"}</div>
      ) : null}
    </div>
  );
}
