import { motion } from 'framer-motion';
import UbaLogoEmblem from '../ui/UbaLogoEmblem';

const EASE_CINEMA = [0.22, 1, 0.36, 1] as const;

interface UbaEmblemRevealProps {
  prefersReducedMotion: boolean;
}

/**
 * Official UBA emblem reveal with soft golden atmospheric halo and crisp edge illumination.
 * Preserves the circular seal proportions, lettering, and linework at every display size.
 */
export default function UbaEmblemReveal({
  prefersReducedMotion,
}: UbaEmblemRevealProps) {
  return (
    <>
      {/* Central golden halo behind emblem (peaks during burst, settles calmly for reveal) */}
      <motion.div
        aria-hidden="true"
        initial={prefersReducedMotion ? { opacity: 0.65 } : { scale: 0.55, opacity: 0 }}
        animate={
          prefersReducedMotion
            ? { opacity: 0.72 }
            : {
                scale: [0.55, 1.18, 1.04, 1],
                opacity: [0, 0.94, 0.85, 0.68],
              }
        }
        transition={{
          duration: prefersReducedMotion ? 0.2 : 2.1,
          times: [0, 0.25, 0.62, 1],
          ease: EASE_CINEMA,
        }}
        className="pointer-events-none absolute rounded-full"
        style={{
          width: 'clamp(160px, 34vmin, 380px)',
          height: 'clamp(160px, 34vmin, 380px)',
          background:
            'radial-gradient(circle, rgba(255,249,233,0.92) 0%, rgba(255,229,160,0.52) 45%, rgba(245,198,106,0.24) 64%, transparent 78%)',
        }}
      />

      {/* Crisp, official Unnat Bharat Abhiyan circular vector emblem */}
      <motion.div
        data-testid="intro-emblem"
        initial={prefersReducedMotion ? { opacity: 1 } : { scale: 0.74, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: prefersReducedMotion ? 0.22 : 0.45, ease: EASE_CINEMA }}
        className="relative z-10 aspect-square rounded-full overflow-hidden ring-2 ring-[#F5C66A]/75 shadow-[0_0_72px_rgba(245,198,106,0.55)] flex-shrink-0"
        style={{
          width: 'clamp(132px, 26vmin, 296px)',
          height: 'clamp(132px, 26vmin, 296px)',
        }}
      >
        <UbaLogoEmblem
          size={300}
          className="w-full h-full rounded-full block"
        />

        {/* Subtle golden gleam pass leaving emblem details sharp */}
        {!prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            initial={{ x: '-120%', opacity: 0 }}
            animate={{ x: '135%', opacity: [0, 0.48, 0] }}
            transition={{ duration: 1.05, delay: 0.45, ease: 'easeInOut' }}
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(115deg, transparent 28%, rgba(255,249,233,0.65) 50%, transparent 72%)',
            }}
          />
        )}
      </motion.div>
    </>
  );
}
