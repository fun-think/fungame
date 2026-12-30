/** 界面 SVG 图标：海星 / 爱心 / 金鸭 / 三种障碍 / 控制按钮。全部为内联矢量，不依赖外部素材。 */
import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

export function StarfishIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" {...props}>
      <path
        d="M12 1.9c.5 0 .9.3 1.1.8l2.3 4.9 5.2.7c.6.1 1 .5 1.2 1 .1.5 0 1-.4 1.4l-3.9 3.7 1 5.3c.1.6-.1 1.1-.5 1.4-.4.3-1 .3-1.5.1L12 18.7l-4.6 2.5c-.5.2-1.1.2-1.5-.1-.4-.3-.6-.8-.5-1.4l1-5.3-3.9-3.7c-.4-.4-.5-.9-.4-1.4.2-.5.6-.9 1.2-1l5.2-.7 2.3-4.9c.2-.5.6-.8 1.2-.8Z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <circle cx="9" cy="9.2" r=".8" fill="rgba(255,255,255,.55)" />
      <circle cx="15.2" cy="10.4" r=".6" fill="rgba(255,255,255,.45)" />
      <circle cx="11.8" cy="14.8" r=".65" fill="rgba(255,255,255,.4)" />
    </svg>
  );
}

export function HeartIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M12 20.6c-.3 0-.6-.1-.8-.3C7.2 16.9 3.3 13.8 3.3 9.4c0-2.9 2.2-5.2 5-5.2 1.5 0 2.9.7 3.7 1.8.8-1.1 2.2-1.8 3.7-1.8 2.8 0 5 2.3 5 5.2 0 4.4-3.9 7.5-7.9 10.9-.2.2-.5.3-.8.3Z" />
      <path d="M7.4 8.2c.2-1 1-1.7 2-1.8" stroke="rgba(255,255,255,.55)" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function DuckIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M13.1 4.2c2 0 3.6 1.4 3.6 3.3 0 1.2-.7 2.3-1.8 2.9 1.5 1 2.6 2.9 2.6 4.9 0 3.2-2.9 5.2-6.5 5.2-3.9 0-6.6-2.2-6.6-5.5 0-2.3 1.6-4.1 3.8-4.6l1.7-.4c-.1-.5-.1-1 0-1.5.4-2 2-3.1 3.2-2.6.4-.9 1-1.5 1.3-1.4.2.5.2 1.1.1 1.7-.3-.1-.9-.2-1.4 0Z" />
      <path d="M17 8.3 22 9l-4.6 1.9Z" fill="#ff9a2e" />
      <circle cx="14.2" cy="6.6" r=".85" fill="#10253a" />
    </svg>
  );
}

export function BuoyIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" {...props}>
      <path d="M12 6.5 8.3 16h7.4Z" fill="#ff5a4a" />
      <path d="M10.9 8.7h2.2l.5 1.6h-3.2Zm-.8 3.2h3.8l.5 1.6H9.6Z" fill="#fff7ec" />
      <rect x="6.4" y="16.4" width="11.2" height="3.8" rx="1.9" fill="#ff5a4a" />
      <rect x="7.4" y="19.4" width="9.2" height="1.5" rx=".7" fill="#0f6f8f" />
      <rect x="11.2" y="3.9" width="1.6" height="2.8" rx=".8" fill="#ffb63d" />
      <circle cx="12" cy="3.4" r="1.8" fill="#ffb63d" />
      <circle cx="11.5" cy="3" r=".6" fill="#fff3c2" />
    </svg>
  );
}

export function RingIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" {...props}>
      <circle cx="12" cy="12.6" r="8" fill="#ff5a4a" />
      <path d="M12 4.6a8 8 0 0 1 5.7 2.4l-2.4 2.3A4.6 4.6 0 0 0 12 8.1Zm-8 7.4a8 8 0 0 1 1.7-4.9l2.8 2.4a4.4 4.4 0 0 0-.8 2.5Zm3.1 5.3a8 8 0 0 1-2.7-3.7l3.5-1a4.4 4.4 0 0 0 1.5 2.1Zm8.5.2-1.9-2.9a4.4 4.4 0 0 0 1.1-2.6h3.7a8 8 0 0 1-2.9 5.5Z" fill="#fff7ec" />
      <circle cx="12" cy="12.6" r="3.6" fill="#0d5a7e" />
      <circle cx="12" cy="12.6" r="3.6" fill="none" stroke="#ffd257" strokeWidth="1.1" strokeDasharray="2 2.4" />
    </svg>
  );
}

export function BarricadeIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" {...props}>
      <rect x="2.4" y="8.2" width="19.2" height="7.2" rx="1.6" fill="#ff8a2e" />
      <path d="M5.2 15.4h2.6L10 8.2H7.4Zm6 0h2.6l2.2-7.2h-2.6Zm6 0h1.9V8.2h-3.7Z" fill="#fff7ec" />
      <rect x="4.2" y="15.2" width="2.6" height="5" rx="1" fill="#139a9c" />
      <rect x="17.2" y="15.2" width="2.6" height="5" rx="1" fill="#139a9c" />
      <circle cx="5.4" cy="6.7" r="1.9" fill="#ffb63d" />
      <circle cx="18.6" cy="6.7" r="1.9" fill="#ffb63d" />
      <circle cx="5" cy="6.3" r=".6" fill="#fff3c2" />
      <circle cx="18.2" cy="6.3" r=".6" fill="#fff3c2" />
    </svg>
  );
}

export function PauseIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" {...props}>
      <rect x="6" y="4.5" width="4.6" height="15" rx="1.6" />
      <rect x="13.4" y="4.5" width="4.6" height="15" rx="1.6" />
    </svg>
  );
}

export function PlayIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M7.2 4.6c0-1 1.1-1.6 1.9-1.1l10 6.6c.8.5.8 1.7 0 2.2l-10 6.6c-.8.5-1.9-.1-1.9-1.1Z" />
    </svg>
  );
}

export function SoundOnIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M4 9.6h3.4L12 5.6v12.8l-4.6-4H4Z" fill="currentColor" stroke="none" />
      <path d="M15.4 8.8a4.6 4.6 0 0 1 0 6.4M18.2 6.2a8.2 8.2 0 0 1 0 11.6" />
    </svg>
  );
}

export function SoundOffIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M4 9.6h3.4L12 5.6v12.8l-4.6-4H4Z" fill="currentColor" stroke="none" />
      <path d="m15.6 9.4 5 5.2m0-5.2-5 5.2" />
    </svg>
  );
}

export function HomeIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M3.6 11.4 12 4l8.4 7.4" />
      <path d="M5.8 10v9.2h12.4V10" />
      <path d="M10 19.2v-5.4h4v5.4" />
    </svg>
  );
}

export function RetryIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M19.4 12a7.4 7.4 0 1 1-2.2-5.2" />
      <path d="M19.6 4.2v4.6H15" />
    </svg>
  );
}

export function TrophyIcon(props: P) {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M7 3.4h10v2h3.2v2.2c0 2.6-1.6 4.4-4.1 4.9a6 6 0 0 1-3.1 2.4v2.5h3.4v2.2H7.6v-2.2H11v-2.5a6 6 0 0 1-3.1-2.4c-2.5-.5-4.1-2.3-4.1-4.9V5.4H7Zm-1.2 4H7v3c-1-.4-1.4-1.3-1.4-3Zm10.4 3V7.4h1.2c0 1.7-.4 2.6-1.4 3Z" />
    </svg>
  );
}

/** 开始菜单品牌徽标：浪花 + 星徽 */
export function BrandMark(props: P) {
  return (
    <svg viewBox="0 0 64 64" width="1em" height="1em" aria-hidden="true" {...props}>
      <defs>
        <linearGradient id="bm-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#19d3e6" />
          <stop offset="0.55" stopColor="#0b86c4" />
          <stop offset="1" stopColor="#ff6a4d" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="18" fill="url(#bm-bg)" />
      <rect x="2" y="2" width="60" height="60" rx="18" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="2.5" />
      <circle cx="42" cy="21" r="8.5" fill="#ffd257" />
      <path d="M6 40c8-9 14-9 22 0s14 9 22 0 10-7 10-7v17a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4Z" fill="#e9fdff" opacity=".92" />
      <path d="M8 46c7-6 12-6 19 0s12 6 19 0 8-5 8-5v9a3 3 0 0 1-3 3H11a3 3 0 0 1-3-3Z" fill="#12a8cf" opacity=".85" />
      <path d="M22 33c4-6 9-10 15-12-2 5-1 9 3 13-6-2-11-2-18-1Z" fill="#ffd257" opacity=".9" />
    </svg>
  );
}
