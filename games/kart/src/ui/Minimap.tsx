/** 赛道小地图：SVG 路径 + 车手光点（菜单卡片与 HUD 共用）。 */
import { useMemo } from "react";
import type { TrackRuntime } from "../game/spline";

export interface MapDot {
  s: number;
  color: string;
  isPlayer?: boolean;
}

export function Minimap({
  tr,
  dots,
  size = 140,
  className,
  stroke = "#ffffff",
  accent = "#35e6ff",
}: {
  tr: TrackRuntime;
  dots?: MapDot[];
  size?: number;
  className?: string;
  stroke?: string;
  accent?: string;
}) {
  const d = useMemo(() => {
    const pts = tr.minimap;
    return pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") + " Z";
  }, [tr]);
  const n = tr.minimap.length;
  const start = tr.minimap[0];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} aria-hidden="true">
      <path d={d} fill="none" stroke="rgba(6,12,38,0.75)" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round" />
      <path d={d} fill="none" stroke={stroke} strokeWidth="4.2" strokeLinejoin="round" strokeLinecap="round" />
      <path d={d} fill="none" stroke={accent} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" strokeDasharray="3 7" opacity="0.9" />
      <circle cx={start[0]} cy={start[1]} r="3.6" fill="#fff" stroke="#10162e" strokeWidth="1.4" />
      {dots?.map((dot, i) => {
        const idx = Math.floor((((dot.s % 1) + 1) % 1) * n) % n;
        const [x, y] = tr.minimap[idx];
        return (
          <g key={i}>
            {dot.isPlayer ? <circle cx={x} cy={y} r="6" fill="#ffe27a" opacity="0.35" /> : null}
            <circle cx={x} cy={y} r={dot.isPlayer ? 4.4 : 3.1} fill={dot.color} stroke={dot.isPlayer ? "#fff" : "rgba(10,16,40,0.8)"} strokeWidth={dot.isPlayer ? 1.8 : 1} />
          </g>
        );
      })}
    </svg>
  );
}
