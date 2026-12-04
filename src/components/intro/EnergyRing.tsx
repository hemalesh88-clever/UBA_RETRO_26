import { useId } from 'react';
import { motion } from 'framer-motion';

const EASE_CINEMA = [0.22, 1, 0.36, 1] as const;

interface EnergyRingProps {
  prefersReducedMotion: boolean;
}

/**
 * Irregular, organic golden energy shockwave ring surrounding the emblem:
 * Uses SVG fractal turbulence displacement + bright golden filaments matching Frame 1 (00:00),
 * expanding outward from 400–1480ms without ever obscuring the central emblem.
 */
export default function EnergyRing({ prefersReducedMotion }: EnergyRingProps) {
  const uid = useId().replace(/:/g, '');
  const filterId = `retro-energy-turb-${uid}`;
  const glowGradId = `retro-energy-grad-${uid}`;

  if (prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      {/* Primary organic golden turbulence corona */}
      <motion.div
        data-testid="intro-energy-ring"
        initial={{ scale: 0.48, opacity: 0, rotate: -10 }}
        animate={{
          scale: [0.48, 0.88, 1.02],
          opacity: [0, 0.96, 0.78, 0],
          rotate: 22,
        }}
        transition={{
          duration: 1.35,
          delay: 0.42,
          times: [0, 0.32, 0.65, 1],
          ease: EASE_CINEMA,
        }}
        className="absolute inset-0 flex items-center justify-center"
      >
        <svg viewBox="0 0 320 320" className="w-full h-full overflow-visible">
          <defs>
            <filter id={filterId} x="-20%" y="-20%" width="140%" height="140%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.036"
                numOctaves="3"
                seed="11"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale="18"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
            <radialGradient id={glowGradId} cx="50%" cy="50%" r="50%">
              <stop offset="56%" stopColor="#FFF9E9" stopOpacity="0" />
              <stop offset="72%" stopColor="#FFE5A0" stopOpacity="0.92" />
              <stop offset="82%" stopColor="#F5C66A" stopOpacity="0.65" />
              <stop offset="94%" stopColor="#C69A45" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#C69A45" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Soft feathered cloudy energy halo */}
          <circle
            cx="160"
            cy="160"
            r="116"
            fill="none"
            stroke={`url(#${glowGradId})`}
            strokeWidth="28"
            filter={`url(#${filterId})`}
          />

          {/* Bright inner golden plasma filament */}
          <circle
            cx="160"
            cy="160"
            r="102"
            fill="none"
            stroke="#FFE5A0"
            strokeWidth="5"
            strokeOpacity="0.9"
            filter={`url(#${filterId})`}
          />

          {/* Fine fragmented golden sparks ring */}
          <circle
            cx="160"
            cy="160"
            r="112"
            fill="none"
            stroke="#FFF9E9"
            strokeWidth="2.2"
            strokeDasharray="6 18 14 26 4 22"
            strokeLinecap="round"
            strokeOpacity="0.88"
            filter={`url(#${filterId})`}
          />
        </svg>
      </motion.div>

      {/* Secondary fine expanding golden shockwave */}
      <motion.div
        initial={{ scale: 0.52, opacity: 0 }}
        animate={{ scale: [0.52, 0.96], opacity: [0, 0.72, 0] }}
        transition={{ duration: 1.15, delay: 0.78, ease: EASE_CINEMA }}
        className="absolute inset-[4%] rounded-full border border-[#FFE5A0]/70 shadow-[0_0_24px_rgba(245,198,106,0.45)]"
      />
    </div>
  );
}
