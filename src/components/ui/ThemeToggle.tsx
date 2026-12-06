import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { MoonStars, SunDim } from '@phosphor-icons/react';
import { useTheme } from '../../lib/theme';

interface ThemeToggleProps {
  tone?: 'auto' | 'light-surface' | 'dark-surface';
  className?: string;
}

/**
 * Animated Saravana Orange Light/Dark Theme Switcher.
 * Displays a crisp Sun in Light Mode and MoonStar in Dark Mode,
 * updating the entire application and persisting cleanly to localStorage.
 */
export default function ThemeToggle({
  tone = 'auto',
  className = '',
}: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();

  const label = isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode';

  const surfaceStyles =
    tone === 'dark-surface'
      ? 'bg-white/10 hover:bg-white/18 border-[#FFA447]/45 text-[#FFF4E8]'
      : tone === 'light-surface'
      ? 'bg-cream-elevated hover:bg-brand-highlight border-stone-dark hover:border-brand text-charcoal'
      : 'bg-cream-elevated/90 dark:bg-[#1C2633] hover:bg-brand-highlight dark:hover:bg-[#252D38] border-stone-dark dark:border-[#293445] hover:border-brand text-charcoal dark:text-[#FFF4E8]';

  return (
    <motion.button
      type="button"
      data-testid="theme-toggle"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      whileHover={prefersReducedMotion ? undefined : { scale: 1.05 }}
      whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      className={`group relative w-11 h-11 min-w-[44px] min-h-[44px] rounded-full border inline-flex items-center justify-center shadow-theme-sm transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-cream ${surfaceStyles} ${className}`.trim()}
    >
      {/* Subtle Saravana Orange / Amber ambient hover halo */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${
          isDark
            ? 'bg-[radial-gradient(circle,rgba(255,164,71,0.22),transparent_70%)]'
            : 'bg-[radial-gradient(circle,rgba(255,106,0,0.18),transparent_70%)]'
        }`}
      />

      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="moon"
            initial={prefersReducedMotion ? { opacity: 1 } : { rotate: -40, scale: 0.65, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { rotate: 40, scale: 0.65, opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 inline-flex items-center justify-center text-[#FFC107]"
          >
            <MoonStars weight="duotone" className="w-[19px] h-[19px]" />
          </motion.span>
        ) : (
          <motion.span
            key="sun"
            initial={prefersReducedMotion ? { opacity: 1 } : { rotate: 40, scale: 0.65, opacity: 0 }}
            animate={{ rotate: 0, scale: 1, opacity: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { rotate: -40, scale: 0.65, opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 inline-flex items-center justify-center text-[#FF6A00] group-hover:rotate-45 transition-transform duration-300"
          >
            <SunDim weight="duotone" className="w-[19px] h-[19px]" />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
