import { AnimatePresence, motion } from 'framer-motion';
import { useIntroLifecycle } from '../../hooks/useIntroLifecycle';
import GoldenRays from './GoldenRays';
import EnergyRing from './EnergyRing';
import ParticleField from './ParticleField';
import UbaEmblemReveal from './UbaEmblemReveal';
import IntroAudio from './IntroAudio';

const EASE_CINEMA = [0.22, 1, 0.36, 1] as const;

/**
 * Full-viewport cinematic golden UBA emblem intro overlay across all display sizes (320px–3440px+):
 * 1. Deep textured charcoal canvas (#11120F / #1B1A16) with warm golden atmospheric falloff
 * 2. Official circular UBA emblem fade-in & golden halo (0–350ms)
 * 3. Golden radial sunburst light burst (350–850ms)
 * 4. Irregular, organic expanding golden energy shockwave ring (850–1450ms)
 * 5. Flowing web-like golden particle strands & ember dust (1200–1800ms)
 * 6. Clean final emblem reveal & smooth dissolve into the Earth & Heritage app (1800–2500ms)
 */
export default function IntroOverlay() {
  const { visible, phase, prefersReducedMotion, startTimeRef } = useIntroLifecycle();

  return (
    <>
      <AnimatePresence>
        {visible && (
          <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Unnat Bharat Abhiyan Intro"
          data-testid="intro-overlay"
          data-phase={phase}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: prefersReducedMotion ? 1 : 1.02 }}
          transition={{ duration: prefersReducedMotion ? 0.25 : 0.42, ease: EASE_CINEMA }}
          className="fixed inset-0 z-[100] w-[100vw] h-[100vh] min-h-[100dvh] bg-[#11120F] flex flex-col items-center justify-center overflow-hidden select-none"
          style={{
            paddingTop: 'max(16px, env(safe-area-inset-top))',
            paddingRight: 'max(16px, env(safe-area-inset-right))',
            paddingBottom: 'max(16px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(16px, env(safe-area-inset-left))',
          }}
        >
          {/* Deep textured charcoal & warm golden ambient falloff */}
          <motion.div
            aria-hidden="true"
            initial={prefersReducedMotion ? { opacity: 0.9 } : { opacity: 0.45, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1.04 }}
            transition={{ duration: prefersReducedMotion ? 0.2 : 1.75, ease: EASE_CINEMA }}
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 47%, rgba(245, 198, 106, 0.22) 0%, rgba(198, 154, 69, 0.14) 24%, rgba(27, 26, 22, 0.85) 54%, #11120F 84%)',
            }}
          />

          {/* Subtle charcoal grain vignette for organic depth */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.06]"
            style={{
              backgroundImage:
                'radial-gradient(rgba(255, 229, 160, 0.5) 1px, transparent 0)',
              backgroundSize: '24px 24px',
            }}
          />

          {/* Centered proportional composition stage */}
          <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-[94vw] pb-16 pointer-events-none">
            <div
              className="relative flex items-center justify-center flex-shrink-0"
              style={{
                width: 'clamp(210px, 56vmin, 620px)',
                height: 'clamp(210px, 56vmin, 620px)',
              }}
            >
              <GoldenRays prefersReducedMotion={prefersReducedMotion} />
              <EnergyRing prefersReducedMotion={prefersReducedMotion} />
              <ParticleField prefersReducedMotion={prefersReducedMotion} active={visible} />
              <UbaEmblemReveal prefersReducedMotion={prefersReducedMotion} />
            </div>

            {/* Clean readable title settle */}
            <motion.div
              data-testid="intro-title"
              initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: prefersReducedMotion ? 0.2 : 0.45,
                delay: prefersReducedMotion ? 0 : 0.35,
                ease: EASE_CINEMA,
              }}
              className="mt-1 sm:mt-2 text-center px-3"
            >
              <div
                className="font-display font-bold uppercase tracking-[0.26em] text-[#FFF9E9] leading-tight"
                style={{ fontSize: 'clamp(1.15rem, 3.1vmin, 2.25rem)' }}
              >
                RETRO <span className="text-[#F5C66A]">26</span>
              </div>
              <div
                className="text-[#FFE5A0]/80 font-medium tracking-[0.18em] uppercase mt-0.5"
                style={{ fontSize: 'clamp(0.6rem, 1.2vmin, 0.88rem)' }}
              >
                Unnat Bharat Abhiyan · RIT Chennai
              </div>
            </motion.div>
          </div>
        </motion.div>
        )}
      </AnimatePresence>

      <IntroAudio
        visible={visible}
        prefersReducedMotion={prefersReducedMotion}
        startTimeRef={startTimeRef}
      />
    </>
  );
}
