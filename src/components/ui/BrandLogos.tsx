import { useAppStore } from '../../store/appStore';
import { getDisplayEventTitle, splitEventTitle } from '../../utils/helpers';
import UbaLogoEmblem from './UbaLogoEmblem';

interface BrandLogosProps {
  variant?: 'navbar' | 'sidebar' | 'footer' | 'pass' | 'compact';
  showEventTitle?: boolean;
}

export default function BrandLogos({
  variant = 'navbar',
  showEventTitle = true,
}: BrandLogosProps) {
  const { eventSettings } = useAppStore();
  const { title } = getDisplayEventTitle(eventSettings);
  const [firstWord, restWords] = splitEventTitle(title);

  if (variant === 'sidebar') {
    return (
      <div className="flex items-center gap-2.5 min-w-0">
        <UbaLogoEmblem
          size={36}
          className="w-9 h-9 rounded-full flex-shrink-0 border border-gold/55"
        />
        <span className="h-5 w-px bg-white/20 flex-shrink-0" aria-hidden="true" />
        <img
          src="/logos/rit-logo.png"
          alt="Rajalakshmi Institute of Technology"
          className="h-7 w-auto object-contain flex-shrink-0 max-w-[140px]"
        />
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <UbaLogoEmblem
            size={44}
            className="w-11 h-11 rounded-full border border-gold/50 flex-shrink-0"
          />
          <span className="h-7 w-px bg-white/20" aria-hidden="true" />
          <img
            src="/logos/rit-logo.png"
            alt="Rajalakshmi Institute of Technology"
            className="h-9 w-auto object-contain"
          />
        </div>
        {showEventTitle && (
          <div className="font-display font-bold text-cream text-lg uppercase tracking-wider">
            {title}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'pass') {
    return (
      <div className="inline-flex items-center gap-2.5 min-w-0">
        <UbaLogoEmblem
          size={34}
          className="w-8 h-8 rounded-full border border-gold/55 flex-shrink-0"
        />
        <span className="h-5 w-px bg-white/25 flex-shrink-0" aria-hidden="true" />
        <img
          src="/logos/rit-logo.png"
          alt="Rajalakshmi Institute of Technology"
          className="h-6 sm:h-7 w-auto object-contain flex-shrink-0"
        />
        {showEventTitle && (
          <div className="flex items-baseline gap-1 pl-2.5 border-l border-white/25 leading-none min-w-0">
            <span className="font-display font-bold text-cream text-sm sm:text-base tracking-wider uppercase truncate">
              {firstWord}
            </span>
            {restWords && (
              <span className="font-display font-bold text-gold text-sm sm:text-base tracking-wider uppercase flex-shrink-0">
                {restWords}
              </span>
            )}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-forest border border-gold/40 shadow-sm">
        <UbaLogoEmblem
          size={32}
          className="w-8 h-8 rounded-full border border-gold/50 flex-shrink-0"
        />
        <span className="h-5 w-px bg-white/25" aria-hidden="true" />
        <img
          src="/logos/rit-logo.png"
          alt="Rajalakshmi Institute of Technology"
          className="h-7 w-auto object-contain"
        />
      </div>
    );
  }

  // Default: navbar
  return (
    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
      <UbaLogoEmblem
        size={40}
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-gold/55 flex-shrink-0"
      />
      <span className="h-6 w-px bg-white/20 flex-shrink-0" aria-hidden="true" />
      <img
        src="/logos/rit-logo.png"
        alt="Rajalakshmi Institute of Technology"
        className="h-6 sm:h-8 w-auto object-contain flex-shrink-0 max-w-[130px] sm:max-w-[190px]"
      />
      {showEventTitle && (
        <div className="hidden lg:flex items-baseline gap-1 pl-3 border-l border-white/20 leading-none">
          <span className="font-display font-bold text-cream text-lg tracking-wider uppercase">
            {firstWord}
          </span>
          {restWords && (
            <span className="font-display font-bold text-gold text-lg tracking-wider uppercase">
              {restWords}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
