import type { ImgHTMLAttributes } from 'react';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';

export const RETRO_LOGO_PATH = '/logos/retro-logo.png';
export const RETRO_WORDMARK_PATH = '/logos/retro-wordmark.png';

interface RetroLogoProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  size?: number;
  decorative?: boolean;
}

/**
 * Approved circular RETRO crest logo (`public/logos/retro-logo.png`),
 * preserving exact aspect ratio with crisp scaling across light and dark surfaces.
 */
export default function RetroLogo({
  size = 44,
  className = '',
  alt = `${RETRO_OFFICIAL_IDENTITY.primaryBrand} official logo`,
  decorative = false,
  ...rest
}: RetroLogoProps) {
  return (
    <img
      src={RETRO_LOGO_PATH}
      alt={decorative ? '' : alt}
      aria-hidden={decorative || undefined}
      width={size}
      height={size}
      decoding="async"
      draggable={false}
      className={`object-contain select-none flex-shrink-0 ${className}`.trim()}
      {...rest}
    />
  );
}

interface RetroWordmarkProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  alt?: string;
  decorative?: boolean;
  tone?: 'auto' | 'light' | 'hero';
}

/**
 * Official graphic RETRO wordmark (`public/logos/retro-wordmark.png`) paired with `RetroLogo`
 * across navigation, hero, passes, loading screen, and portal shells.
 */
export function RetroWordmark({
  className = 'h-8 sm:h-9 w-auto',
  alt = RETRO_OFFICIAL_IDENTITY.primaryBrand,
  decorative = false,
  tone = 'auto',
  ...rest
}: RetroWordmarkProps) {
  const toneClass =
    tone === 'hero'
      ? 'drop-shadow-[0_10px_26px_rgba(0,0,0,0.62)]'
      : tone === 'light'
      ? 'drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]'
      : 'drop-shadow-[0_1px_2px_rgba(31,31,31,0.28)] dark:drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]';

  return (
    <img
      src={RETRO_WORDMARK_PATH}
      alt={decorative ? '' : alt}
      aria-hidden={decorative || undefined}
      decoding="async"
      draggable={false}
      className={`object-contain select-none flex-shrink-0 ${toneClass} ${className}`.trim()}
      {...rest}
    />
  );
}
