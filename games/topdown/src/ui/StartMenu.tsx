/** 开屏主菜单：ComfyUI 主视觉 + 标题 + 核心玩法亮点 + 操作速查 + 最高分。 */
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { ART } from "../scene/assets";
import { ArrowRightIcon, BurstIcon, SoundIcon } from "./icons";

const FEATURES = [
  { icon: "刃", name: "回旋月刃", desc: "绕身自动切割", tone: "teal" },
  { icon: "弹", name: "星能飞弹", desc: "追踪四连发", tone: "gold" },
  { icon: "星", name: "震地新星", desc: "冲击波击退", tone: "violet" },
  { icon: "陨", name: "流星火雨", desc: "范围爆炸灼烧", tone: "orange" },
];

export function StartMenu() {
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${ART.keyart})` }}>
      <div className="menu-shade" aria-hidden="true" />
      <div className="menu-fireflies" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} style={{ left: `${8 + ((i * 37) % 84)}%`, top: `${14 + ((i * 53) % 72)}%`, animationDelay: `${(i * 0.7) % 4}s`, animationDuration: `${3.4 + (i % 4) * 0.8}s` }} />
        ))}
      </div>

      <header className="menu-top">
        <div className="brand-chip">
          <span className="brand-dot" />
          <span>FUNGAME 原创 · 2.5D 俯视爽感割草</span>
        </div>
        <div className="menu-top-right">
          <div className="best-chip">
            <span className="best-label">最高分</span>
            <b>{best > 0 ? best.toLocaleString("en-US") : "—"}</b>
          </div>
          <button type="button" className="icon-btn" onClick={() => setMuted(!muted)} aria-label={muted ? "开启音效" : "静音"} title={muted ? "开启音效 [M]" : "静音 [M]"}>
            <SoundIcon muted={muted} size={18} />
          </button>
        </div>
      </header>

      <main className="menu-main">
        <section className="menu-hero">
          <div className="hero-kicker">
            <span className="kicker-line" />
            <span>星野花园 · 4 分钟解压无双</span>
          </div>

          <h1 className="hero-title" aria-label="星野大割草 MOWSTAR 3D">
            <span className="title-cn">星野</span>
            <span className="title-cn accent">大割草</span>
            <span className="title-star" aria-hidden="true">✦</span>
          </h1>
          <p className="hero-en">MOWSTAR 3D</p>
          <p className="hero-poem">一机在手，草海清空！</p>
          <p className="hero-desc">
            驾驶星割机冲进黄昏星野：旋刃绕身、飞弹追踪、新星震荡、流星天降，四件武器全自动开火。冲刺穿潮、攒满星能一口气<span>星爆清屏</span>，升级三选一越割越猛，迎战吞星大王与它的星蚀形态。
          </p>

          <div className="feature-row" aria-label="自动武器">
            {FEATURES.map((f) => (
              <div key={f.name} className={`feature-chip tone-${f.tone}`}>
                <span className="feature-ico">{f.icon}</span>
                <span className="feature-txt">
                  <b>{f.name}</b>
                  <small>{f.desc}</small>
                </span>
              </div>
            ))}
          </div>

          <div className="menu-actions">
            <button type="button" className="cta" onClick={() => startRun()}>
              <span className="cta-glow" aria-hidden="true" />
              <span className="cta-main">
                <BurstIcon size={24} />
                开始割草
              </span>
              <span className="cta-sub">PRESS ENTER · 4 MIN RUN</span>
              <ArrowRightIcon className="cta-arrow" size={22} />
            </button>
            <div className="menu-quickkeys" aria-label="操作速查">
              <span><kbd>WASD</kbd> 移动</span>
              <span><kbd>空格</kbd> 冲刺</span>
              <span><kbd>E</kbd> 星爆</span>
              <span><kbd>1 2 3</kbd> 选强化</span>
              <span><kbd>Esc</kbd> 暂停</span>
            </div>
          </div>

          <div className="menu-foes" aria-label="敌潮与首领">
            <span className="foes-label">敌潮</span>
            <span className="foe-dot violet">咕噜团</span>
            <span className="foe-dot orange">刺刺虫</span>
            <span className="foe-dot blue">石墩墩</span>
            <span className="foe-dot magenta">幽幽眼</span>
            <span className="foe-dot boss">吞星大王 ×2 形态</span>
          </div>
        </section>
      </main>

      <footer className="menu-foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI Z-IMAGE → TRELLIS2</span>
        <span>ACE-STEP 1.5</span>
        <span>BLENDER 5.2</span>
      </footer>
    </div>
  );
}
