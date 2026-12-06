import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'framer-motion';
import {
  Warning as AlertTriangle,
  ArrowRight,
  CalendarBlank as Calendar,
  CheckCircle as CheckCircle2,
  CaretDown as ChevronDown,
  Clock,
  Question as HelpCircle,
  Lock,
  QrCode,
  Cube as Rotate3d,
  ShieldCheck,
  Sparkle as Sparkles,
  Trophy,
  UserCheck,
  UsersThree as Users,
  X,
} from '@phosphor-icons/react';
import Navbar from '../components/layout/Navbar';
import PartnerSponsorSection from '../components/landing/PartnerSponsorSection';
import BrandLogos from '../components/ui/BrandLogos';
import RetroLogo, { RetroWordmark } from '../components/ui/RetroLogo';
import BackToTop from '../components/ui/BackToTop';
import SportIcon from '../components/ui/SportIcon';
import StructuredSearchInput from '../components/ui/StructuredSearchInput';
import {
  HeroSportCarousel,
  SportsNameMarquee,
  SportsTrackCarousel,
} from '../components/ui/SportCarousel';
import { CountUpNumber, MagneticWrap } from '../components/ui/MotionPrimitives';
import { getOfficialSportAllocationSpec } from '../data/officialSports';
import { PARTNER_COMPANY_PROFILE, PARTNER_STORE_IMAGE } from '../data/partnerShowcase';
import {
  EVENT_COUNTDOWN_TARGET_IST,
  EVENT_DATE_DISPLAY,
  EVENT_DATE_FULL_DISPLAY,
  EVENT_DATE_ISO,
  OFFICIAL_EVENT_PROGRAMME,
  RETRO_OFFICIAL_IDENTITY,
  type OfficialProgrammeItem,
} from '../data/officialProgramme';
import { useAppStore, type SportData } from '../store/appStore';
import {
  formatEventDate,
  getPublicActiveSports,
  getSportFallbackImage,
  getSportImage,
  getTimeUntil,
} from '../utils/helpers';

type ArenaFilter = 'all' | 'outdoor' | 'indoor';

const EASE_CURVE = [0.22, 1, 0.36, 1] as const;

const PROGRAMME_CATEGORY_LABELS: Record<OfficialProgrammeItem['category'], string> = {
  ceremony: 'Ceremony',
  hospitality: 'Hospitality',
  enrolment: 'Enrolment',
  cultural: 'Cultural',
  martial_arts: 'Martial Arts',
  guest: 'Special Guest',
};

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="text-center flex-1 max-w-[78px]">
      <div className="bg-shell-surface/90 border border-brand-light/45 rounded-xl px-2 py-2 sm:px-3.5 sm:py-2.5 shadow-theme-md backdrop-blur-sm">
        <span className="font-display text-xl sm:text-3xl font-bold text-[#FFF4E8] tabular-nums block leading-none">
          {String(value).padStart(2, '0')}
        </span>
      </div>
      <div className="text-[#FFF4E8]/80 text-[10px] uppercase tracking-[0.14em] mt-1 font-semibold">
        {label}
      </div>
    </div>
  );
}

function Countdown({ target }: { target: string }) {
  const [time, setTime] = useState(() => getTimeUntil(target));

  useEffect(() => {
    const interval = setInterval(() => setTime(getTimeUntil(target)), 1000);
    return () => clearInterval(interval);
  }, [target]);

  if (time.expired) {
    return (
      <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand/20 border border-brand-light/50 text-brand-light font-display text-lg sm:text-xl font-bold uppercase tracking-wider">
        <Trophy className="w-5 h-5" /> Festival Day Is Live
      </div>
    );
  }

  return (
    <div className="flex items-start gap-1.5 sm:gap-2.5 max-w-sm">
      <CountdownUnit value={time.days} label="Days" />
      <div className="text-brand-light text-lg sm:text-2xl font-bold mt-1.5">:</div>
      <CountdownUnit value={time.hours} label="Hours" />
      <div className="text-brand-light text-lg sm:text-2xl font-bold mt-1.5">:</div>
      <CountdownUnit value={time.minutes} label="Mins" />
      <div className="text-brand-light text-lg sm:text-2xl font-bold mt-1.5">:</div>
      <CountdownUnit value={time.seconds} label="Secs" />
    </div>
  );
}

export default function LandingPage() {
  const { eventSettings, sports } = useAppStore();
  const prefersReducedMotion = useReducedMotion();

  const [activeSport, setActiveSport] = useState<SportData | null>(null);
  const [heroSport, setHeroSport] = useState<SportData | null>(null);
  const [arenaFilter, setArenaFilter] = useState<ArenaFilter>('all');
  const [arenaSearch, setArenaSearch] = useState('');
  const [activeJourneyStep, setActiveJourneyStep] = useState(0);
  const [activeScheduleIdx, setActiveScheduleIdx] = useState(0);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [passFlipped, setPassFlipped] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const countdownTarget =
    eventSettings?.countdownTarget?.trim() ||
    eventSettings?.eventDate?.trim() ||
    EVENT_COUNTDOWN_TARGET_IST;
  const eventDateDisplay = formatEventDate(eventSettings?.eventDate || EVENT_DATE_ISO, {
    includeWeekday: true,
  });
  const eventDateShort = formatEventDate(eventSettings?.eventDate || EVENT_DATE_ISO);
  const eventTitle = RETRO_OFFICIAL_IDENTITY.primaryBrand;

  const activeSports = useMemo(() => getPublicActiveSports(sports), [sports]);
  const teamSportsCount = useMemo(
    () => activeSports.filter((s) => s.participationModel === 'team').length,
    [activeSports]
  );
  const individualSportsCount = useMemo(
    () => activeSports.filter((s) => s.participationModel === 'individual').length,
    [activeSports]
  );

  const heroPreviewSport = heroSport || activeSport || activeSports[0] || null;
  const activeHeroImage = getSportImage(
    heroPreviewSport || { id: 'cricket', name: 'Cricket' },
    1080
  );

  const filteredSports = useMemo(() => {
    const q = arenaSearch.trim().toLowerCase();
    return activeSports.filter((s) => {
      const matchCategory =
        arenaFilter === 'outdoor'
          ? s.category !== 'indoor'
          : arenaFilter === 'indoor'
            ? s.category === 'indoor'
            : true;
      const matchQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [activeSports, arenaFilter, arenaSearch]);

  const filterTabs: Array<{ id: ArenaFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Sports', count: activeSports.length },
    {
      id: 'outdoor',
      label: 'Outdoor',
      count: activeSports.filter((s) => s.category !== 'indoor').length,
    },
    {
      id: 'indoor',
      label: 'Indoor',
      count: activeSports.filter((s) => s.category === 'indoor').length,
    },
  ];

  const journeySteps = [
    {
      step: '01',
      title: 'Register & Pick One Sport',
      desc: 'Create your participant account with any valid email address, then choose one priority discipline — Cricket, Throwball, Volleyball, Athletics, or Badminton — in your dashboard.',
    },
    {
      step: '02',
      title: 'Build Squad or Confirm Track',
      desc: 'Cricket (11), Throwball (12), and Volleyball (12) allocate one team kit per full squad. Athletics and Badminton operate as individual events. Switch sports freely before locking.',
    },
    {
      step: '03',
      title: 'One-Time Meal & QR Pass Lock',
      desc: 'Open My Profile, review limited-stock item options carefully, pick your Veg or Non-Veg meal preference, and lock once to unlock your strictly non-shareable QR Pass.',
    },
  ];

  const faqItems = [
    {
      q: 'Can I change my sport after registering?',
      a: 'Yes. Before locking your Meal & QR Pass in My Profile, you can update your sport freely (after leaving any joined team first). Once locked, changes are permanent.',
    },
    {
      q: 'How do team sports (11 / 12) and equipment kits work?',
      a: 'Cricket (11 players), Throwball (12 players — 1 ball & 1 net), and Volleyball (12 players — 1 ball & 1 net) allocate 1 kit per qualifying full squad. Athletics allocates 1 pair of shoes per participant, and Badminton allocates 1 shuttlecock & 1 racket per participant.',
    },
    {
      q: 'What unlocks my Unique QR Pass, and can it be shared?',
      a: 'Confirming your sport, contact details, and Veg or Non-Veg meal selection in My Profile unlocks your Unique QR Pass. It is strictly personal and non-shareable.',
    },
    {
      q: 'Why does RETRO highlight a Limited-Stock Goods notice?',
      a: 'Certain event goods and sport kit quantities are limited in stock, and unconfirmed kit details require organiser confirmation before issue. Review all selections carefully before locking once.',
    },
  ];

  const activeAllocationSpec = activeSport
    ? getOfficialSportAllocationSpec(activeSport.id)
    : undefined;

  const scrollRevealProps = (delay = 0) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.05 },
          transition: { duration: 0.36, delay, ease: EASE_CURVE },
        };

  return (
    <div className="viewport-stable bg-cream text-charcoal overflow-x-clip">
      {/* Scroll progress bar */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand origin-left z-[60] pointer-events-none"
      />

      <Navbar />

      {/* ─── BAND 0: SPLIT INTERACTIVE HERO & DRAG CAROUSEL ─── */}
      <section className="relative viewport-hero flex items-center overflow-hidden pt-[calc(5rem+env(safe-area-inset-top,0px))] pb-20 sm:py-24 bg-shell-deep text-[#FFF4E8]">
        <div className="absolute inset-0 z-0">
          <AnimatePresence mode="wait">
            <motion.img
              key={activeHeroImage}
              src={activeHeroImage}
              alt={heroPreviewSport ? heroPreviewSport.name : `${eventTitle} Arena`}
              decoding="async"
              fetchPriority="high"
              initial={prefersReducedMotion ? false : { opacity: 0.45, scale: 1.03 }}
              animate={{ opacity: 0.65, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0.45 }}
              transition={{ duration: 0.45 }}
              className="w-full h-full object-cover object-center"
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0F14]/86 via-[#151C26]/52 to-[#0B0F14]/92" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F14]/85 via-[#151C26]/48 to-[#25160B]/72" />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 18% 28%, rgba(255,106,0,0.22), transparent 52%), radial-gradient(circle at 82% 72%, rgba(255,193,7,0.12), transparent 48%)',
            }}
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Editorial Column */}
            <div className="lg:col-span-7 min-w-0 text-left">
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.36, ease: EASE_CURVE }}
                className="mb-3"
              >
                <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-brand-light">
                  {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                </p>
                <div className="w-16 h-0.5 bg-gradient-to-r from-brand via-brand-light to-brand-amber rounded-full mt-2" />
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, ease: EASE_CURVE }}
                className="relative inline-flex items-center gap-4 sm:gap-5 leading-none"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-x-6 -inset-y-3 blur-2xl opacity-55"
                  style={{
                    background:
                      'radial-gradient(ellipse at 36% 52%, rgba(255,106,0,0.34), rgba(255,193,7,0.12) 48%, transparent 72%)',
                  }}
                />
                <div className="relative rounded-full border-2 border-[#FF6A00]/90 overflow-hidden shadow-[0_12px_30px_rgba(0,0,0,0.5),0_0_24px_rgba(255,106,0,0.35)] flex-shrink-0">
                  <RetroLogo
                    size={80}
                    alt={`${RETRO_OFFICIAL_IDENTITY.primaryBrand} official emblem`}
                    className="w-16 h-16 sm:w-[72px] sm:h-[72px] md:w-20 md:h-20 rounded-full"
                  />
                </div>
                <h1 className="relative">
                  <span className="sr-only">{RETRO_OFFICIAL_IDENTITY.primaryBrand}</span>
                  <RetroWordmark
                    tone="hero"
                    className="h-14 sm:h-20 md:h-24 w-auto"
                    alt={RETRO_OFFICIAL_IDENTITY.primaryBrand}
                  />
                </h1>
              </motion.div>

              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.14, ease: EASE_CURVE }}
                className="text-[#FFF4E8]/90 text-sm sm:text-base md:text-lg mt-4 max-w-xl leading-relaxed"
              >
                Official sports &amp; cultural portal featuring Cricket, Throwball, Volleyball,
                Athletics, and Badminton alongside the{' '}
                <strong className="text-[#FFF4E8] font-semibold">
                  {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                </strong>{' '}
                programme with Special Guest{' '}
                <strong className="text-brand-light font-semibold">
                  {RETRO_OFFICIAL_IDENTITY.specialGuest}
                </strong>.
              </motion.p>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#FFF4E8]/80">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-brand-light" />
                  Organised by {RETRO_OFFICIAL_IDENTITY.organisingAssociation}
                </span>
              </div>

              {/* Refined Event Partner Lockup (Hero -> #partner) */}
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => scrollToSection('partner')}
                  className="group inline-flex items-center gap-3 p-1.5 pr-3.5 rounded-2xl bg-[#151C26]/85 hover:bg-[#1E293B]/90 border border-brand-light/35 hover:border-brand-light/70 transition-all backdrop-blur-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
                >
                  <img
                    src={PARTNER_STORE_IMAGE.src}
                    alt={PARTNER_STORE_IMAGE.alt}
                    width={PARTNER_STORE_IMAGE.width}
                    height={PARTNER_STORE_IMAGE.height}
                    decoding="async"
                    fetchPriority="high"
                    style={{ objectPosition: 'center 22%' }}
                    className="w-10 h-10 rounded-[10px] object-cover border border-white/15 flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light leading-none">
                      Proudly Presented With
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-[#FFF4E8] inline-flex items-center gap-1.5 mt-1 leading-none">
                      <span>Saravana Stores</span>
                      <ArrowRight className="w-3.5 h-3.5 text-brand-light group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </button>
              </div>

              {/* Primary CTAs */}
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.42, delay: 0.22, ease: EASE_CURVE }}
                className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3"
              >
                <MagneticWrap strength={4}>
                  <Link
                    to="/register"
                    className="group btn-primary text-xs sm:text-sm md:text-base px-6 py-3 rounded-2xl"
                  >
                    <span>Register Now</span>
                    <ArrowRight className="w-4 h-4 flex-shrink-0 group-hover:translate-x-0.5 transition-transform" />
                  </Link>
                </MagneticWrap>
                <MagneticWrap strength={3}>
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 justify-center bg-white/95 hover:bg-white active:scale-[0.98] border border-white/60 text-[#1F1F1F] font-semibold text-xs sm:text-sm md:text-base px-5 sm:px-6 py-3 min-h-[44px] rounded-2xl shadow-theme-md transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    Participant Login
                  </Link>
                </MagneticWrap>
              </motion.div>

              {/* Glass Status Strip / Live IST Countdown */}
              <div className="mt-6 pt-5 border-t border-white/15 max-w-xl">
                <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-light mb-2.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {RETRO_OFFICIAL_IDENTITY.officialEventTitle} · {eventDateDisplay || EVENT_DATE_FULL_DISPLAY} (IST)
                </div>
                {countdownTarget ? (
                  <Countdown target={countdownTarget} />
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:gap-3 rounded-2xl bg-[#0B0F14]/55 backdrop-blur-md border border-brand-light/25 p-3">
                    <div>
                      <div className="font-display text-base sm:text-lg font-bold text-[#FFF4E8] tabular-nums leading-none">
                        {eventDateShort || EVENT_DATE_DISPLAY}
                      </div>
                      <div className="text-[10px] text-[#FFF4E8]/70 mt-1">
                        Official Event Date
                      </div>
                    </div>
                    <div className="border-l border-white/15 pl-2.5 sm:pl-3">
                      <div className="font-display text-base sm:text-lg font-bold text-brand-light tabular-nums leading-none">
                        8:00–12:30
                      </div>
                      <div className="text-[10px] text-[#FFF4E8]/70 mt-1">
                        Official Programme
                      </div>
                    </div>
                    <div className="border-l border-white/15 pl-2.5 sm:pl-3">
                      <div className="font-display text-base sm:text-lg font-bold text-[#FFF4E8] leading-none">
                        {String(activeSports.length).padStart(2, '0')} Sports
                      </div>
                      <div className="text-[10px] text-[#FFF4E8]/70 mt-1">
                        {teamSportsCount} Team · {individualSportsCount} Individual
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Interactive Draggable / Swipeable Sport Carousel */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.48, delay: 0.14, ease: EASE_CURVE }}
              className="lg:col-span-5 min-w-0"
            >
              <HeroSportCarousel
                sports={activeSports}
                activeSport={heroSport}
                onSelectSport={setHeroSport}
                onBrowseAll={() => scrollToSection('sports')}
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* ─── BAND 1: VERIFIED KEY FACTS & LIVE SPORTS MARQUEE ─── */}
      <section
        id="highlights"
        className="relative overflow-hidden bg-shell-deep text-[#FFF4E8] border-y border-brand-light/25"
        style={{
          background:
            'radial-gradient(ellipse at top left, rgba(255,106,0,0.18), transparent 55%), linear-gradient(180deg, #0B0F14 0%, #151C26 100%)',
        }}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 luminous-divider" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pb-5 border-b border-white/10">
            <div className="rounded-xl p-2.5 -m-1 hover:bg-white/[0.04] transition-colors">
              <div className="font-display text-2xl sm:text-3xl font-bold text-brand-light tabular-nums leading-none">
                <CountUpNumber target={activeSports.length} startFrom={1} />
              </div>
              <div className="text-xs font-semibold text-[#FFF4E8] mt-1">Official Sports</div>
              <div className="text-[11px] text-[#FFF4E8]/70">
                {teamSportsCount} Team squads · {individualSportsCount} Individual events
              </div>
            </div>
            <div className="rounded-xl p-2.5 -m-1 hover:bg-white/[0.04] transition-colors">
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] tabular-nums leading-none">
                11 / 12
              </div>
              <div className="text-xs font-semibold text-[#FFF4E8] mt-1">Team Kit Qualification</div>
              <div className="text-[11px] text-[#FFF4E8]/70">
                1 team kit issued per full qualifying squad
              </div>
            </div>
            <div className="rounded-xl p-2.5 -m-1 hover:bg-white/[0.04] transition-colors">
              <div className="font-display text-2xl sm:text-3xl font-bold text-brand-light leading-none">
                One-Time
              </div>
              <div className="text-xs font-semibold text-[#FFF4E8] mt-1">Meal &amp; Pass Lock</div>
              <div className="text-[11px] text-[#FFF4E8]/70">
                Unlocks your strictly non-shareable QR Pass
              </div>
            </div>
            <div className="rounded-xl p-2.5 -m-1 hover:bg-white/[0.04] transition-colors">
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] leading-none">
                Limited Stock
              </div>
              <div className="text-xs font-semibold text-[#FFF4E8] mt-1">Event Goods Notice</div>
              <div className="text-[11px] text-[#FFF4E8]/70">
                Choose and confirm items carefully once
              </div>
            </div>
          </div>
        </div>

        <SportsNameMarquee
          sports={activeSports}
          activeSportId={activeSport?.id}
          onSelectSport={(sport) => {
            setActiveSport(sport);
            scrollToSection('sports');
          }}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 luminous-divider" />
      </section>

      {/* ─── BAND 2: INTERACTIVE SPORTS ARENA & DRAGGABLE SHOWCASE ─── */}
      <section
        id="sports"
        className="relative py-14 sm:py-18 bg-gradient-to-b from-[#FFFBF6] via-[#FFF4E8] to-[#FFFBF6] dark:from-[#111827] dark:via-[#0E141E] dark:to-[#111827] border-b border-stone overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 82% 8%, rgba(255,164,71,0.14), transparent 50%)',
          }}
        />
        <motion.div {...scrollRevealProps(0)} className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
            <div>
              <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-1.5">
                Official 5-Sport Lineup
              </div>
              <div className="w-12 h-0.5 bg-gradient-to-r from-brand via-brand-light to-brand-amber rounded-full mb-2" />
              <h2 className="section-title">Sports &amp; Kit Allocation</h2>
              <p className="section-subtitle">
                Drag, swipe, or click any sport card to inspect squad size, kit allocation, and pass rules.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
              <StructuredSearchInput
                value={arenaSearch}
                onChange={setArenaSearch}
                placeholder="Search sports..."
                ariaLabel="Search sports"
                className="w-full sm:w-56"
              />

              <div className="flex flex-wrap items-center gap-1.5 bg-cream border border-stone rounded-xl p-1">
                {filterTabs.map((tab) => {
                  const selected = arenaFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setArenaFilter(tab.id)}
                      className={`relative px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                        selected ? 'text-white' : 'text-charcoal-muted hover:text-forest'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="arena-filter-pill"
                          transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                          className="absolute inset-0 bg-brand rounded-lg shadow-theme-accent"
                        />
                      )}
                      <span className="relative z-10">
                        {tab.label} <span className="opacity-80">({tab.count})</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <AnimatePresence mode="wait">
            {activeSport && (
              <motion.div
                key={activeSport.id}
                data-testid="raised-sport-detail"
                initial={{ opacity: 0, y: 12, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.99 }}
                transition={{ duration: 0.25, ease: EASE_CURVE }}
                className="relative overflow-hidden mb-7 p-5 sm:p-6 card-featured border-2 border-brand/65 ring-4 ring-brand/10"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
                <div className="flex flex-col lg:flex-row gap-6 items-stretch">
                  <div className="relative w-full lg:w-72 h-48 lg:h-auto min-h-[180px] rounded-2xl overflow-hidden border border-stone bg-shell-deep flex-shrink-0 shadow-theme-md">
                    <img
                      src={getSportImage(activeSport, 720)}
                      alt={activeSport.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getSportFallbackImage(activeSport, 720);
                      }}
                      className="w-full h-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14]/85 via-transparent to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-shell/90 border border-brand-light/45 text-[#FFF4E8] text-[10px] font-bold uppercase tracking-wider">
                        {activeSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-brand text-white text-[10px] font-bold uppercase tracking-wider">
                        #{String(activeSport.displayOrder).padStart(2, '0')}
                      </span>
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="w-9 h-9 rounded-xl bg-brand text-white flex items-center justify-center flex-shrink-0 shadow-theme-accent">
                            <SportIcon sportId={activeSport.id} className="w-5 h-5" />
                          </span>
                          <h3 className="font-display text-3xl sm:text-4xl font-bold text-charcoal uppercase leading-none">
                            {activeSport.name}
                          </h3>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-brand-highlight border border-brand/35 text-brand-ink text-xs font-semibold">
                            {activeSport.participationModel === 'team' ? (
                              <>
                                <Users className="w-3.5 h-3.5" />
                                Team Squad · {activeSport.teamCapacity} Players
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                Individual Track
                              </>
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSport(null)}
                          aria-label="Close sport details"
                          className="w-9 h-9 rounded-full bg-cream hover:bg-brand hover:text-white border border-stone text-charcoal flex items-center justify-center transition-colors flex-shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-charcoal-muted text-sm sm:text-base mt-2.5 leading-relaxed">
                        {activeSport.description}
                      </p>

                      <div className="grid sm:grid-cols-3 gap-3 mt-4">
                        <div className="p-3.5 rounded-2xl bg-cream border border-stone">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gold-ink mb-1">
                            Equipment Allocation
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            {activeAllocationSpec?.summary ||
                              activeSport.equipmentRequirements ||
                              'Allocated per qualifying registration.'}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-cream border border-stone">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gold-ink mb-1">
                            Team &amp; Pass Rule
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            {activeSport.participationModel === 'team'
                              ? `Create or join a ${activeSport.teamCapacity}-player squad for a Team Entry Pass, plus lock your individual Meal & QR Pass.`
                              : 'Direct individual participation — switchable on your Dashboard before locking your Meal & QR Pass.'}
                          </p>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-cream border border-stone">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gold-ink mb-1">
                            Stock &amp; Lock Notice
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            {activeAllocationSpec?.confirmationRequired
                              ? 'Limited stock & item confirmation required. Review carefully before locking once in My Profile.'
                              : 'Some goods are limited in stock. Lock once in My Profile to generate your non-shareable QR Pass.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone">
                      <button
                        type="button"
                        data-sound="slide"
                        onClick={() => {
                          const idx = activeSports.findIndex((s) => s.id === activeSport.id);
                          const next = activeSports[(idx + 1) % activeSports.length];
                          if (next) setActiveSport(next);
                        }}
                        className="btn-secondary text-xs py-2.5 px-4"
                      >
                        Next Sport <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveSport(null)}
                          className="btn-secondary text-xs py-2.5 px-4"
                        >
                          Close
                        </button>
                        <Link to="/register" className="btn-primary text-xs sm:text-sm py-2.5 px-5">
                          Register Now <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {filteredSports.length === 0 ? (
            <div className="card text-center py-12 text-charcoal-muted text-sm">
              No sports match &ldquo;{arenaSearch}&rdquo;. Try clearing your filter.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-charcoal-muted">
                <span>
                  {activeSport ? (
                    <>
                      Inspecting <strong className="text-brand-ink">{activeSport.name}</strong> —{' '}
                      {getOfficialSportAllocationSpec(activeSport.id)?.summary || activeSport.description}
                    </>
                  ) : (
                    <>
                      Showing <strong className="text-charcoal">{filteredSports.length}</strong> official{' '}
                      {arenaFilter === 'all' ? 'disciplines' : `${arenaFilter} disciplines`} · Select any sport to inspect its kit allocation.
                    </>
                  )}
                </span>
                {activeSport && (
                  <button
                    type="button"
                    onClick={() => setActiveSport(null)}
                    className="text-brand-ink hover:text-brand font-semibold underline underline-offset-4"
                  >
                    Clear selection
                  </button>
                )}
              </div>
              <SportsTrackCarousel
                sports={filteredSports}
                activeSportId={activeSport?.id}
                filterKey={arenaFilter}
                onSelectSport={setActiveSport}
              />
            </div>
          )}
        </motion.div>
      </section>

      {/* ─── COMPANY PARTNER, STORE CAROUSEL & LEADERSHIP RECOGNITION ─── */}
      <PartnerSponsorSection />

      {/* ─── BAND 3: ANIMATED CONNECTED OFFICIAL EVENT PROGRAMME TIMELINE ─── */}
      <section id="schedule" className="relative py-14 sm:py-18 bg-cream overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 22% 14%, rgba(255,164,71,0.12), transparent 52%), radial-gradient(ellipse at 84% 76%, rgba(255,106,0,0.07), transparent 50%)',
          }}
        />
        <motion.div {...scrollRevealProps(0)} className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-brand" />
                {RETRO_OFFICIAL_IDENTITY.officialEventTitle} · 8:00 AM – 12:30 PM
              </div>
              <div className="w-16 h-0.5 bg-gradient-to-r from-brand via-brand-light to-brand-amber rounded-full mb-2" />
              <h2 className="section-title">Official Event Programme</h2>
              <p className="section-subtitle">
                Chronological festival timeline — ceremony, cultural showcases, traditional martial arts, hospitality, and guest appearance.
              </p>
            </div>
            <div className="text-xs text-charcoal-muted flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                Event Date:{' '}
                <strong className="text-forest font-semibold">{eventDateDisplay}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Special Guest:{' '}
                <strong className="text-brand-ink font-semibold">
                  {RETRO_OFFICIAL_IDENTITY.specialGuest}
                </strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* Connected Vertical Timeline Spine */}
            <div className="lg:col-span-7 relative pl-7 sm:pl-9">
              <div
                aria-hidden="true"
                className="absolute left-2.5 sm:left-3.5 top-5 bottom-5 w-[2px] rounded-full bg-gradient-to-b from-brand via-brand-light/70 to-brand-amber"
              />

              <div className="space-y-3">
                {OFFICIAL_EVENT_PROGRAMME.map((slot, idx) => {
                  const selected = activeScheduleIdx === idx;
                  const featured = new Set([
                    'prog-welcome',
                    'prog-cultural-opening',
                    'prog-martial-arts',
                    'prog-photo-session',
                    'prog-lunch',
                  ]).has(slot.id);
                  return (
                    <motion.div
                      key={slot.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, x: -10 }}
                      whileInView={{ opacity: 1, x: 0 }}
                      viewport={{ once: true, amount: 0.1 }}
                      transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.24), ease: EASE_CURVE }}
                      className="relative"
                    >
                      {/* Timeline Node Marker */}
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[23px] sm:-left-[27px] top-5 w-3.5 h-3.5 rounded-full border-2 transition-all duration-200 ${
                          selected
                            ? 'bg-brand border-white dark:border-[#0B0F14] scale-125 shadow-[0_0_12px_rgba(255,106,0,0.75)]'
                            : featured
                              ? 'bg-brand-amber border-brand'
                              : 'bg-cream-surface border-brand/60'
                        }`}
                      />

                      <button
                        type="button"
                        onClick={() => setActiveScheduleIdx(idx)}
                        className={`group w-full text-left p-4 rounded-2xl border transition-all duration-200 ${
                          selected
                            ? 'bg-cream-elevated border-brand ring-2 ring-brand/25 shadow-theme-glow'
                            : featured
                              ? 'card-featured !rounded-2xl border-brand/45 hover:border-brand hover:shadow-theme-glow hover:-translate-y-0.5'
                              : 'bg-cream-surface border-stone hover:border-brand/55 hover:shadow-theme-md hover:-translate-y-0.5'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <div className="flex items-start sm:items-center gap-2 min-w-0">
                            <span
                              className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-bold tabular-nums whitespace-nowrap flex-shrink-0 transition-colors ${
                                selected
                                  ? 'bg-brand text-white shadow-theme-accent'
                                  : 'bg-brand-highlight text-brand-ink border border-brand/25'
                              }`}
                            >
                              {slot.time}
                            </span>
                            <h3 className="font-display text-base sm:text-lg text-charcoal group-hover:text-brand-ink uppercase leading-snug transition-colors">
                              {slot.title}
                            </h3>
                          </div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-charcoal-muted">
                            {featured && <Sparkles className="w-3 h-3 text-brand-amber" />}
                            {PROGRAMME_CATEGORY_LABELS[slot.category]}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed">
                          {slot.details}
                        </p>
                      </button>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Sticky Theme-Integrated Official Event Information Panel */}
            <div className="lg:col-span-5 lg:sticky lg:top-24">
              <div className="card-featured relative overflow-hidden w-full p-6 sm:p-7 flex flex-col justify-between text-charcoal">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink mb-2">
                    <Sparkles className="w-3.5 h-3.5 text-brand" /> Official Event Information
                  </div>
                  <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-charcoal">
                    {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                  </h3>
                  <p className="text-xs text-charcoal-muted leading-relaxed mt-2">
                    Organised by{' '}
                    <strong className="text-charcoal font-semibold">
                      {RETRO_OFFICIAL_IDENTITY.organisingAssociation}
                    </strong>{' '}
                    featuring Special Guest{' '}
                    <strong className="text-brand-ink font-semibold">
                      {RETRO_OFFICIAL_IDENTITY.specialGuest}
                    </strong>.
                  </p>

                  {/* Live Focused Timeline Slot Feedback */}
                  {OFFICIAL_EVENT_PROGRAMME[activeScheduleIdx] && (
                    <div className="mt-4 p-3.5 rounded-2xl bg-cream border border-brand/30">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-brand-ink">
                        <span>Selected Programme Slot</span>
                        <span className="font-mono">{OFFICIAL_EVENT_PROGRAMME[activeScheduleIdx].time}</span>
                      </div>
                      <div className="font-display text-base font-bold text-charcoal uppercase mt-1">
                        {OFFICIAL_EVENT_PROGRAMME[activeScheduleIdx].title}
                      </div>
                      <p className="text-xs text-charcoal-muted mt-0.5 leading-snug">
                        {OFFICIAL_EVENT_PROGRAMME[activeScheduleIdx].details}
                      </p>
                    </div>
                  )}

                  <ul className="space-y-2.5 text-xs text-charcoal mt-5 pt-4 border-t border-stone">
                    {[
                      `Event Date: ${eventDateDisplay} (${RETRO_OFFICIAL_IDENTITY.primaryBrand}).`,
                      'Festival programme timings are separate from sports fixture brackets.',
                      'Team kits (Cricket 11, Throwball 12, Volleyball 12) require full squads.',
                      'Venue location details will be announced separately.',
                    ].map((rule) => (
                      <li key={rule} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-brand flex-shrink-0 mt-0.5" />
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-5 border-t border-stone flex flex-wrap gap-2.5">
                  <Link
                    to="/register"
                    className="btn-primary text-xs px-4 py-3 flex-1 whitespace-nowrap rounded-2xl"
                  >
                    Register Now <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to="/login"
                    className="btn-secondary text-xs px-4 py-3 flex-1 whitespace-nowrap rounded-2xl"
                  >
                    Participant Portal
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ─── BAND 4: REGISTRATION FLOW, 3D FLIP DIGITAL PASS & FAQ ─── */}
      <section id="rewards" className="relative py-14 sm:py-18 bg-cream-surface border-t border-stone overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 78% 32%, rgba(255,106,0,0.09), transparent 46%)',
          }}
        />
        <motion.div {...scrollRevealProps(0)} className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left: Interactive 3-Step Flow + Limited Stock Warning */}
            <div className="lg:col-span-7">
              <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-1.5">
                How Participation Works
              </div>
              <div className="w-12 h-0.5 bg-gradient-to-r from-brand via-brand-light to-brand-amber rounded-full mb-2" />
              <h2 className="section-title mb-5">
                From Sign-Up to <span className="text-brand-ink">Locked Pass</span>
              </h2>

              <div className="space-y-3">
                {journeySteps.map((item, idx) => {
                  const active = activeJourneyStep === idx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setActiveJourneyStep(idx)}
                      className={`w-full text-left flex items-start gap-3.5 p-4 rounded-2xl border transition-all duration-200 hover:-translate-y-0.5 ${
                        active
                          ? 'bg-cream-elevated border-brand ring-1 ring-brand/40 shadow-theme-glow'
                          : 'bg-cream border-stone hover:border-brand/55 hover:shadow-theme-md'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center font-display font-bold text-sm flex-shrink-0 tabular-nums ${
                          active
                            ? 'bg-brand text-white border-brand shadow-theme-accent'
                            : 'bg-brand-highlight text-brand-ink border-brand/30'
                        }`}
                      >
                        {item.step}
                      </span>
                      <div className="min-w-0">
                        <div className="text-forest font-semibold text-sm sm:text-base leading-tight">
                          {item.title}
                        </div>
                        <p className="text-charcoal-muted text-xs sm:text-sm mt-1 leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 card-featured !rounded-2xl p-4 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-brand-ink flex-shrink-0 mt-0.5" />
                <p className="text-xs text-charcoal leading-relaxed">
                  <strong className="text-brand-ink font-semibold">
                    Limited-Stock Goods &amp; One-Time Lock:
                  </strong>{' '}
                  Some official goods are available in limited stock. Review your chosen sport,
                  goods options, parent contact numbers, and signature carefully before locking in My Profile.
                </p>
              </div>
            </div>

            {/* Right: Interactive 3D Flip Pass */}
            <div className="lg:col-span-5 relative" style={{ perspective: 1400 }}>
              <div
                className="pointer-events-none absolute -inset-4 rounded-[36px] blur-2xl opacity-65"
                style={{
                  background:
                    'radial-gradient(circle, rgba(255,106,0,0.20) 0%, rgba(255,193,7,0.08) 50%, transparent 72%)',
                }}
              />
              <motion.div
                animate={{ rotateY: passFlipped ? 180 : 0 }}
                transition={{ type: 'spring', stiffness: 160, damping: 20 }}
                style={{ transformStyle: 'preserve-3d' }}
                className="relative"
              >
                {/* FRONT FACE */}
                <div
                  className="relative rounded-3xl border-2 border-brand-light/45 p-6 overflow-hidden shadow-theme-lg text-[#FFF4E8]"
                  style={{
                    backfaceVisibility: 'hidden',
                    background:
                      'radial-gradient(circle at top right, rgba(255,106,0,0.22), transparent 55%), linear-gradient(155deg, #151C26 0%, #0B0F14 100%)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 mb-5 pb-4 border-b border-white/15">
                    <BrandLogos variant="pass" />
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-brand text-white text-[11px] font-bold shadow-theme-accent">
                        Unique QR Pass
                      </span>
                      <button
                        type="button"
                        onClick={() => setPassFlipped(true)}
                        className="p-1.5 rounded-xl bg-white/10 hover:bg-brand/25 border border-white/20 text-[#FFF4E8] hover:text-brand-light transition-colors"
                        title="Flip Pass to Security Specs"
                        aria-label="Flip 3D Pass"
                      >
                        <Rotate3d className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand-light">
                      {eventTitle} · Step {journeySteps[activeJourneyStep]?.step || '01'}
                    </span>
                    <span className="text-[11px] font-semibold text-[#FFF4E8]/80 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-brand-light" /> Non-Shareable
                    </span>
                  </div>

                  <h3 className="font-display text-2xl font-bold text-[#FFF4E8] uppercase leading-tight">
                    {journeySteps[activeJourneyStep]?.title || 'Official Entry Pass'}
                  </h3>

                  <div className="mt-4 p-4 rounded-2xl bg-shell-deep/90 border border-white/15 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-[#FFF4E8]/75">
                        Cricket · Throwball · Volleyball · Athletics · Badminton
                      </div>
                      <div className="text-[#FFF4E8] font-display text-lg uppercase mt-0.5 truncate">
                        Team &amp; Individual Entry
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-[11px] text-brand-light font-semibold mt-1">
                        <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>Unlocks After One-Time Pass Lock</span>
                      </div>
                    </div>
                    <div className="w-14 h-14 rounded-xl bg-white text-[#FF6A00] flex items-center justify-center flex-shrink-0 shadow-theme-md">
                      <QrCode className="w-9 h-9" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 mt-3.5 text-xs">
                    <div className="p-3 rounded-xl bg-shell-deep/75 border border-brand-light/25">
                      <div className="text-[10px] uppercase tracking-wider text-[#FFF4E8]/70">
                        Verification
                      </div>
                      <div className="text-brand-light font-semibold mt-0.5">
                        SHA-256 + Unique ID
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-shell-deep/75 border border-brand-light/25">
                      <div className="text-[10px] uppercase tracking-wider text-[#FFF4E8]/70">
                        Pass Policy
                      </div>
                      <div className="text-[#FFF4E8] font-semibold mt-0.5">
                        One-Time Final Lock
                      </div>
                    </div>
                  </div>

                  <div className="mt-5">
                    <Link
                      to="/register"
                      className="inline-flex items-center justify-center gap-2 bg-brand hover:bg-brand-deep text-white font-bold text-sm w-full px-6 py-3 rounded-2xl shadow-theme-accent transition-colors"
                    >
                      Start Registration <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>

                {/* BACK FACE */}
                <div
                  className="absolute inset-0 rounded-3xl border-2 border-brand-light/45 p-6 overflow-hidden shadow-theme-lg flex flex-col justify-between text-[#FFF4E8]"
                  style={{
                    backfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    background:
                      'radial-gradient(circle at top left, rgba(255,106,0,0.22), transparent 55%), linear-gradient(155deg, #151C26 0%, #0B0F14 100%)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/15">
                    <div className="flex items-center gap-2 text-xs text-brand-light font-bold uppercase tracking-wider">
                      <ShieldCheck className="w-4 h-4" /> Security &amp; Pass Specs
                    </div>
                    <button
                      type="button"
                      onClick={() => setPassFlipped(false)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs text-[#FFF4E8] transition-colors"
                    >
                      <Rotate3d className="w-3.5 h-3.5 text-brand-light" /> Front
                    </button>
                  </div>

                  <div className="space-y-2.5 text-left my-auto py-3">
                    {[
                      { label: 'Format', value: 'SHA-256 QR Token', tone: 'text-[#FFF4E8]' },
                      {
                        label: 'Access Rule',
                        value: 'Strictly Non-Shareable',
                        tone: 'text-brand-light',
                      },
                      {
                        label: 'Special Guest',
                        value: RETRO_OFFICIAL_IDENTITY.specialGuest,
                        tone: 'text-[#FFF4E8]',
                      },
                      {
                        label: 'Submission',
                        value: 'One-Time Final Lock',
                        tone: 'text-brand-light',
                      },
                    ].map((spec) => (
                      <div
                        key={spec.label}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-shell-deep/85 border border-white/15 text-xs"
                      >
                        <span className="text-[#FFF4E8]/75">{spec.label}</span>
                        <span className={`font-semibold ${spec.tone}`}>{spec.value}</span>
                      </div>
                    ))}
                  </div>

                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-2 bg-white hover:bg-[#FFF4E8] text-[#1F1F1F] font-semibold text-sm w-full py-3 rounded-2xl shadow-theme-sm transition-colors"
                  >
                    Participant Login <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            </div>
          </div>

          {/* Quick FAQ */}
          <div className="mt-12 pt-8 border-t border-stone">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-ink flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5" /> Frequently Asked
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase mt-1">
                  Common Questions
                </h3>
              </div>
              <span className="text-xs text-charcoal-muted">Select any question to expand</span>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              {faqItems.map((faq, idx) => {
                const open = openFaqIndex === idx;
                return (
                  <div
                    key={faq.q}
                    className={`rounded-2xl border transition-colors ${
                      open
                        ? 'bg-cream-elevated border-brand/50 shadow-theme-sm'
                        : 'bg-cream border-stone hover:border-brand/35'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenFaqIndex(open ? null : idx)}
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-forest leading-snug">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-gold-ink flex-shrink-0 transition-transform duration-200 ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <p className="px-4 pb-4 text-xs sm:text-sm text-charcoal-muted leading-relaxed border-t border-stone/60 pt-2.5">
                            {faq.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>
      </section>

      {/* ─── COMPACT FOOTER ─── */}
      <footer className="relative overflow-hidden bg-shell-deep border-t border-brand-light/25 pt-6 pb-[calc(5.75rem+env(safe-area-inset-bottom,0px))] sm:pt-7 md:pb-7 text-[#FFF4E8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogos variant="footer" />
              <span className="text-xs text-[#FFF4E8]/80">
                {eventSettings?.clubInfo || RETRO_OFFICIAL_IDENTITY.officialEventTitle}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#FFF4E8]/85">
              <Link to="/register" className="hover:text-brand-light transition-colors">
                Register
              </Link>
              <Link to="/login" className="hover:text-brand-light transition-colors">
                Login
              </Link>
              <a href="#sports" className="hover:text-brand-light transition-colors">
                Sports
              </a>
              <a href="#partner" className="hover:text-brand-light transition-colors">
                Partner Stores
              </a>
              <a href="#schedule" className="hover:text-brand-light transition-colors">
                Programme
              </a>
              <a
                href={PARTNER_COMPANY_PROFILE.officialWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-brand-light transition-colors"
              >
                Saravana Stores
              </a>
              {eventSettings?.contactEmail && (
                <a
                  href={`mailto:${eventSettings.contactEmail}`}
                  className="hover:text-brand-light transition-colors"
                >
                  {eventSettings.contactEmail}
                </a>
              )}
            </div>
          </div>

          <div className="border-t border-white/15 mt-4 pt-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#FFF4E8]/75">
            <div>
              © 2026 {eventTitle} · {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
            </div>
            <div>{RETRO_OFFICIAL_IDENTITY.organisingAssociation}</div>
          </div>
        </div>
      </footer>

      <BackToTop hasMobileBottomNav />
    </div>
  );
}
