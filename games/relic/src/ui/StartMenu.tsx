import type { CSSProperties } from "react";
import { STAGES, RELICS } from "../game/constants";
import { setMuted, startRun } from "../game/session";
import { useGameStore } from "../game/store";
import { relicThumb } from "../scene/assets";
import { IconHint, IconLink, IconMute, IconSound, IconSpark } from "./icons";

const BASE = import.meta.env.BASE_URL || "/";
const STAGE_SEALS = ["壹", "贰", "叁"];

export function StartMenu() {
  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);

  return (
    <section className="menu" aria-label="琳琅宝阁 开始菜单">
      <div className="menu-bg" style={{ backgroundImage: `url(${BASE}art/backdrop.jpg)` }} aria-hidden="true" />
      <div className="menu-shade" aria-hidden="true" />

      <header className="menu-top">
        <div className="menu-brand">
          <span className="brand-seal">琳</span>
          <div>
            <b>琳琅宝阁</b>
            <small>RELIC LINK 3D</small>
          </div>
        </div>
        <button
          type="button"
          className="glass-btn"
          onClick={() => setMuted(!muted)}
          aria-label={muted ? "开启音效" : "静音"}
          title={muted ? "开启音效 (M)" : "静音 (M)"}
        >
          {muted ? <IconMute /> : <IconSound />}
          <span>{muted ? "已静音" : "音效开"}</span>
        </button>
      </header>

      <div className="menu-main">
        <div className="menu-hero">
          <p className="eyebrow">
            <IconSpark width={15} height={15} />
            3D 国风珍宝连连看 · 三阁闯关
          </p>
          <h1 className="logo">
            <span className="logo-cn">琳琅宝阁</span>
            <span className="logo-en">RELIC LINK 3D</span>
          </h1>
          <p className="tagline">
            月照云上宝阁，玉案陈列十种奇珍。找出相同的两件珍宝，用<b>最多两次转弯</b>的光带把它们连起来——清空三座阁楼，问鼎「琳琅宗师」。
          </p>
          <ul className="rule-row" aria-label="玩法要点">
            <li>
              <IconLink width={17} height={17} />
              <div>
                <b>相同成对</b>
                <span>点选两枚同款珍宝</span>
              </div>
            </li>
            <li>
              <span className="rule-glyph">≤ 2</span>
              <div>
                <b>两次转弯</b>
                <span>光带拐弯不超过两次</span>
              </div>
            </li>
            <li>
              <span className="rule-glyph jade">外圈</span>
              <div>
                <b>青玉走道</b>
                <span>连线可绕棋盘外侧</span>
              </div>
            </li>
          </ul>
        </div>

        <div className="stage-block">
          <div className="section-label">
            <span>三阁试炼</span>
            <small>THREE PAVILIONS</small>
          </div>
          <ol className="stage-row">
            {STAGES.map((st, i) => (
              <li key={st.id} className="stage-card">
                <span className="stage-seal">{STAGE_SEALS[i]}</span>
                <div className="stage-info">
                  <small>
                    {st.no} · {st.nameEn}
                  </small>
                  <b>{st.name}</b>
                  <span>
                    {st.cols} × {st.rows} · {st.kinds} 种珍宝 · {st.time} 秒
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="menu-actions">
          <button type="button" className="cta" onClick={() => startRun()}>
            <span className="cta-main">开始鉴宝</span>
            <span className="cta-sub">PRESS ENTER · 从听雨轩启程</span>
          </button>
          <div className="best-card">
            <small>历史最高鉴宝分</small>
            <b>{best > 0 ? best.toLocaleString("en-US") : "虚位以待"}</b>
            <span>{best > 0 ? "BEST SCORE" : "等待第一位鉴宝人"}</span>
          </div>
        </div>

        <p className="menu-hint">
          <IconHint width={14} height={14} />
          鼠标 / 触屏点选 · <kbd>←↑↓→</kbd> 移光标 <kbd>Enter</kbd> 选中 · <kbd>H</kbd> 提示 · <kbd>S</kbd> 重排 · <kbd>Esc</kbd> 暂停 · <kbd>M</kbd> 静音
        </p>
      </div>

      <aside className="menu-side" aria-label="珍宝图鉴">
        <div className="compendium">
          <div className="compendium-head">
            <b>珍宝图鉴</b>
            <span>十珍 · RELIC CODEX</span>
          </div>
          <div className="compendium-grid">
            {RELICS.map((r, i) => (
              <div key={r.id} className="relic-card" style={{ "--accent": r.color } as CSSProperties}>
                <div className="relic-thumb">
                  <img src={relicThumb(r.id)} alt={r.name} draggable={false} />
                </div>
                <div className="relic-meta">
                  <b>{r.name}</b>
                  <small>{r.nameEn}</small>
                </div>
                {i >= 8 ? <i className="relic-new">二层登场</i> : null}
              </div>
            ))}
          </div>
          <p className="compendium-foot">算盘与铜铃藏在第二层「藏珍阁」，第三层「摘星楼」将迎来 12 列大阵。</p>
        </div>
      </aside>
    </section>
  );
}
