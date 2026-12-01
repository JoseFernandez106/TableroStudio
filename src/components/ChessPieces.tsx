import React, { useId } from 'react';

interface ChessPieceProps {
  pieceKey: string; // e.g., 'wp', 'bk', 'wq'
  className?: string;
}

export const ChessPiece: React.FC<ChessPieceProps> = ({ pieceKey, className = 'w-full h-full' }) => {
  const uid = useId().replace(/:/g, '');
  const wGrad = `wg-${uid}`;
  const wShade = `ws-${uid}`;
  const bGrad = `bg-${uid}`;
  const bShade = `bs-${uid}`;
  const shadowId = `sh-${uid}`;

  const renderSharedDefs = () => (
    <defs>
      <linearGradient id={wGrad} x1="15%" y1="10%" x2="85%" y2="92%">
        <stop offset="0%" stopColor="#FFFFFF" />
        <stop offset="52%" stopColor="#F4EFE3" />
        <stop offset="100%" stopColor="#D3C8B2" />
      </linearGradient>
      <linearGradient id={wShade} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#E9E1CE" />
        <stop offset="50%" stopColor="#C8BCA3" />
        <stop offset="100%" stopColor="#B5A68A" />
      </linearGradient>
      <linearGradient id={bGrad} x1="15%" y1="8%" x2="88%" y2="92%">
        <stop offset="0%" stopColor="#4F5869" />
        <stop offset="42%" stopColor="#2A303C" />
        <stop offset="100%" stopColor="#141820" />
      </linearGradient>
      <linearGradient id={bShade} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#3B4352" />
        <stop offset="50%" stopColor="#1E232D" />
        <stop offset="100%" stopColor="#10131A" />
      </linearGradient>
      <filter id={shadowId} x="-15%" y="-10%" width="130%" height="135%">
        <feDropShadow dx="0" dy="1.8" stdDeviation="1.2" floodColor="#000000" floodOpacity="0.34" />
      </filter>
    </defs>
  );

  switch (pieceKey) {
    case 'wp':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#1E2024" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22.5 8.5c-2.3 0-4.15 1.85-4.15 4.15 0 1.05.38 2.02 1.03 2.75-2.15 1.15-3.55 3.35-3.55 5.85 0 1.92.85 3.65 2.2 4.82-2.95 1.12-7.03 5.2-7.03 12.68h23c0-7.48-4.08-11.56-7.03-12.68 1.35-1.17 2.2-2.9 2.2-4.82 0-2.5-1.4-4.7-3.55-5.85.65-.73 1.03-1.7 1.03-2.75 0-2.3-1.85-4.15-4.15-4.15z"
              fill={`url(#${wGrad})`}
            />
            <path d="M16.4 25.4c2.1.6 10.1.6 12.2 0" fill="none" stroke="#8C7F66" strokeWidth="1.1" />
            <rect x="10.2" y="36.2" width="24.6" height="3.2" rx="1.2" fill={`url(#${wShade})`} />
            <path d="M19.8 11.2a2.2 2.2 0 0 1 2.4-1.4" fill="none" stroke="#FFFFFF" strokeWidth="1.1" />
          </g>
        </svg>
      );

    case 'bp':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#0B0D11" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22.5 8.5c-2.3 0-4.15 1.85-4.15 4.15 0 1.05.38 2.02 1.03 2.75-2.15 1.15-3.55 3.35-3.55 5.85 0 1.92.85 3.65 2.2 4.82-2.95 1.12-7.03 5.2-7.03 12.68h23c0-7.48-4.08-11.56-7.03-12.68 1.35-1.17 2.2-2.9 2.2-4.82 0-2.5-1.4-4.7-3.55-5.85.65-.73 1.03-1.7 1.03-2.75 0-2.3-1.85-4.15-4.15-4.15z"
              fill={`url(#${bGrad})`}
            />
            <path d="M16.5 25.5c2 .65 10 .65 12 0" fill="none" stroke="#8F9BB0" strokeWidth="1.05" opacity="0.65" />
            <rect x="10.2" y="36.2" width="24.6" height="3.2" rx="1.2" fill={`url(#${bShade})`} />
            <path d="M19.8 11.2a2.2 2.2 0 0 1 2.4-1.4" fill="none" stroke="#94A3B8" strokeWidth="1" opacity="0.7" />
          </g>
        </svg>
      );

    case 'wn':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#1E2024" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22 9.5C32.8 10.6 38.2 18.2 37.6 38.2H14.5c0-8.6 9.8-6.4 8.2-20.5"
              fill={`url(#${wGrad})`}
            />
            <path
              d="M24 18c.4 2.8-5.4 7.2-8 9-2.8 1.9-2.8 4.2-5 3.9-1-.9 1.4-3 0-3-1 0 1.1 1.2 0 2-1 0-4.2.9-4.2-4 0-2.2 5.9-11.8 5.9-11.8s1.9-2 2-3.6c-.7-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.8-2 2.5-3c1 0 1 3 1 3"
              fill={`url(#${wGrad})`}
            />
            <path d="M27.2 12.6c4.1 2.2 6.8 8.3 6.8 21.8" fill="none" stroke="#B5A68A" strokeWidth="1.4" />
            <circle cx="15" cy="15.3" r="0.85" fill="#1E2024" stroke="none" />
            <path d="M9.4 24.4a.65.65 0 1 1-1.3 0 .65.65 0 0 1 1.3 0z" fill="#1E2024" stroke="none" />
            <rect x="12" y="36.2" width="27" height="3.2" rx="1.2" fill={`url(#${wShade})`} />
          </g>
        </svg>
      );

    case 'bn':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#0B0D11" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M22 9.5C32.8 10.6 38.2 18.2 37.6 38.2H14.5c0-8.6 9.8-6.4 8.2-20.5"
              fill={`url(#${bGrad})`}
            />
            <path
              d="M24 18c.4 2.8-5.4 7.2-8 9-2.8 1.9-2.8 4.2-5 3.9-1-.9 1.4-3 0-3-1 0 1.1 1.2 0 2-1 0-4.2.9-4.2-4 0-2.2 5.9-11.8 5.9-11.8s1.9-2 2-3.6c-.7-1-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.8-2 2.5-3c1 0 1 3 1 3"
              fill={`url(#${bGrad})`}
            />
            <path d="M26.5 12.2c4.4 2.4 7.4 8.6 7.4 22.2" fill="none" stroke="#94A3B8" strokeWidth="1.15" opacity="0.55" />
            <circle cx="15" cy="15.3" r="0.95" fill="#CBD5E1" stroke="none" />
            <path d="M9.4 24.4a.65.65 0 1 1-1.3 0 .65.65 0 0 1 1.3 0z" fill="#CBD5E1" stroke="none" />
            <rect x="12" y="36.2" width="27" height="3.2" rx="1.2" fill={`url(#${bShade})`} />
          </g>
        </svg>
      );

    case 'wb':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#1E2024" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M9 36.2c3.4-.95 10.1.45 13.5-2 3.4 2.45 10.1 1.05 13.5 2 0 0 1.6.55 2.8 1.9-.65.95-1.6.95-2.9.45-3.4-.95-10.1.45-13.4-1-3.3 1.45-10 .05-13.4 1-1.3.5-2.25.5-2.9-.45 1.2-1.35 2.8-1.9 2.8-1.9z"
              fill={`url(#${wShade})`}
            />
            <path
              d="M15 32.2c2.5 2.4 12.5 2.4 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"
              fill={`url(#${wGrad})`}
            />
            <circle cx="22.5" cy="8" r="2.4" fill={`url(#${wGrad})`} />
            <path d="M17.5 26.2h10M15.2 30h14.6M22.5 15.5v5M20 18h5" fill="none" stroke="#6B6251" strokeWidth="1.25" />
          </g>
        </svg>
      );

    case 'bb':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#0B0D11" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M9 36.2c3.4-.95 10.1.45 13.5-2 3.4 2.45 10.1 1.05 13.5 2 0 0 1.6.55 2.8 1.9-.65.95-1.6.95-2.9.45-3.4-.95-10.1.45-13.4-1-3.3 1.45-10 .05-13.4 1-1.3.5-2.25.5-2.9-.45 1.2-1.35 2.8-1.9 2.8-1.9z"
              fill={`url(#${bShade})`}
            />
            <path
              d="M15 32.2c2.5 2.4 12.5 2.4 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"
              fill={`url(#${bGrad})`}
            />
            <circle cx="22.5" cy="8" r="2.4" fill={`url(#${bGrad})`} />
            <path d="M17.5 26.2h10M15.2 30h14.6M22.5 15.5v5M20 18h5" fill="none" stroke="#94A3B8" strokeWidth="1.2" opacity="0.75" />
          </g>
        </svg>
      );

    case 'wr':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#1E2024" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 14V9h4v2h5V9h5v2h5V9h4v5l-3 3H14l-3-3z" fill={`url(#${wGrad})`} />
            <rect x="14" y="17" width="17" height="12.5" fill={`url(#${wGrad})`} />
            <path d="M12.5 32l1.5-2.5h17l1.5 2.5H12.5z" fill={`url(#${wShade})`} />
            <rect x="12" y="32" width="21" height="3.8" rx="0.8" fill={`url(#${wGrad})`} />
            <rect x="9.2" y="35.8" width="26.6" height="3.4" rx="1.1" fill={`url(#${wShade})`} />
            <path d="M11.5 14h22M14.5 17h16" fill="none" stroke="#9E9279" strokeWidth="1" />
          </g>
        </svg>
      );

    case 'br':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#0B0D11" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path d="M11 14V9h4v2h5V9h5v2h5V9h4v5l-3 3H14l-3-3z" fill={`url(#${bGrad})`} />
            <rect x="14" y="17" width="17" height="12.5" fill={`url(#${bGrad})`} />
            <path d="M12.5 32l1.5-2.5h17l1.5 2.5H12.5z" fill={`url(#${bShade})`} />
            <rect x="12" y="32" width="21" height="3.8" rx="0.8" fill={`url(#${bGrad})`} />
            <rect x="9.2" y="35.8" width="26.6" height="3.4" rx="1.1" fill={`url(#${bShade})`} />
            <path d="M11.5 14h22M14.5 17h16M14.5 29.5h16M12.5 32h20M12.5 35.8h20" fill="none" stroke="#94A3B8" strokeWidth="0.95" opacity="0.6" />
          </g>
        </svg>
      );

    case 'wq':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#1E2024" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1L25.5 24.5 22.5 10l-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
              fill={`url(#${wGrad})`}
            />
            <path
              d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
              fill={`url(#${wShade})`}
            />
            <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke="#7E735D" strokeWidth="1.1" />
            <circle cx="6" cy="12" r="2.1" fill={`url(#${wGrad})`} />
            <circle cx="14" cy="9" r="2.1" fill={`url(#${wGrad})`} />
            <circle cx="22.5" cy="8" r="2.1" fill={`url(#${wGrad})`} />
            <circle cx="31" cy="9" r="2.1" fill={`url(#${wGrad})`} />
            <circle cx="39" cy="12" r="2.1" fill={`url(#${wGrad})`} />
          </g>
        </svg>
      );

    case 'bq':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#0B0D11" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1L25.5 24.5 22.5 10l-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
              fill={`url(#${bGrad})`}
            />
            <path
              d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
              fill={`url(#${bShade})`}
            />
            <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0M11 36.2c6.5-.8 16.5-.8 23 0" fill="none" stroke="#94A3B8" strokeWidth="1" opacity="0.65" />
            <circle cx="6" cy="12" r="2.1" fill={`url(#${bGrad})`} />
            <circle cx="14" cy="9" r="2.1" fill={`url(#${bGrad})`} />
            <circle cx="22.5" cy="8" r="2.1" fill={`url(#${bGrad})`} />
            <circle cx="31" cy="9" r="2.1" fill={`url(#${bGrad})`} />
            <circle cx="39" cy="12" r="2.1" fill={`url(#${bGrad})`} />
          </g>
        </svg>
      );

    case 'wk':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#1E2024" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.6V6M20 8.2h5" fill="none" strokeWidth="1.6" />
            <path
              d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
              fill={`url(#${wGrad})`}
            />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4v3.5-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={`url(#${wGrad})`}
            />
            <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke="#857962" strokeWidth="1.15" />
          </g>
        </svg>
      );

    case 'bk':
      return (
        <svg viewBox="0 0 45 45" className={className} aria-hidden="true">
          {renderSharedDefs()}
          <g filter={`url(#${shadowId})`} stroke="#0B0D11" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22.5 11.6V6M20 8.2h5" fill="none" stroke="#CBD5E1" strokeWidth="1.6" />
            <path
              d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
              fill={`url(#${bGrad})`}
            />
            <path
              d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4v3.5-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
              fill={`url(#${bGrad})`}
            />
            <path
              d="M32 29.5s8.5-4 6-9.7C34.2 14 25 18 22.5 24.5v2.1-2.1C20 18 9.9 14 7 19.8 4.5 25.5 11.8 28.8 11.8 28.8"
              fill="none"
              stroke="#94A3B8"
              strokeWidth="1"
              opacity="0.55"
            />
            <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke="#94A3B8" strokeWidth="1.05" opacity="0.65" />
          </g>
        </svg>
      );

    default:
      return null;
  }
};
