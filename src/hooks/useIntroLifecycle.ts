import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export type IntroPhase =
  | 'INITIALIZING'
  | 'EMBLEM_REVEAL'
  | 'GOLDEN_BURST'
  | 'ENERGY_RING'
  | 'PARTICLE_REVEAL'
  | 'FINAL_LOGO'
  | 'COMPLETED';

// Session guard so the intro only plays on initial entry at '/' and never replays during navigation
let introCompletedThisLoad = false;

export const INTRO_TOTAL_DURATION_MS = 2800;
export const INTRO_REDUCED_DURATION_MS = 650;

/**
 * Coordinates the explicit 6-phase cinematic intro sequence without blocking auth or routing.
 */
export function useIntroLifecycle() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const shouldPlay =
    typeof window !== 'undefined' &&
    !introCompletedThisLoad &&
    window.location.pathname === '/';

  const [visible, setVisible] = useState<boolean>(shouldPlay);
  const [phase, setPhase] = useState<IntroPhase>(
    shouldPlay ? 'EMBLEM_REVEAL' : 'COMPLETED'
  );
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    if (!visible) return;
    startTimeRef.current = performance.now();

    if (prefersReducedMotion) {
      const tFinal = setTimeout(() => setPhase('FINAL_LOGO'), 180);
      const tDone = setTimeout(() => {
        introCompletedThisLoad = true;
        setPhase('COMPLETED');
        setVisible(false);
      }, INTRO_REDUCED_DURATION_MS);
      return () => {
        clearTimeout(tFinal);
        clearTimeout(tDone);
      };
    }

    const timers = [
      setTimeout(() => setPhase('GOLDEN_BURST'), 350),
      setTimeout(() => setPhase('ENERGY_RING'), 850),
      setTimeout(() => setPhase('PARTICLE_REVEAL'), 1200),
      setTimeout(() => setPhase('FINAL_LOGO'), 1800),
      setTimeout(() => {
        introCompletedThisLoad = true;
        setPhase('COMPLETED');
        setVisible(false);
      }, INTRO_TOTAL_DURATION_MS),
    ];

    // Absolute safety deadline ensuring the overlay can never get stuck
    const safetyTimer = setTimeout(() => {
      introCompletedThisLoad = true;
      setPhase('COMPLETED');
      setVisible(false);
    }, INTRO_TOTAL_DURATION_MS + 900);

    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(safetyTimer);
    };
  }, [visible, prefersReducedMotion]);

  return {
    visible,
    phase,
    prefersReducedMotion,
    startTimeRef,
  };
}
