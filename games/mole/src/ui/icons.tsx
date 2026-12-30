/** HUD / 菜单共用的小图标（纯 SVG，不依赖字体或图片）。 */

export function StarIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="#ffd24a" stroke="#fff3c0" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

export function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`heart ${filled ? "filled" : ""}`} aria-hidden="true">
      <path d="M12 21s-7.2-4.5-9.4-8.4C.4 8.7 2.3 4.9 6.1 4.9c2 0 3.4 1.1 4.4 2.4l1.5 1.9 1.5-1.9c1-1.3 2.4-2.4 4.4-2.4 3.8 0 5.7 3.8 3.5 7.7C19.2 16.5 12 21 12 21z" />
    </svg>
  );
}

export function BombIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="11.5" cy="14.5" r="7.5" fill="#2b2f3a" stroke="#7d8699" strokeWidth="1.2" />
      <rect x="9.2" y="5.2" width="4.6" height="3.4" rx="1" fill="#59606f" />
      <path d="M13.5 5.6c1.6-1.2 2.8-.6 3.3.6" fill="none" stroke="#d9a25a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M16.8 3.4c.9.2 1.5 1 1.4 2-.9 0-1.6-.8-1.4-2z" fill="#ffb347" />
      <circle cx="8.6" cy="13.2" r="1.6" fill="#fff" />
      <circle cx="14.4" cy="13.2" r="1.6" fill="#fff" />
      <circle cx="8.9" cy="13.4" r="0.8" fill="#222" />
      <circle cx="14.1" cy="13.4" r="0.8" fill="#222" />
      <path d="M6.8 11.4l2.3.7M16.2 11.4l-2.3.7" stroke="#15181f" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function CrownIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M3.4 8.6l4.3 3.6L12 5.2l4.3 7 4.3-3.6-1.5 9.6H4.9z" fill="#ffd24a" stroke="#b57a10" strokeWidth="1.1" strokeLinejoin="round" />
      <circle cx="12" cy="12.4" r="1.4" fill="#f0503c" />
      <circle cx="7.6" cy="12" r="1" fill="#fff3c0" />
      <circle cx="16.4" cy="12" r="1" fill="#fff3c0" />
    </svg>
  );
}

export function HelmetIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M4.2 15.6c0-5 3.4-8.8 7.8-8.8s7.8 3.8 7.8 8.8H4.2z" fill="#9aa6b8" stroke="#4d5666" strokeWidth="1.2" />
      <rect x="2.8" y="15" width="18.4" height="2.6" rx="1.2" fill="#6c7688" />
      <path d="M12 6.8v8.2M8 8.2c1 1.6 1.4 3.6 1.4 6.4M16 8.2c-1 1.6-1.4 3.6-1.4 6.4" stroke="#5a6475" strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <circle cx="12" cy="13" r="1.1" fill="#d9e2f0" />
    </svg>
  );
}

export function MoleFaceIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <ellipse cx="12" cy="13.4" rx="8.2" ry="7.6" fill="#9a6236" />
      <ellipse cx="12" cy="15.6" rx="4.6" ry="4.2" fill="#e9c692" />
      <circle cx="8.8" cy="11.4" r="1.4" fill="#17120d" />
      <circle cx="15.2" cy="11.4" r="1.4" fill="#17120d" />
      <circle cx="8.4" cy="11" r="0.45" fill="#fff" />
      <circle cx="14.8" cy="11" r="0.45" fill="#fff" />
      <ellipse cx="12" cy="13.8" rx="1.7" ry="1.3" fill="#f39aa0" />
      <path d="M10.6 16.6h2.8v1.6h-2.8z" fill="#fff" stroke="#c9b18a" strokeWidth="0.5" />
    </svg>
  );
}
