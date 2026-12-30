/** UI 线性图标（内联 SVG，不依赖额外图标库）。 */
interface IconProps {
  className?: string;
  size?: number;
}

export function PauseIcon({ className, size = 18 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="4.5" width="4.2" height="15" rx="1.4" />
      <rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" />
    </svg>
  );
}

export function SoundIcon({ className, size = 18, muted = false }: IconProps & { muted?: boolean }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor" stroke="none" />
      {muted ? (
        <>
          <line x1="16" y1="9" x2="21" y2="15" />
          <line x1="21" y1="9" x2="16" y2="15" />
        </>
      ) : (
        <>
          <path d="M15.5 9a4.2 4.2 0 0 1 0 6" />
          <path d="M18.2 6.6a7.8 7.8 0 0 1 0 10.8" />
        </>
      )}
    </svg>
  );
}

export function DashIcon({ className, size = 26 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 10h9M3 16h12M5 22h9" />
      <path d="M17 16h10M22 10l6 6-6 6" fill="none" />
    </svg>
  );
}

export function BurstIcon({ className, size = 28 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      <path d="M16 2.5l3.1 7.4 7.9.7-6 5.2 1.8 7.8L16 19.6l-6.8 4 1.8-7.8-6-5.2 7.9-.7z" />
      <path d="M25.5 21.5l1.4 3 3 .4-2.2 2 .6 3-2.8-1.6-2.8 1.6.6-3-2.2-2 3-.4z" opacity="0.7" />
      <circle cx="6" cy="24" r="2" opacity="0.7" />
    </svg>
  );
}

export function ArrowRightIcon({ className, size = 20 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 12h15" />
      <path d="M13 6l6 6-6 6" />
    </svg>
  );
}

export function RestartIcon({ className, size = 18 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" />
      <path d="M4 4.5v4h4" />
    </svg>
  );
}

export function HomeIcon({ className, size = 18 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 11l8-7 8 7" />
      <path d="M6 10v9h12v-9" />
    </svg>
  );
}

export function FlameIcon({ className, size = 16 }: IconProps) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.6 2.2c.5 3.2-1.6 4.6-2.9 6.7-1.2 1.9-.7 3.8.2 4.7.2-1.7 1.2-2.7 2.1-3.5-.1 2.6 2.5 3.7 2.5 6.2 0 1.2-.7 2.2-1.6 2.7 3.1-.5 5.2-3.1 5.2-6.3 0-4.5-3.1-7.7-5.5-10.5z" />
      <path d="M8.4 14.6c-.9.9-1.4 2-1.4 3.3 0 2.3 1.7 4 4 4 .6 0 1.2-.1 1.7-.4-1.4-.5-2.3-1.8-2.3-3.3 0-1.5-.6-2.8-2-3.6z" opacity="0.75" />
    </svg>
  );
}
