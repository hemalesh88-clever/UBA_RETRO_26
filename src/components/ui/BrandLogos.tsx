import { useAppStore } from '../../store/appStore';
import { getDisplayEventTitle } from '../../utils/helpers';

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
  const parts = title.split(' ');
  const firstWord = parts[0] || 'UBA';
  const restWords = parts.slice(1).join(' ') || 'EVENT';

  if (variant === 'sidebar') {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <img
            src="/logos/uba-logo.png"
            alt="Unnat Bharat Abhiyan Logo"
            className="w-10 h-10 rounded-full object-cover flex-shrink-0 border border-amber/40 bg-white/5"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-white text-sm tracking-wider uppercase truncate">
              {title}
            </div>
            <div className="text-[11px] text-amber font-semibold uppercase tracking-wider">
              Admin Console
            </div>
          </div>
        </div>
        <div className="pt-2 border-t border-white/10">
          <img
            src="/logos/rit-logo.png"
            alt="Rajalakshmi Institute of Technology Logo"
            className="h-7 w-auto object-contain opacity-95"
          />
        </div>
      </div>
    );
  }

  if (variant === 'footer') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <img
            src="/logos/uba-logo.png"
            alt="Unnat Bharat Abhiyan Logo"
            className="w-11 h-11 rounded-full object-cover border border-amber/40"
          />
          <span className="h-7 w-px bg-white/15" aria-hidden="true" />
          <img
            src="/logos/rit-logo.png"
            alt="Rajalakshmi Institute of Technology Logo"
            className="h-9 w-auto object-contain"
          />
        </div>
        {showEventTitle && (
          <div className="font-display font-bold text-white text-lg uppercase tracking-wider">
            {title}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'pass' || variant === 'compact') {
    return (
      <div className="inline-flex items-center gap-2.5">
        <img
          src="/logos/uba-logo.png"
          alt="Unnat Bharat Abhiyan"
          className="w-8 h-8 rounded-full object-cover border border-white/30 bg-white/10 flex-shrink-0"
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
      <img
        src="/logos/uba-logo.png"
        alt="Unnat Bharat Abhiyan"
        className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-amber/40 flex-shrink-0"
      />
      <span className="h-6 w-px bg-white/15 flex-shrink-0" aria-hidden="true" />
      <img
        src="/logos/rit-logo.png"
        alt="Rajalakshmi Institute of Technology"
        className="h-6 sm:h-8 w-auto object-contain flex-shrink-0 max-w-[140px] sm:max-w-[200px]"
      />
      {showEventTitle && (
        <div className="hidden lg:flex items-baseline gap-1 pl-3 border-l border-white/15 leading-none">
          <span className="font-display font-bold text-white text-lg tracking-wider uppercase">
            {firstWord}
          </span>
          <span className="font-display font-bold text-orange text-lg tracking-wider uppercase">
            {restWords}
          </span>
        </div>
      )}
    </div>
  );
}
