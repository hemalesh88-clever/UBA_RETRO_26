import { useEffect, useRef } from 'react';
import { motion } from 'framer-motion';

const EASE_CINEMA = [0.22, 1, 0.36, 1] as const;

interface ParticleFieldProps {
  prefersReducedMotion: boolean;
  active: boolean;
}

interface BurstDot {
  id: number;
  dxVmin: number;
  dyVmin: number;
  sizeClamp: string;
  delay: number;
  tone: 'bright' | 'gold';
}

const BURST_DOTS: BurstDot[] = Array.from({ length: 24 }, (_, i) => {
  const angleRad = ((i * 15 + 7) * Math.PI) / 180;
  const radiusVmin = 20 + (i % 4) * 6.5;
  return {
    id: i,
    dxVmin: Number((Math.cos(angleRad) * radiusVmin).toFixed(2)),
    dyVmin: Number((Math.sin(angleRad) * radiusVmin).toFixed(2)),
    sizeClamp:
      i % 3 === 0 ? 'clamp(4.5px, 0.7vmin, 8px)' : 'clamp(3px, 0.45vmin, 6px)',
    delay: 0.85 + (i % 6) * 0.075,
    tone: i % 4 === 0 ? 'bright' : 'gold',
  };
});

/**
 * Full-bleed golden silk web tendrils & multi-depth glowing spark dust matching Video Frame 2 (00:01),
 * paired with bounded radial burst embers outside the emblem perimeter.
 */
export default function ParticleField({
  prefersReducedMotion,
  active,
}: ParticleFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (prefersReducedMotion || !active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    const startMs = performance.now();

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Pre-seeded deterministic golden strands & embers (stable across resizes)
    const strands = Array.from({ length: 14 }, (_, i) => ({
      baseAngle: (i / 14) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.11),
      curlAmp: (i % 2 === 0 ? 1 : -1) * (0.28 + (i % 3) * 0.14),
      speed: 0.65 + (i % 4) * 0.12,
      reachFactor: 0.34 + (i % 3) * 0.08,
      width: 1.2 + (i % 3) * 0.65,
    }));

    const embers = Array.from({ length: 42 }, (_, i) => ({
      angle: ((i * 37.5) % 360) * (Math.PI / 180),
      baseRadius: 0.16 + ((i * 19) % 100) * 0.0036,
      driftSpeed: 0.055 + (i % 5) * 0.022,
      swirl: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 4) * 0.06),
      size: 1.1 + (i % 4) * 0.75,
      twinkleOffset: i * 0.7,
      warmWhite: i % 5 === 0,
    }));

    const drawFrame = (now: number) => {
      const elapsedSec = (now - startMs) / 1000;
      ctx.clearRect(0, 0, width, height);

      const minDim = Math.min(width, height);
      const maxDim = Math.max(width, height);
      const cx = width / 2;
      const cy = height / 2;

      // Strand visibility envelope peaks between 0.95s and 1.95s matching Frame 2
      const strandAlpha =
        elapsedSec < 0.7
          ? 0
          : elapsedSec < 1.25
          ? (elapsedSec - 0.7) / 0.55
          : Math.max(0.18, 1 - (elapsedSec - 1.25) / 1.3);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Flowing golden silk/nebula filament strands
      if (strandAlpha > 0.01) {
        const outerReach = Math.max(minDim * 0.52, maxDim * 0.36);
        strands.forEach((st) => {
          const progress = Math.min(1.1, Math.max(0, (elapsedSec - 0.55) * st.speed));
          if (progress <= 0.02) return;

          const startR = minDim * 0.14;
          const endR = startR + outerReach * st.reachFactor * progress;
          const a0 = st.baseAngle + elapsedSec * 0.08;
          const aMid = a0 + st.curlAmp * 0.65;
          const aEnd = a0 + st.curlAmp * 1.15;

          const x0 = cx + Math.cos(a0) * startR;
          const y0 = cy + Math.sin(a0) * startR;
          const xm = cx + Math.cos(aMid) * ((startR + endR) * 0.52);
          const ym = cy + Math.sin(aMid) * ((startR + endR) * 0.52);
          const x1 = cx + Math.cos(aEnd) * endR;
          const y1 = cy + Math.sin(aEnd) * endR;

          const grad = ctx.createLinearGradient(x0, y0, x1, y1);
          grad.addColorStop(0, `rgba(255, 229, 160, 0)`);
          grad.addColorStop(0.35, `rgba(245, 198, 106, ${(0.28 * strandAlpha).toFixed(3)})`);
          grad.addColorStop(0.75, `rgba(198, 154, 69, ${(0.22 * strandAlpha).toFixed(3)})`);
          grad.addColorStop(1, `rgba(198, 154, 69, 0)`);

          ctx.strokeStyle = grad;
          ctx.lineWidth = st.width;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.quadraticCurveTo(xm, ym, x1, y1);
          ctx.stroke();
        });
      }

      // Floating glowing golden dust & ember sparks across full screen
      const dustAlpha = elapsedSec < 0.2 ? elapsedSec / 0.2 : Math.max(0.28, 1 - Math.max(0, elapsedSec - 1.75) * 0.7);
      embers.forEach((em) => {
        const r = minDim * em.baseRadius + maxDim * 0.12 * elapsedSec * em.driftSpeed;
        const a = em.angle + em.swirl * Math.sin(elapsedSec * 1.3 + em.twinkleOffset);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        const twinkle = 0.55 + 0.45 * Math.sin(elapsedSec * 5 + em.twinkleOffset);
        const alpha = Math.min(0.92, dustAlpha * twinkle);

        const glowRadius = em.size * 3.4;
        const radial = ctx.createRadialGradient(x, y, 0, x, y, glowRadius);
        radial.addColorStop(
          0,
          em.warmWhite
            ? `rgba(255, 249, 233, ${alpha.toFixed(3)})`
            : `rgba(255, 229, 160, ${alpha.toFixed(3)})`
        );
        radial.addColorStop(0.45, `rgba(245, 198, 106, ${(alpha * 0.5).toFixed(3)})`);
        radial.addColorStop(1, 'rgba(198, 154, 69, 0)');

        ctx.fillStyle = radial;
        ctx.beginPath();
        ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [prefersReducedMotion, active]);

  return (
    <>
      {!prefersReducedMotion && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 w-full h-full z-[5]"
        />
      )}

      {/* Radial outer ember burst anchored around the emblem */}
      <div
        aria-hidden="true"
        data-testid="intro-particles"
        className="pointer-events-none absolute inset-0 flex items-center justify-center"
      >
        {!prefersReducedMotion &&
          BURST_DOTS.map((p) => (
            <motion.span
              key={p.id}
              initial={{ x: '0vmin', y: '0vmin', scale: 0, opacity: 0 }}
              animate={{
                x: ['0vmin', `${p.dxVmin}vmin`],
                y: ['0vmin', `${p.dyVmin}vmin`],
                scale: [0.25, 1.15, 0],
                opacity: [0, 0.95, 0],
              }}
              transition={{
                duration: 1.25,
                delay: p.delay,
                ease: EASE_CINEMA,
              }}
              className={`absolute rounded-full ${
                p.tone === 'bright'
                  ? 'bg-[#FFF9E9] shadow-[0_0_10px_rgba(255,229,160,0.9)]'
                  : 'bg-[#F5C66A] shadow-[0_0_10px_rgba(198,154,69,0.85)]'
              }`}
              style={{
                width: p.sizeClamp,
                height: p.sizeClamp,
              }}
            />
          ))}
      </div>
    </>
  );
}
