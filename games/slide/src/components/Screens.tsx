import type { ReactNode } from "react";
import { useUI } from "../game/store";
import { COURSE } from "../game/constants";
import type { GameRuntime } from "../game/runtime";
import { formatInt } from "../game/util";

interface ScreensProps {
  runtime: GameRuntime;
  onStart: () => void;
}

function Key({ children }: { children: ReactNode }) {
  return <b className="kbd">{children}</b>;
}

export function Screens({ runtime, onStart }: ScreensProps) {
  const phase = useUI((s) => s.phase);
  const finalScore = useUI((s) => s.finalScore);
  const best = useUI((s) => s.best);
  const paused = useUI((s) => s.paused);

  if (paused && phase === "riding") {
    return (
      <div className="screen screen-pause">
        <div className="screen-inner">
          <span className="eyebrow">PAUSED</span>
          <h2 className="subtitle">暂停</h2>
          <p className="desc">按 P 或 Esc 继续下滑。</p>
        </div>
      </div>
    );
  }

  if (phase === "menu") {
    return (
      <div className="screen screen-menu">
        <div className="screen-inner menu-inner">
          <div className="eyebrow">
            <span className="dot" /> REACT THREE FIBER · 空中滑道竞速
          </div>
          <h1 className="title">
            SKY<span>SLIDE</span>
          </h1>
          <div className="title-zh">
            云 端 滑 梯 <em>·</em> 落 点 即 命 运
          </div>
          <p className="desc">
            从云层之上俯冲，坐进玻璃球沿着 {COURSE.rackCount} 段悬空滑道一路向下。滑道在尽头断开——
            起跳，在空中转向，把落点压进下一段滑道的凹槽里。越靠中线，分数越高；连击会把倍率推到 2.2 倍。
          </p>

          <div className="cards">
            <div className="card">
              <b>{COURSE.rackCount}</b>
              <span>段悬空滑道</span>
            </div>
            <div className="card">
              <b>1.1</b>
              <span>公里落差</span>
            </div>
            <div className="card">
              <b>115</b>
              <span>公里/时</span>
            </div>
            <div className="card">
              <b>0</b>
              <span>次缓冲</span>
            </div>
          </div>

          <button className="cta" type="button" onClick={onStart}>
            <span>开始下滑</span>
            <em>SPACE / CLICK</em>
          </button>

          <div className="controls-line">
            <span>
              <Key>A</Key>
              <Key>D</Key> 转向 · 控制落点
            </span>
            <span>
              <Key>SPACE</Key> 起跳
            </span>
            <span>
              <Key>W</Key>
              <Key>S</Key> 俯冲 / 拉平
            </span>
            <span>
              <Key>C</Key> 切换视角
            </span>
          </div>

          <div className="meta-line">
            <span>最高分 {formatInt(best)}</span>
            <span>·</span>
            <span>种子 {runtime.course.seed.toString(16).toUpperCase()}</span>
            <span>·</span>
            <span>{Math.round(Math.abs(runtime.course.totalDrop))} m 总落差</span>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "dead") {
    return (
      <div className="screen screen-dead">
        <div className="screen-inner">
          <span className="eyebrow danger">RUN ENDED · 跌落云海</span>
          <h2 className="result-title">没接住。</h2>
          <p className="desc">
            你从第 {runtime.player.rack + 1} 段滑道的断口飞了出去。下次起跳后，用 A / D 把落点对准备用滑道的入口。
          </p>
          <div className="result-score">
            <span>本局得分</span>
            <strong>{formatInt(finalScore || runtime.score)}</strong>
          </div>
          <div className="result-best">最高分 {formatInt(best)}</div>
          <button className="cta" type="button" onClick={onStart}>
            <span>再冲一次</span>
            <em>R</em>
          </button>
        </div>
      </div>
    );
  }

  if (phase === "finished") {
    return (
      <div className="screen screen-finish">
        <div className="screen-inner">
          <span className="eyebrow">COURSE COMPLETE · 全程通关</span>
          <h2 className="result-title">穿过终点。</h2>
          <p className="desc">
            {COURSE.rackCount} 段滑道全部接住，最后一跳稳稳压进终点。玻璃球悬在云海之上，没有第二次缓冲。
          </p>
          <div className="result-score">
            <span>本局得分</span>
            <strong>{formatInt(finalScore)}</strong>
          </div>
          <div className="result-best">最高分 {formatInt(best)}</div>
          <button className="cta" type="button" onClick={onStart}>
            <span>再滑一次</span>
            <em>R</em>
          </button>
        </div>
      </div>
    );
  }

  return null;
}
