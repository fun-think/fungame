import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { CARDS, CARD_ORDER, LEVELS } from "../game/config";
import { useCardArt } from "../game/cardArt";
import { useGameStore } from "../game/store";
import type { FlyingSun } from "../game/types";

function Overlay({ children }: { children: ReactNode }) {
  return (
    <div className="overlay">
      <div className="panel">{children}</div>
    </div>
  );
}

function FlyingSunOrb({ flight }: { flight: FlyingSun }) {
  const finish = useGameStore((state) => state.finishFlight);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const pill = document.querySelector(".sun-pill");
    if (el && pill) {
      const rect = pill.getBoundingClientRect();
      el.style.setProperty("--dx", `${rect.left + rect.width / 2 - flight.x}px`);
      el.style.setProperty("--dy", `${rect.top + rect.height / 2 - flight.y}px`);
      requestAnimationFrame(() => el.classList.add("fly"));
    }
    const timer = window.setTimeout(() => finish(flight.id), 640);
    return () => window.clearTimeout(timer);
  }, [flight.id, flight.x, flight.y, finish]);

  return <span ref={ref} className="sun-fly" style={{ left: flight.x, top: flight.y }} />;
}

export function Hud() {
  const status = useGameStore((state) => state.status);
  const level = useGameStore((state) => state.level);
  const maxLevel = useGameStore((state) => state.maxLevel);
  const sun = useGameStore((state) => state.sun);
  const selected = useGameStore((state) => state.selected);
  const gameTime = useGameStore((state) => state.gameTime);
  const wave = useGameStore((state) => state.wave);
  const zombiesAlive = useGameStore((state) => state.zombiesAlive);
  const cooldowns = useGameStore((state) => state.cooldowns);
  const flights = useGameStore((state) => state.flights);
  const announcement = useGameStore((state) => state.announcement);
  const art = useCardArt((state) => state.art);
  const select = useGameStore((state) => state.select);
  const start = useGameStore((state) => state.start);
  const pause = useGameStore((state) => state.pause);
  const resume = useGameStore((state) => state.resume);

  const levelDef = LEVELS[level];
  const totalWaves = levelDef?.waves.length ?? 1;
  // 本关可用卡：只露已经解锁的，顺序仍按 CARD_ORDER
  const cards = useMemo(() => {
    const owned = new Set(levelDef?.cards ?? []);
    return CARD_ORDER.filter((id) => owned.has(id));
  }, [levelDef]);

  const closed = status === "menu" || status === "won" || status === "lost";

  const showAnnouncement =
    status === "playing" && announcement !== null && gameTime - announcement.at < 3.2;

  const togglePause = () => {
    if (status === "playing") pause();
    else if (status === "paused") resume();
  };

  return (
    <div className="hud">
      <div className="topbar">
        <div className="sun-pill">
          <span className="sun-orb" />
          <span className="sun-value">{sun}</span>
        </div>
        <div className="wave-panel">
          <div className="wave-row">
            <span className="wave-label">
              第 {level + 1} 关 · {levelDef?.name ?? ""} ·{" "}
              {wave === 0 ? "准备阶段" : `第 ${wave} / ${totalWaves} 波`}
            </span>
            <span className="wave-alive">场上僵尸 {zombiesAlive}</span>
          </div>
          <div className="wave-track">
            <div className="wave-fill" style={{ width: `${(wave / totalWaves) * 100}%` }} />
          </div>
        </div>
        <div className="top-actions">
          <button className="icon-btn" onClick={togglePause}>
            {status === "paused" ? "继续" : "暂停"}
          </button>
          <button className="icon-btn" onClick={() => start()}>
            重开
          </button>
        </div>
      </div>

      <div className="seed-dock">
        <div className="seedbar">
          {cards.map((id, index) => {
            const def = CARDS[id];
            const remaining = Math.max(0, (cooldowns[id] ?? 0) - gameTime);
            const affordable = sun >= def.cost;
            const active = selected === id;
            return (
              <button
                key={id}
                className={`seed${active ? " active" : ""}${affordable ? "" : " expensive"}`}
                onClick={() => select(active ? null : id)}
                disabled={remaining > 0.01 || closed}
                title={`${def.name} · ${def.cost} 阳光`}
              >
                <span className="seed-bar" style={{ background: def.color }} />
                <span className="seed-name">{def.name}</span>
                {art[id] ? (
                  <img className="seed-art" src={art[id]} alt="" draggable={false} />
                ) : (
                  <span className="seed-art" />
                )}
                <span className="seed-cost">{def.cost}</span>
                <span className="seed-key">{index + 1}</span>
                {remaining > 0 && (
                  <span
                    className="seed-cool"
                    style={{ height: `${Math.min(100, (remaining / def.cooldown) * 100)}%` }}
                  />
                )}
              </button>
            );
          })}
        </div>
        {status === "playing" && (
          <div className="hint">
            {selected
              ? `已选择 ${CARDS[selected].name}，点击草坪空格放置`
              : "植物负责生产阳光，坦克与炮塔负责射击 · 点击阳光收集"}
          </div>
        )}
      </div>

      {showAnnouncement && announcement && (
        <div className="announce" key={`${announcement.text}-${announcement.at}`}>
          {announcement.text}
        </div>
      )}

      {flights.map((flight) => (
        <FlyingSunOrb key={flight.id} flight={flight} />
      ))}

      {status === "menu" && (
        <Overlay>
          <div className="brand">植物守卫战</div>
          <p className="lead">植物生产阳光，坦克和炮塔发射炮弹与子弹，守住房子别让僵尸走过草坪。</p>
          <div className="rules">
            <div>
              <b>1</b> 选择卡片，再点击草坪格子放置植物或炮塔
            </div>
            <div>
              <b>2</b> 点击从天而降或植物产出的阳光，积攒资源
            </div>
            <div>
              <b>3</b> 僵尸越过草坪会触发割草机，每一行只有一次机会
            </div>
          </div>

          <div className="level-picker">
            {LEVELS.map((item, index) => {
              const locked = index > maxLevel;
              return (
                <button
                  key={item.name}
                  className={`level-btn${index === level ? " active" : ""}`}
                  disabled={locked}
                  onClick={() => start(index)}
                  title={`可用卡 ${item.cards.length} 张 · 起始阳光 ${item.startSun}`}
                >
                  <span className="level-no">第 {index + 1} 关</span>
                  <span className="level-name">{item.name}</span>
                  <span className={`level-diff lv-${index}`}>
                    {locked ? "未解锁" : item.difficulty}
                  </span>
                </button>
              );
            })}
          </div>

          <button className="primary" onClick={() => start(level)}>
            {level === 0 ? "开始游戏" : `继续第 ${level + 1} 关`}
          </button>
          <p className="tip">快捷键：1-9 选择卡片，空格暂停，Esc 取消选择</p>
        </Overlay>
      )}

      {status === "paused" && (
        <Overlay>
          <h2>游戏暂停</h2>
          <p>草坪暂时安静了下来。</p>
          <div className="row-btns">
            <button className="primary" onClick={resume}>
              继续
            </button>
            <button className="ghost" onClick={() => start()}>
              重新开始
            </button>
          </div>
        </Overlay>
      )}

      {status === "won" && (
        <Overlay>
          <h2>{level + 1 >= LEVELS.length ? "全部通关！" : `第 ${level + 1} 关通过`}</h2>
          <p>
            {level + 1 >= LEVELS.length
              ? "你守住了所有关卡，房子安然无恙。"
              : `你击退了 ${levelDef?.name ?? ""} 的全部 ${totalWaves} 波僵尸。`}
            {level + 1 < LEVELS.length && (
              <>
                <br />
                下一关「{LEVELS[level + 1].name}」解锁 {LEVELS[level + 1].cards.length} 张卡。
              </>
            )}
          </p>
          <div className="row-btns">
            {level + 1 < LEVELS.length ? (
              <>
                <button className="primary" onClick={() => start(level + 1)}>
                  进入第 {level + 2} 关
                </button>
                <button className="ghost" onClick={() => start()}>
                  再打一次
                </button>
              </>
            ) : (
              <button className="primary" onClick={() => start(0)}>
                从第一关重来
              </button>
            )}
          </div>
        </Overlay>
      )}

      {status === "lost" && (
        <Overlay>
          <h2>防线失守</h2>
          <p>
            第 {level + 1} 关「{levelDef?.name ?? ""}」没守住。调整植物与炮塔搭配，再守一次。
          </p>
          <div className="row-btns">
            <button className="primary" onClick={() => start()}>
              重新开始
            </button>
            <button className="ghost" onClick={() => start(0)}>
              回第一关
            </button>
          </div>
        </Overlay>
      )}
    </div>
  );
}
