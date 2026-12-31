/** 轻量内联图标（线性风格，统一 24 视窗）。 */
import type { ReactElement } from "react";

export type IconName =
  | "help"
  | "sound"
  | "mute"
  | "pause"
  | "play"
  | "restart"
  | "home"
  | "cards"
  | "bot"
  | "bulb"
  | "close"
  | "trophy"
  | "spark"
  | "coin"
  | "user"
  | "crown";

const PATHS: Record<IconName, ReactElement> = {
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.2 9.2a2.9 2.9 0 1 1 4.5 2.4c-.9.6-1.7 1.2-1.7 2.4" />
      <circle cx="12" cy="17.2" r="0.6" fill="currentColor" stroke="none" />
    </>
  ),
  sound: (
    <>
      <path d="M4 9.5v5h3.2l4.3 3.5V6L7.2 9.5H4Z" />
      <path d="M15.2 9a4.2 4.2 0 0 1 0 6" />
      <path d="M17.8 6.6a7.6 7.6 0 0 1 0 10.8" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9.5v5h3.2l4.3 3.5V6L7.2 9.5H4Z" />
      <path d="m15.5 9.5 5 5m0-5-5 5" />
    </>
  ),
  pause: (
    <>
      <rect x="6.5" y="5" width="3.8" height="14" rx="1.2" />
      <rect x="13.7" y="5" width="3.8" height="14" rx="1.2" />
    </>
  ),
  play: <path d="M8 5.4v13.2l10.6-6.6L8 5.4Z" />,
  restart: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.6 4.6v4.2h-4.2" />
    </>
  ),
  home: (
    <>
      <path d="m4 11 8-6.5 8 6.5" />
      <path d="M6.2 9.6V19h11.6V9.6" />
      <path d="M10 19v-5h4v5" />
    </>
  ),
  cards: (
    <>
      <rect x="8" y="4.5" width="10" height="14" rx="1.8" />
      <path d="M6 7.5 4 8.4v10.2c0 .9.7 1.5 1.6 1.4l8.4-1" />
      <path d="M13 8.5c.9 1.2 1.7 1.9 1.7 2.8a1.7 1.7 0 0 1-3.4 0c0-.9.8-1.6 1.7-2.8Z" />
    </>
  ),
  bot: (
    <>
      <rect x="4.5" y="8" width="15" height="10.5" rx="3" />
      <path d="M12 8V5.2" />
      <circle cx="12" cy="4.4" r="1.1" />
      <circle cx="9.2" cy="13" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.8" cy="13" r="1" fill="currentColor" stroke="none" />
      <path d="M9.5 16h5" />
    </>
  ),
  bulb: (
    <>
      <path d="M9 17.5h6" />
      <path d="M10 20h4" />
      <path d="M8.4 14.6a6 6 0 1 1 7.2 0c-.7.5-1.1 1.2-1.1 2.1H9.5c0-.9-.4-1.6-1.1-2.1Z" />
    </>
  ),
  close: <path d="m6 6 12 12M18 6 6 18" />,
  trophy: (
    <>
      <path d="M7 5h10v4.2a5 5 0 0 1-10 0V5Z" />
      <path d="M7 6.5H4.5v1.8A3 3 0 0 0 7.4 11M17 6.5h2.5v1.8a3 3 0 0 1-2.9 2.7" />
      <path d="M12 14.2V18M8.5 19.5h7" />
    </>
  ),
  spark: <path d="m12 3.5 2.1 5.6 5.9.4-4.5 3.8 1.4 5.7L12 15.8 7.1 19l1.4-5.7L4 9.5l5.9-.4L12 3.5Z" />,
  coin: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 7.6v8.8M9.4 10.2h5.2M9.4 13.8h5.2" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8.2" r="3.6" />
      <path d="M5 19.5c.7-3.4 3.5-5.3 7-5.3s6.3 1.9 7 5.3" />
    </>
  ),
  crown: (
    <>
      <path d="m4.5 8.5 3.8 3L12 5.5l3.7 6 3.8-3-1.5 9.5h-12L4.5 8.5Z" />
    </>
  ),
};

export function Icon({
  name,
  size = 18,
  strokeWidth = 1.8,
  filled = false,
}: {
  name: IconName;
  size?: number;
  strokeWidth?: number;
  filled?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}
