import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import RetroLogo from '../ui/RetroLogo';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * First-visit / landing-page reload split curtain loader adapted from the Infinitus Club
 * unseal animation using RETRO's Saravana Orange Heritage palette and circular crest emblem.
 *
 * Sequence:
 * - 0ms - 800ms: Charcoal/Obsidian curtains hold closed at center while the circular emblem spins 360deg clockwise.
 * - 800ms - 1400ms: Top and bottom curtains slide apart (-100% / +100%), center seal dives cleanly.
 * - 1400ms: Curtain unmounts completely.
 * - Click/Tap: Skips immediately.
 */
export default function IntroCurtain() {
  const [phase, setPhase] = useState<'idle' | 'holding' | 'opening' | 'done'>('idle');
  const isPendingRef = useRef(false);

  useIsomorphicLayoutEffect(() => {
    const root = document.documentElement;
    const hasPending = root.classList.contains('intro-pending');

    if (hasPending) {
      isPendingRef.current = true;
      root.classList.remove('intro-pending');
      root.classList.add('intro-seen');
      setPhase('holding');
    } else if (!isPendingRef.current) {
      setPhase('done');
      return undefined;
    }

    const openTimer = setTimeout(() => {
      setPhase('opening');
    }, 800);

    const doneTimer = setTimeout(() => {
      setPhase('done');
    }, 1400);

    return () => {
      clearTimeout(openTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'idle' || phase === 'done') {
    return null;
  }

  const isOpening = phase === 'opening';

  return (
    <div
      onClick={() => setPhase('done')}
      role="presentation"
      aria-hidden="true"
      className="fixed inset-0 z-[100] cursor-pointer overflow-hidden select-none"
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

          {/* Lifted circular seal medallion with Saravana Orange rim */}
          <div className="relative flex items-center justify-center rounded-full border-2 sm:border-[3px] border-[#FF6A00] bg-[#151C26] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.6),0_0_24px_rgba(255,106,0,0.45)]">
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
