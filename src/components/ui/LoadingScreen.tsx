import { motion, useReducedMotion } from 'framer-motion';
import UbaLogoEmblem from './UbaLogoEmblem';

interface LoadingScreenProps {
  message?: string;
}

/**
 * Full-viewport golden sunburst loading screen replicating the UBA seal entrance
 * natively in GPU-composited SVG/CSS so it fills any screen (320px–1920px+) cleanly.
 */
export default function LoadingScreen({ message = 'Loading Retro 26 Portal' }: LoadingScreenProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className="fixed inset-0 w-full min-h-[100dvh] bg-forest-deep flex items-center justify-center z-50 px-4 py-6 overflow-hidden"
    >
      {/* Full-bleed golden & deep forest radial atmosphere */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(245, 235, 213, 0.20) 0%, rgba(198, 154, 69, 0.14) 26%, rgba(23, 63, 50, 0.55) 55%, #0F2B22 85%)',
        }}
      />

      {/* Responsive Golden Sunburst Rays + UBA Seal */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-xs sm:max-w-sm w-full">
        <div className="relative flex items-center justify-center w-44 h-44 sm:w-52 sm:h-52 md:w-56 md:h-56 mb-5">
          {/* Rotating soft conic sunburst aura */}
          <motion.div
            aria-hidden="true"
            animate={prefersReducedMotion ? undefined : { rotate: 360 }}
            transition={{ duration: 16, repeat: Infinity, ease: 'linear' }}
            className="absolute inset-0 rounded-full opacity-80 blur-[1px] pointer-events-none"
            style={{
              background:
                'conic-gradient(from 0deg, transparent 0deg, rgba(255,220,110,0.42) 14deg, transparent 30deg, rgba(255,176,0,0.34) 48deg, transparent 66deg, rgba(255,232,145,0.45) 86deg, transparent 108deg, rgba(255,176,0,0.30) 132deg, transparent 154deg, rgba(255,220,110,0.42) 180deg, transparent 204deg, rgba(255,176,0,0.35) 228deg, transparent 252deg, rgba(255,232,145,0.44) 276deg, transparent 300deg, rgba(255,176,0,0.32) 326deg, transparent 360deg)',
              WebkitMaskImage:
                'radial-gradient(circle, rgba(0,0,0,1) 36%, rgba(0,0,0,0.55) 60%, transparent 74%)',
              maskImage:
                'radial-gradient(circle, rgba(0,0,0,1) 36%, rgba(0,0,0,0.55) 60%, transparent 74%)',
            }}
          />

          {/* Breathing golden halo */}
          <motion.div
            aria-hidden="true"
            animate={
              prefersReducedMotion
                ? undefined
                : { scale: [0.96, 1.06, 0.96], opacity: [0.55, 0.85, 0.55] }
            }
            transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute w-32 h-32 sm:w-36 sm:h-36 rounded-full pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(255,236,153,0.65) 0%, rgba(255,180,32,0.28) 58%, transparent 75%)',
            }}
          />

          {/* Precision outer orbit ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 140 140"
            className="absolute inset-2 w-[calc(100%-16px)] h-[calc(100%-16px)] pointer-events-none"
          >
              <circle
                cx="70"
                cy="70"
                r="62"
                fill="none"
                stroke="rgba(198,154,69,0.22)"
                strokeWidth="1.5"
              />
              {!prefersReducedMotion && (
                <motion.circle
                  cx="70"
                  cy="70"
                  r="62"
                  fill="none"
                  stroke="#C69A45"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray="78 312"
                  style={{ originX: '70px', originY: '70px' }}
                  animate={{ rotate: 360 }}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }}
                />
              )}
          </svg>

          {/* Official Unnat Bharat Abhiyan Vector Seal */}
          <motion.div
            initial={prefersReducedMotion ? false : { scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative rounded-full p-1 bg-forest-deep/80 ring-2 ring-gold/60 shadow-[0_0_48px_rgba(198,154,69,0.38)]"
          >
            <UbaLogoEmblem
              size={120}
              className="w-28 h-28 sm:w-32 sm:h-32 rounded-full"
            />
          </motion.div>
        </div>

        <div className="font-display text-xl sm:text-2xl font-bold tracking-[0.22em] text-cream uppercase mb-1">
          RETRO <span className="text-gold">26</span>
        </div>
        <div className="text-[11px] text-cream/75 tracking-[0.16em] uppercase mb-3">
          Unnat Bharat Abhiyan · RIT Chennai
        </div>

        {/* Sleek antique-gold progress bar */}
        <div
          aria-hidden="true"
          className="w-44 sm:w-52 h-1 rounded-full bg-white/15 overflow-hidden mb-2.5"
        >
          {prefersReducedMotion ? (
            <div className="h-full w-2/3 bg-gold rounded-full" />
          ) : (
            <motion.div
              className="h-full w-1/2 bg-gradient-to-r from-gold via-cream to-gold rounded-full"
              animate={{ x: ['-100%', '200%'] }}
              transition={{ duration: 1.25, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}
        </div>

        <p className="text-xs text-cream/85 font-medium tracking-wide">{message}</p>
      </div>
    </div>
  );
}
