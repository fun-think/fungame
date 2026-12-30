import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 20, ...rest }: P) {
  return { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, ...rest };
}

export function SoundIcon({ muted, ...p }: P & { muted?: boolean }) {
  return (
    <svg {...base(p)}>
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" />
      {muted ? <path d="M17 9l4 6m0-6l-4 6" /> : <><path d="M16.5 8.5a5 5 0 010 7" /><path d="M19 6a8.5 8.5 0 010 12" /></>}
    </svg>
  );
}
export function PauseIcon(p: P) {
  return <svg {...base(p)}><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" /></svg>;
}
export function PlayIcon(p: P) {
  return <svg {...base(p)}><path d="M7 5l12 7-12 7V5z" fill="currentColor" stroke="none" /></svg>;
}
export function RestartIcon(p: P) {
  return <svg {...base(p)}><path d="M4 12a8 8 0 108-8" /><path d="M4 4v5h5" /></svg>;
}
export function HomeIcon(p: P) {
  return <svg {...base(p)}><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /><path d="M10 20v-6h4v6" /></svg>;
}
export function ArrowRightIcon(p: P) {
  return <svg {...base(p)}><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></svg>;
}
export function FlameIcon(p: P) {
  return <svg {...base(p)}><path d="M12 3c1.3 3.8-3.2 5.4-3.2 9.2a3.2 3.2 0 006.2.8c-.2-2.2 1.2-3.4 2.3-4.8 2 2 3.2 4.4 2.2 7.7-.9 3-3.7 5.1-7.3 5.1-4.4 0-7.7-3.2-7.7-7.6C4.5 8.6 9 6.7 12 3z" fill="currentColor" stroke="none" /></svg>;
}
export function BoltIcon(p: P) {
  return <svg {...base(p)}><path d="M13.5 2L5.5 13h5.2l-1.2 9 8.5-12h-5.4l1-8z" fill="currentColor" stroke="none" /></svg>;
}
export function TrophyIcon(p: P) {
  return <svg {...base(p)}><path d="M8 4h8v5a4 4 0 01-8 0V4z" /><path d="M8 5H5a3 3 0 003 3M16 5h3a3 3 0 01-3 3" /><path d="M12 13v4M8 20h8M9 17h6v3H9z" /></svg>;
}
export function SwordIcon(p: P) {
  return <svg {...base(p)}><path d="M14.5 4.5l5 5L9 20l-5 1 1-5 9.5-11.5z" /><path d="M12 7l5 5" /></svg>;
}
export function ShieldIcon(p: P) {
  return <svg {...base(p)}><path d="M12 3l8 3v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3z" /><path d="M9 12l2 2 4-4" /></svg>;
}
export function UsersIcon(p: P) {
  return <svg {...base(p)}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5" /><circle cx="17.5" cy="9" r="2.6" /><path d="M16.5 14.7c2.7.2 4.5 2 4.5 4.8" /></svg>;
}
export function CpuIcon(p: P) {
  return <svg {...base(p)}><rect x="6" y="6" width="12" height="12" rx="2" /><rect x="9.5" y="9.5" width="5" height="5" rx="1" fill="currentColor" stroke="none" /><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" /></svg>;
}
