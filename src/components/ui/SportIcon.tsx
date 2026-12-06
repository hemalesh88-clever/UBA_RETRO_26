import { Crown, Flame, Medal, Waves } from '@phosphor-icons/react';

interface SportIconProps {
  sportId?: string | null;
  className?: string;
}

/**
 * Sport-specific vector icon mapper covering all official RETRO sports (and historical fallbacks).
 */
export default function SportIcon({ sportId, className = 'w-4 h-4' }: SportIconProps) {
  const id = (sportId || '').trim().toLowerCase();

  switch (id) {
    case 'cricket':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M16.5 3.5L20.5 7.5L10 18L6 14L16.5 3.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M6 14L3.5 16.5L7.5 20.5L10 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="17.5" cy="17.5" r="2.5" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'football':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <polygon points="12,8 15.8,10.8 14.3,15.2 9.7,15.2 8.2,10.8" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M12 8V3M15.8 10.8L20.5 9M14.3 15.2L17.5 19.2M9.7 15.2L6.5 19.2M8.2 10.8L3.5 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'hockey':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M17 4L9.5 18.5C8.9 19.6 7.5 20 6.3 19.5C5 19 4.5 17.5 5.2 16.3L6.5 14" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="17.5" cy="17.5" r="2.2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      );
    case 'volleyball':
    case 'throwball':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 12C12 7.5 15 4.2 18.5 5.8M12 12C8 14.5 4.2 13 4.2 9.2M12 12C15 15 14.5 19.5 10.5 20.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'basketball':
    case 'handball':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <path d="M3.2 12H20.8M12 3.2V20.8M5.8 5.8C8.5 8.5 8.5 15.5 5.8 18.2M18.2 5.8C15.5 8.5 15.5 15.5 18.2 18.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'athletics':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="12" cy="13" r="7.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M12 9.5V13.5L14.5 15.5M9.5 3H14.5M12 3V5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'tennis':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <ellipse cx="14" cy="10" rx="5.5" ry="6.5" transform="rotate(45 14 10)" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9.5 14.5L4 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="6.5" cy="7.5" r="2" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    case 'badminton':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <path d="M13 18.5C13 19.9 11.9 21 10.5 21C9.1 21 8 19.9 8 18.5L7 15.5H14L13 18.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M7 15.5L4.5 5.5L8.5 7L10.5 4L12.5 7L16.5 5.5L14 15.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'table-tennis':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <circle cx="13.5" cy="9.5" r="5.8" stroke="currentColor" strokeWidth="1.8" />
          <path d="M9.2 13.8L4.5 18.5C3.9 19.1 3.9 20 4.5 20.5C5 21.1 5.9 21.1 6.5 20.5L11.2 15.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="18.5" cy="17.5" r="2.2" stroke="currentColor" strokeWidth="1.7" />
        </svg>
      );
    case 'carrom':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.7" />
          <circle cx="7.5" cy="7.5" r="1" fill="currentColor" />
          <circle cx="16.5" cy="7.5" r="1" fill="currentColor" />
          <circle cx="7.5" cy="16.5" r="1" fill="currentColor" />
          <circle cx="16.5" cy="16.5" r="1" fill="currentColor" />
        </svg>
      );
    case 'swimming':
      return <Waves className={className} aria-hidden="true" />;
    case 'chess':
      return <Crown className={className} aria-hidden="true" />;
    case 'yoga':
      return <Flame className={className} aria-hidden="true" />;
    default:
      return <Medal className={className} aria-hidden="true" />;
  }
}
