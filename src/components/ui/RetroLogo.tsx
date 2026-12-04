import type { ImgHTMLAttributes } from 'react';

export const RETRO_LOGO_PATH = '/logos/retro-logo.png';
export const RETRO_WORDMARK_PATH = '/logos/retro-wordmark.png';

interface RetroLogoProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  size?: number;
  decorative?: boolean;
}

/**
 * Circular RETRO emblem crest (`public/logos/retro-logo.png`).
 */
export default function RetroLogo({
  size = 44,
  className = '',
  alt = 'RETRO emblem',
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

/**
 * Official RETRO metallic crest wordmark (`public/logos/retro-wordmark.png`),
 * preserving exact aspect ratio (722x306) with crisp shadow on light and dark surfaces.
 */
export function RetroWordmark({
  className = 'h-8 sm:h-9 w-auto',
  alt = 'RETRO',
  decorative = false,
  ...rest
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & { decorative?: boolean }) {
  return (
    <img
      src={RETRO_WORDMARK_PATH}
      alt={decorative ? '' : alt}
      aria-hidden={decorative || undefined}
      width={722}
      height={306}
      decoding="async"
      draggable={false}
      className={`object-contain select-none flex-shrink-0 drop-shadow-[0_1px_2px_rgba(31,31,31,0.32)] dark:drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)] ${className}`.trim()}
      {...rest}
    />
  );
}
