import type { ImgHTMLAttributes } from 'react';

export const RETRO_LOGO_PATH = '/logos/retro-logo.png';

interface RetroLogoProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  size?: number;
  decorative?: boolean;
}

/**
 * Authoritative RETRO brand emblem rendered cleanly from the centralized PNG asset.
 * Preserves the exact circular proportions and transparent-corner edges without cropping or distortion.
 */
export default function RetroLogo({
  size = 44,
  className = '',
  alt = 'RETRO logo',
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
