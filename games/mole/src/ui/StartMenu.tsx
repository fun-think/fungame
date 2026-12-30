/** 开屏菜单：ComfyUI 花园主视觉背景 + 标题 + 地鼠图鉴 + 操作说明。 */
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { TEX } from "../scene/assets";
import { BombIcon, CrownIcon, HelmetIcon, MoleFaceIcon } from "./icons";

export function StartMenu() {
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

  return (
    <div className="menu-screen" style={{ backgroundImage: `url(${TEX.backdrop})` }}>
      <div className="menu-shade" aria-hidden="true" />
      <button type="button" className="menu-mute" onClick={() => setMuted(!muted)} aria-label={muted ? "开启音效" : "静音"}>
        {muted ? "静音" : "音效"}
      </button>

      <div className="menu-inner">
        <section className="menu-hero">
          <div className="hero-eyebrow">
            <span className="eyebrow-line" />
            <span>3D 卡通打地鼠 · 60 秒冲刺</span>
          </div>
          <h1 className="hero-title">
            <span>锤锤</span>
            <span className="accent">地鼠</span>
          </h1>
          <p className="hero-en">WHACK-A-MOLE 3D</p>
          <p className="hero-poem">瞄准地洞，一锤定音！</p>
          <p className="hero-desc">
            举起刻着金星的大木槌，守好爷爷的花圃：地鼠从九宫格土洞里探头就敲下去，追着戴王冠的金地鼠加时，把铁盔地鼠的钢盔敲飞，千万别碰到冒火花的炸弹！
          </p>

          <div className="almanac" aria-label="地鼠图鉴">
            <div className="almanac-card">
              <MoleFaceIcon className="almanac-ico" />
              <div>
                <b>普通地鼠</b>
                <span>+100 分 · 连击升倍</span>
              </div>
            </div>
            <div className="almanac-card gold">
              <CrownIcon className="almanac-ico" />
              <div>
                <b>金冠地鼠</b>
                <span>+400 分 · 时间 +3 秒</span>
              </div>
            </div>
            <div className="almanac-card steel">
              <HelmetIcon className="almanac-ico" />
              <div>
                <b>铁盔地鼠</b>
                <span>两锤：+50 敲飞铁盔，+150 击倒</span>
              </div>
            </div>
            <div className="almanac-card bomb">
              <BombIcon className="almanac-ico" />
              <div>
                <b>炸弹</b>
                <span>别敲！-1 颗心 · 木槌卡住 0.9 秒</span>
              </div>
            </div>
          </div>

          <div className="menu-record">
            最高分 <b>{best}</b>
            <span className="sep">|</span>60 秒 · 3 颗心 · 连击 4 / 8 / 12 升 ×2 / ×3 / ×4
          </div>

          <button type="button" className="cta" onClick={() => startRun()}>
            <span className="cta-main">开始敲地鼠</span>
            <span className="cta-sub">PRESS ENTER · 60 SECOND ROUND</span>
          </button>
        </section>

        <section className="menu-panel" aria-label="操作说明">
          <span className="panel-corner tl" />
          <span className="panel-corner tr" />
          <span className="panel-corner bl" />
          <span className="panel-corner br" />
          <header className="panel-head">
            <div>
              <span className="panel-kicker">操作</span>
              <h2>守园指南</h2>
            </div>
            <span className="panel-stamp">锤</span>
          </header>

          <ul className="keys">
            <li>
              <span className="key-group"><kbd>鼠标</kbd> / <kbd>触屏</kbd></span>
              <span>移到地洞瞄准，左键 / 点击敲锤</span>
            </li>
            <li>
              <span className="key-group"><kbd>Q</kbd><kbd>W</kbd><kbd>E</kbd> / <kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / <kbd>Z</kbd><kbd>X</kbd><kbd>C</kbd></span>
              <span>按格直接敲（数字键 1–9 也可以）</span>
            </li>
            <li>
              <span className="key-group"><kbd>方向键</kbd> + <kbd>空格</kbd></span>
              <span>移动光标并敲击</span>
            </li>
            <li>
              <span className="key-group"><kbd>F</kbd> / <kbd>右键</kbd></span>
              <span>星锤充能满后发动狂热</span>
            </li>
            <li>
              <span className="key-group"><kbd>Esc</kbd> / <kbd>M</kbd></span>
              <span>暂停 / 静音</span>
            </li>
            <li>
              <span className="key-group"><kbd>手柄</kbd></span>
              <span>摇杆 / 十字键选洞 · A 敲锤 · X 狂热 · Start 暂停</span>
            </li>
          </ul>

          <ol className="panel-rules">
            <li>
              <span>01</span>连续命中不落空：4 连 ×2、8 连 ×3、12 连 ×4；敲空 / 地鼠溜走 / 炸弹都会断连击。
            </li>
            <li>
              <span>02</span>每敲中一只地鼠为星锤充能（铁盔 / 金鼠 +2），充满后按 F 发动 6 秒星锤狂热：自动敲飞冒头的地鼠、分数 ×2、顺便拆弹。
            </li>
            <li>
              <span>03</span>60 秒内分越高越好；3 颗心被炸弹炸光会提前结束。最后 10 秒进入地鼠狂欢，盯紧金冠地鼠！
            </li>
          </ol>
        </section>
      </div>

      <footer className="menu-foot">
        <span>REACT THREE FIBER</span>
        <span>COMFYUI TRELLIS2</span>
        <span>BLENDER 5.2</span>
        <span>WEB AUDIO</span>
      </footer>
    </div>
  );
}
