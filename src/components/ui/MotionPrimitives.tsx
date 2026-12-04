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
