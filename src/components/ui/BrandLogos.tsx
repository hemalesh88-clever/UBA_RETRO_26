import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import RetroLogo, { RetroWordmark } from './RetroLogo';

interface BrandLogosProps {
  variant?: 'navbar' | 'sidebar' | 'footer' | 'pass' | 'compact';
  showEventTitle?: boolean;
  showOfficialDescriptor?: boolean;
  textTone?: 'auto' | 'light';
}

export default function BrandLogos({
  variant = 'navbar',
  showEventTitle = true,
  showOfficialDescriptor = false,
  textTone = 'auto',
}: BrandLogosProps) {
  const isLightSurface = textTone === 'light' || variant === 'pass' || variant === 'footer';
  const wordmarkTone = isLightSurface ? 'light' : 'auto';
  const descriptorColor = isLightSurface ? 'text-[#FFF4E8]/75' : 'text-charcoal-muted';

  if (variant === 'sidebar') {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <RetroLogo size={36} decorative className="w-8 h-8 rounded-full shadow-theme-sm" />
        <div className="min-w-0">
          <RetroWordmark
            tone={wordmarkTone}
            className="text-xl sm:text-2xl tracking-[0.1em]"
            alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
          />
          {showOfficialDescriptor && (
            <span className={`block text-[9px] font-semibold tracking-wider uppercase truncate mt-0.5 ${descriptorColor}`}>
              {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <RetroLogo size={46} decorative className="w-11 h-11 rounded-full shadow-theme-sm" />
          {showEventTitle && (
            <div className="min-w-0">
              <RetroWordmark
                tone="light"
                className="text-2xl sm:text-3xl tracking-[0.1em]"
                alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
              />
              {showOfficialDescriptor && (
                <div className="text-[11px] font-semibold text-[#FFF4E8]/75 uppercase tracking-wider mt-1">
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
        <RetroLogo size={28} decorative className="w-6 h-6 sm:w-7 sm:h-7 rounded-full shadow-sm" />
        {showEventTitle ? (
          <div className="min-w-0">
            <RetroWordmark
              tone="light"
              className="text-base sm:text-lg tracking-[0.1em]"
              alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
            />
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
        <RetroLogo size={32} decorative className="w-8 h-8 rounded-full" />
        <RetroWordmark
          tone="light"
          className="text-xl tracking-[0.1em]"
          alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
        />
      </div>
    );
  }

  // Default: navbar
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <RetroLogo size={40} decorative className="w-8 h-8 sm:w-9 sm:h-9 rounded-full shadow-theme-sm" />
      <div className="min-w-0 leading-none">
        <RetroWordmark
          tone={wordmarkTone}
          className="text-xl sm:text-2xl tracking-[0.1em]"
          alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
        />
        {showOfficialDescriptor && (
          <span className={`font-sans text-[10px] font-semibold tracking-wider uppercase truncate block mt-0.5 ${descriptorColor}`}>
            {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
          </span>
        )}
      </div>
    </div>
  );
}
