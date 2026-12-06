import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from 'framer-motion';
import {
  ArrowRight,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  ArrowsLeftRight as MoveHorizontal,
  UserCheck,
  UsersThree as Users,
} from '@phosphor-icons/react';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import type { SportData } from '../../store/appStore';
import { getSportFallbackImage, getSportImage } from '../../utils/helpers';
import SportIcon from './SportIcon';

const SLIDE_EASE = [0.22, 1, 0.36, 1] as const;

interface SportVisualAccent {
  barClass: string;
  badgeText: string;
  overlayGradient: string;
}

const SPORT_VISUAL_ACCENTS: Record<string, SportVisualAccent> = {
  cricket: {
    barClass: 'from-[#D84315] via-[#FF6A00] to-[#FFA447]',
    badgeText: '11-Player Squad · Kit',
    overlayGradient: 'radial-gradient(circle at 85% 15%, rgba(216,67,21,0.34), transparent 55%)',
  },
  throwball: {
    barClass: 'from-[#FF6A00] via-[#FFA447] to-[#FFC107]',
    badgeText: '12-Player Squad · Ball & Net',
    overlayGradient: 'radial-gradient(circle at 85% 15%, rgba(255,106,0,0.34), transparent 55%)',
  },
  volleyball: {
    barClass: 'from-[#E65100] via-[#FF6A00] to-[#F6C453]',
    badgeText: '12-Player Squad · Ball & Net',
    overlayGradient: 'radial-gradient(circle at 85% 15%, rgba(230,81,0,0.34), transparent 55%)',
  },
  athletics: {
    barClass: 'from-[#A43D00] via-[#FF6A00] to-[#FFC107]',
    badgeText: 'Individual Participation',
    overlayGradient: 'radial-gradient(circle at 85% 15%, rgba(255,193,7,0.30), transparent 55%)',
  },
  badminton: {
    barClass: 'from-[#FFA447] via-[#FF6A00] to-[#D84315]',
    badgeText: 'Individual Court · Kit',
    overlayGradient: 'radial-gradient(circle at 85% 15%, rgba(255,164,71,0.32), transparent 55%)',
  },
};

function getSportVisualAccent(sportId: string): SportVisualAccent {
  return (
    SPORT_VISUAL_ACCENTS[sportId.toLowerCase()] || {
      barClass: 'from-brand via-brand-light to-brand-amber',
      badgeText: 'Official RETRO Sport',
      overlayGradient: 'radial-gradient(circle at 85% 15%, rgba(255,106,0,0.28), transparent 55%)',
    }
  );
}

interface HeroSportCarouselProps {
  sports: SportData[];
  activeSport: SportData | null;
  onSelectSport: (sport: SportData) => void;
  onBrowseAll: () => void;
}

/**
 * Static (non-3D) hero carousel supporting two-finger touchpad swipe, touch swipe, and arrow/pill controls.
 */
export function HeroSportCarousel({
  sports,
  activeSport,
  onSelectSport,
  onBrowseAll,
}: HeroSportCarouselProps) {
  const prefersReducedMotion = useReducedMotion();
  const [fallbackIndex, setFallbackIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const wheelLockUntilRef = useRef(0);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  const safeLength = sports.length;
  const activeIdx = activeSport ? sports.findIndex((s) => s.id === activeSport.id) : -1;
  const normalizedIndex =
    activeIdx >= 0
      ? activeIdx
      : safeLength > 0
      ? ((fallbackIndex % safeLength) + safeLength) % safeLength
      : 0;
  const currentSport = sports[normalizedIndex] || null;

  // Preload active hero sport photography so automatic/manual slide advances render without dark frames
  useEffect(() => {
    if (typeof window === 'undefined' || safeLength <= 1) return;
    const preloadTimer = window.setTimeout(() => {
      sports.forEach((sport) => {
        const img = new window.Image();
        img.decoding = 'async';
        img.src = getSportImage(sport, 720);
      });
    }, 600);
    return () => window.clearTimeout(preloadTimer);
  }, [sports, safeLength]);

  // Smooth auto-advance when idle (local preview rotation without locking details drawer)
  useEffect(() => {
    if (paused || prefersReducedMotion || safeLength <= 1) return;
    const timer = setInterval(() => {
      const next = (normalizedIndex + 1) % safeLength;
      setDirection(1);
      setFallbackIndex(next);
      if (activeSport && sports[next]) {
        onSelectSport(sports[next]);
      }
    }, 4500);
    return () => clearInterval(timer);
  }, [paused, prefersReducedMotion, safeLength, normalizedIndex, sports, activeSport, onSelectSport]);

  const goTo = useCallback(
    (targetIdx: number, dir?: number) => {
      if (safeLength === 0) return;
      const next = ((targetIdx % safeLength) + safeLength) % safeLength;
      setDirection(dir ?? (next >= normalizedIndex ? 1 : -1));
      setFallbackIndex(next);
      if (sports[next]) onSelectSport(sports[next]);
    },
    [safeLength, normalizedIndex, sports, onSelectSport]
  );

  // Responsive two-finger horizontal swipe on trackpad (prevents accidental browser back/forward)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || safeLength <= 1) return;

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 12) {
        return;
      }
      e.preventDefault();
      const now = performance.now();
      if (now < wheelLockUntilRef.current) return;
      wheelLockUntilRef.current = now + 360;
      setPaused(true);
      goTo(normalizedIndex + (e.deltaX > 0 ? 1 : -1), e.deltaX > 0 ? 1 : -1);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [safeLength, normalizedIndex, goTo]);

  if (!currentSport) return null;

  // Build visible moving name window centered on active slide
  const visibleNameIndices = Array.from({ length: Math.min(5, safeLength) }, (_, offset) => {
    const shift = offset - Math.floor(Math.min(5, safeLength) / 2);
    return ((normalizedIndex + shift) % safeLength + safeLength) % safeLength;
  });

  return (
    <div
      ref={stageRef}
      data-testid="hero-sport-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="relative w-full max-w-full overflow-hidden rounded-[28px] card-featured p-4 sm:p-5 text-charcoal"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
      {/* Minimal Carousel Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-stone">
        <div className="flex items-center gap-2 text-xs font-semibold text-brand-ink">
          <span className="font-mono text-[11px] font-bold text-brand-ink bg-brand-highlight border border-brand/30 px-2.5 py-0.5 rounded-full tabular-nums">
            {String(normalizedIndex + 1).padStart(2, '0')} / {String(safeLength).padStart(2, '0')}
          </span>
          <span className="hidden sm:inline text-charcoal-muted font-medium">Drag or two-finger swipe</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-sound="slide"
            onClick={() => goTo(normalizedIndex - 1, -1)}
            aria-label="Previous sport"
            className="w-8 h-8 rounded-full bg-cream-elevated hover:bg-brand hover:text-white border border-stone-dark text-charcoal flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-sound="slide"
            onClick={() => goTo(normalizedIndex + 1, 1)}
            aria-label="Next sport"
            className="w-8 h-8 rounded-full bg-cream-elevated hover:bg-brand hover:text-white border border-stone-dark text-charcoal flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pointer Drag, Touch & Two-Finger Swipe Visual Slide Stage */}
      <div
        onPointerDown={(e) => {
          pointerStartRef.current = { x: e.clientX, y: e.clientY };
          setPaused(true);
        }}
        onPointerUp={(e) => {
          const start = pointerStartRef.current;
          pointerStartRef.current = null;
          if (!start || safeLength <= 1) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 28) {
            goTo(normalizedIndex + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => {
          pointerStartRef.current = null;
        }}
        className="relative h-52 sm:h-56 rounded-2xl overflow-hidden border border-stone bg-shell-deep select-none touch-pan-y shadow-theme-sm cursor-grab active:cursor-grabbing"
      >
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            key={currentSport.id}
            custom={direction}
            variants={{
              enter: (dir: number) =>
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { x: dir > 0 ? 54 : -54, opacity: 0.4 },
              center: { x: 0, opacity: 1 },
              exit: (dir: number) =>
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { x: dir > 0 ? -54 : 54, opacity: 0.25 },
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.28, ease: SLIDE_EASE }}
            className="absolute inset-0 pointer-events-none"
          >
            <img
              src={getSportImage(currentSport, 720)}
              alt={currentSport.name}
              loading="eager"
              decoding="async"
              draggable={false}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = getSportFallbackImage(currentSport, 720);
              }}
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/35 to-transparent" />

            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="px-2.5 py-0.5 rounded-full bg-shell/90 border border-brand-light/45 text-[#FFF4E8] text-[10px] font-semibold uppercase tracking-wider">
                  {currentSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/95 border border-brand-light/45 text-[#1F1F1F] text-[10px] font-semibold uppercase tracking-wider">
                  {currentSport.participationModel === 'team'
                    ? `Team · ${currentSport.teamCapacity}`
                    : 'Individual'}
                </span>
              </div>
            </div>

            <div className="absolute inset-x-0 bottom-0 p-4">
              <motion.h3
                initial={prefersReducedMotion ? false : { y: 6, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ duration: 0.22 }}
                className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] uppercase leading-none"
              >
                {currentSport.name}
              </motion.h3>
              <p className="text-xs text-[#FFF4E8]/85 mt-1 line-clamp-1">
                {currentSport.description}
              </p>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Moving Animated Sport Name Carousel Rail */}
      <div className="relative mt-3.5 overflow-hidden">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-4 sm:w-6 bg-gradient-to-r from-cream-surface to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-4 sm:w-6 bg-gradient-to-l from-cream-surface to-transparent z-10" />
        <div className="flex flex-nowrap items-center justify-center gap-1 sm:gap-1.5 px-1 sm:px-2">
          {visibleNameIndices.map((idx, pos) => {
            const s = sports[idx];
            if (!s) return null;
            const isActive = idx === normalizedIndex;
            const isOuterSlot = pos === 0 || pos === visibleNameIndices.length - 1;
            return (
              <motion.button
                key={`${s.id}-${idx}`}
                layout
                type="button"
                data-sound="slide"
                onClick={() => goTo(idx, undefined)}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className={`${
                  isOuterSlot ? 'hidden sm:inline-flex lg:hidden xl:inline-flex' : 'inline-flex'
                } items-center justify-center px-2.5 sm:px-3 py-1.5 rounded-full border text-[11px] font-semibold leading-none whitespace-nowrap flex-shrink-0 transition-colors ${
                  isActive
                    ? 'bg-brand border-brand text-white shadow-theme-accent'
                    : 'bg-brand-highlight border-stone text-charcoal hover:text-brand-ink hover:border-brand/50'
                }`}
              >
                {s.name}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Clean Action Footer */}
      <div className="flex flex-nowrap items-center justify-between gap-2 mt-3.5 pt-3 border-t border-stone text-[11px] sm:text-xs">
        <button
          type="button"
          onClick={onBrowseAll}
          className="text-brand-ink hover:text-brand font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap flex-shrink-0"
        >
          All {safeLength} sports <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" />
        </button>
        <Link
          to="/register"
          className="inline-flex items-center gap-1 text-brand-ink font-bold hover:text-brand transition-colors whitespace-nowrap min-w-0"
        >
          <span className="truncate">Register Now</span>
          <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" />
        </Link>
      </div>
    </div>
  );
}

interface SportsNameMarqueeProps {
  sports: SportData[];
  activeSportId?: string | null;
  onSelectSport: (sport: SportData) => void;
}

/**
 * Continuous animated moving sport-name carousel ticker integrated into the Forest transition band.
 */
export function SportsNameMarquee({
  sports,
  activeSportId,
  onSelectSport,
}: SportsNameMarqueeProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hovered, setHovered] = useState(false);

  if (sports.length === 0) return null;

  // Duplicate list once for seamless -50% loop
  const trackItems = [...sports, ...sports];
  const durationSeconds = Math.max(22, sports.length * 1.8);

  return (
    <div
      className="relative overflow-hidden py-3 select-none"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label="Sports ticker"
    >
      {/* Edge fade masks matching deep hero marquee band */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-20 bg-gradient-to-r from-[#0B0F14] to-transparent z-10" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-20 bg-gradient-to-l from-[#0B0F14] to-transparent z-10" />

      <motion.div
        animate={
          prefersReducedMotion || hovered
            ? undefined
            : { x: ['0%', '-50%'] }
        }
        transition={{
          x: {
            repeat: Infinity,
            repeatType: 'loop',
            duration: durationSeconds,
            ease: 'linear',
          },
        }}
        className="flex items-center gap-3 w-max"
      >
        {trackItems.map((sport, i) => {
          const isSelected = activeSportId === sport.id;
          return (
            <button
              key={`${sport.id}-${i}`}
              type="button"
              onClick={() => onSelectSport(sport)}
              className={`group inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors border ${
                isSelected
                  ? 'bg-brand text-white border-brand shadow-theme-accent'
                  : 'bg-white/5 hover:bg-white/12 text-[#FFF4E8]/90 border-white/15 hover:border-brand-light/60'
              }`}
            >
              <span className="font-display tracking-wide uppercase text-sm leading-none">
                {sport.name}
              </span>
              <span
                className={`text-[10px] font-medium ${
                  isSelected ? 'text-white/85' : 'text-brand-light'
                }`}
              >
                {sport.participationModel === 'team'
                  ? `Team · ${sport.teamCapacity}`
                  : 'Individual'}
              </span>
            </button>
          );
        })}
      </motion.div>
    </div>
  );
}

interface SportsTrackCarouselProps {
  sports: SportData[];
  activeSportId?: string | null;
  filterKey?: string;
  onSelectSport: (sport: SportData) => void;
}

/**
 * Lively auto-gliding sports card carousel supporting subtle desktop 3D tilt,
 * two-finger touchpad swipe, mobile touch swipe, smooth category switching, and concentric radii.
 */
export function SportsTrackCarousel({
  sports,
  activeSportId,
  filterKey = 'all',
  onSelectSport,
}: SportsTrackCarouselProps) {
  const prefersReducedMotion = useReducedMotion();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pausedUntilRef = useRef(0);
  const dragRef = useRef<{ active: boolean; startX: number; scrollLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
    moved: false,
  });
  const [hovered, setHovered] = useState(false);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const syncScrollControls = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanPrev(el.scrollLeft > 4);
    setCanNext(maxScroll > 4 && el.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    syncScrollControls();

    const ro = new ResizeObserver(syncScrollControls);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [sports.length, syncScrollControls]);

  // Smooth continuous auto-glide via native scrollLeft; pauses smoothly on hover/swipe/selection
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || prefersReducedMotion) return;

    let rafId = 0;
    let lastTs = performance.now();
    let direction = 1; // 1 scrolls right (increasing scrollLeft), -1 returns left

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const isPaused =
        hovered ||
        Boolean(activeSportId) ||
        now < pausedUntilRef.current ||
        maxScroll <= 12;

      if (!isPaused) {
        const speedPxPerSec = 42;
        let next = el.scrollLeft + direction * speedPxPerSec * dt;
        if (next >= maxScroll) {
          next = maxScroll;
          direction = -1;
        } else if (next <= 0) {
          next = 0;
          direction = 1;
        }
        el.scrollLeft = next;
        syncScrollControls();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [prefersReducedMotion, hovered, activeSportId, syncScrollControls]);

  const stepBy = (dir: -1 | 1) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    pausedUntilRef.current = performance.now() + 4500;
    const step = Math.max(260, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <div
      data-testid="sports-track-carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={() => {
        pausedUntilRef.current = performance.now() + 4500;
        setHovered(true);
      }}
      onTouchStart={() => {
        pausedUntilRef.current = performance.now() + 4500;
      }}
      onWheel={() => {
        pausedUntilRef.current = performance.now() + 4500;
      }}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className="relative"
    >
      {/* Carousel Controls Bar */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="inline-flex items-center gap-2 text-xs text-charcoal-muted font-medium">
          <MoveHorizontal className="w-4 h-4 text-gold-ink" />
          <span>Auto-moving arena showcase · Drag, swipe, or click any card for details</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-sound="slide"
            onClick={() => stepBy(-1)}
            disabled={!canPrev}
            aria-label="Scroll sports left"
            className="w-9 h-9 rounded-full bg-cream-elevated border border-stone-dark text-charcoal hover:bg-brand hover:text-white hover:border-brand disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors shadow-theme-sm"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-sound="slide"
            onClick={() => stepBy(1)}
            disabled={!canNext}
            aria-label="Scroll sports right"
            className="w-9 h-9 rounded-full bg-cream-elevated border border-stone-dark text-charcoal hover:bg-brand hover:text-white hover:border-brand disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors shadow-theme-sm"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Draggable / Two-Finger / Touch Swipeable Track Viewport with smooth category transition */}
      <div
        ref={scrollContainerRef}
        onScroll={syncScrollControls}
        onMouseDown={(e) => {
          const el = scrollContainerRef.current;
          if (!el) return;
          dragRef.current = {
            active: true,
            startX: e.pageX - el.offsetLeft,
            scrollLeft: el.scrollLeft,
            moved: false,
          };
          pausedUntilRef.current = performance.now() + 4500;
        }}
        onMouseMove={(e) => {
          const el = scrollContainerRef.current;
          if (!el || !dragRef.current.active) return;
          const x = e.pageX - el.offsetLeft;
          const delta = x - dragRef.current.startX;
          if (Math.abs(delta) > 6) {
            dragRef.current.moved = true;
          }
          if (dragRef.current.moved) {
            e.preventDefault();
            el.scrollLeft = dragRef.current.scrollLeft - delta;
            syncScrollControls();
          }
        }}
        onMouseUp={() => {
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
        }}
        className="overflow-x-auto no-scrollbar -mx-1 px-1 py-3 overscroll-x-contain cursor-grab active:cursor-grabbing"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={filterKey}
            initial={prefersReducedMotion ? false : { opacity: 0.4, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0.3, y: -6 }}
            transition={{ duration: 0.22, ease: SLIDE_EASE }}
            className="flex gap-3.5 sm:gap-4 w-max select-none"
          >
            {sports.map((sport) => {
              const isSelected = activeSportId === sport.id;
              const isTeam = sport.participationModel === 'team';
              const spec = getOfficialSportAllocationSpec(sport.id);
              const accent = getSportVisualAccent(sport.id);
              return (
                <div key={sport.id} className="w-[234px] sm:w-[258px] flex-shrink-0">
                  <div className="rounded-2xl">
                    <button
                      type="button"
                      data-sound="slide"
                      onClick={() => {
                        if (dragRef.current.moved) {
                          dragRef.current.moved = false;
                          return;
                        }
                        onSelectSport(sport);
                      }}
                      className={`w-full text-left relative group rounded-2xl overflow-hidden aspect-[4/5] border-2 transition-all duration-300 bg-shell-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-cream ${
                        isSelected
                          ? 'border-brand shadow-theme-glow-strong ring-[3px] ring-brand/40 -translate-y-1.5'
                          : 'border-stone hover:border-brand/75 shadow-theme-md hover:shadow-theme-glow hover:-translate-y-1'
                      }`}
                    >
                      <div
                        className={`pointer-events-none absolute inset-x-0 top-0 z-20 h-[3px] bg-gradient-to-r ${accent.barClass}`}
                      />
                      <img
                        src={getSportImage(sport, 480)}
                        alt={sport.name}
                        draggable={false}
                        loading="eager"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getSportFallbackImage(sport, 480);
                        }}
                        className="w-full h-full object-cover object-center md:group-hover:scale-105 transition-transform duration-300 pointer-events-none"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/35 to-transparent pointer-events-none" />
                      <div
                        className="absolute inset-0 opacity-75 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none"
                        style={{ background: accent.overlayGradient }}
                      />
                      <div className="absolute top-3 left-3 right-3 flex flex-nowrap items-center justify-between gap-1.5 pointer-events-none">
                        <span className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-lg bg-shell/90 border border-brand-light/45 text-[10px] sm:text-[11px] font-semibold text-[#FFF4E8] whitespace-nowrap flex-shrink-0">
                          {isTeam ? (
                            <>
                              <Users className="w-3 h-3 text-brand-light flex-shrink-0" />
                              Team · {sport.teamCapacity}
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3 text-brand-light flex-shrink-0" />
                              Individual
                            </>
                          )}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/95 border border-stone text-[9px] uppercase tracking-wider text-[#1F1F1F] font-semibold whitespace-nowrap flex-shrink-0">
                          <SportIcon sportId={sport.id} className="w-3 h-3 text-[#C84700] flex-shrink-0" />
                          {sport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                        </span>
                      </div>
                      <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 pointer-events-none space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-light">
                          {accent.badgeText}
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-bold text-[#FFF4E8] uppercase tracking-wide leading-tight whitespace-nowrap truncate">
                          {sport.name}
                        </h3>
                        <p className="text-[#FFF4E8]/85 text-[11px] line-clamp-2 min-h-[2rem] leading-4">
                          {spec?.summary || sport.description}
                        </p>
                        <div className="pt-1 flex items-center justify-between text-[10px] font-semibold text-brand-light opacity-85 group-hover:opacity-100">
                          <span>{isSelected ? 'Inspecting details' : 'Inspect kit & pass'}</span>
                          <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </div>
                    </button>
                  </div>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
