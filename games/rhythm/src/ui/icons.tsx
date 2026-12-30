/** HUD / 菜单共用的小图标（纯 SVG）。 */

export function StarIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="#ffd24a" stroke="#fff3c0" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function NoteIcon({ kind, color }: { kind: "tap" | "hold" | "slide" | "star"; color?: string }) {
  if (kind === "tap") {
    return (
      <svg viewBox="0 0 36 36" className="leg-icon" aria-hidden="true">
        <rect x="4" y="11" width="28" height="14" rx="6" fill={color ?? "#35e0ff"} />
        <rect x="8" y="14" width="20" height="4" rx="2" fill="#ffffff" opacity="0.55" />
      </svg>
    );
  }
  if (kind === "hold") {
    return (
      <svg viewBox="0 0 36 36" className="leg-icon" aria-hidden="true">
        <rect x="13" y="4" width="10" height="22" rx="4" fill={color ?? "#3dffb0"} opacity="0.55" />
        <rect x="4" y="22" width="28" height="12" rx="5" fill={color ?? "#3dffb0"} />
      </svg>
    );
  }
  if (kind === "slide") {
    return (
      <svg viewBox="0 0 36 36" className="leg-icon" aria-hidden="true">
        {[6, 18, 30].map((cx, i) => (
          <rect key={cx} x={cx - 5} y={22 - i * 6} width="10" height="10" rx="2" transform={`rotate(45 ${cx} ${27 - i * 6})`} fill={color ?? "#ff5fd2"} />
        ))}
        <path d="M9 24 L27 12" stroke={color ?? "#ff5fd2"} strokeWidth="3" strokeLinecap="round" opacity="0.6" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 36 36" className="leg-icon" aria-hidden="true">
      <path d="M18 3l4.2 9 9.8 1.2-7.2 6.8 1.8 9.8L18 25.2 9.4 29.8 11.2 20 4 13.2 13.8 12z" fill="#ffd24a" stroke="#fff3c0" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

export function HeartBeatIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M3 13h4l2-5 3 9 2.5-6 1.5 2h5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    </svg>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      {muted ? (
        <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      ) : (
        <>
          <path d="M16.5 8.5a5 5 0 010 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M19 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
