import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MoveHorizontal,
  Users,
} from 'lucide-react';
import type { SportData } from '../../store/appStore';
import { getSportFallbackImage, getSportImage } from '../../utils/helpers';
import { playUiSound } from '../../lib/soundEffects';

const SLIDE_EASE = [0.22, 1, 0.36, 1] as const;

interface HeroSportCarouselProps {
  sports: SportData[];
  activeSport: SportData | null;
  onSelectSport: (sport: SportData) => void;
  onBrowseAll: () => void;
}

/**
 * Static (non-3D) draggable & swipeable hero carousel in warm beige matching the forest hero backdrop.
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
  const stageDragX = useMotionValue(0);

  const safeLength = sports.length;
  const activeIdx = activeSport ? sports.findIndex((s) => s.id === activeSport.id) : -1;
  const normalizedIndex =
    activeIdx >= 0
      ? activeIdx
      : safeLength > 0
      ? ((fallbackIndex % safeLength) + safeLength) % safeLength
      : 0;
  const currentSport = sports[normalizedIndex] || null;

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

  const goTo = (targetIdx: number, dir?: number, playTick = true) => {
    if (safeLength === 0) return;
    const next = ((targetIdx % safeLength) + safeLength) % safeLength;
    setDirection(dir ?? (next >= normalizedIndex ? 1 : -1));
    setFallbackIndex(next);
    if (playTick) playUiSound('slide');
    if (sports[next]) onSelectSport(sports[next]);
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (safeLength <= 1) return;
    if (info.offset.x < -30 || info.velocity.x < -180) {
      goTo(normalizedIndex + 1, 1);
    } else if (info.offset.x > 30 || info.velocity.x > 180) {
      goTo(normalizedIndex - 1, -1);
    }
  };

  if (!currentSport) return null;

  // Build visible moving name window centered on active slide
  const visibleNameIndices = Array.from({ length: Math.min(5, safeLength) }, (_, offset) => {
    const shift = offset - Math.floor(Math.min(5, safeLength) / 2);
    return ((normalizedIndex + shift) % safeLength + safeLength) % safeLength;
  });

  return (
    <div
      data-testid="hero-sport-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="w-full max-w-full overflow-hidden rounded-[28px] bg-[#E5D7B8] border border-[#C69A45]/45 p-4 sm:p-5 shadow-2xl shadow-forest-deep/55 text-charcoal"
    >
      {/* Minimal Carousel Header */}
      <div className="flex items-center justify-between gap-2 pb-3 mb-3.5 border-b border-[#C4B28D]/80">
        <div className="flex items-center gap-2 text-xs font-semibold text-forest">
          <span className="font-mono text-[11px] font-bold text-forest bg-[#D8C59B]/85 border border-[#B89B62]/65 px-2.5 py-0.5 rounded-full tabular-nums">
            {String(normalizedIndex + 1).padStart(2, '0')} / {String(safeLength).padStart(2, '0')}
          </span>
          <span className="hidden sm:inline text-charcoal/80 font-medium">Swipe or drag</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-sound="slide"
            onClick={() => goTo(normalizedIndex - 1, -1, false)}
            aria-label="Previous sport"
            className="w-8 h-8 rounded-full bg-[#EFE3C8] hover:bg-forest hover:text-cream border border-[#C2B08A] text-forest flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-sound="slide"
            onClick={() => goTo(normalizedIndex + 1, 1, false)}
            aria-label="Next sport"
            className="w-8 h-8 rounded-full bg-[#EFE3C8] hover:bg-forest hover:text-cream border border-[#C2B08A] text-forest flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Persistent Draggable & Swipeable Visual Slide Stage */}
      <div className="relative h-52 sm:h-56 rounded-2xl overflow-hidden border border-[#C2B08A] bg-forest-deep select-none">
        <motion.div
          style={{ x: stageDragX, touchAction: 'pan-y' }}
          drag={safeLength > 1 ? 'x' : false}
          dragDirectionLock
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.28}
          onDragStart={() => setPaused(true)}
          onDragEnd={handleDragEnd}
          className="absolute inset-0 cursor-grab active:cursor-grabbing"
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
                draggable={false}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = getSportFallbackImage(currentSport, 720);
                }}
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/35 to-transparent" />

              <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full bg-forest/90 border border-gold/40 text-cream text-[10px] font-semibold uppercase tracking-wider">
                    {currentSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EFE3C8]/95 border border-[#C2B08A] text-forest text-[10px] font-semibold uppercase tracking-wider">
                    {currentSport.teamCapacity === 1
                      ? 'Solo (1)'
                      : `${currentSport.teamCapacity} Players`}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-forest-deep/80 border border-white/15 text-[10px] text-cream/90">
                  <MoveHorizontal className="w-3 h-3 text-gold" /> Drag
                </span>
              </div>

              <div className="absolute inset-x-0 bottom-0 p-4">
                <motion.h3
                  initial={prefersReducedMotion ? false : { y: 6, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.22 }}
                  className="font-display text-2xl sm:text-3xl font-bold text-cream uppercase leading-none"
                >
                  {currentSport.name}
                </motion.h3>
                <p className="text-xs text-cream/85 mt-1 line-clamp-1">
                  {currentSport.description}
                </p>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Moving Animated Sport Name Carousel Rail */}
      <div className="relative mt-3.5 overflow-hidden">
        <div className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#E5D7B8] to-transparent z-10" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#E5D7B8] to-transparent z-10" />
        <div className="flex items-center justify-center gap-1.5 px-2">
          {visibleNameIndices.map((idx) => {
            const s = sports[idx];
            if (!s) return null;
            const isActive = idx === normalizedIndex;
            return (
              <motion.button
                key={`${s.id}-${idx}`}
                layout
                type="button"
                data-sound="slide"
                onClick={() => goTo(idx, undefined, false)}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-forest text-cream shadow-sm'
                    : 'bg-[#EFE3C8] border border-[#C4B28D] text-charcoal/80 hover:text-forest hover:border-forest/50'
                }`}
              >
                {s.name}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Clean Action Footer */}
      <div className="flex items-center justify-between gap-3 mt-3.5 pt-3 border-t border-[#C4B28D]/80 text-xs">
        <button
          type="button"
          onClick={onBrowseAll}
          className="text-forest hover:text-gold-ink font-semibold inline-flex items-center gap-1 transition-colors"
        >
          All {safeLength} sports <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <Link
          to={`/register?sport=${currentSport.id}`}
          className="inline-flex items-center gap-1 text-forest font-bold hover:text-gold-ink transition-colors"
        >
          Register · {currentSport.name} <ArrowRight className="w-3.5 h-3.5" />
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
      {/* Edge fade masks matching deep forest background */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-20 bg-gradient-to-r from-[#0E281F] to-transparent z-10" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-20 bg-gradient-to-l from-[#0E281F] to-transparent z-10" />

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
                  ? 'bg-gold text-forest-deep border-gold shadow-sm'
                  : 'bg-white/5 hover:bg-white/12 text-cream/90 border-white/12 hover:border-gold/50'
              }`}
            >
              <span className="font-display tracking-wide uppercase text-sm leading-none">
                {sport.name}
              </span>
              <span
                className={`text-[10px] font-medium ${
                  isSelected ? 'text-forest-deep/80' : 'text-gold/90'
                }`}
              >
                {sport.teamCapacity === 1 ? 'Solo' : `${sport.teamCapacity}P`}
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
  onSelectSport: (sport: SportData) => void;
}

/**
 * Lively auto-gliding, draggable, and swipeable sports card carousel for `#sports`.
 */
export function SportsTrackCarousel({
  sports,
  activeSportId,
  onSelectSport,
}: SportsTrackCarouselProps) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const pausedUntilRef = useRef(0);
  const [hovered, setHovered] = useState(false);

  const trackX = useMotionValue(0);
  const [maxDrag, setMaxDrag] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  useEffect(() => {
    trackX.set(0);
    const updateFromResize = () => {
      const containerW = containerRef.current?.clientWidth || 0;
      const trackW = trackRef.current?.scrollWidth || 0;
      const limit = Math.max(0, trackW - containerW);
      setMaxDrag(limit);
      const current = trackX.get();
      if (current < -limit) trackX.set(-limit);
      setCanPrev(trackX.get() < -4);
      setCanNext(limit > 4 && trackX.get() > -limit + 4);
    };
    const ro = new ResizeObserver(updateFromResize);
    if (containerRef.current) ro.observe(containerRef.current);
    if (trackRef.current) ro.observe(trackRef.current);
    return () => ro.disconnect();
  }, [sports.length, trackX]);

  useEffect(() => {
    const unsub = trackX.on('change', (val) => {
      setCanPrev(val < -4);
      setCanNext(maxDrag > 4 && val > -maxDrag + 4);
    });
    return unsub;
  }, [trackX, maxDrag]);

  // Smooth continuous drift animation so cards glide lively until hovered/dragged/selected
  useEffect(() => {
    if (prefersReducedMotion || maxDrag <= 12) return;
    let rafId = 0;
    let lastTs = performance.now();
    let direction: -1 | 1 = -1; // -1 moves left (decreasing x toward -maxDrag)

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      const isPaused =
        hovered ||
        draggingRef.current ||
        Boolean(activeSportId) ||
        now < pausedUntilRef.current;

      if (!isPaused) {
        const speedPxPerSec = 42;
        let next = trackX.get() + direction * speedPxPerSec * dt;
        if (next <= -maxDrag) {
          next = -maxDrag;
          direction = 1;
        } else if (next >= 0) {
          next = 0;
          direction = -1;
        }
        trackX.set(next);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [prefersReducedMotion, maxDrag, hovered, activeSportId, trackX]);

  const stepBy = (dir: -1 | 1) => {
    pausedUntilRef.current = performance.now() + 4500;
    const containerW = containerRef.current?.clientWidth || 640;
    const step = Math.max(260, Math.round(containerW * 0.72));
    const current = trackX.get();
    const target = Math.max(-maxDrag, Math.min(0, current - dir * step));
    if (prefersReducedMotion) {
      trackX.set(target);
    } else {
      animate(trackX, target, { type: 'spring', stiffness: 260, damping: 28 });
    }
  };

  return (
    <div
      data-testid="sports-track-carousel"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onPointerDown={() => setHovered(true)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className="relative"
    >
      {/* Carousel Controls Bar */}
      <div className="flex items-center justify-between gap-3 mb-3.5">
        <div className="inline-flex items-center gap-2 text-xs text-charcoal-muted font-medium">
          <MoveHorizontal className="w-4 h-4 text-gold-ink" />
          <span>Auto-moving arena showcase · Drag or click any card for details</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-sound="slide"
            onClick={() => stepBy(-1)}
            disabled={!canPrev}
            aria-label="Scroll sports left"
            className="w-9 h-9 rounded-full bg-cream border border-stone text-forest hover:bg-forest hover:text-cream disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors shadow-sm"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            data-sound="slide"
            onClick={() => stepBy(1)}
            disabled={!canNext}
            aria-label="Scroll sports right"
            className="w-9 h-9 rounded-full bg-cream border border-stone text-forest hover:bg-forest hover:text-cream disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center transition-colors shadow-sm"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Draggable / Swipeable Viewport */}
      <div ref={containerRef} className="overflow-hidden -mx-1 px-1 py-3">
        <motion.div
          ref={trackRef}
          style={{ x: trackX }}
          drag={maxDrag > 0 ? 'x' : false}
          dragConstraints={{ left: -maxDrag, right: 0 }}
          dragElastic={0.14}
          onDragStart={() => {
            draggingRef.current = true;
            pausedUntilRef.current = performance.now() + 4500;
          }}
          onDragEnd={() => {
            setTimeout(() => {
              draggingRef.current = false;
            }, 70);
          }}
          className="flex gap-3.5 sm:gap-4 w-max cursor-grab active:cursor-grabbing touch-pan-y select-none"
        >
          {sports.map((sport) => {
            const isSelected = activeSportId === sport.id;
            return (
              <div key={sport.id} className="w-[228px] sm:w-[252px] flex-shrink-0">
                <button
                  type="button"
                  data-sound="slide"
                  onClick={() => {
                    if (draggingRef.current) return;
                    onSelectSport(sport);
                  }}
                  className={`w-full text-left relative group rounded-2xl overflow-hidden aspect-[4/5] border-2 transition-all duration-300 bg-forest-deep ${
                    isSelected
                      ? 'border-forest shadow-2xl shadow-forest-deep/35 ring-[3px] ring-gold -translate-y-2 scale-[1.03]'
                      : 'border-stone hover:border-forest hover:-translate-y-1 shadow-md'
                  }`}
                >
                  <img
                    src={getSportImage(sport, 480)}
                    alt={sport.name}
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = getSportFallbackImage(sport, 480);
                    }}
                    className="w-full h-full object-cover object-center md:group-hover:scale-105 transition-transform duration-300 pointer-events-none"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/95 via-forest-deep/30 to-transparent pointer-events-none" />
                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-1 pointer-events-none">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-forest/95 border border-gold/40 text-[10px] sm:text-[11px] font-semibold text-cream">
                      <Users className="w-3 h-3 text-gold" />
                      {sport.teamCapacity === 1 ? '1 Player' : `${sport.teamCapacity} Players`}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-cream/90 border border-stone text-[9px] uppercase tracking-wider text-forest font-semibold">
                      {sport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                    </span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-4 pointer-events-none">
                    <h3 className="font-display text-xl font-bold text-cream uppercase tracking-wide leading-tight">
                      {sport.name}
                    </h3>
                    <p className="text-cream/80 text-xs mt-1 line-clamp-2">
                      {sport.description}
                    </p>
                  </div>
                </button>
              </div>
            );
          })}
        </motion.div>
      </div>
    </div>
  );
}
