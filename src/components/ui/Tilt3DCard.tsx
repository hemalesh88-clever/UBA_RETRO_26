import React, { useEffect, useRef } from 'react';

interface Tilt3DCardProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;
  scale?: number;
  glowColor?: string;
  disabled?: boolean;
}

/**
 * Hardware-accelerated CSS 3D perspective card with real-time pointer spotlight.
 * Mutates transform & radial spotlight directly via DOM refs inside rAF so moving
 * the pointer never triggers React re-renders of child trees (60fps, zero lag).
 */
export default function Tilt3DCard({
  children,
  className = '',
  maxTilt = 7,
  scale = 1.015,
  glowColor = 'rgba(255, 107, 26, 0.2)',
  disabled = false,
}: Tilt3DCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const spotRef = useRef<HTMLDivElement>(null);
  const sheenRef = useRef<HTMLDivElement>(null);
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
    const el = cardRef.current;
    if (!el) return;

    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);

    rafRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      const rotateY = (px - 0.5) * 2 * maxTilt;
      const rotateX = (0.5 - py) * 2 * maxTilt;

      el.style.transition = 'transform 85ms ease-out';
      el.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale3d(${scale},${scale},${scale})`;

      if (spotRef.current) {
        spotRef.current.style.opacity = '1';
        spotRef.current.style.background = `radial-gradient(340px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, ${glowColor}, transparent 70%)`;
      }
      if (sheenRef.current) {
        sheenRef.current.style.opacity = '0.7';
        sheenRef.current.style.backgroundPosition = `${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%`;
      }
    });
  };

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const el = cardRef.current;
    if (el) {
      el.style.transition = 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)';
    }
    if (spotRef.current) {
      spotRef.current.style.opacity = '0';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: 'perspective(1000px) rotateX(0deg) rotateY(0deg) scale3d(1,1,1)',
        transformStyle: 'preserve-3d',
        transition: 'transform 340ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`relative will-change-transform ${className}`}
    >
      {/* Dynamic 3D pointer spotlight */}
      <div
        ref={spotRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-200 z-10"
        style={{ opacity: 0 }}
      />
      {/* Subtle holographic specular sweep */}
      <div
        ref={sheenRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300 z-10 mix-blend-screen"
        style={{
          opacity: 0,
          backgroundImage:
            'linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.08) 48%, rgba(255,176,0,0.08) 52%, transparent 70%)',
          backgroundSize: '200% 200%',
        }}
      />
      {children}
    </div>
  );
}
