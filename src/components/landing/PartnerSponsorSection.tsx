import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Medal as Award,
  BuildingOffice as Building2,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  ArrowSquareOut as ExternalLink,
  Globe,
  MapPin,
  Pause,
  Phone,
  Play,
  Sparkle as Sparkles,
  Storefront as Store,
  UsersThree as Users,
} from '@phosphor-icons/react';
import RetroLogo from '../ui/RetroLogo';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import {
  PARTNER_CAROUSEL_SLIDES,
  PARTNER_COMPANY_PROFILE,
  PARTNER_LEADERSHIP_GALLERY,
  PARTNER_OWNER_PORTRAIT,
  PARTNER_STORE_IMAGE,
  type PartnerMediaItem,
} from '../../data/partnerShowcase';

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

function PartnerMediaFrame({
  item,
  priority = false,
  containerClassName = '',
}: {
  item: PartnerMediaItem;
  priority?: boolean;
  containerClassName?: string;
}) {
  const isContain = item.objectMode === 'contain';
  return (
    <div
      className={`relative overflow-hidden ${
        isContain ? 'bg-[#121822] dark:bg-[#0B0F14]' : 'bg-shell-deep'
      } ${containerClassName}`}
    >
      <img
        src={item.src}
        alt={item.alt}
        width={item.width}
        height={item.height}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        style={{ objectPosition: item.objectPosition || 'center center' }}
        className={`w-full h-full ${
          isContain ? 'object-contain p-1.5 sm:p-2' : 'object-cover'
        }`}
      />
    </div>
  );
}

/**
 * Interactive responsive carousel cycling through the authentic Saravana Stores,
 * community event, and owner photographs. Supports auto-advance, pause on hover/focus,
 * manual controls, pagination indicators, keyboard arrows, and touch swipe.
 */
export function SponsorCarousel() {
  const prefersReducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [manualPause, setManualPause] = useState(false);

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const total = PARTNER_CAROUSEL_SLIDES.length;
  const activeSlide = PARTNER_CAROUSEL_SLIDES[index] || PARTNER_CAROUSEL_SLIDES[0];

  const goTo = useCallback(
    (nextIdx: number, dir?: number) => {
      const normalized = ((nextIdx % total) + total) % total;
      setDirection(dir ?? (normalized >= index ? 1 : -1));
      setIndex(normalized);
    },
    [index, total]
  );

  useEffect(() => {
    if (paused || manualPause || prefersReducedMotion || total <= 1) return;
    const timer = window.setInterval(() => {
      setDirection(1);
      setIndex((prev) => (prev + 1) % total);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [paused, manualPause, prefersReducedMotion, total]);

  return (
    <div
      data-testid="sponsor-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setManualPause(true);
          goTo(index - 1, -1);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setManualPause(true);
          goTo(index + 1, 1);
        }
      }}
      tabIndex={0}
      aria-roledescription="carousel"
      aria-label="Saravana Stores & Partner Showcase Gallery"
      className="card-featured relative rounded-3xl p-4 sm:p-5 border border-stone shadow-theme-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <div className="pointer-events-none absolute inset-x-6 top-0 h-[3px] rounded-full bg-gradient-to-r from-brand via-brand-light to-brand-amber" />

      {/* Top Controls & Counter */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3.5 border-b border-stone">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono text-[11px] font-bold text-brand-ink bg-brand-highlight border border-brand/30 px-2.5 py-0.5 rounded-full tabular-nums">
            {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
          <span className="text-xs font-semibold text-charcoal-muted truncate">
            {activeSlide.badge}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {!prefersReducedMotion && (
            <button
              type="button"
              onClick={() => setManualPause((p) => !p)}
              aria-label={manualPause ? 'Resume gallery autoplay' : 'Pause gallery autoplay'}
              className="w-8 h-8 rounded-full bg-cream-elevated hover:bg-brand hover:text-white border border-stone-dark text-charcoal flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {manualPause ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setManualPause(true);
              goTo(index - 1, -1);
            }}
            aria-label="Previous partner photo"
            className="w-8 h-8 rounded-full bg-cream-elevated hover:bg-brand hover:text-white border border-stone-dark text-charcoal flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              setManualPause(true);
              goTo(index + 1, 1);
            }}
            aria-label="Next partner photo"
            className="w-8 h-8 rounded-full bg-cream-elevated hover:bg-brand hover:text-white border border-stone-dark text-charcoal flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Swipeable Responsive Slide Stage (nested rounded-[14px] inside rounded-3xl p-4..5) */}
      <div
        onPointerDown={(e) => {
          pointerStartRef.current = { x: e.clientX, y: e.clientY };
          setPaused(true);
        }}
        onPointerUp={(e) => {
          const start = pointerStartRef.current;
          pointerStartRef.current = null;
          if (!start || total <= 1) return;
          const dx = e.clientX - start.x;
          const dy = e.clientY - start.y;
          if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 30) {
            setManualPause(true);
            goTo(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => {
          pointerStartRef.current = null;
        }}
        className="relative aspect-[4/3] sm:aspect-[16/11] w-full rounded-[14px] overflow-hidden border border-stone bg-shell-deep select-none touch-pan-y cursor-grab active:cursor-grabbing shadow-theme-sm"
      >
        <AnimatePresence initial={false} custom={direction} mode="wait">
          <motion.div
            key={activeSlide.id}
            custom={direction}
            variants={{
              enter: (dir: number) =>
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { x: dir > 0 ? 36 : -36, opacity: 0.35 },
              center: { x: 0, opacity: 1 },
              exit: (dir: number) =>
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { x: dir > 0 ? -36 : 36, opacity: 0.25 },
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.32, ease: EASE_EDITORIAL }}
            className="absolute inset-0 pointer-events-none"
          >
            <PartnerMediaFrame item={activeSlide} containerClassName="w-full h-full" />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Caption & Pagination */}
      <div className="mt-3.5 space-y-3">
        <div className="min-h-[52px]">
          <h3 className="font-display text-lg sm:text-xl font-bold text-charcoal uppercase leading-tight">
            {activeSlide.title}
          </h3>
          <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed mt-0.5">
            {activeSlide.caption}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-stone">
          <div className="flex items-center gap-1.5 flex-wrap" role="tablist" aria-label="Select partner slide">
            {PARTNER_CAROUSEL_SLIDES.map((slide, sIdx) => {
              const active = sIdx === index;
              return (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={`View ${slide.title}`}
                  onClick={() => {
                    setManualPause(true);
                    goTo(sIdx);
                  }}
                  className={`h-2 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    active
                      ? 'w-7 bg-brand shadow-theme-accent'
                      : 'w-2.5 bg-stone-dark hover:bg-brand/60'
                  }`}
                />
              );
            })}
          </div>
          <span className="text-[11px] text-charcoal-muted hidden sm:inline">
            Swipe or use arrow keys
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Combined Company Store Partner Showcase & Owner Leadership Recognition
 * integrated directly into the landing page theme system.
 */
export default function PartnerSponsorSection() {
  const prefersReducedMotion = useReducedMotion();

  const reveal = (delay = 0) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.08 },
          transition: { duration: 0.38, delay, ease: EASE_EDITORIAL },
        };

  return (
    <>
      {/* ─── DEDICATED COMPANY & SPONSOR SECTION ─── */}
      <section
        id="partner"
        className="relative py-14 sm:py-18 bg-cream-surface border-b border-stone overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 14% 20%, rgba(255,106,0,0.08), transparent 48%)',
          }}
        />
        <motion.div {...reveal(0)} className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="inline-flex items-center gap-2 text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-1.5">
                <Building2 className="w-3.5 h-3.5 text-brand" /> Proudly Presented With Our Event Partner
              </div>
              <div className="w-14 h-0.5 bg-gradient-to-r from-brand via-brand-light to-brand-amber rounded-full mb-2" />
              <h2 className="section-title">
                Saravana Stores <span className="text-brand-ink">&amp; Community Heritage</span>
              </h2>
              <p className="section-subtitle max-w-2xl">
                Official retail partner supporting {RETRO_OFFICIAL_IDENTITY.primaryBrand} —{' '}
                {RETRO_OFFICIAL_IDENTITY.officialEventTitle} alongside{' '}
                {RETRO_OFFICIAL_IDENTITY.organisingAssociation}.
              </p>
            </div>

            <a
              href={PARTNER_COMPANY_PROFILE.officialWebsite}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-cream border border-stone hover:border-brand/55 shadow-theme-sm transition-all self-start md:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <RetroLogo
                size={36}
                alt="Saravana Stores official emblem"
                className="w-9 h-9 rounded-full ring-1 ring-[#FF6A00]/35"
              />
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-brand-ink">
                  Official Partner Brand
                </div>
                <div className="font-display text-base font-bold text-charcoal group-hover:text-brand-ink uppercase leading-none inline-flex items-center gap-1.5 transition-colors">
                  <span>{PARTNER_COMPANY_PROFILE.legalBrand}</span>
                  <ExternalLink className="w-3.5 h-3.5 text-brand" />
                </div>
              </div>
            </a>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-7 lg:gap-8 items-start">
            {/* Sole Company Store Flagship Card */}
            <div className="lg:col-span-5 min-w-0 w-full">
              <div className="card p-2.5 rounded-3xl border border-stone shadow-theme-lg w-full">
                <div className="relative aspect-[4/5] w-full rounded-[14px] overflow-hidden bg-shell-deep">
                  <PartnerMediaFrame
                    item={PARTNER_STORE_IMAGE}
                    containerClassName="w-full h-full"
                  />
                  {/* Bottom-only caption scrim so roof SARAVANA STORES signage stays 100% clear */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0B0F14]/92 via-[#0B0F14]/55 to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2 text-[#FFF4E8]">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light">
                        <Sparkles className="w-3 h-3" /> {PARTNER_COMPANY_PROFILE.branchSummary}
                      </div>
                      <div className="font-display text-xl font-bold uppercase leading-tight">
                        {PARTNER_COMPANY_PROFILE.displayBrand}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-2 pt-3 pb-1.5 space-y-3">
                  <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed">
                    Anchored by{' '}
                    <strong className="text-charcoal font-semibold">
                      {PARTNER_COMPANY_PROFILE.legalBrand}
                    </strong>{' '}
                    ({PARTNER_COMPANY_PROFILE.branchCount} flagship multi-story showrooms in Chennai), supporting{' '}
                    <strong className="text-charcoal font-semibold">
                      {RETRO_OFFICIAL_IDENTITY.officialEventDate}
                    </strong>.
                  </p>

                  {/* Official Website & Social Accounts */}
                  <div className="pt-2.5 border-t border-stone flex flex-wrap items-center gap-2">
                    <a
                      href={PARTNER_COMPANY_PROFILE.officialWebsite}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl bg-brand text-white hover:bg-brand-deep text-xs font-semibold shadow-theme-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <Globe className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{PARTNER_COMPANY_PROFILE.officialWebsiteLabel}</span>
                      <ExternalLink className="w-3 h-3 flex-shrink-0" />
                    </a>
                    {PARTNER_COMPANY_PROFILE.socials.map((soc) => (
                      <a
                        key={soc.id}
                        href={soc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${PARTNER_COMPANY_PROFILE.displayBrand} on ${soc.label}`}
                        className="inline-flex items-center gap-1 px-2.5 py-2 min-h-[38px] rounded-xl bg-cream hover:bg-brand-highlight border border-stone text-xs font-medium text-charcoal hover:text-brand-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                      >
                        <span>{soc.label}</span>
                        <ExternalLink className="w-3 h-3 text-charcoal-muted" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive Sponsor & Store Gallery Carousel + Verified Physical Showrooms */}
            <div className="lg:col-span-7 min-w-0 w-full space-y-5">
              <SponsorCarousel />

              <div
                data-testid="partner-store-branches"
                className="grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                {PARTNER_COMPANY_PROFILE.branches.map((branch) => (
                  <div
                    key={branch.id}
                    className="card p-4 rounded-2xl border border-stone shadow-theme-sm flex flex-col justify-between gap-2.5 w-full min-w-0"
                  >
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-brand-ink">
                        <Store className="w-3.5 h-3.5 text-brand flex-shrink-0" />
                        <span>{branch.role}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-charcoal uppercase leading-snug">
                        {branch.name}
                      </h3>
                      <p className="text-xs text-charcoal-muted leading-relaxed flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-brand flex-shrink-0 mt-0.5" />
                        <span>{branch.address}</span>
                      </p>
                    </div>
                    {branch.phone && (
                      <a
                        href={`tel:${branch.phone.replace(/[^+\d]/g, '')}`}
                        className="pt-2 border-t border-stone inline-flex items-center gap-1.5 text-xs font-semibold text-brand-ink hover:underline"
                      >
                        <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{branch.phone}</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ─── DEDICATED COMPANY OWNERS & LEADERSHIP RECOGNITION ─── */}
      <section
        id="leadership"
        className="relative py-14 sm:py-18 bg-gradient-to-b from-[#FFF4E8] via-[#FFFBF6] to-[#FFF4E8] dark:from-[#0B0F14] dark:via-[#111827] dark:to-[#0B0F14] border-b border-stone overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 84% 18%, rgba(255,164,71,0.12), transparent 52%)',
          }}
        />
        <motion.div {...reveal(0.04)} className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-8">
            <div className="inline-flex items-center gap-2 text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-1.5">
              <Award className="w-3.5 h-3.5 text-brand" /> The Leadership Behind Our Partner
            </div>
            <div className="w-14 h-0.5 bg-gradient-to-r from-brand via-brand-light to-brand-amber rounded-full mb-2" />
            <h2 className="section-title">
              Our Valued Partner <span className="text-brand-ink">&amp; Leadership</span>
            </h2>
            <p className="section-subtitle">
              Honoring <strong className="text-charcoal font-semibold">{RETRO_OFFICIAL_IDENTITY.specialGuest}</strong>{' '}
              — Company Owner of Saravana Stores and Special Guest supporting student athletics and community initiatives.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-7 items-stretch">
            {/* Primary Prominent Sole Owner Portrait Card (Image 1) */}
            <div className="lg:col-span-5 min-w-0 w-full flex">
              <div className="card-featured w-full rounded-3xl p-2.5 sm:p-3 border border-brand/35 shadow-theme-lg flex flex-col min-w-0">
                <div className="relative aspect-[3/4] w-full rounded-[14px] overflow-hidden border border-stone bg-shell-deep">
                  <PartnerMediaFrame
                    item={PARTNER_OWNER_PORTRAIT}
                    containerClassName="w-full h-full"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0B0F14]/90 via-[#0B0F14]/45 to-transparent" />
                  <div className="absolute bottom-3.5 left-4 right-4 text-[#FFF4E8]">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand text-white text-[10px] font-bold uppercase tracking-wider mb-1.5 shadow-theme-accent">
                      <Sparkles className="w-3 h-3" /> Company Owner &amp; Special Guest
                    </span>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase leading-none">
                      {RETRO_OFFICIAL_IDENTITY.specialGuest}
                    </h3>
                  </div>
                </div>

                <div className="px-2 pt-4 pb-2 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-brand-ink uppercase tracking-wider">
                      <Users className="w-3.5 h-3.5 text-brand" /> Saravana Stores · Festival Patron
                    </div>
                    <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed">
                      Guiding Saravana Stores and appearing as the Special Guest at{' '}
                      <strong className="text-charcoal font-semibold">
                        {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                      </strong>{' '}
                      including the dedicated 12:00 PM official participant photo session.
                    </p>
                  </div>

                  <div className="pt-3 border-t border-stone flex items-start gap-2.5 text-xs text-charcoal-muted min-w-0">
                    <RetroLogo
                      size={28}
                      decorative
                      className="w-7 h-7 rounded-full ring-1 ring-[#FF6A00]/35 flex-shrink-0"
                    />
                    <span className="min-w-0 flex-1 font-medium text-charcoal leading-snug break-words">
                      {RETRO_OFFICIAL_IDENTITY.organisingAssociation}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Companion Leadership & Partner Initiative Cards (Images 3, 2, 4) */}
            <div className="lg:col-span-7 min-w-0 w-full grid grid-cols-1 sm:grid-cols-2 gap-5">
              {PARTNER_LEADERSHIP_GALLERY.map((item, idx) => {
                const isWideSpan = idx === 2;
                return (
                  <motion.article
                    key={item.id}
                    whileHover={prefersReducedMotion ? undefined : { y: -3 }}
                    transition={{ duration: 0.2 }}
                    className={`card p-2.5 rounded-3xl border border-stone shadow-theme-md flex flex-col w-full min-w-0 ${
                      isWideSpan ? 'sm:col-span-2' : ''
                    }`}
                  >
                    <div
                      className={`w-full rounded-[14px] overflow-hidden border border-stone ${
                        isWideSpan
                          ? 'aspect-[4/3] sm:aspect-[16/10]'
                          : 'aspect-square'
                      }`}
                    >
                      <PartnerMediaFrame item={item} containerClassName="w-full h-full" />
                    </div>
                    <div className="px-2 pt-3 pb-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-ink mb-0.5">
                        {item.badge}
                      </div>
                      <h3 className="font-display text-lg font-bold text-charcoal uppercase leading-snug">
                        {item.title}
                      </h3>
                      <p className="text-xs text-charcoal-muted leading-relaxed mt-1">
                        {item.caption}
                      </p>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </motion.div>
      </section>
    </>
  );
}
