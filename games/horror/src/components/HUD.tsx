import { useEffect } from "react";
import { isTouchDevice } from "@fungame/game-sdk";
import { FUSE_TOTAL } from "../game/level";
import { useGameStore } from "../game/store";

function lockPointer() {
  // 触屏设备不支持 Pointer Lock，由 Player 里的虚拟摇杆 / 拖动视角接管
  if (isTouchDevice()) return;
  const canvas = document.querySelector("canvas");
  const result = canvas?.requestPointerLock() as unknown as Promise<void> | undefined;
  if (result && typeof result.catch === "function") result.catch(() => undefined);
}

export default function HUD() {
  const phase = useGameStore((state) => state.phase);
  const fuses = useGameStore((state) => state.fuses);
  const powerOn = useGameStore((state) => state.powerOn);
  const battery = useGameStore((state) => state.battery);
  const stamina = useGameStore((state) => state.stamina);
  const fear = useGameStore((state) => state.fear);
  const prompt = useGameStore((state) => state.prompt);
  const toast = useGameStore((state) => state.toast);
  const toastAt = useGameStore((state) => state.toastAt);
  const locked = useGameStore((state) => state.locked);
  const deaths = useGameStore((state) => state.deaths);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      if (useGameStore.getState().toastAt === toastAt) useGameStore.getState().dismissToast();
    }, 4600);
    return () => window.clearTimeout(timer);
  }, [toast, toastAt]);

  const objective = powerOn
    ? "撤离：乘电梯离开 B3"
    : fuses >= FUSE_TOTAL
      ? "前往走廊尽头的配电箱"
      : `在病房里找到保险丝（${fuses} / ${FUSE_TOTAL}）`;

  const startGame = () => {
    useGameStore.getState().start();
    lockPointer();
  };

  const retry = () => {
    useGameStore.getState().retry();
    lockPointer();
  };

  return (
    <div className="hud">
      <div className="fear" style={{ opacity: fear * 0.92 }} />
      <div className="vignette" />

      {phase === "playing" && (
        <>
          <div className="panel objective">
            <span className="label">目标</span>
            <p>{objective}</p>
            <div className="fuse-row">
              {Array.from({ length: FUSE_TOTAL }, (_, index) => (
                <span key={index} className={index < fuses ? "fuse-dot filled" : "fuse-dot"} />
              ))}
              <span className="fuse-text">{fuses} / {FUSE_TOTAL}</span>
            </div>
          </div>

          <div className="panel meters">
            <div className="meter">
              <span>手电</span>
              <div className="bar">
                <i
                  className={battery < 0.25 ? "battery low" : "battery"}
                  style={{ width: `${battery * 100}%` }}
                />
              </div>
            </div>
            <div className="meter">
              <span>体力</span>
              <div className="bar">
                <i className="stamina" style={{ width: `${stamina * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="crosshair" />
          {prompt && <div className="prompt">{prompt}</div>}
          {!locked && <div className="lock-hint">点击画面锁定鼠标 · ESC 暂停</div>}
        </>
      )}

      {toast && (
        <div key={toastAt} className="toast">
          {toast}
        </div>
      )}

      {phase === "title" && (
        <div className="overlay title">
          <div className="title-card">
            <p className="kicker">POLY HAVEN ASSETS · PSYCHOLOGICAL HORROR</p>
            <h1>BLACKWOOD</h1>
            <h2>B3 封锁区</h2>
            <p className="blurb">
              五枚保险丝散落在废弃病房的阴影里。
              <br />
              恢复供电，乘电梯离开。
              <br />
              <em>别让它听见你。</em>
            </p>
            <div className="controls">
              <span><b>WASD</b> 移动</span>
              <span><b>SHIFT</b> 冲刺</span>
              <span><b>C</b> 蹲下</span>
              <span><b>F</b> 手电</span>
              <span><b>E</b> 交互</span>
              <span><b>鼠标</b> 视角</span>
            </div>
            <button className="start" onClick={startGame}>
              进入 B3
            </button>
            <p className="footnote">
              场景贴图与道具来自 Poly Haven（CC0），音效来自 Mixkit。戴上耳机，关掉灯。
            </p>
          </div>
        </div>
      )}

      {phase === "dead" && (
        <div className="overlay dead">
          <div className="title-card">
            <p className="kicker">SIGNAL LOST</p>
            <h1 className="red">它抓住了你</h1>
            <p className="blurb">B3 的记录里，又少了一个巡夜人。</p>
            <p className="stat">死亡次数：{deaths}</p>
            <button className="start" onClick={retry}>
              再次进入
            </button>
          </div>
        </div>
      )}

      {phase === "won" && (
        <div className="overlay won">
          <div className="title-card">
            <p className="kicker">SURVIVED</p>
            <h1>你活着离开了 B3</h1>
            <p className="blurb">
              电梯门在身后合拢。走廊里，有什么东西停下了脚步。
            </p>
            <p className="stat">死亡次数：{deaths}</p>
            <button className="start" onClick={retry}>
              再来一次
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
