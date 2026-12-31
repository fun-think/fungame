/** 界面图标：9 种道具的卡通矢量图标、奖杯 / 金币 / 音量 / 暂停等通用图标。 */
import type { ReactNode } from "react";
import type { ItemId } from "../game/items";
import type { CupId } from "../game/types";

interface IconProps {
  size?: number;
  className?: string;
}

function Svg({ size = 24, className, children, viewBox = "0 0 48 48" }: IconProps & { children: ReactNode; viewBox?: string }) {
  return (
    <svg width={size} height={size} viewBox={viewBox} className={className} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

/* ------------------------------ 道具图标 ------------------------------ */

export function ItemIcon({ id, size = 48, className }: { id: ItemId | string; size?: number; className?: string }) {
  switch (id) {
    case "mushroom":
      return (
        <Svg size={size} className={className}>
          <ellipse cx="24" cy="41" rx="13" ry="4" fill="#000" opacity=".18" />
          <rect x="17" y="24" width="14" height="15" rx="6" fill="#fff2dc" stroke="#7a3a1e" strokeWidth="2" />
          <path d="M5 26C5 13 14 5 24 5s19 8 19 21c0 3-2 4-5 4H10c-3 0-5-1-5-4Z" fill="#ff4d4d" stroke="#7a1f1f" strokeWidth="2.4" />
          <circle cx="16" cy="17" r="4.2" fill="#fff" />
          <circle cx="31" cy="15" r="3.2" fill="#fff" />
          <circle cx="36" cy="24" r="2.6" fill="#fff" />
          <circle cx="11" cy="25" r="2.4" fill="#fff" />
          <circle cx="24" cy="10.5" r="2.2" fill="#ffd9d0" />
          <rect x="20" y="31" width="3" height="5" rx="1.5" fill="#2b1b16" />
          <rect x="26" y="31" width="3" height="5" rx="1.5" fill="#2b1b16" />
        </Svg>
      );
    case "triple":
      return (
        <Svg size={size} className={className}>
          {[
            [14, 24, 0.72, "#ff5f8f"],
            [34, 24, 0.72, "#ff5f8f"],
            [24, 15, 0.86, "#ff4d6d"],
          ].map(([cx, cy, sc, col], i) => (
            <g key={i} transform={`translate(${(cx as number) - 12 * (sc as number)},${(cy as number) - 12 * (sc as number)}) scale(${sc})`}>
              <rect x="7" y="14" width="10" height="10" rx="4" fill="#fff2dc" stroke="#7a3a1e" strokeWidth="2" />
              <path d="M2 15C2 7 7 2 12 2s10 5 10 13c0 1.5-1 2-2.5 2h-15C3 17 2 16.5 2 15Z" fill={col as string} stroke="#7a1f1f" strokeWidth="2.2" />
              <circle cx="8" cy="10" r="2.3" fill="#fff" />
              <circle cx="15" cy="8" r="1.8" fill="#fff" />
              <circle cx="17" cy="13" r="1.4" fill="#fff" />
            </g>
          ))}
        </Svg>
      );
    case "homing":
      return (
        <Svg size={size} className={className}>
          <ellipse cx="24" cy="42" rx="10" ry="3" fill="#000" opacity=".16" />
          <path d="M24 3c6 5 9 12 9 20v9H15v-9c0-8 3-15 9-20Z" fill="#ff4d5a" stroke="#6e1520" strokeWidth="2.4" />
          <path d="M24 3c3 2.5 5 5.5 6.5 9h-13C19 8.5 21 5.5 24 3Z" fill="#fff5ec" stroke="#6e1520" strokeWidth="2" />
          <circle cx="24" cy="22" r="4.2" fill="#8fe9ff" stroke="#25406b" strokeWidth="2" />
          <path d="M15 26 7 34v6l8-5Zm18 0 8 8v6l-8-5Z" fill="#ffd23f" stroke="#8a5a10" strokeWidth="2" />
          <path d="M18 33h12l-3 6h-6Z" fill="#ffb02e" />
          <path d="M21 38c0 4 1 6 3 8 2-2 3-4 3-8Z" fill="#ffd23f" />
          <path d="M24 40c0 2 .6 3.4 1.2 4.5.6-1.1 1.2-2.5 1.2-4.5Z" fill="#ff7a2f" />
        </Svg>
      );
    case "bouncer":
      return (
        <Svg size={size} className={className}>
          <ellipse cx="24" cy="41" rx="12" ry="4" fill="#000" opacity=".15" />
          <circle cx="24" cy="24" r="17" fill="#35c8ff" stroke="#0e4a7a" strokeWidth="2.6" />
          <circle cx="24" cy="24" r="11" fill="#e9faff" stroke="#0e4a7a" strokeWidth="2" />
          <circle cx="24" cy="24" r="5" fill="#35c8ff" />
          <path d="M24 9v6M24 33v6M9 24h6M33 24h6" stroke="#0e4a7a" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M4 15c3-1 5-3 6-6M44 15c-3-1-5-3-6-6" stroke="#ffe27a" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <path d="M37 8l4 3-4 3" stroke="#ffe27a" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      );
    case "slick":
      return (
        <Svg size={size} className={className}>
          <ellipse cx="24" cy="41" rx="16" ry="4.2" fill="#000" opacity=".16" />
          <path d="M8 35c-3-5-1-11 4-12 1-7 7-11 13-10 5-3 12-1 14 5 4 2 5 7 3 11 1 5-4 9-9 8-4 3-10 3-13 0-5 2-10 1-12-2Z" fill="#ff6fb5" stroke="#7a1f55" strokeWidth="2.4" />
          <path d="M8 35c4 3 8 3 12 2 3 3 9 3 13 0 5 1 10-3 9-8 1 6-3 10-9 9-4 3-10 3-13 0-5 2-10 1-12-3Z" fill="#d93f8f" opacity=".7" />
          <ellipse cx="18" cy="24" rx="4" ry="2.6" fill="#fff" opacity=".55" transform="rotate(-20 18 24)" />
          <circle cx="19" cy="29" r="2.3" fill="#5a1240" />
          <circle cx="29" cy="29" r="2.3" fill="#5a1240" />
          <path d="M20 34c2.5 2 5.5 2 8 0" stroke="#5a1240" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M12 12c1-3 4-5 7-5" stroke="#ffd1e8" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </Svg>
      );
    case "star":
      return (
        <Svg size={size} className={className}>
          <ellipse cx="24" cy="43" rx="12" ry="3.2" fill="#000" opacity=".14" />
          <path d="M24 3.5 30.2 16l13.8 2-10 9.8 2.4 13.7L24 35l-12.4 6.5L14 27.8 4 18l13.8-2Z" fill="#ffd23f" stroke="#8a5a10" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M24 9.5 28 18l8.8 1.3-6.4 6.2 1.5 8.8L24 30.2 16.1 34.3l1.5-8.8-6.4-6.2L20 18Z" fill="#fff3a6" opacity=".65" />
          <ellipse cx="19.5" cy="23" rx="2.1" ry="3" fill="#4a2c08" />
          <ellipse cx="28.5" cy="23" rx="2.1" ry="3" fill="#4a2c08" />
          <path d="M20 29.5c2.5 2 5.5 2 8 0" stroke="#4a2c08" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M40 35l1.5 3 3 1.5-3 1.5L40 44l-1.5-3-3-1.5 3-1.5ZM7 5l1.2 2.4L10.6 8.6 8.2 9.8 7 12.2 5.8 9.8 3.4 8.6l2.4-1.2Z" fill="#fff3a6" />
        </Svg>
      );
    case "bolt":
      return (
        <Svg size={size} className={className}>
          <ellipse cx="24" cy="43" rx="11" ry="3" fill="#000" opacity=".14" />
          <path d="M28 3 9 27h11l-4 18 23-27H27Z" fill="#ffe45c" stroke="#5a2f9a" strokeWidth="2.8" strokeLinejoin="round" />
          <path d="M28 3 20 13h8l-4 9 10-11h-8Z" fill="#fff8c4" opacity=".85" />
          <path d="M36 7c1 2 .5 4-1 5M42 12c1 2 .5 4-1 5" stroke="#a78bfa" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <path d="M10 12c-2 1-3 3-3 5M6 22c-1 1-1.5 2-1.5 4" stroke="#c4b5fd" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </Svg>
      );
    case "horn":
      return (
        <Svg size={size} className={className}>
          <ellipse cx="22" cy="42" rx="14" ry="3.2" fill="#000" opacity=".14" />
          <path d="M6 19h6v14H6c-2 0-3-1-3-3v-8c0-2 1-3 3-3Z" fill="#ff7a2f" stroke="#7a3410" strokeWidth="2.4" />
          <path d="M12 19 30 9v30L12 29Z" fill="#ffb02e" stroke="#7a3410" strokeWidth="2.4" strokeLinejoin="round" />
          <ellipse cx="30" cy="24" rx="5" ry="15" fill="#ffe27a" stroke="#7a3410" strokeWidth="2.4" />
          <ellipse cx="31" cy="24" rx="2.8" ry="10" fill="#ff7a2f" />
          <path d="M38 15c3 3 4 6 4 9s-1 6-4 9M42 9c5 4 7 9 7 15s-2 11-7 15" stroke="#ffd23f" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        </Svg>
      );
    case "meteor":
      return (
        <Svg size={size} className={className}>
          <path d="M8 8c6 0 10 3 13 8l-6 5c-3-4-6-7-10-9ZM4 19c4 0 7 2 9 5l-5 4c-2-3-4-5-7-6Z" fill="#ffb02e" opacity=".85" />
          <circle cx="28" cy="27" r="14" fill="#5a3a2e" stroke="#2b1a14" strokeWidth="2.6" />
          <path d="M20 22c3-2 7-3 10-2M24 34c4 1 8 0 11-2" stroke="#8a5a44" strokeWidth="3" strokeLinecap="round" fill="none" />
          <circle cx="23" cy="27" r="3.2" fill="#3a241c" />
          <circle cx="33" cy="31" r="2.4" fill="#3a241c" />
          <circle cx="31" cy="20" r="2" fill="#3a241c" />
          <path d="M18 15c4-5 10-7 16-5-4 1-8 4-9 8Z" fill="#ff7a2f" />
          <path d="M24 11c3-2 6-3 9-2-2 1-4 3-5 5Z" fill="#ffe27a" />
          <circle cx="30" cy="24" r="2" fill="#ffd23f" />
          <circle cx="22" cy="33" r="1.6" fill="#ffd23f" />
        </Svg>
      );
    default:
      return (
        <Svg size={size} className={className}>
          <circle cx="24" cy="24" r="18" fill="#35c8ff" stroke="#fff" strokeWidth="3" />
          <path d="M24 13v11l7 5" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </Svg>
      );
  }
}

/* ------------------------------ 奖杯图标 ------------------------------ */

export function CupIcon({ id, size = 24, className }: { id: CupId | string; size?: number; className?: string } & IconProps) {
  switch (id) {
    case "lime":
      return (
        <Svg size={size} className={className}>
          <path d="M36 8C18 10 8 22 10 38c14 2 28-10 26-30Z" fill="#5ed44a" stroke="#1f6b2a" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M12 36C18 26 26 18 36 10" stroke="#1f6b2a" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M20 26c4 2 8 2 12 0M18 18c3 2 6 3 10 2" stroke="#b9f5a8" strokeWidth="2" strokeLinecap="round" fill="none" />
        </Svg>
      );
    case "flame":
      return (
        <Svg size={size} className={className}>
          <path d="M25 4c1 8 9 11 9 21 0 10-6 17-14 17S8 36 8 27c0-6 3-9 6-13 1 3 2 5 4 6 0-6 3-12 7-16Z" fill="#ff7a2f" stroke="#8a2c0a" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M23 22c1 4 5 6 5 11 0 5-3 8-7 8s-7-3-7-8c0-4 3-7 5-11 1 2 2 3 4 0Z" fill="#ffd23f" />
        </Svg>
      );
    case "star":
      return (
        <Svg size={size} className={className}>
          <path d="M24 5 30 17l13.5 2-9.8 9.6L36 42l-12-6.4L12 42l2.3-13.4L4.5 19 18 17Z" fill="#35d6ff" stroke="#0d4d7a" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M24 14 27 20l6.5 1-4.8 4.6 1.1 6.6L24 29l-5.8 3.2 1.1-6.6L14.5 21l6.5-1Z" fill="#d8fbff" />
        </Svg>
      );
    case "rainbow":
      return (
        <Svg size={size} className={className}>
          {[
            ["#ff5a5a", 19],
            ["#ffa236", 15.5],
            ["#ffe45c", 12],
            ["#5ed44a", 8.5],
            ["#35c8ff", 5],
          ].map(([col, r], i) => (
            <path key={i} d={`M${24 - (r as number)} 36a${r} ${r} 0 0 1 ${(r as number) * 2} 0`} stroke={col as string} strokeWidth="3.4" strokeLinecap="round" fill="none" />
          ))}
          <circle cx="10" cy="38" r="4" fill="#fff" />
          <circle cx="38" cy="38" r="4" fill="#fff" />
        </Svg>
      );
    default:
      return null;
  }
}

/* ------------------------------ 通用图标 ------------------------------ */

export function TrophyIcon({ size = 20, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M14 6h20v8c0 7-4 12-10 14-6-2-10-7-10-14Z" fill="#ffd23f" stroke="#8a5a10" strokeWidth="2.6" />
      <path d="M14 9H7c0 6 3 10 8 11M34 9h7c0 6-3 10-8 11" stroke="#ffd23f" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <rect x="21" y="27" width="6" height="6" fill="#e2a42a" />
      <rect x="15" y="33" width="18" height="6" rx="2" fill="#c28a1c" stroke="#8a5a10" strokeWidth="2.2" />
      <path d="M24 10l1.6 3.3 3.6.5-2.6 2.5.6 3.6L24 18.2l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5Z" fill="#fff6c8" />
    </Svg>
  );
}

export function CoinIcon({ size = 22, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <circle cx="24" cy="24" r="19" fill="#ffd23f" stroke="#b9760c" strokeWidth="3" />
      <circle cx="24" cy="24" r="14" fill="none" stroke="#fff3a8" strokeWidth="2.4" />
      <path d="M24 13l3.3 7 7.7 1.1-5.6 5.4 1.3 7.6L24 30.5 17.3 34l1.3-7.6L13 21.1l7.7-1.1Z" fill="#b9760c" />
    </Svg>
  );
}

export function SoundOnIcon({ size = 20, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M6 18h8l11-9v30l-11-9H6Z" fill="currentColor" />
      <path d="M30 16c3 3 4 5 4 8s-1 5-4 8M35 11c5 4 7 8 7 13s-2 9-7 13" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function SoundOffIcon({ size = 20, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M6 18h8l11-9v30l-11-9H6Z" fill="currentColor" />
      <path d="m31 18 10 12M41 18 31 30" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
    </Svg>
  );
}

export function PauseIcon({ size = 20, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <rect x="11" y="8" width="9" height="32" rx="2.5" fill="currentColor" />
      <rect x="28" y="8" width="9" height="32" rx="2.5" fill="currentColor" />
    </Svg>
  );
}

export function PlayIcon({ size = 20, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M14 8 40 24 14 40Z" fill="currentColor" />
    </Svg>
  );
}

export function FlagIcon({ size = 20, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M10 42V7" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      <path d="M12 8h28l-5 7 5 7H12Z" fill="currentColor" />
    </Svg>
  );
}

export function CheckIcon({ size = 16, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="m8 25 10 10L40 12" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function ArrowLeftIcon({ size = 18, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <path d="M22 10 8 24l14 14M10 24h30" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function InfoIcon({ size = 18, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <circle cx="24" cy="24" r="19" fill="none" stroke="currentColor" strokeWidth="4" />
      <circle cx="24" cy="14" r="2.8" fill="currentColor" />
      <path d="M24 21v14" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" />
    </Svg>
  );
}

export function BrandMark({ size = 44, className }: IconProps) {
  return (
    <Svg size={size} className={className}>
      <defs>
        <linearGradient id="bm-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff5a36" />
          <stop offset="0.55" stopColor="#ff2e93" />
          <stop offset="1" stopColor="#5b5cff" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="42" height="42" rx="13" fill="url(#bm-bg)" />
      <circle cx="24" cy="27" r="11.5" fill="none" stroke="#7ff3ff" strokeWidth="5" />
      <path d="M11 30h26" stroke="#ffe27a" strokeWidth="4" strokeLinecap="round" />
      <path d="M24 7l5.5 9.5h-11Z" fill="#fff" />
      <circle cx="24" cy="27" r="3.2" fill="#fff" />
    </Svg>
  );
}
