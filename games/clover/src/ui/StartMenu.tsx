/** 开屏菜单：ComfyUI 四叶草奇旅主视觉背景 + 关卡卡片 + 操作说明。 */
import { useState } from "react";
import { TEX } from "../scene/assets";
import { LEVEL_META, LEVEL_COUNT } from "../game/levels";
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";

const THEME_LABEL: Record<string, string> = { day: "晴日", sunset: "黄昏", night: "星夜" };

export function StartMenu() {
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const [level, setLevel] = useState(0);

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
            <span>3D 卡通横版动作冒险</span>
          </div>
          <h1 className="hero-title">
            <span>四叶草</span>
            <span className="accent">奇旅</span>
          </h1>
          <p className="hero-en">CLOVER QUEST</p>
          <p className="hero-poem">踩扁芽芽怪，踢飞铁壳虫，冲过旗杆！</p>
          <p className="hero-desc">
            跟小冒险家豆丁一起穿过风铃原野：顶问号砖、啃星苹果变大、摇星铃无敌，跳过深坑与刺刺球，在三座风格各异的舞台里冲向终点方格旗。
          </p>

          <ul className="hero-features">
            <li>
              <b>三种舞台</b>
              <span>青草坡 · 落日溪谷 · 星灯山丘</span>
            </li>
            <li>
              <b>经典机关</b>
              <span>问号砖 / 可碎砖块 / 弹簧 / 移动木台 / 水管</span>
            </li>
            <li>
              <b>三大能力</b>
              <span>星苹果变大 · 星铃无敌 · 铁壳虫滑壳清场</span>
            </li>
          </ul>

          <div className="menu-record">
            最高分 <b>{best}</b>
            <span className="sep">|</span>3 条命 · 每关 300 秒 · 100 枚金币 +1 命
          </div>

          <div className="level-cards" role="radiogroup" aria-label="选择舞台">
            {LEVEL_META.map((m, i) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={level === i}
                className={`level-card theme-${m.theme} ${level === i ? "is-on" : ""}`}
                onClick={() => setLevel(i)}
                onDoubleClick={() => startRun(i)}
              >
                <span className="level-id">{m.id}</span>
                <span className="level-name">{m.name}</span>
                <span className="level-theme">{THEME_LABEL[m.theme]} · {m.nameEn}</span>
              </button>
            ))}
          </div>

          <button type="button" className="cta" onClick={() => startRun(Math.min(level, LEVEL_COUNT - 1))}>
            <span className="cta-main">{level === 0 ? "开始冒险" : `从 ${LEVEL_META[level].id} ${LEVEL_META[level].name} 出发`}</span>
            <span className="cta-sub">PRESS ENTER · {LEVEL_META[level].nameEn.toUpperCase()}</span>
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
              <h2>冒险指南</h2>
            </div>
            <span className="panel-stamp">叶</span>
          </header>

          <ul className="keys">
            <li>
              <span className="key-group"><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd></span>
              <span>左右移动</span>
            </li>
            <li>
              <span className="key-group"><kbd>空格</kbd> / <kbd>W</kbd> / <kbd>↑</kbd></span>
              <span>跳跃（按得越久跳得越高）</span>
            </li>
            <li>
              <span className="key-group"><kbd>Shift</kbd> / <kbd>X</kbd></span>
              <span>按住奔跑</span>
            </li>
            <li>
              <span className="key-group"><kbd>Esc</kbd> / <kbd>P</kbd></span>
              <span>暂停</span>
            </li>
            <li>
              <span className="key-group"><kbd>M</kbd></span>
              <span>静音开关</span>
            </li>
            <li>
              <span className="key-group"><kbd>手柄</kbd></span>
              <span>方向键 / 摇杆移动 · A 跳跃 · X 奔跑 · Start 暂停</span>
            </li>
          </ul>

          <ol className="panel-rules">
            <li>
              <span>01</span>从上方踩芽芽怪和扑扑蛾；铁壳虫踩一下缩壳，撞上去把壳踢飞清场；刺刺球踩不得。
            </li>
            <li>
              <span>02</span>从下方顶问号砖拿金币与道具；变大后能顶碎砖块，受伤只会变小，小个子受伤掉一条命。
            </li>
            <li>
              <span>03</span>落坑 / 超时也会掉命，从最近的检查点重生；抓准时机跳上旗杆，越高分越多。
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
