import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'framer-motion';
import {
  ArrowRight,
  Users,
  QrCode,
  Utensils,
  Award,
  MessageCircle,
  Trophy,
  Calendar,
  ShieldCheck,
  CheckCircle2,
  Rotate3d,
  ChevronDown,
  BookOpen,
  HelpCircle,
  Clock,
  Sparkles,
  X,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import BrandLogos from '../components/ui/BrandLogos';
import BackToTop from '../components/ui/BackToTop';
import SportIcon from '../components/ui/SportIcon';
import StructuredSearchInput from '../components/ui/StructuredSearchInput';
import {
  HeroSportCarousel,
  SportsNameMarquee,
  SportsTrackCarousel,
} from '../components/ui/SportCarousel';
import {
  CountUpNumber,
  FloatingHeroAccents,
  HeroSpotlightLayer,
  MagneticWrap,
} from '../components/ui/MotionPrimitives';
import { useAppStore, type SportData } from '../store/appStore';
import {
  OFFICIAL_EVENT_PROGRAMME,
  RETRO_OFFICIAL_IDENTITY,
} from '../data/officialProgramme';
import {
  getPublicActiveSports,
  getSportFallbackImage,
  getSportImage,
  getTimeUntil,
  sanitizeExternalUrl,
} from '../utils/helpers';

type ArenaFilter = 'all' | 'outdoor' | 'indoor' | 'solo';

const EASE_CURVE = [0.22, 1, 0.36, 1] as const;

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
        <Trophy className="w-5 h-5" /> Event Day Has Arrived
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
  const heroSectionRef = useRef<HTMLElement>(null);

  const [activeSport, setActiveSport] = useState<SportData | null>(null);
  const [heroSport, setHeroSport] = useState<SportData | null>(null);
  const [arenaFilter, setArenaFilter] = useState<ArenaFilter>('all');
  const [arenaSearch, setArenaSearch] = useState('');
  const [activePillarIndex, setActivePillarIndex] = useState(0);
  const [activeGuideTab, setActiveGuideTab] = useState<'workflow' | 'rules' | 'qr' | 'about'>('workflow');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [activeJourneyStep, setActiveJourneyStep] = useState(0);
  const [activeScheduleIdx, setActiveScheduleIdx] = useState(0);
  const [passFlipped, setPassFlipped] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const countdownTarget = eventSettings?.countdownTarget?.trim() || '';
  const eventTitle = RETRO_OFFICIAL_IDENTITY.primaryBrand;
  const heroTopWords = [RETRO_OFFICIAL_IDENTITY.primaryBrand];
  const heroBottomWords: string[] = [];
  const whatsappLink = sanitizeExternalUrl(eventSettings?.whatsappLink);

  const activeSports = useMemo(() => getPublicActiveSports(sports), [sports]);

  const selectSportForDetails = (sport: SportData | null) => {
    setActiveSport(sport);
  };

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

  const highlightCards = [
    {
      icon: Award,
      title: 'Equipment Allocation',
      desc: 'Team kits for Cricket (11), Throwball (12) & Volleyball (12); individual gear for Athletics & Badminton.',
      detail:
        'Each qualifying full squad receives 1 team kit (Throwball & Volleyball include 1 ball & 1 net). Individual goods are allocated per registered athlete.',
      ctaLabel: 'Browse 5 Sports',
      ctaHref: '#sports',
      accent: 'text-gold-ink bg-gold/18 border-gold/45',
      glow: 'rgba(198, 154, 69, 0.18)',
      featured: true,
    },
    {
      icon: Users,
      title: 'Team & Individual Tracks',
      desc: 'Create or join qualifying 11/12-member squads for team sports, or register individually for court & track events.',
      detail:
        'Team leaders verify join requests and unlock Team Entry QR passes; Athletics and Badminton participants complete direct individual entry.',
      ctaLabel: 'Register Now',
      ctaTo: '/register',
      accent: 'text-forest bg-forest/10 border-forest/25',
      glow: 'rgba(23, 63, 50, 0.14)',
      featured: false,
    },
    {
      icon: QrCode,
      title: 'Unique Non-Shareable QR',
      desc: 'Submit your Consent Form once to unlock a strictly personal, non-shareable Virtual QR Pass.',
      detail:
        'Includes parent emergency verification, uploaded signature, chosen sport, team status, and hospitality pass verification.',
      ctaLabel: 'View E-Pass',
      ctaHref: '#rewards',
      accent: 'text-gold-ink bg-gold/18 border-gold/45',
      glow: 'rgba(198, 154, 69, 0.18)',
      featured: false,
    },
    {
      icon: Utensils,
      title: 'Festival Hospitality & Goods',
      desc: 'Official event goods, limited-stock selections, and programme hospitality — one-time lock.',
      detail:
        'Some goods are in limited stock, so review and pick your items carefully in My Profile before finalizing your one-time QR.',
      ctaLabel: 'Student Login',
      ctaTo: '/login',
      accent: 'text-success bg-success/10 border-success/30',
      glow: 'rgba(31, 107, 67, 0.14)',
      featured: false,
    },
  ];

  const journeySteps = [
    {
      step: '01',
      title: 'Register & Pick One Official Sport',
      desc: 'Sign up with any valid email address and choose Cricket, Throwball, Volleyball, Athletics, or Badminton inside your dashboard.',
    },
    {
      step: '02',
      title: 'Complete Team Squad or Individual Track',
      desc: 'For Cricket (11), Throwball (12), or Volleyball (12), create a team or join by code. Athletics and Badminton register individually.',
    },
    {
      step: '03',
      title: 'Submit Consent & Lock Unique QR',
      desc: 'In My Profile, add parent contacts, upload your signature, pick limited-stock options carefully, and lock your non-shareable QR Pass.',
    },
  ];

  const filterTabs: Array<{ id: ArenaFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Sports', count: activeSports.length },
    { id: 'outdoor', label: 'Outdoor Sports', count: activeSports.filter((s) => s.category !== 'indoor').length },
    { id: 'indoor', label: 'Indoor Sports', count: activeSports.filter((s) => s.category === 'indoor').length },
  ];

  const selectedPillar = highlightCards[activePillarIndex] || highlightCards[0];

  const scrollRevealProps = (delay = 0) =>
    prefersReducedMotion
      ? {}
      : {
        initial: { opacity: 0, y: 20, scale: 0.99 },
        whileInView: { opacity: 1, y: 0, scale: 1 },
        viewport: { once: true, amount: 0.04 },
        transition: { duration: 0.4, delay, ease: EASE_CURVE },
      };

  return (
    <div className="min-h-screen bg-cream text-charcoal overflow-x-clip">
      {/* Live Top Scroll Progress Indicator */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand origin-left z-[60] pointer-events-none"
      />

      <Navbar />

      {/* ─── ASYMMETRIC SPLIT INTERACTIVE HERO (Saravana Orange Heritage) ─── */}
      <section
        ref={heroSectionRef}
        className="relative min-h-[92vh] lg:min-h-screen flex items-center overflow-hidden pt-20 pb-24 sm:py-24 bg-shell-deep text-[#FFF4E8]"
      >
        <div className="absolute inset-0 z-0">
          <AnimatePresence mode="wait">
            <motion.img
              key={activeHeroImage}
              src={activeHeroImage}
              alt={activeSport ? activeSport.name : `${eventTitle} Arena`}
              decoding="async"
              fetchPriority="high"
              initial={prefersReducedMotion ? false : { opacity: 0.45, scale: 1.03 }}
              animate={{ opacity: 0.7, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0.45 }}
              transition={{ duration: 0.45 }}
              className="w-full h-full object-cover object-center"
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-b from-[#0B0F14]/82 via-[#151C26]/48 to-[#0B0F14]/88" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F14]/80 via-[#151C26]/42 to-[#25160B]/70" />
        </div>

        <HeroSpotlightLayer sectionRef={heroSectionRef} />
        <FloatingHeroAccents sectionRef={heroSectionRef} />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 w-full">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Editorial & Action Column */}
            <div className="lg:col-span-7 min-w-0 text-left">
              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.38, ease: EASE_CURVE }}
                className="text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-brand-light mb-2.5"
              >
                {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
              </motion.p>

              <h1 className="font-display font-bold uppercase leading-[0.9] tracking-tight drop-shadow-[0_10px_28px_rgba(0,0,0,0.65)]">
                <span className="block text-5xl sm:text-6xl md:text-7xl xl:text-[84px] text-[#FFF4E8]">
                  {heroTopWords.map((word, idx) => (
                    <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-top mr-[0.22em] last:mr-0">
                      <motion.span
                        className="inline-block"
                        initial={prefersReducedMotion ? false : { y: '100%', opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        transition={{ duration: 0.45, delay: 0.05 + idx * 0.07, ease: EASE_CURVE }}
                      >
                        {word}
                      </motion.span>
                    </span>
                  ))}
                </span>
                {heroBottomWords.length > 0 && (
                  <span className="block text-5xl sm:text-6xl md:text-7xl xl:text-[84px] text-brand-light">
                    {heroBottomWords.map((word, idx) => (
                      <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-top mr-[0.22em] last:mr-0">
                        <motion.span
                          className="inline-block"
                          initial={prefersReducedMotion ? false : { y: '100%', opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{
                            duration: 0.48,
                            delay: 0.14 + (heroTopWords.length + idx - 1) * 0.07,
                            ease: EASE_CURVE,
                          }}
                        >
                          {word}
                        </motion.span>
                      </span>
                    ))}
                  </span>
                )}
              </h1>

              <motion.p
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.18, ease: EASE_CURVE }}
                className="text-[#FFF4E8]/90 text-sm sm:text-base md:text-lg mt-4 max-w-xl leading-relaxed"
              >
                Official student sports &amp; cultural portal featuring Cricket, Throwball, Volleyball, Athletics, and Badminton alongside the{' '}
                <strong className="text-[#FFF4E8] font-semibold">
                  {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                </strong>{' '}
                programme with Special Guest{' '}
                <strong className="text-brand-light font-semibold">
                  {RETRO_OFFICIAL_IDENTITY.specialGuest}
                </strong>.
              </motion.p>

              <div className="mt-3.5 inline-flex flex-wrap items-center gap-2 text-xs text-[#FFF4E8]/85 bg-shell/75 border border-brand-light/30 px-3.5 py-2 rounded-xl">
                <Sparkles className="w-3.5 h-3.5 text-brand-light flex-shrink-0" />
                <span>
                  Special Guest: <strong className="text-[#FFF4E8]">{RETRO_OFFICIAL_IDENTITY.specialGuest}</strong> · 5 Official Sports · Limited-Stock Goods Notice
                </span>
              </div>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.26, ease: EASE_CURVE }}
                className="mt-6 flex flex-col items-start gap-2.5"
              >
                <div className="flex flex-nowrap items-center gap-1.5 min-[360px]:gap-2 sm:gap-3 max-w-full">
                  <MagneticWrap strength={4} className="min-w-0 shrink">
                    <Link
                      to="/register"
                      className="inline-flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 justify-center bg-brand hover:bg-brand-deep active:scale-[0.98] text-white font-bold text-[11.5px] min-[360px]:text-xs sm:text-sm md:text-base px-2.5 min-[360px]:px-3.5 sm:px-5 md:px-6 py-2.5 sm:py-3 min-h-[44px] rounded-2xl shadow-theme-accent transition-all whitespace-nowrap max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
                    >
                      <span className="truncate">Register Now</span>
                      <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 md:w-5 md:h-5 flex-shrink-0" />
                    </Link>
                  </MagneticWrap>
                  <MagneticWrap strength={3} className="flex-shrink-0">
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 justify-center bg-white/95 hover:bg-white active:scale-[0.98] border border-white/60 text-[#1F1F1F] font-semibold text-[11.5px] min-[360px]:text-xs sm:text-sm md:text-base px-2.5 min-[360px]:px-3.5 sm:px-5 md:px-6 py-2.5 sm:py-3 min-h-[44px] rounded-2xl shadow-theme-md transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      Participant Login
                    </Link>
                  </MagneticWrap>
                </div>
                {whatsappLink && (
                  <MagneticWrap strength={3}>
                    <a
                      href={whatsappLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs sm:text-sm px-4 py-2.5 min-h-[40px] rounded-xl border border-[#FFF4E8]/35 bg-shell/75 text-[#FFF4E8] hover:bg-shell transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-brand-light" />
                      WhatsApp
                    </a>
                  </MagneticWrap>
                )}
              </motion.div>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.34, ease: EASE_CURVE }}
                className="mt-7 pt-6 border-t border-white/15 max-w-md"
              >
                <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-light mb-2">
                  <Calendar className="w-3.5 h-3.5" />
                  {RETRO_OFFICIAL_IDENTITY.combinedDescriptor}
                </div>
                {countdownTarget ? (
                  <Countdown target={countdownTarget} />
                ) : (
                  <p className="text-xs text-[#FFF4E8]/80 leading-relaxed">
                    Official programme runs 8:00 AM – 12:30 PM. Exact festival calendar date and venue address are awaiting final organiser release.
                  </p>
                )}
              </motion.div>
            </div>

            {/* Right Interactive Draggable Sport Carousel Card */}
            <motion.div
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, delay: 0.14, ease: EASE_CURVE }}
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

      {/* ─── SECTION 01: INTEGRATED HIGHLIGHTS & MOVING SPORTS TICKER ─── */}
      <section
        id="equipments"
        className="relative overflow-hidden bg-shell-deep text-[#FFF4E8] border-y border-brand-light/25"
        style={{
          background:
            'radial-gradient(ellipse at top, rgba(255,106,0,0.16), transparent 65%), linear-gradient(180deg, #0B0F14 0%, #151C26 100%)',
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/10">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-display text-3xl sm:text-4xl font-bold text-brand-light leading-none tabular-nums">
                <CountUpNumber target={25} prefix="₹" suffix="L" startFrom={1} />
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#FFF4E8] uppercase tracking-wide">
                Sports Equipment Pool
              </h2>
              <span className="text-xs sm:text-sm text-[#FFF4E8]/80">
                Individual kit &amp; venue equipment allocation across all {activeSports.length} sports — <strong>some goods are in limited stock</strong>, so choose and lock your one-time pass carefully.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#FFF4E8]/85 flex-shrink-0">
              <span>
                <strong className="text-brand-light font-semibold tabular-nums">
                  <CountUpNumber target={activeSports.length} startFrom={1} />
                </strong>{' '}
                Sports
              </span>
              <span className="text-brand-light/50">•</span>
              <span>
                <strong className="text-[#FFF4E8] font-semibold">100% Individual</strong> Entry
              </span>
              <span className="text-brand-light/50">•</span>
              <span>
                <strong className="text-brand-light font-semibold">Free</strong> Veg &amp; Non-Veg Meals
              </span>
              <a
                href="#sports"
                className="inline-flex items-center gap-1.5 text-brand-light hover:text-white font-semibold transition-colors ml-1"
              >
                Explore <ArrowRight className="w-3.5 h-3.5" />
              </a>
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
      </section>

      {/* ─── SECTION 02: UNIFIED EVENT OVERVIEW & INTERACTIVE PILLAR EXPLORER ─── */}
      <section id="about" className="py-14 sm:py-20 bg-cream">
        <motion.div {...scrollRevealProps(0)} className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-10">
            <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-2">
              {eventSettings?.collegeName || 'Official Event Overview'}
            </div>
            <h2 className="section-title">About {eventTitle}</h2>
            <p className="section-subtitle mx-auto">
              How sport registration, Meal orders, equipment kits, and Virtual QR E-Passes work.
            </p>
          </div>

          {/* Unified Single Interactive Pillars & Specification Container */}
          <div
            data-testid="overview-pillars-container"
            className="rounded-3xl bg-cream-surface border border-stone overflow-hidden shadow-theme-md"
          >
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-stone">
              {highlightCards.map((card, idx) => {
                const selected = activePillarIndex === idx;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => setActivePillarIndex(idx)}
                    aria-pressed={selected}
                    className={`w-full text-left p-3.5 sm:p-5 transition-colors flex flex-col justify-between ${
                      selected
                        ? 'bg-brand-highlight border-b-2 border-brand'
                        : 'bg-cream-surface hover:bg-brand-highlight/45'
                    }`}
                  >
                    <div>
                      <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center mb-2.5 sm:mb-3 ${card.accent}`}>
                        <card.icon className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <h3 className="text-charcoal font-display text-base sm:text-xl uppercase tracking-wide leading-tight mb-1">
                        {card.title}
                      </h3>
                      <p className="text-charcoal-muted text-[11px] sm:text-sm leading-snug sm:leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="bg-cream-elevated border-t border-stone">
              <AnimatePresence mode="wait">
                <motion.div
                  key={selectedPillar.title}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="p-5 sm:p-6 bg-cream-elevated flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center flex-shrink-0 ${selectedPillar.accent}`}>
                      <selectedPillar.icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-forest font-bold text-sm uppercase tracking-wide">
                        {selectedPillar.title}
                      </div>
                      <p className="text-charcoal-muted text-xs sm:text-sm mt-0.5 leading-relaxed max-w-3xl">
                        {selectedPillar.detail}
                      </p>
                    </div>
                  </div>
                  {selectedPillar.ctaTo ? (
                    <Link to={selectedPillar.ctaTo} className="btn-primary text-xs py-2.5 px-5 rounded-2xl whitespace-nowrap flex-shrink-0">
                      {selectedPillar.ctaLabel} <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <a href={selectedPillar.ctaHref} className="btn-secondary text-xs py-2.5 px-5 rounded-2xl whitespace-nowrap flex-shrink-0">
                      {selectedPillar.ctaLabel} <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Interactive Application Guide & Knowledge Base */}
          <div className="mt-8 rounded-3xl bg-cream-surface border border-stone p-5 sm:p-7 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-stone">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-ink flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" /> Event Guide
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase mt-1">
                  How {eventTitle} Works
                </h3>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 p-1 rounded-2xl bg-cream border border-stone max-w-full">
                {(
                  [
                    { id: 'workflow', label: 'How It Works' },
                    { id: 'rules', label: 'Event Rules' },
                    { id: 'qr', label: 'QR E-Pass' },
                    { id: 'about', label: `About ${eventTitle}` },
                  ] as const
                ).map((t) => {
                  const selected = activeGuideTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveGuideTab(t.id)}
                      className={`px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap flex-shrink-0 transition-colors ${selected
                        ? 'bg-brand text-white shadow-theme-accent'
                        : 'text-charcoal-muted hover:text-brand-ink hover:bg-brand-highlight'
                        }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={activeGuideTab}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="pt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4"
              >
                {(
                  {
                    workflow: [
                      {
                        step: '01 · Verify Email',
                        body: 'Register with any valid email address and your 13-digit roll number.',
                      },
                      {
                        step: '02 · Choose One Sport',
                        body: `Pick one priority sport from ${activeSports.length} events directly inside your dashboard.`,
                      },
                      {
                        step: '03 · Meal & Virtual E-Pass',
                        body: 'Select Veg or Non-Veg Meal inside My Profile to generate your signed Virtual QR E-Pass.',
                      },
                    ],
                    rules: [
                      {
                        step: 'One Sport Per Participant',
                        body: 'Each participant registers in one priority discipline for streamlined scheduling and kit support.',
                      },
                      {
                        step: 'Individual Participation',
                        body: 'Every participant creates an individual account and pass — no group forms or invites needed.',
                      },
                      {
                        step: 'Unique Participant Records',
                        body: 'Each email address, mobile number, and 13-digit roll number can register only once.',
                      },
                    ],
                    qr: [
                      {
                        step: 'Verified QR Payload',
                        body: 'Your single unique QR credential works identically on both your Virtual E-Pass and Meal Pass.',
                      },
                      {
                        step: 'Locked Meal Selection',
                        body: 'Once issued, your Veg or Non-Veg Meal preference is cryptographically locked against duplicates.',
                      },
                      {
                        step: 'Admin Desk Check-In',
                        body: 'Admins scan your Virtual QR E-Pass at the venue counter to verify identity and handover meals.',
                      },
                    ],
                    about: [
                      {
                        step: 'RETRO Official Identity',
                        body: `${RETRO_OFFICIAL_IDENTITY.officialEventTitle} featuring Special Guest ${RETRO_OFFICIAL_IDENTITY.specialGuest}, organised by ${RETRO_OFFICIAL_IDENTITY.organisingAssociation}.`,
                      },
                      {
                        step: 'Sport Kit & Gear Allocation',
                        body: 'Qualifying 11/12-member squads receive 1 team kit (Cricket, Throwball, Volleyball); Athletics and Badminton receive individual equipment.',
                      },
                      {
                        step: 'Festival Hospitality & Programme',
                        body: 'Morning refreshments, cultural performances, traditional martial arts, student programme, photo session, and lunch.',
                      },
                    ],
                  }[activeGuideTab]
                ).map((item, idx) => (
                  <div
                    key={item.step}
                    className={`p-3 sm:p-4 rounded-2xl bg-cream border border-stone ${
                      idx === 2 ? 'col-span-2 sm:col-span-1' : ''
                    }`}
                  >
                    <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-forest mb-1 sm:mb-1.5">
                      {item.step}
                    </div>
                    <p className="text-[11px] sm:text-sm text-charcoal-muted leading-snug sm:leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      </section>

      {/* ─── SECTION 03: INTERACTIVE SPORTS ARENA DISCOVERY ─── */}
      <section id="sports" className="py-14 sm:py-20 bg-cream-surface border-y border-stone">
        <motion.div {...scrollRevealProps(0)} className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-6">
            <div>
              <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-2">
                <CountUpNumber target={activeSports.length} startFrom={1} /> Official Sports
              </div>
              <h2 className="section-title">Sports &amp; Events</h2>
              <p className="section-subtitle">
                Filter outdoor or indoor events. Select any sport to view kit notes and participation details.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 w-full lg:w-auto">
              <StructuredSearchInput
                value={arenaSearch}
                onChange={setArenaSearch}
                placeholder="Search sports..."
                ariaLabel="Search sports"
                className="w-full sm:w-60"
              />

              <div className="flex flex-wrap items-center gap-1.5 bg-cream border border-stone rounded-xl p-1">
                {filterTabs.map((tab) => {
                  const selected = arenaFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setArenaFilter(tab.id)}
                      className={`relative px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${selected ? 'text-white' : 'text-charcoal-muted hover:text-forest'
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
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.98 }}
                transition={{ duration: 0.28, ease: EASE_CURVE }}
                className="mb-7 p-5 sm:p-6 rounded-3xl bg-cream-elevated border-2 border-brand ring-4 ring-brand/15 shadow-theme-lg"
              >
                <div className="flex flex-col lg:flex-row gap-6 items-stretch">
                  <motion.div
                    initial={prefersReducedMotion ? false : { clipPath: 'inset(0 0 18% 0 round 16px)', opacity: 0.75 }}
                    animate={{ clipPath: 'inset(0 0 0% 0 round 16px)', opacity: 1 }}
                    transition={{ duration: 0.38, ease: EASE_CURVE }}
                    className="relative w-full lg:w-72 h-48 lg:h-auto min-h-[180px] rounded-2xl overflow-hidden border border-stone bg-shell-deep flex-shrink-0 shadow-theme-md"
                  >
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
                  </motion.div>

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
                          <span className="badge badge-green text-xs">
                            Individual Registration
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectSportForDetails(null)}
                          aria-label="Close sport details"
                          className="w-9 h-9 rounded-full bg-cream hover:bg-brand hover:text-white border border-stone text-charcoal flex items-center justify-center transition-colors flex-shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-charcoal-muted text-sm sm:text-base mt-2.5 leading-relaxed">
                        {activeSport.description}
                      </p>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 mt-4">
                        <div className="p-3 rounded-2xl bg-cream border border-stone">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gold-ink mb-1">
                            Equipment &amp; Kit
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            {activeSport.equipmentRequirements || 'Standard collegiate sports kit'}
                          </p>
                        </div>
                        <div className="p-3 rounded-2xl bg-cream border border-stone">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gold-ink mb-1">
                            Entry &amp; QR E-Pass
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            Individual registration — Virtual QR E-Pass unlocks immediately once you choose your Meal.
                          </p>
                        </div>
                        <div className="col-span-2 sm:col-span-1 p-3 rounded-2xl bg-cream border border-stone">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gold-ink mb-1">
                            Included Meal
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            Complimentary Veg or Non-Veg event-day meal included on your pass.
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
                          if (next) selectSportForDetails(next);
                        }}
                        className="btn-secondary text-xs py-2.5 px-4"
                      >
                        Next Sport Preview <ArrowRight className="w-3.5 h-3.5" />
                      </button>

                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => selectSportForDetails(null)}
                          className="btn-secondary text-xs py-2.5 px-4"
                        >
                          Close
                        </button>
                        <Link
                          to="/register"
                          className="btn-primary text-xs sm:text-sm py-2.5 px-5"
                        >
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
            <SportsTrackCarousel
              sports={filteredSports}
              activeSportId={activeSport?.id}
              filterKey={arenaFilter}
              onSelectSport={selectSportForDetails}
            />
          )}
        </motion.div>
      </section>

      {/* ─── SECTION 04: INTERACTIVE JOURNEY & 3D DIGITAL PASS ─── */}
      <section id="rewards" className="py-14 sm:py-20 bg-cream">
        <motion.div {...scrollRevealProps(0)} className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-2 gap-10 sm:gap-12 items-center">
            <div>
              <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-2">
                How Participation Works
              </div>
              <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-forest uppercase leading-tight mb-5">
                Built for Every <span className="text-gold-ink">Student Athlete</span>
              </h2>

              {/* Interactive Step-by-Step Journey (2 cards per row on mobile & tablet) */}
              <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5 sm:gap-3">
                {journeySteps.map((item, idx) => {
                  const active = activeJourneyStep === idx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setActiveJourneyStep(idx)}
                      className={`${idx === 2 ? 'col-span-2 lg:col-span-1 flex-row' : 'flex-col lg:flex-row'} w-full text-left flex items-start gap-2.5 sm:gap-4 p-3 sm:p-4 rounded-2xl border transition-all ${active
                        ? 'bg-cream-elevated border-brand ring-1 ring-brand/40 shadow-theme-md'
                        : 'bg-cream-surface border-stone hover:border-brand/55 hover:shadow-theme-sm'
                        }`}
                    >
                      <div
                        className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl border flex items-center justify-center font-display font-bold text-xs sm:text-sm flex-shrink-0 ${active
                          ? 'bg-brand text-white border-brand shadow-theme-accent'
                          : 'bg-brand-highlight text-brand-ink border-brand/30'
                          }`}
                      >
                        {item.step}
                      </div>
                      <div className="min-w-0">
                        <div className="text-forest font-semibold text-xs sm:text-base leading-tight">
                          {item.title}
                        </div>
                        <p className="text-charcoal-muted text-[11px] sm:text-sm mt-1 leading-snug sm:leading-relaxed">
                          {item.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive 3D Floating Official RETRO Gate Pass */}
            <div style={{ perspective: 1400 }}>
              <div className="rounded-3xl">
                <motion.div
                  animate={{ rotateY: passFlipped ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 20 }}
                  style={{ transformStyle: 'preserve-3d' }}
                  className="relative"
                >
                  {/* FRONT FACE */}
                  <div
                    className="relative rounded-3xl border-2 border-brand-light/50 p-6 sm:p-7 overflow-hidden shadow-theme-lg text-[#FFF4E8]"
                    style={{
                      backfaceVisibility: 'hidden',
                      background:
                        'radial-gradient(circle at top right, rgba(255,106,0,0.22), transparent 52%), linear-gradient(155deg, #151C26 0%, #0B0F14 100%)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-5 pb-4 border-b border-white/15">
                      <BrandLogos variant="pass" />
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-brand text-white text-[11px] font-bold shadow-theme-accent">
                          Virtual E-Pass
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

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-brand-light">
                          {eventTitle} · Stage {journeySteps[activeJourneyStep]?.step || '01'}
                        </span>
                        <span className="text-[11px] font-semibold text-[#FFF4E8]/80">
                          Individual Pass
                        </span>
                      </div>
                      <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] uppercase leading-tight">
                        {journeySteps[activeJourneyStep]?.title || 'Virtual QR E-Pass'}
                      </h3>

                      <div className="mt-4 p-4 rounded-2xl bg-shell-deep/90 border border-white/15 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-wider text-[#FFF4E8]/75">
                            Cricket · Throwball · Volleyball · Athletics · Badminton
                          </div>
                          <div className="text-[#FFF4E8] font-display text-lg uppercase mt-0.5 truncate">
                            Participant &amp; Team Pass
                          </div>
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-brand-light font-semibold mt-1">
                            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>Generates Immediately With Meal Choice</span>
                          </div>
                        </div>
                        <div className="w-14 h-14 rounded-xl bg-white text-[#FF6A00] flex items-center justify-center flex-shrink-0 shadow-theme-md">
                          <QrCode className="w-9 h-9" />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 mt-3.5 text-xs">
                        <div className="p-3 rounded-xl bg-shell-deep/75 border border-brand-light/30">
                          <div className="text-[10px] uppercase tracking-wider text-[#FFF4E8]/70">Registration</div>
                          <div className="text-brand-light font-semibold mt-0.5">Individual Login</div>
                        </div>
                        <div className="p-3 rounded-xl bg-shell-deep/75 border border-brand-light/30">
                          <div className="text-[10px] uppercase tracking-wider text-[#FFF4E8]/70">Meal Pass</div>
                          <div className="text-[#FFF4E8] font-semibold mt-0.5">Veg / Non-Veg</div>
                        </div>
                      </div>

                      <div className="mt-5">
                        <Link
                          to="/register"
                          className="inline-flex items-center justify-center gap-2 bg-brand hover:bg-brand-deep text-white font-bold text-sm w-full px-6 py-3 rounded-2xl shadow-theme-accent transition-colors"
                        >
                          Register Now <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* BACK FACE */}
                  <div
                    className="absolute inset-0 rounded-3xl border-2 border-brand-light/50 p-6 sm:p-7 overflow-hidden shadow-theme-lg flex flex-col justify-between text-[#FFF4E8]"
                    style={{
                      backfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background:
                        'radial-gradient(circle at top left, rgba(255,106,0,0.22), transparent 55%), linear-gradient(155deg, #151C26 0%, #0B0F14 100%)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/15">
                      <div className="flex items-center gap-2 text-xs text-brand-light font-bold uppercase tracking-wider">
                        <ShieldCheck className="w-4 h-4" /> Pass Details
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
                        { label: 'Tracks', value: 'Team (11/12) & Individual', tone: 'text-brand-light' },
                        { label: 'Special Guest', value: RETRO_OFFICIAL_IDENTITY.specialGuest, tone: 'text-[#FFF4E8]' },
                        { label: 'Meal Pass', value: 'Veg / Non-Veg Included', tone: 'text-brand-light' },
                      ].map((spec) => (
                        <div key={spec.label} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-shell-deep/85 border border-white/15 text-xs">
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
          </div>

          {/* Interactive Student Quick FAQ Accordion */}
          <div className="mt-12 pt-8 border-t border-stone">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
              <div>
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-gold-ink flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5" /> FAQ
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase mt-1">
                  Common Questions
                </h3>
              </div>
              <span className="text-xs text-charcoal-muted">
                Select a question to view details
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              {[
                {
                  q: 'Can I switch my sport before locking my pass?',
                  a: 'Yes! You can pick or change your sport anytime on your Dashboard before submitting your one-time Consent Form and locking your pass (leave any joined team first).',
                },
                {
                  q: 'How do Team Sports vs Individual Sports work?',
                  a: 'Cricket (11 members), Throwball (12 members), and Volleyball (12 members) allow you to create a team, share an invite code, and unlock a Team Entry Pass once full. Athletics and Badminton are individual events.',
                },
                {
                  q: 'When does my Unique QR E-Pass unlock?',
                  a: 'After selecting your sport, go to My Profile, complete the one-time Consent Form (with parent numbers, signature upload & permission confirmation), and lock your selection.',
                },
                {
                  q: 'Are event goods in limited stock?',
                  a: 'Yes — some official goods and team kits have limited stock or qualification rules, so review carefully and confirm your selections properly before locking your pass.',
                },
              ].map((faq, idx) => {
                const open = openFaqIndex === idx;
                return (
                  <div
                    key={faq.q}
                    className={`rounded-2xl border transition-colors ${open
                      ? 'bg-cream-elevated border-forest/50 shadow-sm'
                      : 'bg-cream-surface border-stone hover:border-forest/35'
                      }`}
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenFaqIndex(open ? null : idx)}
                      className="w-full px-3 sm:px-4 py-3 sm:py-3.5 text-left flex items-start sm:items-center justify-between gap-2 sm:gap-3"
                    >
                      <span className="text-[11px] sm:text-sm font-semibold text-forest leading-snug">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 sm:w-4 sm:h-4 text-gold-ink flex-shrink-0 mt-0.5 sm:mt-0 transition-transform duration-200 ${open ? 'rotate-180' : ''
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
                          <p className="px-3 sm:px-4 pb-3 sm:pb-3.5 text-[11px] sm:text-xs text-charcoal-muted leading-relaxed border-t border-stone/60 pt-2 sm:pt-2.5">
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

      {/* ─── SECTION 05: OFFICIAL EVENT PROGRAMME (LEGEND STUDENT FESTIVAL - 2026) ─── */}
      <section id="schedule" className="py-14 sm:py-18 bg-cream-surface border-t border-stone">
        <motion.div {...scrollRevealProps(0)} className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7">
              <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-2 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> {RETRO_OFFICIAL_IDENTITY.officialEventTitle} · Official Programme
              </div>
              <h2 className="section-title mb-2">Official Event Programme</h2>
              <p className="section-subtitle mb-3">
                Ceremony, cultural, traditional martial arts, hospitality, and guest timings from the official festival schedule.
              </p>
              <p className="text-xs text-charcoal-muted mb-6 bg-cream px-3.5 py-2 rounded-xl border border-stone inline-block">
                Note: This timeline is the official festival programme (distinct from competitive sports fixtures). Special Guest:{' '}
                <strong className="text-forest">{RETRO_OFFICIAL_IDENTITY.specialGuest}</strong>.
              </p>

              <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                {OFFICIAL_EVENT_PROGRAMME.map((slot, idx) => {
                  const selected = activeScheduleIdx === idx;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => setActiveScheduleIdx(idx)}
                      className={`flex-col lg:flex-row w-full text-left p-3.5 sm:p-4 rounded-2xl border-2 transition-all flex items-start gap-2.5 sm:gap-4 ${
                        selected
                          ? 'bg-cream-elevated border-brand shadow-theme-md ring-2 ring-brand/25'
                          : 'bg-cream border-stone hover:border-brand/50 hover:shadow-theme-sm'
                      }`}
                    >
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-mono font-bold flex-shrink-0 ${
                          selected
                            ? 'bg-brand text-white'
                            : 'bg-brand-highlight text-brand-ink border border-brand/30'
                        }`}
                      >
                        {slot.time}
                      </span>
                      <div className="min-w-0">
                        <div className="font-display text-sm sm:text-lg text-forest uppercase leading-tight">
                          {slot.title}
                        </div>
                        <p className="text-xs sm:text-sm text-charcoal-muted mt-1 leading-snug sm:leading-relaxed">
                          {slot.details}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-shell text-[#FFF4E8] p-6 sm:p-7 border border-brand-light/40 shadow-theme-lg">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-brand-light mb-2">
                  <Sparkles className="w-3.5 h-3.5" /> Official Event Information
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide mb-3">
                  {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                </h3>
                <p className="text-xs sm:text-sm text-[#FFF4E8]/85 leading-relaxed mb-4">
                  Organised by{' '}
                  <strong className="text-[#FFF4E8]">
                    {RETRO_OFFICIAL_IDENTITY.organisingAssociation}
                  </strong>
                  , featuring Special Guest{' '}
                  <strong className="text-brand-light">
                    {RETRO_OFFICIAL_IDENTITY.specialGuest}
                  </strong>.
                </p>
                <ul className="space-y-3 text-xs sm:text-sm text-[#FFF4E8]/90">
                  {[
                    `Primary event portal brand: ${RETRO_OFFICIAL_IDENTITY.primaryBrand}.`,
                    'Team events (Cricket: 11, Throwball: 12, Volleyball: 12) require full qualifying squads for 1 team kit allocation.',
                    'Individual events (Athletics, Badminton) allocate equipment per registered participant.',
                    'Exact calendar date and venue street address are omitted until confirmed on the official programme bulletin.',
                  ].map((rule) => (
                    <li key={rule} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-brand-light flex-shrink-0 mt-0.5" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 pt-5 border-t border-white/15 flex flex-nowrap items-center gap-2 sm:gap-3">
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 bg-brand hover:bg-brand-deep text-white font-bold text-xs sm:text-sm px-3.5 sm:px-5 py-3 min-h-[44px] rounded-2xl shadow-theme-accent transition-colors flex-1 whitespace-nowrap"
                  >
                    Register Now <ArrowRight className="w-4 h-4 flex-shrink-0" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 bg-white text-[#1F1F1F] font-semibold text-xs sm:text-sm px-3.5 sm:px-5 py-3 min-h-[44px] rounded-2xl hover:bg-[#FFF4E8] transition-colors flex-1 whitespace-nowrap"
                  >
                    Participant Portal
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ─── COMPACT FOOTER (Dark Obsidian Shell with Saravana Orange Accent) ─── */}
      <footer className="relative overflow-hidden bg-shell-deep border-t border-brand-light/25 pt-6 pb-24 sm:pt-7 md:pb-7 text-[#FFF4E8]">
        <motion.div
          {...scrollRevealProps(0)}
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogos variant="sidebar" textTone="light" />
              <span className="text-xs text-[#FFF4E8]/80">
                {eventSettings?.clubInfo || 'RETRO Event Operations'}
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
              {eventSettings?.contactEmail && (
                <a href={`mailto:${eventSettings.contactEmail}`} className="hover:text-brand-light transition-colors">
                  {eventSettings.contactEmail}
                </a>
              )}
              {whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-brand-light hover:underline"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </div>

          <div className="border-t border-white/15 mt-4 pt-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-[#FFF4E8]/75">
            <div>© 2026 {eventTitle} · {RETRO_OFFICIAL_IDENTITY.officialEventTitle}</div>
            <div>{RETRO_OFFICIAL_IDENTITY.organisingAssociation}</div>
          </div>
        </motion.div>
      </footer>

      <BackToTop hasMobileBottomNav />
    </div>
  );
}
