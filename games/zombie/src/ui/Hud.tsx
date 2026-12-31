import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { CARDS, CARD_ORDER, LEVELS } from "../game/config";
import { useCardArt } from "../game/cardArt";
import { useT } from "../game/i18n";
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
  const { t } = useT();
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
              {t("hud.stage", {
                level: level + 1,
                name: t(`level.${level}`),
                phase: wave === 0 ? t("hud.prepare") : t("hud.wave", { wave, total: totalWaves }),
              })}
            </span>
            <span className="wave-alive">{t("hud.alive", { alive: zombiesAlive })}</span>
          </div>
          <div className="wave-track">
            <div className="wave-fill" style={{ width: `${(wave / totalWaves) * 100}%` }} />
          </div>
        </div>
        <div className="top-actions">
          <button className="icon-btn" onClick={togglePause}>
            {status === "paused" ? t("hud.resume") : t("hud.pause")}
          </button>
          <button className="icon-btn" onClick={() => start()}>
            {t("hud.restart")}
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
                title={t("hud.cardTitle", { name: t(`card.${id}`), cost: def.cost })}
              >
                <span className="seed-bar" style={{ background: def.color }} />
                <span className="seed-name">{t(`card.${id}`)}</span>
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
            {selected ? t("hud.hintSelected", { name: t(`card.${selected}`) }) : t("hud.hintIdle")}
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
          <div className="brand">{t("brand.title")}</div>
          <p className="lead">{t("menu.lead")}</p>
          <div className="rules">
            <div>
              <b>1</b> {t("menu.rule1")}
            </div>
            <div>
              <b>2</b> {t("menu.rule2")}
            </div>
            <div>
              <b>3</b> {t("menu.rule3")}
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
                  title={t("menu.levelAttr", { cards: item.cards.length, sun: item.startSun })}
                >
                  <span className="level-no">{t("menu.levelNo", { n: index + 1 })}</span>
                  <span className="level-name">{t(`level.${index}`)}</span>
                  <span className={`level-diff lv-${index}`}>
                    {locked ? t("menu.locked") : t(`diff.${index}`)}
                  </span>
                </button>
              );
            })}
          </div>

          <button className="primary" onClick={() => start(level)}>
            {level === 0 ? t("menu.start") : t("menu.continue", { n: level + 1 })}
          </button>
          <p className="tip">{t("menu.tip")}</p>
        </Overlay>
      )}

      {status === "paused" && (
        <Overlay>
          <h2>{t("pause.title")}</h2>
          <p>{t("pause.desc")}</p>
          <div className="row-btns">
            <button className="primary" onClick={resume}>
              {t("pause.resume")}
            </button>
            <button className="ghost" onClick={() => start()}>
              {t("pause.restart")}
            </button>
          </div>
        </Overlay>
      )}

      {status === "won" && (
        <Overlay>
          <h2>
            {level + 1 >= LEVELS.length ? t("won.titleAll") : t("won.titleLevel", { n: level + 1 })}
          </h2>
          <p>
            {level + 1 >= LEVELS.length
              ? t("won.descAll")
              : t("won.descLevel", { name: t(`level.${level}`), waves: totalWaves })}
            {level + 1 < LEVELS.length && (
              <>
                <br />
                {t("won.unlock", {
                  name: t(`level.${level + 1}`),
                  cards: LEVELS[level + 1].cards.length,
                })}
              </>
            )}
          </p>
          <div className="row-btns">
            {level + 1 < LEVELS.length ? (
              <>
                <button className="primary" onClick={() => start(level + 1)}>
                  {t("won.next", { n: level + 2 })}
                </button>
                <button className="ghost" onClick={() => start()}>
                  {t("won.again")}
                </button>
              </>
            ) : (
              <button className="primary" onClick={() => start(0)}>
                {t("won.restart")}
              </button>
            )}
          </div>
        </Overlay>
      )}

      {status === "lost" && (
        <Overlay>
          <h2>{t("lost.title")}</h2>
          <p>{t("lost.desc", { n: level + 1, name: t(`level.${level}`) })}</p>
          <div className="row-btns">
            <button className="primary" onClick={() => start()}>
              {t("lost.again")}
            </button>
            <button className="ghost" onClick={() => start(0)}>
              {t("lost.first")}
            </button>
          </div>
        </Overlay>
      )}
    </div>
  );
}
