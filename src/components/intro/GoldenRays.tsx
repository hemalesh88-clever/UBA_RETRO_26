import { motion } from 'framer-motion';

const EASE_CINEMA = [0.22, 1, 0.36, 1] as const;

interface GoldenRaysProps {
  prefersReducedMotion: boolean;
}

/**
 * Two-layer radial golden light burst originating behind the emblem:
 * - Warm atmospheric golden bloom (#FFF9E9 -> #F5C66A -> #C69A45)
 * - Sharp multi-shaft radial golden sunburst rays peaking at 350–950ms and settling softly for final reveal
 */
export default function GoldenRays({ prefersReducedMotion }: GoldenRaysProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      {/* Warm volumetric golden core bloom */}
      <motion.div
        initial={prefersReducedMotion ? { opacity: 0.65 } : { opacity: 0.1, scale: 0.55 }}
        animate={
          prefersReducedMotion
            ? { opacity: 0.7 }
            : {
                opacity: [0.15, 0.95, 0.85, 0.58],
                scale: [0.55, 1.18, 1.06, 0.96],
              }
        }
        transition={{
          duration: prefersReducedMotion ? 0.2 : 2.35,
          times: [0, 0.28, 0.62, 1],
          ease: EASE_CINEMA,
        }}
        className="absolute rounded-full"
        style={{
          width: 'clamp(220px, 64vmin, 720px)',
          height: 'clamp(220px, 64vmin, 720px)',
          background:
            'radial-gradient(circle, rgba(255,249,233,0.85) 0%, rgba(255,229,160,0.52) 26%, rgba(245,198,106,0.28) 48%, rgba(198,154,69,0.12) 66%, transparent 78%)',
        }}
      />

      {/* Intense golden radial starburst shafts peaking during 350–1200ms */}
      <motion.div
        data-testid="intro-radial-rays"
        initial={prefersReducedMotion ? { opacity: 0.45 } : { opacity: 0, scale: 0.42, rotate: -18 }}
        animate={
          prefersReducedMotion
            ? { opacity: 0.5 }
            : {
                opacity: [0, 1, 0.92, 0.36],
                scale: [0.42, 1.14, 1.06, 0.92],
                rotate: 28,
              }
        }
        transition={{
          duration: prefersReducedMotion ? 0.2 : 2.4,
          times: [0, 0.28, 0.58, 1],
          ease: EASE_CINEMA,
        }}
        className="absolute rounded-full blur-[1.5px]"
        style={{
          width: 'clamp(260px, 84vmin, 980px)',
          height: 'clamp(260px, 84vmin, 980px)',
          background:
            'conic-gradient(from 0deg, transparent 0deg, rgba(255,249,233,0.72) 7deg, transparent 15deg, rgba(245,198,106,0.55) 26deg, transparent 38deg, rgba(255,229,160,0.78) 52deg, transparent 64deg, rgba(198,154,69,0.48) 78deg, transparent 92deg, rgba(255,249,233,0.75) 108deg, transparent 122deg, rgba(245,198,106,0.52) 138deg, transparent 154deg, rgba(255,229,160,0.72) 172deg, transparent 188deg, rgba(198,154,69,0.48) 204deg, transparent 220deg, rgba(255,249,233,0.74) 238deg, transparent 254deg, rgba(245,198,106,0.52) 272deg, transparent 288deg, rgba(255,229,160,0.76) 306deg, transparent 322deg, rgba(198,154,69,0.5) 338deg, transparent 360deg)',
          WebkitMaskImage:
            'radial-gradient(circle, rgba(0,0,0,1) 24%, rgba(0,0,0,0.65) 48%, rgba(0,0,0,0.18) 66%, transparent 78%)',
          maskImage:
            'radial-gradient(circle, rgba(0,0,0,1) 24%, rgba(0,0,0,0.65) 48%, rgba(0,0,0,0.18) 66%, transparent 78%)',
        }}
      />
    </div>
  );
}
