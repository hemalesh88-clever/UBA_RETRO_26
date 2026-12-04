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
        <RetroLogo
          size={36}
          decorative
          className="w-9 h-9 rounded-full ring-1 ring-[#FF6A00]/30"
        />
        <div className="min-w-0">
          <RetroWordmark
            tone={wordmarkTone}
            className="text-xl sm:text-2xl tracking-[0.1em] translate-y-[0.5px]"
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
          <RetroLogo
            size={44}
            decorative
            className="w-11 h-11 rounded-full ring-1 ring-[#FF6A00]/45"
          />
          {showEventTitle && (
            <div className="min-w-0">
              <RetroWordmark
                tone="light"
                className="text-2xl sm:text-3xl tracking-[0.1em] translate-y-[0.5px]"
                alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
              />
              {showOfficialDescriptor && (
                <div className="text-[11px] font-semibold text-[#FFF4E8]/80 uppercase tracking-wider mt-1">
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
      <div className="inline-flex items-center gap-2.5 min-w-0">
        <RetroLogo
          size={32}
          decorative
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full ring-1 ring-[#FF6A00]/45"
        />
        {showEventTitle ? (
          <div className="min-w-0">
            <RetroWordmark
              tone="light"
              className="text-lg sm:text-xl tracking-[0.1em] translate-y-[0.5px]"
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
      <div className="inline-flex items-center gap-2 min-w-0">
        <RetroLogo
          size={32}
          decorative
          className="w-8 h-8 rounded-full ring-1 ring-[#FF6A00]/30"
        />
        <RetroWordmark
          tone={wordmarkTone}
          className="text-lg sm:text-xl tracking-[0.1em] translate-y-[0.5px]"
          alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
        />
      </div>
    );
  }

  // Default: navbar
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <RetroLogo
        size={40}
        decorative
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full ring-1 ring-[#FF6A00]/30"
      />
      <div className="min-w-0 leading-none">
        <RetroWordmark
          tone={wordmarkTone}
          className="text-xl sm:text-2xl tracking-[0.1em] translate-y-[0.5px]"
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
