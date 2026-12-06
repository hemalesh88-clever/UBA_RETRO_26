import { useEffect, useState } from 'react';
import { ArrowUp } from '@phosphor-icons/react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'framer-motion';

interface BackToTopProps {
  threshold?: number;
  hasMobileBottomNav?: boolean;
}

export default function BackToTop({
  threshold = 320,
  hasMobileBottomNav = false,
}: BackToTopProps) {
  const [visible, setVisible] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 30,
    restDelta: 0.001,
  });

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > threshold);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [threshold]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          data-testid="back-to-top"
          onClick={scrollToTop}
          aria-label="Back to top"
          title="Back to top"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.88 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.88 }}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.06 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          className={`fixed right-4 md:right-6 z-20 w-12 h-12 rounded-full bg-brand text-white hover:bg-brand-deep dark:hover:bg-brand-light dark:hover:text-[#0B0F14] shadow-theme-accent flex items-center justify-center transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light focus-visible:ring-offset-2 focus-visible:ring-offset-cream ${
            hasMobileBottomNav
              ? 'bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6'
              : 'bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px))] md:bottom-6'
          }`}
        >
          {/* Circular scroll progress ring */}
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
          >
            <circle
              cx="24"
              cy="24"
              r="21"
              fill="none"
              stroke="rgba(255, 255, 255, 0.28)"
              strokeWidth="2.5"
            />
            <motion.circle
              cx="24"
              cy="24"
              r="21"
              fill="none"
              stroke="#FFF4E8"
              strokeWidth="2.5"
              strokeLinecap="round"
              style={{ pathLength: smoothProgress }}
            />
          </svg>
          <ArrowUp className="relative z-10 w-5 h-5" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
