import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 18, ...rest }: P) {
  return { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...rest };
}

export function IconFlag(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M5 21V4" />
      <path d="M5 5h11l-2 4 2 4H5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconAlarm(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M6 17h12l-1.5-3V9a4.5 4.5 0 0 0-9 0v5L6 17z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
      <path d="M3 6l2 2M21 6l-2 2" />
    </svg>
  );
}

export function IconSkull(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M12 3a8 8 0 0 0-8 8c0 2.6 1.2 4.4 3 5.5V20h10v-3.5c1.8-1.1 3-2.9 3-5.5a8 8 0 0 0-8-8z" fill="currentColor" stroke="none" />
      <circle cx="9" cy="11" r="1.7" fill="#0c2423" stroke="none" />
      <circle cx="15" cy="11" r="1.7" fill="#0c2423" stroke="none" />
      <path d="M10.5 17.5v2.5M13.5 17.5v2.5" stroke="#0c2423" />
    </svg>
  );
}

export function IconEye(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconCross(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconFlame(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M12 2c1 4 5 5.5 5 10.5A5 5 0 0 1 12 18a5 5 0 0 1-5-5.5C7 9 9 7.5 12 2z" fill="currentColor" stroke="none" />
      <path d="M8 18.5c.6 2 2.2 3.5 4 3.5s3.4-1.5 4-3.5c-1 .8-2.4 1.2-4 1.2s-3-.4-4-1.2z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconChest(p: P) {
  return (
    <svg {...base(p)}>
      <rect x="3" y="9" width="18" height="11" rx="2" fill="currentColor" stroke="none" />
      <path d="M3 11c0-3 1.5-5 5-5h8c3.5 0 5 2 5 5" />
      <rect x="10.5" y="11" width="3" height="4" rx="1" fill="#0c2423" stroke="none" />
    </svg>
  );
}

export function IconBell(p: P) {
  return <IconAlarm {...p} />;
}

export function IconCrown(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M3 8l4.5 4L12 4l4.5 8L21 8l-2 11H5L3 8z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconArrow(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M12 3l7 10h-4v8H9v-8H5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconPistol(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M3 7h15l3 3v2h-8l-1 2H8l-1.5 7H4l1-7H3V7z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconRifle(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M2 10l4-2h13l3 2v2h-6l-1 2h-3l-1 2h-2l1-4H9l-2 6H5l1.5-6H2v-2z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconShotgun(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M2 10h19v3H9l-1 2H6l1-2H2v-3z" fill="currentColor" stroke="none" />
      <path d="M15 13l1 5h2l-1-5z" fill="currentColor" stroke="none" />
      <path d="M3 9l4-2v2H3z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconSniper(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M2 11h20v2.5H2z" fill="currentColor" stroke="none" />
      <rect x="8" y="7" width="7" height="2.6" rx="1" fill="currentColor" stroke="none" />
      <path d="M3 13.5l-1 5h2.5l1-5zM9 13.5l-1 4h2l1-4z" fill="currentColor" stroke="none" />
      <path d="M16 9.5h5v1.5h-5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconBottle(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M10 2h4v4l2 3v11a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V9l2-3V2z" fill="currentColor" stroke="none" />
      <path d="M12 2v4" stroke="#0c2423" />
    </svg>
  );
}

export function IconSoundOn(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
      <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  );
}

export function IconSoundOff(p: P) {
  return (
    <svg {...base(p)}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
      <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" />
    </svg>
  );
}

export function IconMouse(p: P) {
  return (
    <svg {...base(p)}>
      <rect x="6" y="2.5" width="12" height="19" rx="6" />
      <path d="M12 6v4" />
    </svg>
  );
}

export function IconCrosshair(p: P) {
  return (
    <svg {...base(p)}>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v5M12 17v5M2 12h5M17 12h5" />
    </svg>
  );
}

export function IconBinoc(p: P) {
  return (
    <svg {...base(p)}>
      <circle cx="7" cy="14" r="4.5" />
      <circle cx="17" cy="14" r="4.5" />
      <path d="M9 10l1.5-5h3L15 10M11.5 14h1" />
    </svg>
  );
}

export const WEAPON_ICON: Record<string, (p: P) => React.ReactElement> = {
  pistol: IconPistol,
  rifle: IconRifle,
  shotgun: IconShotgun,
  sniper: IconSniper,
  molotov: IconBottle,
};
