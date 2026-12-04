import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface MagneticWrapProps {
  children: React.ReactNode;
  className?: string;
  strength?: number;
  disabled?: boolean;
}

/**
 * Restrained desktop magnetic wrapper (`±4px` max) using DOM-ref transforms in rAF
 * so pointer movement never triggers React re-renders. Automatically disabled on touch & reduced motion.
 */
export function MagneticWrap({
  children,
  className = '',
  strength = 4,
  disabled = false,
}: MagneticWrapProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    reducedMotionRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || reducedMotionRef.current || e.pointerType === 'touch') return;
    const el = wrapRef.current;
    if (!el) return;

    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((clientY - rect.top) / rect.height - 0.5) * 2;
      const dx = Math.max(-strength, Math.min(strength, nx * strength));
      const dy = Math.max(-strength, Math.min(strength, ny * strength));
      el.style.transition = 'transform 110ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const el = wrapRef.current;
    if (el) {
      el.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = 'translate3d(0px, 0px, 0)';
    }
  };

  return (
    <div
      ref={wrapRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`inline-block will-change-transform ${className}`}
    >
      {children}
    </div>
  );
}

interface CountUpNumberProps {
  target: number;
  prefix?: string;
  suffix?: string;
  startFrom?: number;
  durationMs?: number;
  className?: string;
}

/**
 * Viewport-triggered single-run numeric counter for verified statistics (`₹25L`, `14`, `11`).
 * Runs once via IntersectionObserver + rAF and honours prefers-reduced-motion.
 */
export function CountUpNumber({
  target,
  prefix = '',
  suffix = '',
  startFrom = 0,
  durationMs = 850,
  className = '',
}: CountUpNumberProps) {
  const prefersReducedMotion = useReducedMotion();
  const [value, setValue] = useState<number>(prefersReducedMotion ? target : startFrom);
  const elRef = useRef<HTMLSpanElement>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion) {
      return;
    }
    const el = elRef.current;
    if (!el || startedRef.current) return;

    let rafId = 0;
    const runAnimation = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      const startTs = performance.now();

      const step = (now: number) => {
        const progress = Math.min(1, (now - startTs) / durationMs);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(startFrom + (target - startFrom) * eased);
        setValue(current);
        if (progress < 1) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          observer.disconnect();
          runAnimation();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, startFrom, durationMs, prefersReducedMotion]);

  const displayed = prefersReducedMotion ? target : value;

  return (
    <span ref={elRef} className={className}>
      {prefix}
      {displayed}
      {suffix}
    </span>
  );
}

interface HeroSpotlightLayerProps {
  sectionRef: React.RefObject<HTMLElement | null>;
}

/**
 * Soft golden pointer spotlight overlay anchored to the Hero section on desktop pointers.
 * Updates directly via DOM ref in rAF (zero React state updates) and ignores touch & reduced motion.
 */
export function HeroSpotlightLayer({ sectionRef }: HeroSpotlightLayerProps) {
  const spotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const section = sectionRef.current;
    const spot = spotRef.current;
    if (!section || !spot) return;

    let rafId = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = section.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = ((clientX - rect.left) / rect.width) * 100;
        const y = ((clientY - rect.top) / rect.height) * 100;
        spot.style.opacity = '1';
        spot.style.background = `radial-gradient(520px circle at ${x.toFixed(1)}% ${y.toFixed(1)}%, rgba(255, 106, 0, 0.16), rgba(255, 164, 71, 0.06) 36%, transparent 70%)`;
      });
    };

    const onPointerLeave = () => {
      if (rafId) cancelAnimationFrame(rafId);
      spot.style.opacity = '0';
    };

    section.addEventListener('pointermove', onPointerMove, { passive: true });
    section.addEventListener('pointerleave', onPointerLeave, { passive: true });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      section.removeEventListener('pointermove', onPointerMove);
      section.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [sectionRef]);

  return (
    <div
      ref={spotRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[2] transition-opacity duration-300 opacity-0"
    />
  );
}

/**
 * Subtle floating thin-stroke SVG sporting arena motifs inside the Hero edge margins.
 * Auto-pauses when hero is scrolled out of view and respects prefers-reduced-motion.
 */
export function FloatingHeroAccents({ sectionRef }: { sectionRef: React.RefObject<HTMLElement | null> }) {
  const prefersReducedMotion = useReducedMotion();
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => setPaused(!(entries[0]?.isIntersecting ?? true)),
      { threshold: 0.02 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [sectionRef, prefersReducedMotion]);

  if (prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[2] overflow-hidden select-none ${
        paused ? 'hero-float-paused' : ''
      }`}
    >
      {/* Top-right subtle championship crest arc */}
      <svg
        viewBox="0 0 120 120"
        className="hero-float-slow hidden sm:block absolute top-20 right-[6%] w-20 h-20 lg:w-28 lg:h-28 text-brand-light/25"
        fill="none"
      >
        <circle cx="60" cy="60" r="46" stroke="currentColor" strokeWidth="1" strokeDasharray="5 7" />
        <circle cx="60" cy="60" r="30" stroke="currentColor" strokeWidth="0.9" />
        <path d="M60 18v12M60 90v12M18 60h12M90 60h12" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      </svg>

      {/* Bottom-left subtle heritage pitch arc */}
      <svg
        viewBox="0 0 140 90"
        className="hero-float-delayed hidden md:block absolute bottom-10 left-[3%] w-24 h-16 lg:w-32 lg:h-20 text-shell-ink/15"
        fill="none"
      >
        <path d="M12 72C34 26 106 26 128 72" stroke="currentColor" strokeWidth="1.1" strokeDasharray="4 6" />
        <circle cx="70" cy="40" r="10" stroke="#FF6A00" strokeOpacity="0.38" strokeWidth="1.2" />
      </svg>

      {/* Mid-right subtle badminton/court diamond */}
      <svg
        viewBox="0 0 80 80"
        className="hero-float-slow hidden xl:block absolute bottom-20 right-[4%] w-16 h-16 text-brand-light/25"
        fill="none"
      >
        <rect
          x="40"
          y="10"
          width="42"
          height="42"
          rx="6"
          transform="rotate(45 40 10)"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="40" cy="40" r="5" fill="currentColor" fillOpacity="0.3" />
      </svg>
    </div>
  );
}

interface SportCategorySvgProps {
  sportId?: string;
  category?: 'outdoor' | 'indoor';
  teamCapacity?: number;
  className?: string;
}

/**
 * Animated thin-stroke vector sports motif with clean path-draw feedback on state transitions.
 */
export function SportCategorySvg({
  sportId = '',
  category = 'outdoor',
  teamCapacity = 2,
  className = 'w-5 h-5 text-brand-light',
}: SportCategorySvgProps) {
  const prefersReducedMotion = useReducedMotion();
  const key = `${sportId}-${category}-${teamCapacity}`;
  const pathMotion = prefersReducedMotion
    ? {}
    : {
        initial: { pathLength: 0.25, opacity: 0.5 },
        animate: { pathLength: 1, opacity: 1 },
        transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
      };

  // Solo precision target / stopwatch motif
  if (teamCapacity === 1) {
    return (
      <motion.svg key={key} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <motion.circle cx="12" cy="13" r="8" stroke="currentColor" strokeWidth="1.8" {...pathMotion} />
        <motion.path d="M12 9v4l2.5 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" {...pathMotion} />
        <motion.path d="M9.5 3h5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" {...pathMotion} />
      </motion.svg>
    );
  }

  // Indoor court / shuttle / strategy motif
  if (category === 'indoor') {
    return (
      <motion.svg key={key} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <motion.rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.8" {...pathMotion} />
        <motion.path d="M12 5v14M3 12h18" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.7" {...pathMotion} />
        <motion.circle cx="12" cy="12" r="2.2" stroke="currentColor" strokeWidth="1.6" {...pathMotion} />
      </motion.svg>
    );
  }

  // Outdoor championship stadium / trophy arc motif
  return (
    <motion.svg key={key} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <motion.path
        d="M7 4h10v5a5 5 0 0 1-10 0V4Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        {...pathMotion}
      />
      <motion.path d="M7 6H4.5a1.5 1.5 0 0 0 0 3H7M17 6h2.5a1.5 1.5 0 0 1 0 3H17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" {...pathMotion} />
      <motion.path d="M12 14v5M8.5 20h7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" {...pathMotion} />
    </motion.svg>
  );
}
