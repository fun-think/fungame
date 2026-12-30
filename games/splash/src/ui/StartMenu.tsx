/** 开屏菜单：ComfyUI 水上乐园主视觉 + 标题 + 障碍图鉴 + 操作指南 + 最高纪录。 */
import { setMuted, startRun, unlockAudio } from "../game/session";
import { useGameStore } from "../game/store";
import { TEX } from "../scene/assets";
import {
  BarricadeIcon,
  BrandMark,
  BuoyIcon,
  DuckIcon,
  RingIcon,
  SoundOffIcon,
  SoundOnIcon,
  StarfishIcon,
  TrophyIcon,
} from "./icons";

export function StartMenu() {
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

  const start = () => {
    unlockAudio();
    startRun();
  };

  return (
    <div className="menu" style={{ backgroundImage: `url(${TEX.backdrop})` }}>
      <div className="menu__wash" aria-hidden="true" />
      <div className="menu__sparkles" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>

      <header className="menu__top">
        <div className="brand">
          <BrandMark className="brand__mark" />
          <div>
            <p className="brand__eyebrow">TROPICAL WATER PARK · SLIDE RUNNER</p>
            <p className="brand__sub">趣游盒子 · 3D 水上乐园滑道跑酷</p>
          </div>
        </div>
        <button type="button" className="icon-pill" onClick={() => setMuted(!muted)} aria-label={muted ? "开启音效" : "静音"}>
          {muted ? <SoundOffIcon /> : <SoundOnIcon />}
          <span>{muted ? "静音" : "音效"}</span>
        </button>
      </header>

      <main className="menu__main">
        <section className="hero">
          <p className="hero__kicker">
            <span className="hero__dot" />
            3D 无尽滑行 · 三条滑道 · 三颗爱心
          </p>
          <h1 className="hero__title">
            <span>浪花</span>
            <em>滑道</em>
          </h1>
          <p className="hero__en">
            SPLASH RUSH <b>3D</b>
          </p>
          <p className="hero__tagline">左右转向 · 起跳腾空 · 冲向浪尖！</p>
          <p className="hero__desc">
            带着冲浪板的企鹅从彩虹水滑道俯冲而下：顺着蜿蜒下坡的弯道一路滑行，左右变道绕开红白浮标，起跳越过翻滚的圆环与条纹路障，一路收集金色海星叠高连击倍率，偶尔接住戴墨镜的幸运金鸭补回一颗爱心。
          </p>

          <div className="hazards" aria-label="障碍与收集物图鉴">
            <div className="hazard">
              <BuoyIcon />
              <div>
                <b>浮标</b>
                <span>又高又窄 · 变道绕开</span>
              </div>
            </div>
            <div className="hazard">
              <RingIcon />
              <div>
                <b>圆环</b>
                <span>低矮好跳 · 轻点起跳</span>
              </div>
            </div>
            <div className="hazard">
              <BarricadeIcon />
              <div>
                <b>路障</b>
                <span>可绕可跳 · 看准时机</span>
              </div>
            </div>
            <div className="hazard hazard--gold">
              <StarfishIcon />
              <div>
                <b>金海星</b>
                <span>+10 分 · 连击最高 ×3</span>
              </div>
            </div>
            <div className="hazard hazard--gold">
              <DuckIcon />
              <div>
                <b>幸运金鸭</b>
                <span>+100 分 · 恢复 1 颗心</span>
              </div>
            </div>
          </div>

          <div className="menu__cta-row">
            <button type="button" className="cta" onClick={start}>
              <span className="cta__main">开始俯冲</span>
              <span className="cta__sub">ENTER / 点击出发</span>
            </button>
            <div className="record">
              <span className="record__label">
                <TrophyIcon /> 最高纪录
              </span>
              <b className="record__score">{best.score.toLocaleString()}</b>
              <span className="record__sub">最远 {best.distance} m · 最高连击 {best.maxCombo}</span>
            </div>
          </div>
        </section>

        <aside className="guide glass" aria-label="操作说明">
          <header className="guide__head">
            <div>
              <span className="guide__kicker">HOW TO RIDE</span>
              <h2>滑行指南</h2>
            </div>
            <span className="guide__stamp">冲浪板</span>
          </header>
          <ul className="keys">
            <li>
              <span className="keys__k">
                <kbd>←</kbd>
                <kbd>→</kbd>
                <i>/</i>
                <kbd>A</kbd>
                <kbd>D</kbd>
              </span>
              <span>左右变道，绕开浮标</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>空格</kbd>
                <i>/</i>
                <kbd>↑</kbd>
                <kbd>W</kbd>
              </span>
              <span>起跳越过圆环与路障</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>手机</kbd>
              </span>
              <span>左右滑动转向 · 上滑或轻点起跳</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>鼠标</kbd>
              </span>
              <span>左右拖动转向 · 单击起跳</span>
            </li>
            <li>
              <span className="keys__k">
                <kbd>Esc</kbd>
                <kbd>M</kbd>
              </span>
              <span>暂停 / 静音 · 手柄 Start 暂停、A 起跳</span>
            </li>
          </ul>
          <ol className="rules">
            <li>
              <span>01</span>撞上浮标、圆环或路障会损失 1 颗爱心；3 颗心用完本局结束，受击后有短暂无敌可以穿过去。
            </li>
            <li>
              <span>02</span>连续吃海星不断档：3 / 6 / 10 / 15 连击把倍率抬到 ×1.5 / ×2 / ×2.5 / ×3；2.8 秒内没接到下一颗就断连。
            </li>
            <li>
              <span>03</span>滑道是蜿蜒下坡的大滑梯：全靠重力往下滑，陡坡加速、缓坡减速，速度冲上 18 / 22.5 / 28 m/s 依次进入「激流勇进」「狂涛骇浪」「怒海飞驰」；分数 = 滑行距离 + 收集得分。
            </li>
          </ol>
        </aside>
      </main>

      <footer className="menu__foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI Z-IMAGE · TRELLIS2</span>
        <span>BLENDER 5.2</span>
        <span>WEB AUDIO</span>
      </footer>
    </div>
  );
}
