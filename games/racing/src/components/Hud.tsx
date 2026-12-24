import { useEffect, useRef, useState } from "react";
import { live } from "../game/live";
import { TOTAL_LAPS, useGame } from "../game/store";
import { AI_COUNT, MAP } from "../game/track";

function formatTime(value: number): string {
  const safe = Number.isFinite(value) && value > 0 ? value : 0;
  const minutes = Math.floor(safe / 60);
  const seconds = safe - minutes * 60;
  return `${minutes}:${seconds.toFixed(2).padStart(5, "0")}`;
}

export default function Hud() {
  const phase = useGame((state) => state.phase);
  const lap = useGame((state) => state.lap);
  const bestLap = useGame((state) => state.bestLap);
  const place = useGame((state) => state.place);
  const countdown = useGame((state) => state.countdown);
  const raceTime = useGame((state) => state.raceTime);

  const lapTimeRef = useRef<HTMLSpanElement>(null);
  const totalTimeRef = useRef<HTMLSpanElement>(null);
  const speedRef = useRef<HTMLSpanElement>(null);
  const speedFillRef = useRef<HTMLDivElement>(null);
  const coinRef = useRef<HTMLSpanElement>(null);
  const nitroFillRef = useRef<HTMLDivElement>(null);
  const playerDotRef = useRef<SVGCircleElement>(null);
  const aiDotRefs = useRef<Array<SVGCircleElement | null>>([]);

  const [showGo, setShowGo] = useState(false);

  useEffect(() => {
    if (phase !== "racing") {
      setShowGo(false);
      return;
    }
    setShowGo(true);
    const timer = window.setTimeout(() => setShowGo(false), 900);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    let raf = 0;

    const tick = () => {
      const state = useGame.getState();
      const now = performance.now();
      const total =
        state.phase === "racing"
          ? (now - state.raceStart) / 1000
          : state.phase === "finished"
            ? state.raceTime ?? 0
            : 0;
      const lapTime =
        state.phase === "racing"
          ? (now - state.lapStart) / 1000
          : state.phase === "finished"
            ? state.lastLap ?? 0
            : 0;

      if (totalTimeRef.current) {
        totalTimeRef.current.textContent = formatTime(total);
      }
      if (lapTimeRef.current) {
        lapTimeRef.current.textContent = formatTime(lapTime);
      }

      const speed = Math.round(live.speed);
      if (speedRef.current) {
        speedRef.current.textContent = String(speed).padStart(3, "0");
      }
      if (speedFillRef.current) {
        speedFillRef.current.style.transform = `scaleX(${Math.min(1, speed / 160)})`;
      }
      if (coinRef.current) {
        coinRef.current.textContent = String(live.coins).padStart(2, "0");
      }
      if (nitroFillRef.current) {
        nitroFillRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, live.nitro))})`;
      }

      const player = MAP.toSvg(live.playerPos.x, live.playerPos.z);
      if (playerDotRef.current) {
        playerDotRef.current.setAttribute("cx", player[0].toFixed(2));
        playerDotRef.current.setAttribute("cy", player[1].toFixed(2));
      }

      live.aiPos.forEach((position, index) => {
        const dot = aiDotRefs.current[index];
        if (!dot) return;
        const point = MAP.toSvg(position.x, position.z);
        dot.setAttribute("cx", point[0].toFixed(2));
        dot.setAttribute("cy", point[1].toFixed(2));
      });

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const startRace = () => useGame.getState().startRace();

  return (
    <div className="hud">
      <div className="hud__vignette" />

      {phase !== "menu" && (
        <>
          <div className="hud__top-left">
            <div className="panel stat">
              <span className="stat__label">圈数</span>
              <span className="stat__value">
                {Math.min(lap + 1, TOTAL_LAPS)}
                <em>/{TOTAL_LAPS}</em>
              </span>
            </div>
            <div className="panel stat">
              <span className="stat__label">单圈</span>
              <span className="stat__value" ref={lapTimeRef}>
                0:00.00
              </span>
            </div>
            <div className="panel stat">
              <span className="stat__label">金币</span>
              <span className="stat__value stat__value--coin" ref={coinRef}>
                00
              </span>
            </div>
            <div className="panel stat stat--wide">
              <span className="stat__label">总计</span>
              <span className="stat__value" ref={totalTimeRef}>
                0:00.00
              </span>
            </div>
          </div>

          <div className="hud__top-right">
            <div className="panel place">
              <span className="stat__label">名次</span>
              <span className="place__value">
                {place}
                <em>/{AI_COUNT + 1}</em>
              </span>
            </div>
            <div className="panel stat">
              <span className="stat__label">最快单圈</span>
              <span className="stat__value stat__value--accent">
                {bestLap == null ? "--:--.--" : formatTime(bestLap)}
              </span>
            </div>
          </div>

          <div className="panel minimap">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <path
                d={MAP.path}
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth={6}
                strokeLinejoin="round"
              />
              <path
                d={MAP.path}
                fill="none"
                stroke="rgba(255,210,63,0.75)"
                strokeWidth={1.6}
                strokeLinejoin="round"
              />
              {Array.from({ length: AI_COUNT }).map((_, index) => (
                <circle
                  key={index}
                  ref={(el) => {
                    aiDotRefs.current[index] = el;
                  }}
                  r={2}
                  cx={-20}
                  cy={-20}
                  fill={index === 0 ? "#3aa7ff" : "#5ce08a"}
                />
              ))}
              <circle ref={playerDotRef} r={2.6} cx={-20} cy={-20} fill="#ffd23f" />
            </svg>
            <span className="minimap__label">赛道</span>
          </div>

          <div className="speedo">
            <span className="speedo__value" ref={speedRef}>
              000
            </span>
            <span className="speedo__unit">KM/H</span>
            <div className="speedo__bar">
              <div className="speedo__fill" ref={speedFillRef} />
            </div>
            <div className="nitro">
              <span className="nitro__label">NOS</span>
              <div className="nitro__bar">
                <div className="nitro__fill" ref={nitroFillRef} />
              </div>
            </div>
          </div>

          <div className="hint">
            W / ↑ 加速　S / ↓ 刹车　A D 转向　空格 手刹　Shift 氮气　R 重开
            <br />
            手柄：RT 油门 · LT 刹车 · 左摇杆转向 · A 氮气 · B 手刹
          </div>
        </>
      )}

      {phase === "menu" && (
        <div className="overlay">
          <div className="menu">
            <p className="eyebrow">THREE.JS · RAPIER · 3D RACING</p>
            <h1 className="menu__title">
              极速<span>环道</span>
            </h1>
            <p className="menu__sub">3 圈决胜 · 与两名对手争夺杆位</p>
            <button type="button" className="btn" onClick={startRace}>
              开始比赛
            </button>
            <div className="menu__keys">
              <span>
                <kbd>W</kbd>
                <kbd>↑</kbd> 加速
              </span>
              <span>
                <kbd>S</kbd>
                <kbd>↓</kbd> 刹车 / 倒车
              </span>
              <span>
                <kbd>A</kbd>
                <kbd>D</kbd> 转向
              </span>
              <span>
                <kbd>空格</kbd> 手刹漂移
              </span>
              <span>
                <kbd>Shift</kbd> 氮气加速
              </span>
              <span>
                <kbd>手柄</kbd> RT 油门 LT 刹车 A 氮气 · A 开始 Start 重开
              </span>
            </div>
          </div>
        </div>
      )}

      {phase === "countdown" && (
        <div className="center-layer">
          <div key={countdown} className="countdown-number">
            {countdown}
          </div>
        </div>
      )}

      {phase === "racing" && showGo && (
        <div className="center-layer">
          <div className="go-flash">GO!</div>
        </div>
      )}

      {phase === "finished" && (
        <div className="overlay">
          <div className="panel result">
            <p className="eyebrow">比赛结束</p>
            <h2 className="result__title">第 {place} 名</h2>
            <div className="result__grid">
              <div className="result__item">
                <span>总用时</span>
                <b>{formatTime(raceTime ?? 0)}</b>
              </div>
              <div className="result__item">
                <span>最快单圈</span>
                <b>{bestLap == null ? "--:--.--" : formatTime(bestLap)}</b>
              </div>
              <div className="result__item">
                <span>金币</span>
                <b>{live.coins}</b>
              </div>
            </div>
            <button type="button" className="btn" onClick={startRace}>
              再来一局
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
