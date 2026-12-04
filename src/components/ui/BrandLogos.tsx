import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import RetroLogo from './RetroLogo';

/**
 * Path to an upcoming secondary primary/festival emblem so the header and passes can
 * seamlessly display `[Primary Logo] [RETRO Logo]` once the second logo asset is supplied.
 * Keep null until a verified asset exists — never render a fake placeholder badge.
 */
export const RETRO_PRIMARY_LOGO_PATH: string | null = null;

interface BrandLogosProps {
  variant?: 'navbar' | 'sidebar' | 'footer' | 'pass' | 'compact';
  showEventTitle?: boolean;
  showOfficialDescriptor?: boolean;
  textTone?: 'auto' | 'light';
  primaryLogoSrc?: string | null;
  primaryLogoAlt?: string;
}

export default function BrandLogos({
  variant = 'navbar',
  showEventTitle = true,
  showOfficialDescriptor = false,
  textTone = 'auto',
  primaryLogoSrc = RETRO_PRIMARY_LOGO_PATH,
  primaryLogoAlt = RETRO_OFFICIAL_IDENTITY.officialEventTitle,
}: BrandLogosProps) {
  const title = RETRO_OFFICIAL_IDENTITY.primaryBrand;

  const wordColor =
    textTone === 'light' || variant === 'pass' || variant === 'footer'
      ? 'text-[#FFF4E8]'
      : 'text-charcoal';

  const descriptorColor =
    textTone === 'light' || variant === 'pass' || variant === 'footer'
      ? 'text-[#FFF4E8]/75'
      : 'text-charcoal-muted';

  const renderPrimaryLogoSlot = (imgClass: string) => {
    if (!primaryLogoSrc) return null;
    return (
      <img
        src={primaryLogoSrc}
        alt={primaryLogoAlt}
        className={`${imgClass} object-contain flex-shrink-0`}
        decoding="async"
      />
    );
  };

  if (variant === 'sidebar') {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        {renderPrimaryLogoSlot('h-9 w-auto rounded-lg')}
        <RetroLogo size={38} className="w-9 h-9 rounded-full shadow-theme-sm" />
        <div className="min-w-0">
          <span className={`block font-display font-bold text-xl tracking-[0.14em] uppercase truncate ${wordColor}`}>
            {title}
          </span>
          {showOfficialDescriptor && (
            <span className={`block text-[9px] font-semibold tracking-wider uppercase truncate ${descriptorColor}`}>
              {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          {renderPrimaryLogoSlot('h-12 w-auto rounded-xl')}
          <RetroLogo size={48} className="w-12 h-12 rounded-full shadow-theme-sm" />
          {showEventTitle && (
            <div className="min-w-0">
              <div className="font-display font-bold text-[#FFF4E8] text-2xl uppercase tracking-[0.14em]">
                {title}
              </div>
              {showOfficialDescriptor && (
                <div className="text-[11px] font-semibold text-[#FFF4E8]/75 uppercase tracking-wider mt-0.5">
                  {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'pass') {
    return (
      <div className="inline-flex items-center gap-2 min-w-0">
        {renderPrimaryLogoSlot('h-6 sm:h-7 w-auto rounded-md')}
        <RetroLogo size={26} className="w-6 h-6 sm:w-7 sm:h-7 rounded-full shadow-sm" />
        {showEventTitle ? (
          <div className="min-w-0">
            <span className="font-display font-bold text-[#FFF4E8] text-sm sm:text-base tracking-wider uppercase truncate block leading-none">
              {title}
            </span>
            {showOfficialDescriptor && (
              <span className="font-sans font-semibold text-[#FFF4E8]/75 text-[9px] tracking-wider uppercase truncate block mt-0.5">
                {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
              </span>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-shell border border-brand-light/40 shadow-theme-sm">
        {renderPrimaryLogoSlot('h-8 w-auto rounded-md')}
        <RetroLogo size={34} className="w-8 h-8 rounded-full" />
        <span className="font-display font-bold text-[#FFF4E8] text-base tracking-[0.14em] uppercase">
          {title}
        </span>
      </div>
    );
  }

  // Default: navbar
  return (
    <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
      {renderPrimaryLogoSlot('h-9 sm:h-10 w-auto rounded-lg')}
      <RetroLogo size={42} className="w-9 h-9 sm:w-10 sm:h-10 rounded-full shadow-theme-sm" />
      <div className="min-w-0 leading-none">
        <span className={`font-display font-bold text-lg sm:text-xl tracking-[0.14em] uppercase truncate block ${wordColor}`}>
          {title}
        </span>
        {showOfficialDescriptor && (
          <span className={`font-sans text-[10px] font-semibold tracking-wider uppercase truncate block mt-0.5 ${descriptorColor}`}>
            {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
          </span>
        )}
      </div>
    </div>
  );
}
