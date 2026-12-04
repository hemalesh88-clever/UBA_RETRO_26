import type { HTMLAttributes, ImgHTMLAttributes } from 'react';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';

export const RETRO_LOGO_PATH = '/logos/retro-logo.png';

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

interface RetroWordmarkProps extends HTMLAttributes<HTMLSpanElement> {
  alt?: string;
  decorative?: boolean;
  tone?: 'auto' | 'light' | 'hero';
}

/**
 * Authoritative typographic RETRO brand wordmark paired with `RetroLogo`
 * (replaces the obsolete RETRO'26 graphic wordmark consistently across navigation, hero, passes, and shells).
 */
export function RetroWordmark({
  className = 'text-xl sm:text-2xl',
  alt = RETRO_OFFICIAL_IDENTITY.primaryBrand,
  decorative = false,
  tone = 'auto',
  ...rest
}: RetroWordmarkProps) {
  const toneClass =
    tone === 'hero'
      ? 'bg-gradient-to-r from-[#FFF4E8] via-[#FFA447] to-[#FFC107] bg-clip-text text-transparent drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)]'
      : tone === 'light'
      ? 'text-[#FFF4E8]'
      : 'text-charcoal';

  return (
    <span
      aria-label={decorative ? undefined : alt}
      aria-hidden={decorative || undefined}
      className={`inline-flex items-baseline font-display font-bold uppercase tracking-[0.08em] leading-none select-none flex-shrink-0 ${toneClass} ${className}`.trim()}
      {...rest}
    >
      {RETRO_OFFICIAL_IDENTITY.primaryBrand}
    </span>
  );
}
