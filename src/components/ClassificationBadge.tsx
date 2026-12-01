import React from 'react';
import type { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/chessHelpers';

interface ClassificationBadgeProps {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showTooltip?: boolean;
}

const SIZE_CLASSES = {
  xs: 'w-4 h-4',
  sm: 'w-5 h-5',
  md: 'w-6 h-6',
  lg: 'w-7 h-7',
};

export const ClassificationBadge: React.FC<ClassificationBadgeProps> = ({
  classification,
  size = 'sm',
  showTooltip = true,
}) => {
  const meta = CLASSIFICATION_META[classification];
  const dimClass = SIZE_CLASSES[size];

  const renderGlyph = () => {
    switch (classification) {
      case 'brilliant':
        // Crisp double exclamation with diamond sparkle
        return (
          <svg viewBox="0 0 24 24" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
            <path
              d="M7.5 4.5h2.7l-.5 9.5H8L7.5 4.5zm6.3 0h2.7l-.5 9.5h-1.7l-.5-9.5z"
              fill="#09111A"
            />
            <circle cx="8.85" cy="17.8" r="1.45" fill="#09111A" />
            <circle cx="15.15" cy="17.8" r="1.45" fill="#09111A" />
          </svg>
        );
      case 'great':
        return (
          <svg viewBox="0 0 24 24" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
            <path d="M10.4 4.5h3.2l-.7 10h-1.8l-.7-10z" fill="#FFFFFF" />
            <circle cx="12" cy="18.2" r="1.65" fill="#FFFFFF" />
          </svg>
        );
      case 'best':
        return (
          <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" fill="none" aria-hidden="true">
            <path
              d="M12 3.2l2.55 5.18 5.72.83-4.13 4.03.97 5.69L12 16.24l-5.11 2.69.97-5.69-4.13-4.03 5.72-.83L12 3.2z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'excellent':
        return (
          <svg viewBox="0 0 24 24" className="w-[68%] h-[68%]" fill="none" aria-hidden="true">
            <path
              d="M5.5 12.5l4.2 4.3 8.8-9.3"
              stroke="#062218"
              strokeWidth="3.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'good':
        return (
          <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="none" aria-hidden="true">
            <path
              d="M6.5 12.6l3.6 3.6 7.4-7.8"
              stroke="#122106"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'book':
        return (
          <svg viewBox="0 0 24 24" className="w-[66%] h-[66%]" fill="none" aria-hidden="true">
            <path
              d="M4.5 6.2c2.4-.7 5-.4 7 1v11.3c-2-1.2-4.6-1.4-7-.7V6.2zm15 0c-2.4-.7-5-.4-7 1v11.3c2-1.2 4.6-1.4 7-.7V6.2z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'inaccuracy':
        return (
          <svg viewBox="0 0 24 24" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
            <path
              d="M6.5 8.5c0-1.9 1.6-3.2 3.6-3.2 2 0 3.4 1.1 3.4 2.8 0 1.3-.7 2.1-1.9 2.8-.9.5-1.2 1-1.2 2v.6H8.3v-.8c0-1.4.5-2.3 1.7-3 .8-.5 1.2-.9 1.2-1.5 0-.7-.5-1.1-1.2-1.1-.8 0-1.3.5-1.4 1.4H6.5zm1.7 7.6h2.4v2.4H8.2v-2.4zm7.4-10.8h2.6l-.5 8.8h-1.6l-.5-8.8zm.2 10.8h2.2v2.4h-2.2v-2.4z"
              fill="#1E1403"
            />
          </svg>
        );
      case 'mistake':
        return (
          <svg viewBox="0 0 24 24" className="w-[72%] h-[72%]" fill="none" aria-hidden="true">
            <path
              d="M8.3 8.8c0-2.1 1.7-3.6 3.9-3.6 2.2 0 3.7 1.3 3.7 3.1 0 1.4-.7 2.3-2 3.1-1 .6-1.3 1.1-1.3 2.1v.7h-2.3v-.9c0-1.5.6-2.5 1.8-3.3.9-.5 1.3-1 1.3-1.7 0-.8-.6-1.3-1.4-1.3-.9 0-1.4.6-1.5 1.6H8.3zm1.9 8h2.6v2.6h-2.6v-2.6z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'blunder':
        return (
          <svg viewBox="0 0 24 24" className="w-[74%] h-[74%]" fill="none" aria-hidden="true">
            <path
              d="M4.8 8.7c0-1.9 1.5-3.3 3.4-3.3 1.9 0 3.2 1.1 3.2 2.8 0 1.3-.6 2.1-1.7 2.8-.8.5-1.1.9-1.1 1.8v.6H6.7v-.8c0-1.3.5-2.2 1.5-2.9.8-.5 1.1-.9 1.1-1.5 0-.7-.5-1.1-1.1-1.1-.7 0-1.2.5-1.3 1.4H4.8zm1.7 7.4h2.2v2.3H6.5v-2.3zm6.2-7.4c0-1.9 1.5-3.3 3.4-3.3 1.9 0 3.2 1.1 3.2 2.8 0 1.3-.6 2.1-1.7 2.8-.8.5-1.1.9-1.1 1.8v.6h-1.9v-.8c0-1.3.5-2.2 1.5-2.9.8-.5 1.1-.9 1.1-1.5 0-.7-.5-1.1-1.1-1.1-.7 0-1.2.5-1.3 1.4h-2.1zm1.7 7.4h2.2v2.3h-2.2v-2.3z"
              fill="#FFFFFF"
            />
          </svg>
        );
      case 'forced':
      default:
        return (
          <svg viewBox="0 0 24 24" className="w-[65%] h-[65%]" fill="none" aria-hidden="true">
            <path
              d="M5 12h12m0 0l-4.5-4.5M17 12l-4.5 4.5"
              stroke="#0F172A"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
    }
  };

  return (
    <span
      className={`${dimClass} rounded-full inline-flex items-center justify-center shrink-0 shadow-sm ring-1 ring-black/35 select-none`}
      style={{
        background: `linear-gradient(145deg, ${meta.color}, ${meta.color}dd)`,
      }}
      title={showTooltip ? `${meta.label} (${meta.short})` : undefined}
      aria-label={meta.label}
    >
      {renderGlyph()}
    </span>
  );
};
