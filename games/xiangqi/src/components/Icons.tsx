/** 轻量内联 SVG 图标（不引入图标库，保持包体精简与风格统一）。 */

export type IconName =
  | "undo"
  | "bulb"
  | "flag"
  | "restart"
  | "sound"
  | "mute"
  | "camera"
  | "pause"
  | "play"
  | "menu"
  | "close"
  | "scroll"
  | "home"
  | "user"
  | "cpu"
  | "spark";

export function Icon({ name, size = 20, strokeWidth = 1.8 }: { name: IconName; size?: number; strokeWidth?: number }) {
  const p = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (name) {
    case "undo":
      return (
        <svg {...p}>
          <path d="M9 14 4 9l5-5" />
          <path d="M4 9h10a6 6 0 0 1 0 12h-3" />
        </svg>
      );
    case "bulb":
      return (
        <svg {...p}>
          <path d="M9 18h6M10 21h4" />
          <path d="M12 3a6 6 0 0 0-4 10.5c.7.6 1 1.4 1 2.5h6c0-1.1.3-1.9 1-2.5A6 6 0 0 0 12 3Z" />
        </svg>
      );
    case "flag":
      return (
        <svg {...p}>
          <path d="M5 21V4" />
          <path d="M5 4c4-2 7 2 14 0v10c-7 2-10-2-14 0" />
        </svg>
      );
    case "restart":
      return (
        <svg {...p}>
          <path d="M3 12a9 9 0 1 0 3.2-6.9L3 8" />
          <path d="M3 3v5h5" />
        </svg>
      );
    case "sound":
      return (
        <svg {...p}>
          <path d="M4 9v6h4l5 4V5L8 9H4Z" />
          <path d="M16 9.5a4 4 0 0 1 0 5M18.5 7a7.5 7.5 0 0 1 0 10" />
        </svg>
      );
    case "mute":
      return (
        <svg {...p}>
          <path d="M4 9v6h4l5 4V5L8 9H4Z" />
          <path d="m16.5 9.5 5 5m0-5-5 5" />
        </svg>
      );
    case "camera":
      return (
        <svg {...p}>
          <path d="M4 8h3l1.6-2h6.8L17 8h3v11H4V8Z" />
          <circle cx="12" cy="13.4" r="3.2" />
        </svg>
      );
    case "pause":
      return (
        <svg {...p}>
          <path d="M8 5v14M16 5v14" />
        </svg>
      );
    case "play":
      return (
        <svg {...p} fill="currentColor" stroke="none">
          <path d="M7 4.8v14.4a.6.6 0 0 0 .92.5l11-7.2a.6.6 0 0 0 0-1L7.92 4.3A.6.6 0 0 0 7 4.8Z" />
        </svg>
      );
    case "menu":
      return (
        <svg {...p}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...p}>
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      );
    case "scroll":
      return (
        <svg {...p}>
          <path d="M7 4h11a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H8a3 3 0 0 1-3-3V6" />
          <path d="M5 18a2 2 0 0 1 2-2h13M8 8h8M8 12h6" />
        </svg>
      );
    case "home":
      return (
        <svg {...p}>
          <path d="m3 11 9-7 9 7" />
          <path d="M5 10v10h14V10" />
          <path d="M10 20v-6h4v6" />
        </svg>
      );
    case "user":
      return (
        <svg {...p}>
          <circle cx="12" cy="8" r="3.6" />
          <path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" />
        </svg>
      );
    case "cpu":
      return (
        <svg {...p}>
          <rect x="7" y="7" width="10" height="10" rx="2" />
          <rect x="10" y="10" width="4" height="4" rx="0.6" />
          <path d="M9 3v2M15 3v2M9 19v2M15 19v2M3 9h2M3 15h2M19 9h2M19 15h2" />
        </svg>
      );
    case "spark":
      return (
        <svg {...p}>
          <path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18l-1.8-5.4L4.5 10.8 10.2 9 12 3.5Z" />
          <path d="M18.5 16.5 19.2 18.8 21.5 19.5 19.2 20.2 18.5 22.5 17.8 20.2 15.5 19.5 17.8 18.8 18.5 16.5Z" />
        </svg>
      );
  }
}
