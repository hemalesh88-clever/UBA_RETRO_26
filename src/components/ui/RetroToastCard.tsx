import { motion, useReducedMotion } from 'framer-motion';
import toast, { resolveValue, type Toast } from 'react-hot-toast';
import { Check, Info, SpinnerGap, WarningCircle, X } from '@phosphor-icons/react';

interface RetroToastCardProps {
  t: Toast;
}

const EASE_NATURAL = [0.22, 1, 0.36, 1] as const;

/**
 * Dual-theme notification popup inspired by the compact horizontal banner card:
 * - Rounded outer frame with soft elevation & subtle semantic perimeter tint
 * - Left filled square icon badge + bold title + clear body copy + top-right dismiss `×`
 * - Natural spring entrance/exit and timed progress sweep
 */
export default function RetroToastCard({ t }: RetroToastCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const content = resolveValue(t.message, t);

  const variant =
    t.type === 'success'
      ? {
          title: 'Confirmed',
          badgeBg: 'bg-[#16A34A] text-white shadow-[0_4px_12px_rgba(22,163,74,0.30)]',
          cardBorder: 'border-[#22C55E]/35 dark:border-[#22C55E]/30',
          glowTint: 'rgba(34, 197, 94, 0.10)',
          progressBar: 'bg-[#22C55E]',
          closeTone: 'text-charcoal-muted hover:text-[#16A34A] hover:bg-[#22C55E]/10',
          Icon: Check,
        }
      : t.type === 'error'
      ? {
          title: 'Action Needed',
          badgeBg: 'bg-[#DC2626] text-white shadow-[0_4px_12px_rgba(220,38,38,0.32)]',
          cardBorder: 'border-[#EF4444]/35 dark:border-[#F87171]/30',
          glowTint: 'rgba(239, 68, 68, 0.11)',
          progressBar: 'bg-[#EF4444]',
          closeTone: 'text-charcoal-muted hover:text-[#DC2626] hover:bg-[#EF4444]/10',
          Icon: WarningCircle,
        }
      : t.type === 'loading'
      ? {
          title: 'Updating',
          badgeBg: 'bg-brand text-white shadow-theme-accent',
          cardBorder: 'border-brand/35 dark:border-brand-light/30',
          glowTint: 'rgba(255, 106, 0, 0.10)',
          progressBar: 'bg-brand',
          closeTone: 'text-charcoal-muted hover:text-brand-ink hover:bg-brand-highlight',
          Icon: SpinnerGap,
        }
      : {
          title: 'RETRO Notice',
          badgeBg: 'bg-brand text-white shadow-theme-accent',
          cardBorder: 'border-brand/30 dark:border-brand-light/30',
          glowTint: 'rgba(255, 106, 0, 0.11)',
          progressBar: 'bg-brand',
          closeTone: 'text-charcoal-muted hover:text-brand-ink hover:bg-brand-highlight',
          Icon: Info,
        };

  const hasFiniteDuration =
    typeof t.duration === 'number' && Number.isFinite(t.duration) && t.duration > 0;
  const durationSec = hasFiniteDuration ? Math.max(1.2, (t.duration ?? 3800) / 1000) : 3.8;
  const Icon = variant.Icon;

  return (
    <motion.div
      layout={!prefersReducedMotion}
      initial={
        prefersReducedMotion
          ? { opacity: 1 }
          : { opacity: 0, y: -16, scale: 0.94 }
      }
      animate={
        t.visible
          ? { opacity: 1, y: 0, scale: 1 }
          : prefersReducedMotion
          ? { opacity: 0 }
          : { opacity: 0, y: -12, scale: 0.96 }
      }
      transition={{ duration: prefersReducedMotion ? 0.01 : 0.28, ease: EASE_NATURAL }}
      role={t.ariaProps.role}
      aria-live={t.ariaProps['aria-live']}
      className={`${t.visible ? 'pointer-events-auto' : 'pointer-events-none'} relative overflow-hidden w-[calc(100vw-2rem)] max-w-[400px] rounded-2xl border bg-cream-surface dark:bg-[#151C26] text-charcoal shadow-elevation-floating px-4 py-3.5 ${variant.cardBorder}`}
      style={{
        backgroundImage: `radial-gradient(ellipse at 12% 10%, ${variant.glowTint}, transparent 60%)`,
      }}
    >
      <div className="flex items-start gap-3">
        {/* Compact rounded square icon badge */}
        <span
          aria-hidden="true"
          className={`mt-0.5 w-7 h-7 rounded-lg inline-flex items-center justify-center flex-shrink-0 ${variant.badgeBg}`}
        >
          <Icon
            weight="bold"
            className={`w-4 h-4 ${t.type === 'loading' ? 'animate-spin' : ''}`}
          />
        </span>

        {/* Title & Notification Body */}
        <div className="min-w-0 flex-1 pr-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13.5px] font-bold tracking-tight text-charcoal leading-snug">
              {variant.title}
            </p>
            <button
              type="button"
              onClick={() => toast.dismiss(t.id)}
              aria-label="Dismiss notification"
              className={`-mr-1 -mt-0.5 w-7 h-7 rounded-lg inline-flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${variant.closeTone}`}
            >
              <X weight="bold" className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="text-xs sm:text-[13px] text-charcoal-muted leading-relaxed mt-0.5 break-words">
            {content}
          </div>
        </div>
      </div>

      {/* Subtle bottom progress bar showing auto-dismiss timing cleanly */}
      {t.type !== 'loading' && t.visible && hasFiniteDuration && (
        <motion.div
          key={`${t.id}-progress`}
          initial={prefersReducedMotion ? false : { scaleX: 1 }}
          animate={{ scaleX: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : durationSec, ease: 'linear' }}
          style={{ transformOrigin: 'left center' }}
          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] opacity-80 ${variant.progressBar}`}
        />
      )}
    </motion.div>
  );
}
