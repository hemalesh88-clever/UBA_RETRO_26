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
  UserCheck,
  Rotate3d,
  Search,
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
import ArenaBackdrop3D from '../components/three/ArenaBackdrop3D';
import Tilt3DCard from '../components/ui/Tilt3DCard';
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
  SportCategorySvg,
} from '../components/ui/MotionPrimitives';
import { useAppStore, type SportData } from '../store/appStore';
import {
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportFallbackImage,
  getSportImage,
  getTimeUntil,
  splitEventTitle,
} from '../utils/helpers';

type ArenaFilter = 'all' | 'outdoor' | 'indoor' | 'solo';

const EASE_CURVE = [0.22, 1, 0.36, 1] as const;

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="text-center flex-1 max-w-[78px]">
      <div className="bg-forest/90 border border-gold/45 rounded-xl px-2 py-2 sm:px-3.5 sm:py-2.5 shadow-lg shadow-charcoal/30 backdrop-blur-sm">
        <span className="font-display text-xl sm:text-3xl font-bold text-cream tabular-nums block leading-none">
          {String(value).padStart(2, '0')}
        </span>
      </div>
      <div className="text-cream/80 text-[10px] uppercase tracking-[0.14em] mt-1 font-semibold">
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
      <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gold/20 border border-gold/50 text-gold font-display text-lg sm:text-xl font-bold uppercase tracking-wider">
        <Trophy className="w-5 h-5" /> Event Day Has Arrived
      </div>
    );
  }

  return (
    <div className="flex items-start gap-1.5 sm:gap-2.5 max-w-sm">
      <CountdownUnit value={time.days} label="Days" />
      <div className="text-gold text-lg sm:text-2xl font-bold mt-1.5">:</div>
      <CountdownUnit value={time.hours} label="Hours" />
      <div className="text-gold text-lg sm:text-2xl font-bold mt-1.5">:</div>
      <CountdownUnit value={time.minutes} label="Mins" />
      <div className="text-gold text-lg sm:text-2xl font-bold mt-1.5">:</div>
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
  const [activeGuideTab, setActiveGuideTab] = useState<'workflow' | 'rules' | 'qr' | 'uba'>('workflow');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [activeJourneyStep, setActiveJourneyStep] = useState(0);
  const [activeScheduleIdx, setActiveScheduleIdx] = useState(0);
  const [passMode, setPassMode] = useState<'team' | 'solo'>('team');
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

  const countdownTarget = eventSettings?.countdownTarget || '2026-12-06T08:00:00+05:30';
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const [heroTopWord, heroBottomWord] = splitEventTitle(eventTitle);
  const heroTopWords = heroTopWord.split(/\s+/).filter(Boolean);
  const heroBottomWords = heroBottomWord ? heroBottomWord.split(/\s+/).filter(Boolean) : [];
  const whatsappLink = eventSettings?.whatsappLink?.trim();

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
            : arenaFilter === 'solo'
              ? s.teamCapacity === 1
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
      title: '₹25L Equipment Pool',
      desc: 'Team-wise sports kits worth up to ₹25 lakhs across participating squads.',
      detail:
        'Allocation scales by sport and squad size. Complete your team or solo entry before kickoff.',
      ctaLabel: 'Browse Sports',
      ctaHref: '#sports',
      accent: 'text-gold-ink bg-gold/18 border-gold/45',
      glow: 'rgba(198, 154, 69, 0.18)',
      featured: true,
    },
    {
      icon: Users,
      title: 'Team Management',
      desc: 'Create a squad or join with a team code. Leaders approve join and leave requests.',
      detail:
        'Unassigned students can switch sports anytime. Once in a team, the leader approves roster changes.',
      ctaLabel: 'Register Now',
      ctaTo: '/register',
      accent: 'text-forest bg-forest/10 border-forest/25',
      glow: 'rgba(23, 63, 50, 0.14)',
      featured: false,
    },
    {
      icon: QrCode,
      title: 'QR Gate Pass',
      desc: 'Full rosters and 1-player solo entries unlock a verified QR pass for entry.',
      detail:
        'Each QR pass contains a verified credential ID without personal details and revokes automatically if the roster changes.',
      ctaLabel: 'View Gate Pass',
      ctaHref: '#rewards',
      accent: 'text-gold-ink bg-gold/18 border-gold/45',
      glow: 'rgba(198, 154, 69, 0.18)',
      featured: false,
    },
    {
      icon: Utensils,
      title: 'Complimentary Meals',
      desc: 'Free vegetarian and non-vegetarian meals on event day for registered players.',
      detail:
        'Every student with an active registration receives complimentary veg and non-veg meals at the venue.',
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
      title: 'Register with RIT Email',
      desc: 'Sign up with your @ritchennai.edu.in account, 13-digit roll number, and one sport.',
    },
    {
      step: '02',
      title: 'Create or Join a Team',
      desc: 'Create a team for a UBA-XXXXXX invite code, or request to join an open team.',
    },
    {
      step: '03',
      title: 'Unlock Your QR Pass',
      desc: 'Download your entry QR pass once your team is full (or right away for solo events).',
    },
  ];

  const filterTabs: Array<{ id: ArenaFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Sports', count: activeSports.length },
    { id: 'outdoor', label: 'Outdoor Sports', count: activeSports.filter((s) => s.category !== 'indoor').length },
    { id: 'indoor', label: 'Indoor Sports', count: activeSports.filter((s) => s.category === 'indoor').length },
    { id: 'solo', label: 'Solo (1 Player)', count: activeSports.filter((s) => s.teamCapacity === 1).length },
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
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-forest via-gold to-forest origin-left z-[60] pointer-events-none"
      />

      <Navbar />

      {/* ─── RESTRUCTURED ASYMMETRIC SPLIT INTERACTIVE HERO (Deep Forest Institutional Framing) ─── */}
      <section
        ref={heroSectionRef}
        className="relative min-h-[92vh] lg:min-h-screen flex items-center overflow-hidden pt-20 pb-10 sm:py-24 bg-forest-deep"
      >
        <div className="absolute inset-0 z-0">
          <AnimatePresence mode="wait">
            <motion.img
              key={activeHeroImage}
              src={activeHeroImage}
              alt={activeSport ? activeSport.name : `${eventTitle} Arena`}
              decoding="async"
              fetchPriority="high"
              initial={prefersReducedMotion ? false : { opacity: 0.35, scale: 1.03 }}
              animate={{ opacity: 0.55, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0.35 }}
              transition={{ duration: 0.45 }}
              className="w-full h-full object-cover object-center"
            />
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-b from-forest-deep/90 via-forest/70 to-forest-deep" />
          <div className="absolute inset-0 bg-gradient-to-r from-forest-deep/95 via-forest/65 to-forest-deep/80" />
        </div>

        <ArenaBackdrop3D variant="hero" accent={activeSport?.teamCapacity === 1 ? 'emerald' : 'orange'} />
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
                className="text-xs font-bold uppercase tracking-[0.22em] text-gold mb-2.5"
              >
                Unnat Bharat Abhiyan · {eventSettings?.collegeName || 'Rajalakshmi Institute of Technology'}
              </motion.p>

              <h1 className="font-display font-bold uppercase leading-[0.9] tracking-tight drop-shadow-[0_10px_28px_rgba(14,40,31,0.7)]">
                <span className="block text-5xl sm:text-6xl md:text-7xl xl:text-[84px] text-cream">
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
                  <span className="block text-5xl sm:text-6xl md:text-7xl xl:text-[84px] text-gold">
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
                className="text-cream/90 text-sm sm:text-base md:text-lg mt-4 max-w-xl leading-relaxed"
              >
                {eventSettings?.eventDescription ||
                  `Inter-department sports championship by the UBA Club with a ₹25L equipment pool, complimentary meals, and QR entry across ${activeSports.length} sports.`}
              </motion.p>

              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.26, ease: EASE_CURVE }}
                className="mt-6 flex flex-col items-start gap-2.5"
              >
                <div className="flex flex-nowrap items-center gap-1.5 min-[360px]:gap-2 sm:gap-3 max-w-full">
                  <MagneticWrap strength={4} className="min-w-0 shrink">
                    <Link
                      to={heroSport ? `/register?sport=${heroSport.id}` : '/register'}
                      className="inline-flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 justify-center bg-gold hover:bg-[#d6ab56] active:scale-[0.98] text-forest-deep font-bold text-[11.5px] min-[360px]:text-xs sm:text-sm md:text-base px-2.5 min-[360px]:px-3.5 sm:px-5 md:px-6 py-2.5 sm:py-3 min-h-[44px] rounded-2xl border border-gold shadow-lg shadow-charcoal/25 transition-all whitespace-nowrap max-w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
                    >
                      <span className="truncate">
                        {heroSport ? `Register · ${heroSport.name}` : 'Register Now'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 md:w-5 md:h-5 flex-shrink-0" />
                    </Link>
                  </MagneticWrap>
                  <MagneticWrap strength={3} className="flex-shrink-0">
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-1 min-[360px]:gap-1.5 sm:gap-2 justify-center bg-cream hover:bg-cream-elevated active:scale-[0.98] border border-stone text-forest font-semibold text-[11.5px] min-[360px]:text-xs sm:text-sm md:text-base px-2.5 min-[360px]:px-3.5 sm:px-5 md:px-6 py-2.5 sm:py-3 min-h-[44px] rounded-2xl shadow-lg shadow-charcoal/20 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                    >
                      Student Login
                    </Link>
                  </MagneticWrap>
                </div>
                {whatsappLink && (
                  <MagneticWrap strength={3}>
                    <a
                      href={whatsappLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 text-xs sm:text-sm px-4 py-2.5 min-h-[40px] rounded-xl border border-cream/35 bg-forest/70 text-cream hover:bg-forest transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-gold" />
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
                <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-gold mb-2.5">
                  <Calendar className="w-3.5 h-3.5" />
                  Championship Kickoff · Dec 6, 2026
                </div>
                <Countdown target={countdownTarget} />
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

      {/* ─── SECTION 01: INTEGRATED FOREST HIGHLIGHTS & MOVING SPORTS TICKER ─── */}
      <section
        id="equipments"
        className="relative overflow-hidden bg-forest-deep text-cream border-t border-gold/20 border-b border-gold/30"
        style={{
          background:
            'radial-gradient(ellipse at top, rgba(198,154,69,0.16), transparent 65%), linear-gradient(180deg, #0E281F 0%, #133529 100%)',
        }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/10">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="font-display text-3xl sm:text-4xl font-bold text-gold leading-none tabular-nums">
                <CountUpNumber target={25} prefix="₹" suffix="L" startFrom={1} />
              </span>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-cream uppercase tracking-wide">
                Sports Equipment Pool
              </h2>
              <span className="text-xs sm:text-sm text-cream/75">
                Team-wise allocation across all {activeSports.length} sports, plus free meals &amp; QR check-in.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-cream/85 flex-shrink-0">
              <span>
                <strong className="text-gold font-semibold tabular-nums">
                  <CountUpNumber target={activeSports.length} startFrom={1} />
                </strong>{' '}
                Sports
              </span>
              <span className="text-gold/50">•</span>
              <span>
                <strong className="text-cream font-semibold tabular-nums">
                  1–<CountUpNumber target={11} startFrom={1} />
                </strong>{' '}
                Players
              </span>
              <span className="text-gold/50">•</span>
              <span>
                <strong className="text-gold font-semibold">Free</strong> Veg &amp; Non-Veg Meals
              </span>
              <a
                href="#sports"
                className="inline-flex items-center gap-1.5 text-gold hover:text-cream font-semibold transition-colors ml-1"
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
              {eventSettings?.collegeName || 'Rajalakshmi Institute of Technology'}
            </div>
            <h2 className="section-title">About {eventTitle}</h2>
            <p className="section-subtitle mx-auto">
              How equipment allocation, team approvals, meals, and QR passes work.
            </p>
            <div className="mt-3 flex justify-center">
              <a
                href="https://uba-event.web.app"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-cream-elevated border border-stone hover:border-forest text-xs font-semibold text-forest transition-colors"
              >
                Official Portal · uba-event.web.app
                <ArrowRight className="w-3.5 h-3.5 text-gold-ink" />
              </a>
            </div>
          </div>

          {/* Unified Single Interactive Pillars & Specification Container */}
          <div
            data-testid="overview-pillars-container"
            className="rounded-3xl bg-cream-surface overflow-hidden shadow-sm"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              {highlightCards.map((card, idx) => {
                const selected = activePillarIndex === idx;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => setActivePillarIndex(idx)}
                    aria-pressed={selected}
                    className={`w-full text-left p-5 transition-colors flex flex-col justify-between ${
                      selected
                        ? 'bg-cream-elevated'
                        : 'bg-cream-surface hover:bg-cream'
                    }`}
                  >
                    <div>
                      <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-3 ${card.accent}`}>
                        <card.icon className="w-5 h-5" />
                      </div>
                      <h3 className="text-forest font-display text-xl uppercase tracking-wide mb-1">
                        {card.title}
                      </h3>
                      <p className="text-charcoal-muted text-xs sm:text-sm leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="bg-cream-elevated">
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

              <div className="flex items-center gap-1 sm:gap-1.5 p-1 rounded-2xl bg-cream border border-stone overflow-x-auto no-scrollbar max-w-full">
                {(
                  [
                    { id: 'workflow', label: 'How It Works' },
                    { id: 'rules', label: 'Team Rules' },
                    { id: 'qr', label: 'QR Pass' },
                    { id: 'uba', label: 'About UBA' },
                  ] as const
                ).map((t) => {
                  const selected = activeGuideTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveGuideTab(t.id)}
                      className={`px-2.5 sm:px-3.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold whitespace-nowrap flex-shrink-0 transition-colors ${selected
                        ? 'bg-forest text-cream shadow-sm'
                        : 'text-charcoal-muted hover:text-forest hover:bg-stone/35'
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
                className="pt-5 grid sm:grid-cols-3 gap-4"
              >
                {activeGuideTab === 'workflow' &&
                  [
                    {
                      step: '01 · Verify College Email',
                      body: 'Register with your @ritchennai.edu.in account and 13-digit roll number.',
                    },
                    {
                      step: '02 · Choose One Sport',
                      body: `Pick one sport from ${activeSports.length} events. Unassigned players can switch sports before joining a team.`,
                    },
                    {
                      step: '03 · Form Team & Get QR',
                      body: 'Create a team for a UBA-XXXXXX invite code or request to join one. Full teams unlock QR entry.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="p-4 rounded-2xl bg-cream border border-stone">
                      <div className="text-xs font-bold uppercase tracking-wider text-forest mb-1.5">
                        {item.step}
                      </div>
                      <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed">
                        {item.body}
                      </p>
                    </div>
                  ))}

                {activeGuideTab === 'rules' &&
                  [
                    {
                      step: 'One Sport Per Student',
                      body: 'Each student participates in one sport at a time for fair scheduling and kit allocation.',
                    },
                    {
                      step: 'Leader Approvals',
                      body: 'Team leaders approve every join or leave request and manage incomplete rosters.',
                    },
                    {
                      step: 'Unique Student Records',
                      body: 'Each college email, mobile number, and 13-digit roll number can register only once.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="p-4 rounded-2xl bg-cream border border-stone">
                      <div className="text-xs font-bold uppercase tracking-wider text-forest mb-1.5">
                        {item.step}
                      </div>
                      <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed">
                        {item.body}
                      </p>
                    </div>
                  ))}

                {activeGuideTab === 'qr' &&
                  [
                    {
                      step: 'Private QR Payload',
                      body: 'Passes encode only a credential ID and version — phone numbers and emails stay private.',
                    },
                    {
                      step: 'Automatic Revocation',
                      body: 'If a team member leaves or is removed, old QR passes expire until the roster fills again.',
                    },
                    {
                      step: 'Live Gate Check-In',
                      body: 'Organizers scan team QR passes at the venue gate to record attendance in real time.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="p-4 rounded-2xl bg-cream border border-stone">
                      <div className="text-xs font-bold uppercase tracking-wider text-forest mb-1.5">
                        {item.step}
                      </div>
                      <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed">
                        {item.body}
                      </p>
                    </div>
                  ))}

                {activeGuideTab === 'uba' &&
                  [
                    {
                      step: 'Unnat Bharat Abhiyan · RIT',
                      body: 'Hosted by the UBA Club at Rajalakshmi Institute of Technology, Chennai.',
                    },
                    {
                      step: '₹25L Equipment Pool',
                      body: 'Eligible teams receive sport-specific kits from the ₹25 Lakhs equipment budget.',
                    },
                    {
                      step: 'Complimentary Meals',
                      body: 'Free vegetarian and non-vegetarian meals are provided on event day to registered players.',
                    },
                  ].map((item) => (
                    <div key={item.step} className="p-4 rounded-2xl bg-cream border border-stone">
                      <div className="text-xs font-bold uppercase tracking-wider text-forest mb-1.5">
                        {item.step}
                      </div>
                      <p className="text-xs sm:text-sm text-charcoal-muted leading-relaxed">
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
                Filter outdoor, indoor, or solo events. Select a sport to view team capacity.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 w-full lg:w-auto">
              <div className="relative sm:w-56">
                <Search className="w-4 h-4 text-charcoal-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={arenaSearch}
                  onChange={(e) => setArenaSearch(e.target.value)}
                  placeholder="Search sports..."
                  aria-label="Search sports"
                  className="input-field pl-10 py-2 text-xs min-h-[42px]"
                />
              </div>

              <div className="flex items-center gap-1.5 bg-cream border border-stone rounded-xl p-1 overflow-x-auto no-scrollbar">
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
                          className="absolute inset-0 bg-forest rounded-lg"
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
                className="mb-7 p-5 sm:p-6 rounded-3xl bg-cream-elevated border-[3px] border-forest ring-4 ring-gold/30 shadow-2xl shadow-forest-deep/20"
              >
                <div className="flex flex-col lg:flex-row gap-6 items-stretch">
                  <motion.div
                    initial={prefersReducedMotion ? false : { clipPath: 'inset(0 0 18% 0 round 16px)', opacity: 0.75 }}
                    animate={{ clipPath: 'inset(0 0 0% 0 round 16px)', opacity: 1 }}
                    transition={{ duration: 0.38, ease: EASE_CURVE }}
                    className="relative w-full lg:w-72 h-48 lg:h-auto min-h-[180px] rounded-2xl overflow-hidden border border-stone bg-forest-deep flex-shrink-0 shadow-md"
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
                    <div className="absolute inset-0 bg-gradient-to-t from-forest-deep/85 via-transparent to-transparent" />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-forest/95 border border-gold/40 text-cream text-[10px] font-bold uppercase tracking-wider">
                        {activeSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-gold text-forest-deep text-[10px] font-bold uppercase tracking-wider">
                        #{String(activeSport.displayOrder).padStart(2, '0')}
                      </span>
                    </div>
                  </motion.div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="w-9 h-9 rounded-xl bg-forest text-gold flex items-center justify-center flex-shrink-0 shadow-sm">
                            <SportCategorySvg
                              sportId={activeSport.id}
                              category={activeSport.category}
                              teamCapacity={activeSport.teamCapacity}
                              className="w-5 h-5"
                            />
                          </span>
                          <h3 className="font-display text-3xl sm:text-4xl font-bold text-forest uppercase leading-none">
                            {activeSport.name}
                          </h3>
                          <span
                            className={`badge ${activeSport.teamCapacity === 1 ? 'badge-green' : 'badge-gold'} text-xs`}
                          >
                            {activeSport.teamCapacity === 1
                              ? 'Solo Entry (1 Player)'
                              : `Squad of ${activeSport.teamCapacity} Players`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectSportForDetails(null)}
                          aria-label="Close sport details"
                          className="w-9 h-9 rounded-full bg-cream hover:bg-forest hover:text-cream border border-stone text-forest flex items-center justify-center transition-colors flex-shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <p className="text-charcoal-muted text-sm sm:text-base mt-2.5 leading-relaxed">
                        {activeSport.description}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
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
                            Roster &amp; QR Unlock
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            {activeSport.teamCapacity === 1
                              ? 'Individual entry — QR gate pass unlocks immediately on registration.'
                              : `Leader invites up to ${activeSport.teamCapacity - 1} teammates; full squad unlocks QR pass.`}
                          </p>
                        </div>
                        <div className="p-3 rounded-2xl bg-cream border border-stone">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-gold-ink mb-1">
                            Included Benefits
                          </div>
                          <p className="text-xs text-charcoal font-medium leading-snug">
                            Eligible for team-wise ₹25L kit grants + complimentary event-day meals.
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
                          to={`/register?sport=${activeSport.id}`}
                          className="btn-primary text-xs sm:text-sm py-2.5 px-5"
                        >
                          Register for {activeSport.name} <ArrowRight className="w-4 h-4" />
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
                Built for Every <span className="text-gold-ink">Team &amp; Athlete</span>
              </h2>

              {/* Interactive Step-by-Step Journey */}
              <div className="space-y-3">
                {journeySteps.map((item, idx) => {
                  const active = activeJourneyStep === idx;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      onClick={() => setActiveJourneyStep(idx)}
                      className={`w-full text-left flex items-start gap-4 p-4 rounded-2xl border transition-colors ${active
                        ? 'bg-cream-elevated border-forest ring-1 ring-gold/60 shadow-md'
                        : 'bg-cream-surface border-stone hover:border-forest/50'
                        }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl border flex items-center justify-center font-display font-bold text-sm flex-shrink-0 ${active
                          ? 'bg-forest text-cream border-forest'
                          : 'bg-cream text-gold-ink border-gold/45'
                          }`}
                      >
                        {item.step}
                      </div>
                      <div>
                        <div className="text-forest font-semibold text-sm sm:text-base">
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
            </div>

            {/* Interactive 3D Floating Official RETRO 26 Gate Pass */}
            <div style={{ perspective: 1400 }}>
              <Tilt3DCard maxTilt={5} glowColor="rgba(198, 154, 69, 0.22)" className="rounded-3xl">
                <motion.div
                  animate={{ rotateY: passFlipped ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 20 }}
                  style={{ transformStyle: 'preserve-3d' }}
                  className="relative"
                >
                  {/* FRONT FACE */}
                  <div
                    className="relative rounded-3xl border-2 border-gold/55 p-6 sm:p-7 overflow-hidden shadow-2xl shadow-charcoal/25 text-cream"
                    style={{
                      backfaceVisibility: 'hidden',
                      background:
                        'radial-gradient(circle at top right, rgba(198,154,69,0.22), transparent 52%), linear-gradient(155deg, #173F32 0%, #0F2B22 100%)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-5 pb-4 border-b border-white/15">
                      <BrandLogos variant="pass" showEventTitle={false} />
                      <div className="flex items-center gap-2">
                        <div className="inline-flex bg-forest-deep/90 border border-white/15 rounded-xl p-0.5 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={() => setPassMode('team')}
                            className={`px-2.5 py-1 rounded-lg transition-colors ${passMode === 'team' ? 'bg-gold text-forest-deep font-bold' : 'text-cream/80 hover:text-white'
                              }`}
                          >
                            Team Squad
                          </button>
                          <button
                            type="button"
                            onClick={() => setPassMode('solo')}
                            className={`px-2.5 py-1 rounded-lg transition-colors ${passMode === 'solo' ? 'bg-cream text-forest font-bold' : 'text-cream/80 hover:text-white'
                              }`}
                          >
                            Solo (1)
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPassFlipped(true)}
                          className="p-1.5 rounded-xl bg-white/10 hover:bg-gold/25 border border-white/20 text-cream hover:text-gold transition-colors"
                          title="Flip Pass to Security Specs"
                          aria-label="Flip 3D Pass"
                        >
                          <Rotate3d className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-gold">
                          {eventTitle} · Stage {journeySteps[activeJourneyStep]?.step || '01'}
                        </span>
                        <span className="text-[11px] font-semibold text-cream/80">
                          {passMode === 'team' ? 'Team Pass' : 'Solo Pass'}
                        </span>
                      </div>
                      <h3 className="font-display text-2xl sm:text-3xl font-bold text-cream uppercase leading-tight">
                        {journeySteps[activeJourneyStep]?.title || 'QR Gate Pass'}
                      </h3>

                      <div className="mt-4 p-4 rounded-2xl bg-forest-deep/85 border border-white/15 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="text-[10px] uppercase tracking-wider text-cream/75">
                            {passMode === 'team' ? 'Cricket · Football · Basketball' : 'Swimming · Yoga'}
                          </div>
                          <div className="text-cream font-display text-lg uppercase mt-0.5 truncate">
                            {passMode === 'team' ? 'Leader-Approved Team' : 'Instant Solo Pass'}
                          </div>
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-gold font-semibold mt-1">
                            <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                            <span>
                              {passMode === 'team'
                                ? 'Unlocks When Team Is Full'
                                : 'Unlocks Immediately'}
                            </span>
                          </div>
                        </div>
                        <div className="w-14 h-14 rounded-xl bg-cream text-forest flex items-center justify-center flex-shrink-0 shadow-lg">
                          {passMode === 'team' ? <QrCode className="w-9 h-9" /> : <UserCheck className="w-8 h-8 text-forest" />}
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 mt-3.5 text-xs">
                        <div className="p-3 rounded-xl bg-forest-deep/70 border border-gold/30">
                          <div className="text-[10px] uppercase tracking-wider text-cream/70">Equipment</div>
                          <div className="text-gold font-semibold mt-0.5">₹25L Pool</div>
                        </div>
                        <div className="p-3 rounded-xl bg-forest-deep/70 border border-gold/30">
                          <div className="text-[10px] uppercase tracking-wider text-cream/70">Meals</div>
                          <div className="text-cream font-semibold mt-0.5">Free Veg / Non-Veg</div>
                        </div>
                      </div>

                      <div className="mt-5">
                        <Link
                          to="/register"
                          className="inline-flex items-center justify-center gap-2 bg-gold hover:bg-[#d6ab56] text-forest-deep font-bold text-sm w-full px-6 py-3 rounded-2xl border border-gold shadow-md transition-colors"
                        >
                          Register Now <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* BACK FACE */}
                  <div
                    className="absolute inset-0 rounded-3xl border-2 border-gold/55 p-6 sm:p-7 overflow-hidden shadow-2xl shadow-charcoal/25 flex flex-col justify-between text-cream"
                    style={{
                      backfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background:
                        'radial-gradient(circle at top left, rgba(198,154,69,0.2), transparent 55%), linear-gradient(155deg, #173F32 0%, #0F2B22 100%)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/15">
                      <div className="flex items-center gap-2 text-xs text-gold font-bold uppercase tracking-wider">
                        <ShieldCheck className="w-4 h-4" /> Pass Details
                      </div>
                      <button
                        type="button"
                        onClick={() => setPassFlipped(false)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs text-cream transition-colors"
                      >
                        <Rotate3d className="w-3.5 h-3.5 text-gold" /> Front
                      </button>
                    </div>

                    <div className="space-y-2.5 text-left my-auto py-3">
                      {[
                        { label: 'Format', value: 'Non-PII QR Token', tone: 'text-cream' },
                        { label: 'Approvals', value: 'Team Leader Control', tone: 'text-gold' },
                        { label: 'Sport Change', value: 'Allowed Before Joining', tone: 'text-cream' },
                        { label: 'Verification', value: 'Live Gate Check-In', tone: 'text-gold' },
                      ].map((spec) => (
                        <div key={spec.label} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-forest-deep/85 border border-white/15 text-xs">
                          <span className="text-cream/75">{spec.label}</span>
                          <span className={`font-semibold ${spec.tone}`}>{spec.value}</span>
                        </div>
                      ))}
                    </div>

                    <Link
                      to="/login"
                      className="inline-flex items-center justify-center gap-2 border border-gold/60 bg-cream text-forest font-semibold text-sm w-full py-3 rounded-2xl hover:bg-cream-elevated transition-colors"
                    >
                      Student Login <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </motion.div>
              </Tilt3DCard>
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

            <div className="grid md:grid-cols-2 gap-3">
              {[
                {
                  q: 'Can I switch my sport after registering?',
                  a: 'Yes, until you create or join a team. You can switch sports anytime from your Student Dashboard or Create/Join Team page.',
                },
                {
                  q: 'When does my team QR pass unlock?',
                  a: 'Solo entries unlock their QR pass right after registration. Multi-player team passes unlock once all roster slots are filled.',
                },
                {
                  q: 'How do join and leave requests work?',
                  a: 'Use the team list or a UBA-XXXXXX code to request to join. Your Team Leader approves join and leave requests.',
                },
                {
                  q: 'Are meals and equipment included for registered players?',
                  a: 'Yes. Registered participants receive complimentary veg or non-veg meals and team-wise equipment support from the ₹25L pool.',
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
                      className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-3"
                    >
                      <span className="text-xs sm:text-sm font-semibold text-forest">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-gold-ink flex-shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''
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
                          <p className="px-4 pb-3.5 text-xs text-charcoal-muted leading-relaxed border-t border-stone/60 pt-2.5">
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

      {/* ─── SECTION 05: CHAMPIONSHIP DAY SCHEDULE & CONDUCT PROTOCOL ─── */}
      <section id="schedule" className="py-14 sm:py-18 bg-cream-surface border-t border-stone">
        <motion.div {...scrollRevealProps(0)} className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7">
              <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-2 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Event Day Schedule · Dec 6, 2026
              </div>
              <h2 className="section-title mb-2">Championship Timeline</h2>
              <p className="section-subtitle mb-6">
                Tap any block to inspect reporting times, QR gate check-in windows, and match milestones.
              </p>

              <div className="space-y-2.5">
                {[
                  {
                    time: '07:30 AM',
                    title: 'Gate QR Verification & Kit Desk',
                    detail:
                      'Teams & solo athletes scan verified QR passes at the main entrance and collect squad kit allocations.',
                  },
                  {
                    time: '08:30 AM',
                    title: 'UBA Opening Assembly',
                    detail:
                      'Welcome note by Unnat Bharat Abhiyan mentors, sports captains oath, and court allocation briefing.',
                  },
                  {
                    time: '09:15 AM',
                    title: 'Outdoor & Indoor Knockouts',
                    detail:
                      'Simultaneous qualifiers across Cricket, Football, Hockey, Volleyball, Basketball, Badminton, Chess, and Carrom.',
                  },
                  {
                    time: '12:45 PM',
                    title: 'Complimentary Athlete Dining',
                    detail:
                      'Dedicated veg & non-veg refreshment counters open for all checked-in student athletes.',
                  },
                  {
                    time: '02:30 PM',
                    title: 'Finals, Trophy Presentation & Closing',
                    detail:
                      'Championship deciders followed by departmental honours and closing felicitation.',
                  },
                ].map((slot, idx) => {
                  const selected = activeScheduleIdx === idx;
                  return (
                    <button
                      key={slot.time}
                      type="button"
                      onClick={() => setActiveScheduleIdx(idx)}
                      className={`w-full text-left p-4 rounded-2xl border-2 transition-all flex items-start gap-4 ${
                        selected
                          ? 'bg-cream-elevated border-forest shadow-md ring-2 ring-gold/40'
                          : 'bg-cream border-stone hover:border-forest/45'
                      }`}
                    >
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold flex-shrink-0 ${
                          selected
                            ? 'bg-forest text-cream'
                            : 'bg-cream-elevated text-gold-ink border border-gold/40'
                        }`}
                      >
                        {slot.time}
                      </span>
                      <div className="min-w-0">
                        <div className="font-display text-lg text-forest uppercase leading-tight">
                          {slot.title}
                        </div>
                        <p className="text-xs sm:text-sm text-charcoal-muted mt-1 leading-relaxed">
                          {slot.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl bg-forest text-cream p-6 sm:p-7 border-2 border-gold/45 shadow-xl">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-gold mb-2">
                  <Sparkles className="w-3.5 h-3.5" /> Fair Play &amp; Verification
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase tracking-wide mb-4">
                  Official Participation Standards
                </h3>
                <ul className="space-y-3 text-xs sm:text-sm text-cream/90">
                  {[
                    'Valid @ritchennai.edu.in college email and physical Student ID card mandatory at gate check-in.',
                    'Each student may register in exactly one priority discipline for balanced fixtures.',
                    'Team leaders manage squad invites and approvals; rosters lock cleanly once full.',
                    'Non-marking indoor court shoes and required discipline kit must be worn on venue surfaces.',
                    `Referees’ decisions on tie-breakers and timeouts are final across all ${activeSports.length} categories.`,
                  ].map((rule) => (
                    <li key={rule} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-gold flex-shrink-0 mt-0.5" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-6 pt-5 border-t border-white/15 flex flex-nowrap items-center gap-2 sm:gap-3">
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 bg-gold hover:bg-[#d6ab56] text-forest-deep font-bold text-xs sm:text-sm px-3.5 sm:px-5 py-3 min-h-[44px] rounded-2xl transition-colors flex-1 whitespace-nowrap"
                  >
                    Register Squad <ArrowRight className="w-4 h-4 flex-shrink-0" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 bg-cream text-forest font-semibold text-xs sm:text-sm px-3.5 sm:px-5 py-3 min-h-[44px] rounded-2xl hover:bg-cream-elevated transition-colors flex-1 whitespace-nowrap"
                  >
                    Student Portal
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ─── COMPACT FOOTER (Institutional Forest Green with Golden Atmospheric Particles) ─── */}
      <footer className="relative overflow-hidden bg-forest border-t border-gold/30 py-6 sm:py-7 text-cream">
        <ArenaBackdrop3D variant="subtle" accent="orange" className="opacity-45" />
        <motion.div
          {...scrollRevealProps(0)}
          className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <BrandLogos variant="pass" showEventTitle={false} />
              <span className="text-xs text-cream/80">
                {eventSettings?.clubInfo || 'UBA Club — Rajalakshmi Institute of Technology, Chennai'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-cream/85">
              <Link to="/register" className="hover:text-gold transition-colors">
                Register
              </Link>
              <Link to="/login" className="hover:text-gold transition-colors">
                Login
              </Link>
              <a href="#sports" className="hover:text-gold transition-colors">
                Sports
              </a>
              <Link to="/admin/login" className="hover:text-gold transition-colors">
                Admin
              </Link>
              {eventSettings?.contactEmail && (
                <a href={`mailto:${eventSettings.contactEmail}`} className="hover:text-gold transition-colors">
                  {eventSettings.contactEmail}
                </a>
              )}
              {whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gold hover:underline"
                >
                  WhatsApp
                </a>
              )}
            </div>
          </div>

          <div className="border-t border-white/15 mt-4 pt-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-cream/75">
            <div>© 2026 UBA Club · {eventSettings?.collegeName || 'Rajalakshmi Institute of Technology'}</div>
            <div>Unnat Bharat Abhiyan Club</div>
          </div>
        </motion.div>
      </footer>

      <BackToTop />
    </div>
  );
}
