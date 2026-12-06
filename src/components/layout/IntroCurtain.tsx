import { useEffect, useLayoutEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useAppStore } from '../../store/appStore';
import RetroLogo from '../ui/RetroLogo';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function prefersReducedMotionSetting(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Page-load / hard-reload split curtain loader adapted from the Infinitus Club
 * unseal animation using RETRO's Saravana Orange Heritage palette and circular crest emblem.
 *
 * Plays once on every full document load or browser refresh (unless reduced motion is enabled)
 * without re-triggering on client-side SPA route transitions.
 *
 * Sequence:
 * - 0ms - 800ms: Charcoal/Obsidian curtains hold closed at center while the circular emblem spins 360deg clockwise.
 * - 800ms - 1400ms: Top and bottom curtains slide apart (-100% / +100%), center seal scales & fades out.
 * - 1400ms: Curtain unmounts completely.
 * - Click/Tap: Skips immediately.
 */
export default function IntroCurtain() {
  const isAuthLoading = useAppStore((s) => s.isLoading);
  const [minHoldDone, setMinHoldDone] = useState(() => prefersReducedMotionSetting());
  const [maxHoldReached, setMaxHoldReached] = useState(() => prefersReducedMotionSetting());
  const [phase, setPhase] = useState<'holding' | 'opening' | 'done'>(() =>
    prefersReducedMotionSetting() ? 'done' : 'holding'
  );

  // Hand off cleanly from index.html pre-hydration cover as soon as IntroCurtain paints.
  useIsomorphicLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.remove('intro-pending');
    root.classList.add('intro-seen');
  }, []);

  useEffect(() => {
    if (prefersReducedMotionSetting()) return undefined;

    const minTimer = window.setTimeout(() => setMinHoldDone(true), 800);
    const maxTimer = window.setTimeout(() => setMaxHoldReached(true), 2600);

    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotionSetting() || phase !== 'holding') return undefined;
    if ((minHoldDone && !isAuthLoading) || maxHoldReached) {
      const startOpen = window.setTimeout(() => {
        setPhase('opening');
      }, 0);
      return () => window.clearTimeout(startOpen);
    }
    return undefined;
  }, [phase, minHoldDone, isAuthLoading, maxHoldReached]);

  useEffect(() => {
    if (phase !== 'opening') return undefined;
    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, 600);
    return () => window.clearTimeout(doneTimer);
  }, [phase]);

  if (phase === 'done') {
    return null;
  }

  const isOpening = phase === 'opening';

  return (
    <div
      data-testid="intro-curtain"
      onClick={() => setPhase('done')}
      role="presentation"
      aria-hidden="true"
      className="fixed inset-0 h-[100dvh] w-full z-[100] cursor-pointer overflow-hidden select-none safe-area-top safe-area-bottom-flush"
    >
      {/* Top Curtain Panel */}
      <motion.div
        initial={{ y: '0%' }}
        animate={{ y: isOpening ? '-100%' : '0%' }}
        transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
        className="absolute inset-x-0 top-0 z-10 h-[calc(50%+1px)] bg-[#1F1F1F] dark:bg-[#0B0F14] border-b border-[#FF6A00]/25 will-change-transform"
      />

      {/* Bottom Curtain Panel */}
      <motion.div
        initial={{ y: '0%' }}
        animate={{ y: isOpening ? '100%' : '0%' }}
        transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
        className="absolute inset-x-0 bottom-0 z-10 h-[calc(50%+1px)] bg-[#1F1F1F] dark:bg-[#0B0F14] border-t border-[#FF6A00]/25 will-change-transform"
      />

      {/* Center Seal Medallion with the First RETRO Emblem Logo */}
      <motion.div
        initial={{ opacity: 0, scale: 0.85, rotate: 0 }}
        animate={
          isOpening
            ? { opacity: 0, scale: 0.35, rotate: 360 }
            : { opacity: 1, scale: 1, rotate: 360 }
        }
        transition={
          isOpening
            ? {
                opacity: { duration: 0.22, ease: 'easeInOut' },
                scale: { duration: 0.25, ease: 'easeInOut' },
              }
            : {
                rotate: { duration: 0.62, ease: [0.16, 1, 0.3, 1] },
                scale: { duration: 0.45, ease: 'easeOut' },
                opacity: { duration: 0.2, ease: 'easeOut' },
              }
        }
        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center will-change-transform"
      >
        <div className="relative flex items-center justify-center">
          {/* Luminous ambient Saravana Orange backlight behind the lifted seal */}
          <div className="absolute -inset-4 rounded-full bg-[#FF6A00]/25 blur-2xl" />

          {/* Lifted circular seal medallion with flush Saravana Orange bezel */}
          <div className="relative flex items-center justify-center rounded-full border-2 sm:border-[3px] border-[#FF6A00] overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.6),0_0_24px_rgba(255,106,0,0.45)]">
            <RetroLogo
              size={176}
              decorative
              className="h-40 w-40 sm:h-44 sm:w-44 rounded-full"
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
}
