import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

const base = (p: P) => ({
  viewBox: "0 0 24 24",
  width: 20,
  height: 20,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  ...p,
});

export function IconHint(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
    </svg>
  );
}

export function IconShuffle(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M3 7h3.2c1.5 0 2.9.8 3.7 2l3.2 4.8c.8 1.2 2.2 2 3.7 2H21" />
      <path d="m18 12.5 3 3.3-3 3.2" />
      <path d="M3 17h3.2c1.5 0 2.9-.8 3.7-2l.8-1.2" />
      <path d="M14.3 9.2l.8-1.2c.8-1.2 2.2-2 3.7-2H21" />
      <path d="m18 2.8 3 3.2-3 3.2" />
    </svg>
  );
}

export function IconPause(p: P) {
  return (
    <svg {...base(p)}>
      <rect x="6" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="14" y="4.5" width="4" height="15" rx="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconPlay(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2Z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconSound(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5H4Z" />
      <path d="M15.5 8.8a4.6 4.6 0 0 1 0 6.4" />
      <path d="M18.2 6.2a8.2 8.2 0 0 1 0 11.6" />
    </svg>
  );
}

export function IconMute(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5H4Z" />
      <path d="m16 9.5 5 5" />
      <path d="m21 9.5-5 5" />
    </svg>
  );
}

export function IconHome(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M4 11.5 12 4l8 7.5" />
      <path d="M6 10v9.5h12V10" />
      <path d="M10 19.5v-5h4v5" />
    </svg>
  );
}

export function IconRetry(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5" />
      <path d="M4 4.5v4.2h4.2" />
    </svg>
  );
}

export function IconClock(p: P) {
  return (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="8.4" />
      <path d="M12 7.6V12l3.2 2" />
    </svg>
  );
}

export function IconLink(p: P) {
  return (
    <svg {...base(p)}>
      <rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.6" />
      <rect x="14" y="14" width="6.5" height="6.5" rx="1.6" />
      <path d="M9.5 5.2h4.8a4 4 0 0 1 4 4v4.6" />
      <path d="M6.8 10v4.8a4 4 0 0 0 4 4H14" />
    </svg>
  );
}

export function IconCrown(p: P) {
  return (
    <svg {...base(p)}>
      <path d="m3.5 8 4.3 3.4L12 5l4.2 6.4L20.5 8l-1.6 9.2H5.1L3.5 8Z" />
      <path d="M5.5 20h13" />
    </svg>
  );
}

export function IconSpark(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M12 3.2 13.8 9l5.8 1.8-5.8 1.8L12 21l-1.8-6.4L4.4 12.8 10.2 11 12 3.2Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
