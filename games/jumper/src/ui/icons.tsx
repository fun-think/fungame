interface IconProps {
  className?: string;
}

export function PawnGlyph({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="16" cy="9.4" r="5.3" fill="currentColor" />
      <path
        d="M10.4 16.2c0-2 1.4-3 2.3-4.1h6.6c.9 1.1 2.3 2.1 2.3 4.1 0 2.3-1.9 3.2-2.7 5.1h-5.8c-.8-1.9-2.7-2.8-2.7-5.1Z"
        fill="currentColor"
      />
      <path
        d="M9.1 24.6c0-2.1 3.1-3.4 6.9-3.4s6.9 1.3 6.9 3.4c0 1.5-3.1 2.6-6.9 2.6s-6.9-1.1-6.9-2.6Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function SoundOnIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9.5h3.2L12 5.8v12.4L7.2 14.5H4z" />
      <path d="M15.5 9a4.3 4.3 0 0 1 0 6" />
      <path d="M18 6.5a7.7 7.7 0 0 1 0 11" />
    </svg>
  );
}

export function SoundOffIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 9.5h3.2L12 5.8v12.4L7.2 14.5H4z" />
      <path d="m16 9.5 5 5" />
      <path d="m21 9.5-5 5" />
    </svg>
  );
}

export function ArrowIcon({ className }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h13" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}
