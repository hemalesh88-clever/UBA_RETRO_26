import { useAppStore } from '../../store/appStore';
import { getDisplayEventTitle, splitEventTitle } from '../../utils/helpers';
import RetroLogo from './RetroLogo';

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
      <div className="flex items-center gap-3 min-w-0">
        <RetroLogo size={38} className="w-9 h-9 rounded-full shadow-sm" />
        <span className="font-display font-bold text-cream text-xl tracking-[0.14em] uppercase truncate">
          {title}
        </span>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <RetroLogo size={48} className="w-12 h-12 rounded-full shadow-sm" />
          {showEventTitle && (
            <div className="font-display font-bold text-cream text-2xl uppercase tracking-[0.14em]">
              {title}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'pass') {
    return (
      <div className="inline-flex items-center gap-2 min-w-0">
        <RetroLogo size={26} className="w-6 h-6 sm:w-7 sm:h-7 rounded-full shadow-sm" />
        {showEventTitle ? (
          <div className="flex items-baseline gap-1.5 leading-none min-w-0">
            <span className="font-display font-bold text-cream text-sm sm:text-base tracking-wider uppercase truncate">
              {firstWord}
            </span>
            {restWords && (
              <span className="font-display font-bold text-gold text-sm sm:text-base tracking-wider uppercase flex-shrink-0">
                {restWords}
              </span>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-forest border border-gold/40 shadow-sm">
        <RetroLogo size={34} className="w-8 h-8 rounded-full" />
        <span className="font-display font-bold text-cream text-base tracking-[0.14em] uppercase">
          {title}
        </span>
      </div>
    );
  }

  // Default: navbar
  return (
    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
      <RetroLogo size={42} className="w-9 h-9 sm:w-10 sm:h-10 rounded-full shadow-sm" />
      <div className="flex items-baseline gap-1.5 leading-none min-w-0">
        <span className="font-display font-bold text-cream text-lg sm:text-xl tracking-[0.14em] uppercase truncate">
          {showEventTitle ? firstWord : title}
        </span>
        {showEventTitle && restWords && (
          <span className="font-display font-bold text-gold text-lg sm:text-xl tracking-wider uppercase flex-shrink-0">
            {restWords}
          </span>
        )}
      </div>
    </div>
  );
}
