import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import {
  ArrowRight,
  Users,
  QrCode,
  Utensils,
  Award,
  ChevronDown,
  MessageCircle,
  Trophy,
  Dumbbell,
  Calendar,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  UserCheck,
  Layers,
  Rotate3d,
} from 'lucide-react';
import Navbar from '../components/layout/Navbar';
import BrandLogos from '../components/ui/BrandLogos';
import ArenaBackdrop3D from '../components/three/ArenaBackdrop3D';
import Tilt3DCard from '../components/ui/Tilt3DCard';
import { useAppStore, type SportData } from '../store/appStore';
import { getDisplayEventTitle, getTimeUntil, optimizeImageUrl } from '../utils/helpers';

const DEFAULT_HERO_BG =
  'https://images.unsplash.com/photo-1517649763962-0c623066013b?w=1080&auto=format&fit=crop&q=75';

type ArenaFilter = 'all' | 'outdoor' | 'indoor' | 'solo';

function CountdownUnit({ value, label }: { value: number; label: string }) {
  return (
    <div className="text-center flex-1 max-w-[88px]">
      <div className="bg-midnight/95 border border-orange/35 rounded-xl px-2 py-2.5 sm:px-5 sm:py-3.5 shadow-lg shadow-black/40 backdrop-blur-sm">
        <span className="font-display text-2xl sm:text-4xl md:text-5xl font-bold text-white tabular-nums block leading-none">
          {String(value).padStart(2, '0')}
        </span>
      </div>
      <div className="text-gray-cool text-[10px] sm:text-[11px] uppercase tracking-[0.16em] mt-1.5 font-semibold">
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
      <div className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-orange/20 border border-orange/40 text-orange font-display text-xl sm:text-2xl font-bold uppercase tracking-wider">
        <Trophy className="w-5 h-5" /> Event Day Has Arrived!
      </div>
    );
  }

  return (
    <div className="flex items-start gap-1.5 sm:gap-3 md:gap-4 justify-center max-w-md mx-auto">
      <CountdownUnit value={time.days} label="Days" />
      <div className="text-orange text-xl sm:text-3xl md:text-4xl font-bold mt-2">:</div>
      <CountdownUnit value={time.hours} label="Hours" />
      <div className="text-orange text-xl sm:text-3xl md:text-4xl font-bold mt-2">:</div>
      <CountdownUnit value={time.minutes} label="Mins" />
      <div className="text-orange text-xl sm:text-3xl md:text-4xl font-bold mt-2">:</div>
      <CountdownUnit value={time.seconds} label="Secs" />
    </div>
  );
}

export default function LandingPage() {
  const { eventSettings, sports } = useAppStore();
  const [activeSport, setActiveSport] = useState<SportData | null>(null);
  const [arenaFilter, setArenaFilter] = useState<ArenaFilter>('all');
  const [passMode, setPassMode] = useState<'team' | 'solo'>('team');
  const [passFlipped, setPassFlipped] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 });

  const countdownTarget = eventSettings?.countdownTarget || '2026-12-06T08:00:00+05:30';
  const { title: eventTitle, isOfficial } = getDisplayEventTitle(eventSettings);
  const titleWords = eventTitle.split(' ');
  const heroTopWord = titleWords[0] || 'UBA';
  const heroBottomWord = titleWords.slice(1).join(' ') || 'EVENT';
  const whatsappLink = eventSettings?.whatsappLink?.trim();

  const activeHeroImage = activeSport
    ? optimizeImageUrl(activeSport.imageUrl, 1080)
    : DEFAULT_HERO_BG;

  const filteredSports = useMemo(() => {
    return sports.filter((s) => {
      if (arenaFilter === 'outdoor') return s.category !== 'indoor';
      if (arenaFilter === 'indoor') return s.category === 'indoor';
      if (arenaFilter === 'solo') return s.teamCapacity === 1;
      return true;
    });
  }, [sports, arenaFilter]);

  const highlightCards = [
    {
      icon: Award,
      title: '₹25L Sports Equipments',
      desc: 'Main Event Highlight: team-wise distribution of professional sports equipments worth up to ₹25 lakhs across participating squads.',
      accent: 'text-amber bg-amber/15 border-amber/40',
      glow: 'rgba(255, 176, 0, 0.28)',
      featured: true,
    },
    {
      icon: Users,
      title: 'Leader-Approved Squads',
      desc: 'Create a squad or request to join using team codes. Team Leaders approve every join and leave request.',
      accent: 'text-orange bg-orange/15 border-orange/30',
      glow: 'rgba(255, 107, 26, 0.22)',
      featured: false,
    },
    {
      icon: QrCode,
      title: 'QR Team Pass',
      desc: 'Completed rosters (and valid 1-player solo entries) unlock a verified QR credential for instant gate entry.',
      accent: 'text-amber bg-amber/15 border-amber/30',
      glow: 'rgba(255, 176, 0, 0.22)',
      featured: false,
    },
    {
      icon: Utensils,
      title: 'Complimentary Meals',
      desc: 'Free food for all registered participants, featuring both vegetarian and non-vegetarian meals.',
      accent: 'text-emerald bg-emerald/15 border-emerald/30',
      glow: 'rgba(34, 197, 94, 0.22)',
      featured: false,
    },
  ];

  const filterTabs: Array<{ id: ArenaFilter; label: string; count: number }> = [
    { id: 'all', label: 'All Sports', count: sports.length },
    { id: 'outdoor', label: 'Outdoor', count: sports.filter((s) => s.category !== 'indoor').length },
    { id: 'indoor', label: 'Indoor', count: sports.filter((s) => s.category === 'indoor').length },
    { id: 'solo', label: 'Solo (1 Player)', count: sports.filter((s) => s.teamCapacity === 1).length },
  ];

  return (
    <div className="min-h-screen bg-navy overflow-x-hidden">
      {/* Live Top Scroll Progress Indicator */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-orange via-amber to-emerald origin-left z-[60] pointer-events-none"
      />

      <Navbar />

      {/* ─── INTERACTIVE 3D MOTION HERO ─── */}
      <section className="relative min-h-[88vh] lg:min-h-screen flex flex-col justify-center overflow-hidden pt-20 pb-8 sm:pb-10">
        <div className="absolute inset-0 z-0">
          <AnimatePresence mode="wait">
            <motion.img
              key={activeHeroImage}
              src={activeHeroImage}
              alt={activeSport ? activeSport.name : 'UBA Event Arena'}
              decoding="async"
              fetchPriority="high"
              initial={{ opacity: 0.35, scale: 1.03 }}
              animate={{ opacity: 0.9, scale: 1 }}
              exit={{ opacity: 0.35 }}
              transition={{ duration: 0.45 }}
              className="w-full h-full object-cover"
            />
          </AnimatePresence>
          {/* Balanced protective gradient (~15% deeper mask for crisp foreground legibility) */}
          <div className="absolute inset-0 bg-gradient-to-b from-navy/85 via-navy/65 to-navy" />
          <div className="absolute inset-0 bg-gradient-to-r from-navy/75 via-navy/35 to-navy/75" />
        </div>

        {/* Real-time 3D perspective arena grid, polyhedron core & orbital rings */}
        <ArenaBackdrop3D variant="hero" accent={activeSport?.teamCapacity === 1 ? 'emerald' : 'orange'} />

        {/* Subtle ambient corner glow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[2] pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 80% 25%, rgba(255,107,26,0.16), transparent 45%), radial-gradient(circle at 18% 75%, rgba(255,176,0,0.10), transparent 40%)',
          }}
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 w-full">
          <div className="max-w-4xl mx-auto text-center">
            {/* Club Identity & Main ₹25L Sports Equipments Highlight Badges */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="flex flex-wrap items-center justify-center gap-2.5 mb-3.5"
            >
              <div className="inline-flex flex-wrap items-center justify-center gap-2 bg-midnight/90 border border-orange/35 rounded-full px-3.5 py-1.5 shadow-lg shadow-black/30 backdrop-blur-md">
                <Sparkles className="w-3.5 h-3.5 text-amber animate-pulse" />
                <span className="text-orange text-[11px] sm:text-xs font-bold uppercase tracking-[0.18em]">
                  {eventSettings?.clubInfo?.split('—')[0]?.trim() || 'UBA Club'}
                </span>
                <span className="text-white/25 hidden sm:inline">•</span>
                <span className="text-gray-cool text-[11px] sm:text-xs font-medium hidden sm:inline">
                  {isOfficial ? 'Official Championship' : 'Official Event Title Coming Soon'}
                </span>
              </div>

              <a
                href="#equipments"
                className="inline-flex items-center gap-1.5 bg-gradient-to-r from-amber/20 via-orange/20 to-amber/20 border border-amber/50 hover:border-amber rounded-full px-3.5 py-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-amber shadow-lg shadow-amber/10 transition-colors"
              >
                <Trophy className="w-3.5 h-3.5 text-amber" />
                ₹25L Worth of Sports Equipments
              </a>
            </motion.div>

            {/* 3D Layered Editorial Headline */}
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.06 }}
              className="font-display font-bold uppercase leading-[0.9] tracking-tight drop-shadow-[0_12px_32px_rgba(0,0,0,0.6)]"
            >
              <span className="block text-5xl sm:text-6xl md:text-7xl lg:text-[84px] xl:text-[96px] text-white">
                {heroTopWord}
              </span>
              <span className="block text-5xl sm:text-6xl md:text-7xl lg:text-[84px] xl:text-[96px] gradient-text">
                {heroBottomWord}
              </span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.12 }}
              className="text-white/85 text-sm sm:text-base md:text-lg mt-3.5 sm:mt-4 max-w-2xl mx-auto leading-relaxed px-2"
            >
              {eventSettings?.eventDescription ||
                `A college-wide event organized by the UBA Club. Compete across ${sports.length} sports for team-wise allocation from ₹25 Lakhs worth of official sports equipments, complimentary meals, and verified QR entry.`}
            </motion.p>

            {/* Primary Actions */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.18 }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 mt-5 max-w-md sm:max-w-none mx-auto"
            >
              <Link
                to={activeSport ? `/register?sport=${activeSport.id}` : '/register'}
                className="btn-primary text-sm sm:text-base px-7 py-3 shadow-xl shadow-orange/25"
              >
                {activeSport ? `Register · ${activeSport.name}` : 'Register Now'}
                <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </Link>
              <Link
                to="/login"
                className="btn-secondary text-sm sm:text-base px-7 py-3 bg-navy/60 backdrop-blur-sm"
              >
                Student Login
              </Link>
              {whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-ghost text-sm sm:text-base px-6 py-3 border border-emerald/35 bg-emerald/15 text-white hover:bg-emerald/25 backdrop-blur-sm"
                >
                  <MessageCircle className="w-4 h-4 sm:w-5 sm:h-5 text-emerald" />
                  Join Official WhatsApp
                </a>
              )}
            </motion.div>

            {/* Countdown */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.24 }}
              className="mt-6 sm:mt-7"
            >
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-amber mb-2.5">
                <Calendar className="w-3.5 h-3.5" />
                THE COUNTDOWN BEGINS
              </div>
              <Countdown target={countdownTarget} />
              <div className="text-gray-cool/90 text-[11px] mt-2 tracking-wider uppercase">
                December 6, 2026 · IST (Asia/Kolkata)
              </div>
            </motion.div>

            {/* Real-Time Interactive Sport Switcher Bar */}
            {sports.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.3 }}
                className="mt-5 sm:mt-6 max-w-4xl mx-auto"
              >
                <div className="bg-midnight/95 border border-white/15 rounded-2xl p-2 shadow-2xl backdrop-blur-md">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x">
                    <button
                      type="button"
                      onClick={() => setActiveSport(null)}
                      className={`relative snap-start px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${!activeSport ? 'text-white' : 'text-gray-cool hover:text-white hover:bg-white/5'
                        }`}
                    >
                      {!activeSport && (
                        <motion.span
                          layoutId="hero-arena-pill"
                          transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                          className="absolute inset-0 bg-orange rounded-xl"
                        />
                      )}
                      <span className="relative z-10">All Arenas ({sports.length})</span>
                    </button>
                    {sports.map((sport) => {
                      const isActive = activeSport?.id === sport.id;
                      return (
                        <button
                          key={sport.id}
                          type="button"
                          onClick={() => setActiveSport(sport)}
                          className={`relative snap-start px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-semibold whitespace-nowrap transition-colors flex items-center gap-1.5 ${isActive ? 'text-white' : 'text-gray-cool hover:text-white hover:bg-white/5'
                            }`}
                        >
                          {isActive && (
                            <motion.span
                              layoutId="hero-arena-pill"
                              transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }}
                              className="absolute inset-0 bg-orange rounded-xl"
                            />
                          )}
                          <Dumbbell className="w-3.5 h-3.5 relative z-10" />
                          <span className="relative z-10">{sport.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <AnimatePresence mode="wait">
                    {activeSport && (
                      <motion.div
                        key={activeSport.id}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="mt-2 pt-2.5 border-t border-white/10 px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-xs text-left"
                      >
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="badge badge-orange text-[10px]">
                            {activeSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                          </span>
                          <span className="text-white font-semibold">{activeSport.name}</span>
                          <span className="text-gray-cool hidden sm:inline">— {activeSport.description}</span>
                        </div>
                        <div className="flex items-center gap-3 ml-auto">
                          <span className="text-amber font-semibold whitespace-nowrap">
                            {activeSport.teamCapacity === 1
                              ? 'Solo Valid (1 Player)'
                              : `Squad: ${activeSport.teamCapacity} Members`}
                          </span>
                          <Link
                            to={`/register?sport=${activeSport.id}`}
                            className="text-emerald font-semibold hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            Register <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        <a
          href="#about"
          aria-label="Scroll to event overview"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 hidden md:flex p-2 text-orange/80 hover:text-orange transition-colors animate-bounce"
        >
          <ChevronDown className="w-6 h-6" />
        </a>
      </section>

      {/* ─── MAIN FEATURED SECTION: ₹25 LAKHS WORTH OF SPORTS EQUIPMENTS & STATS ─── */}
      <section id="equipments" className="bg-midnight/95 border-y border-orange/25 py-8 sm:py-10 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 20% 50%, rgba(255,176,0,0.12), transparent 50%), radial-gradient(circle at 80% 50%, rgba(255,107,26,0.12), transparent 50%)',
          }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 space-y-6">
          {/* Primary Spotlight Card directly below Hero */}
          <Tilt3DCard maxTilt={3.5} scale={1.005} glowColor="rgba(255, 176, 0, 0.26)" className="rounded-2xl">
            <div
              className="rounded-2xl border-2 border-amber/45 p-5 sm:p-7 md:p-8 shadow-2xl shadow-black/50 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
              style={{
                background:
                  'radial-gradient(circle at top left, rgba(255,176,0,0.22), transparent 52%), radial-gradient(circle at bottom right, rgba(255,107,26,0.18), transparent 52%), linear-gradient(135deg, #0E1F33 0%, #07111F 100%)',
              }}
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <div
                  style={{ transform: 'translateZ(24px)' }}
                  className="px-5 py-4 rounded-2xl bg-navy/95 border-2 border-amber/50 text-center shadow-xl shadow-amber/15 flex-shrink-0"
                >
                  <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber">
                    Main Pool
                  </div>
                  <div className="font-display text-4xl sm:text-5xl font-bold gradient-text leading-none mt-0.5">
                    ₹25L
                  </div>
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber/15 border border-amber/35 text-amber text-[10px] sm:text-[11px] font-bold uppercase tracking-widest mb-2">
                    <Award className="w-3.5 h-3.5" /> Featured Event Benefit
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl md:text-4xl font-bold text-white uppercase tracking-tight leading-none">
                    ₹25 Lakhs Worth of <span className="gradient-text">Sports Equipments</span>
                  </h2>
                  <p className="text-gray-cool text-xs sm:text-sm mt-2 max-w-2xl leading-relaxed">
                    Official team-wise allocation of professional sports equipments worth up to ₹25 lakhs across all {sports.length} disciplines, plus complimentary vegetarian &amp; non-vegetarian meals for every registered athlete.
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 flex-shrink-0">
                <Link to="/register" className="btn-primary text-xs sm:text-sm px-6 py-3 whitespace-nowrap">
                  Register for Squad Allocation <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#sports"
                  className="btn-secondary text-xs sm:text-sm px-5 py-2.5 border-amber/40 text-amber hover:bg-amber/10 whitespace-nowrap"
                >
                  Explore {sports.length} Sports
                </a>
              </div>
            </div>
          </Tilt3DCard>

          {/* 4 Key Championship Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center pt-1">
            {[
              { value: '₹25L', label: 'Sports Equipments', accent: 'text-amber' },
              { value: `${sports.length}`, label: 'Official Sports', accent: 'text-orange' },
              { value: '1–11', label: 'Solo & Team Formats', accent: 'text-white' },
              { value: '100%', label: 'Free Meals & QR Gate', accent: 'text-emerald' },
            ].map((stat) => (
              <div key={stat.label} className="py-1.5 px-2 rounded-xl bg-navy/50 border border-white/10">
                <div className={`font-display text-2xl sm:text-3xl font-bold ${stat.accent}`}>{stat.value}</div>
                <div className="text-[11px] sm:text-xs text-gray-cool uppercase tracking-wider mt-0.5">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── EVENT OVERVIEW (Interactive 3D Tilt Pillars) ─── */}
      <section id="about" className="offscreen-section py-16 sm:py-20 bg-gradient-to-b from-navy to-midnight">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="text-center mb-10 sm:mb-14">
            <div className="text-orange text-xs font-bold uppercase tracking-[0.22em] mb-2">
              {eventSettings?.collegeName || 'Rajalakshmi Institute of Technology'}
            </div>
            <h2 className="section-title">About The UBA Event</h2>
            <p className="section-subtitle mx-auto">
              Organized by the UBA Club, bringing RIT students together with ₹25 lakhs worth of team-wise sports equipments, leader-approved squad formation, and verified QR gate passes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {highlightCards.map((card) => (
              <Tilt3DCard key={card.title} glowColor={card.glow} maxTilt={7} className="rounded-xl">
                <div
                  className={`card h-full flex flex-col justify-between transition-colors ${
                    card.featured
                      ? 'border-amber/45 bg-gradient-to-b from-amber/10 via-midnight to-midnight hover:border-amber'
                      : 'border-white/15 hover:border-orange/45'
                  }`}
                >
                  <div>
                    <div
                      style={{ transform: 'translateZ(20px)' }}
                      className={`w-12 h-12 rounded-xl border flex items-center justify-center mb-4 ${card.accent}`}
                    >
                      <card.icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-white font-display text-xl uppercase tracking-wide mb-1.5">
                      {card.title}
                    </h3>
                    <p className="text-gray-cool text-sm leading-relaxed">{card.desc}</p>
                  </div>
                </div>
              </Tilt3DCard>
            ))}
          </div>
        </div>
      </section>

      {/* ─── INTERACTIVE SPORTS ARENA DISCOVERY ─── */}
      <section id="sports" className="offscreen-section py-16 sm:py-24 bg-midnight border-y border-white/5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
            <div>
              <div className="text-orange text-xs font-bold uppercase tracking-[0.22em] mb-2">
                {sports.length} Official Arenas
              </div>
              <h2 className="section-title">Select Your Arena</h2>
              <p className="section-subtitle">
                Filter outdoor, indoor, or solo 1-player events. Tap any sport to inspect squad size and jump right into registration.
              </p>
            </div>

            {/* Real-time Category Filter Tabs */}
            <div className="flex items-center gap-1.5 bg-navy/90 border border-white/10 rounded-xl p-1.5 overflow-x-auto no-scrollbar self-start lg:self-auto max-w-full">
              {filterTabs.map((tab) => {
                const selected = arenaFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setArenaFilter(tab.id)}
                    className={`relative px-3.5 py-2 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${selected ? 'text-white' : 'text-gray-cool hover:text-white'
                      }`}
                  >
                    {selected && (
                      <motion.span
                        layoutId="arena-filter-pill"
                        transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                        className="absolute inset-0 bg-orange rounded-lg"
                      />
                    )}
                    <span className="relative z-10">
                      {tab.label} <span className="opacity-75">({tab.count})</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Selected Sport Inspector Banner */}
          <AnimatePresence mode="wait">
            {activeSport && (
              <motion.div
                key={activeSport.id}
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="mb-6 p-4 sm:p-5 rounded-2xl bg-navy/90 border border-orange/40 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <img
                    src={optimizeImageUrl(activeSport.imageUrl, 240)}
                    alt={activeSport.name}
                    className="w-16 h-16 rounded-xl object-cover border border-white/15 flex-shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-2xl font-bold text-white uppercase">
                        {activeSport.name}
                      </h3>
                      <span className="badge badge-orange text-[10px]">
                        {activeSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                      </span>
                      <span className={`badge ${activeSport.teamCapacity === 1 ? 'badge-green' : 'badge-amber'} text-[10px]`}>
                        {activeSport.teamCapacity === 1
                          ? '1 Player Solo Valid'
                          : `${activeSport.teamCapacity} Players / Team`}
                      </span>
                    </div>
                    <p className="text-gray-cool text-xs sm:text-sm mt-1">
                      {activeSport.description}
                      {activeSport.equipmentRequirements ? ` · Kit: ${activeSport.equipmentRequirements}` : ''}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveSport(null)}
                    className="btn-ghost text-xs py-2.5 px-3 border border-white/10"
                  >
                    Clear
                  </button>
                  <Link
                    to={`/register?sport=${activeSport.id}`}
                    className="btn-primary text-xs sm:text-sm py-2.5 px-5"
                  >
                    Register for {activeSport.name} <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {filteredSports.map((sport) => {
              const isSelected = activeSport?.id === sport.id;
              return (
                <Tilt3DCard key={sport.id} maxTilt={8} className="rounded-xl">
                  <button
                    type="button"
                    onClick={() => setActiveSport(sport)}
                    className={`w-full text-left relative group rounded-xl overflow-hidden aspect-[4/4] sm:aspect-[4/5] border-2 transition-colors duration-200 active:scale-[0.98] ${isSelected
                        ? 'border-orange shadow-xl shadow-orange/25 ring-2 ring-orange/35'
                        : 'border-white/10 hover:border-orange/60'
                      }`}
                  >
                    <img
                      src={optimizeImageUrl(sport.imageUrl, 480)}
                      alt={sport.name}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = DEFAULT_HERO_BG;
                      }}
                      className="w-full h-full object-cover md:group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-navy/95 via-navy/35 to-transparent" />
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-navy/90 border border-white/15 text-[10px] sm:text-[11px] font-semibold ${sport.teamCapacity === 1 ? 'text-emerald' : 'text-amber'
                          }`}
                      >
                        <Users className="w-3 h-3 text-orange" />
                        {sport.teamCapacity === 1 ? '1 Player' : `${sport.teamCapacity} Players`}
                      </span>
                      <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-navy/85 border border-white/10 text-[9px] uppercase tracking-wider text-gray-cool">
                        {sport.category === 'indoor' ? 'Indoor' : 'Outdoor'}
                      </span>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white uppercase tracking-wide leading-tight">
                        {sport.name}
                      </h3>
                      <p className="text-gray-cool text-[11px] sm:text-xs mt-1 line-clamp-2">
                        {sport.description}
                      </p>
                    </div>
                  </button>
                </Tilt3DCard>
              );
            })}
          </div>
        </div>
      </section>

      {/* ─── REWARDS & INTERACTIVE 3D DIGITAL PASS ─── */}
      <section id="rewards" className="offscreen-section py-16 sm:py-24 bg-navy">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid lg:grid-cols-2 gap-10 sm:gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-amber/15 border border-amber/30 text-amber text-xs font-bold uppercase tracking-wider mb-4">
                Participant Benefits
              </div>
              <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-bold text-white uppercase leading-tight mb-6">
                Built for Every <span className="gradient-text">Team &amp; Athlete</span>
              </h2>
              <div className="space-y-3.5">
                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-xl bg-midnight border border-amber/35 hover:border-amber transition-colors">
                  <div className="w-10 h-10 bg-amber/15 border border-amber/40 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Award className="w-5 h-5 text-amber" />
                  </div>
                  <div>
                    <div className="text-white font-semibold text-sm sm:text-base">
                      Sports Equipments Worth up to ₹25 Lakhs
                    </div>
                    <p className="text-gray-cool text-xs sm:text-sm mt-1 leading-relaxed">
                      Team-wise distribution of professional sports equipments across the UBA Event. Complete your squad roster (or solo 1-player entry) to qualify for verified entry.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-xl bg-midnight border border-white/10 hover:border-emerald/35 transition-colors">
                  <div className="w-10 h-10 bg-emerald/15 border border-emerald/30 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Utensils className="w-5 h-5 text-emerald" />
                  </div>
                  <div>
                    <div className="text-white font-semibold text-sm sm:text-base">
                      Free Food for All Participants
                    </div>
                    <p className="text-gray-cool text-xs sm:text-sm mt-1 leading-relaxed">
                      Complimentary meals provided for all registered participants, featuring both vegetarian and non-vegetarian options.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-4 p-4 sm:p-5 rounded-xl bg-midnight border border-white/10 hover:border-amber/35 transition-colors">
                  <div className="w-10 h-10 bg-amber/15 border border-amber/30 rounded-lg flex items-center justify-center flex-shrink-0">
                    <ShieldCheck className="w-5 h-5 text-amber" />
                  </div>
                  <div>
                    <div className="text-white font-semibold text-sm sm:text-base">
                      Leader-Approved Teams &amp; Verified QR Credentials
                    </div>
                    <p className="text-gray-cool text-xs sm:text-sm mt-1 leading-relaxed">
                      Switch sports freely while unassigned. Team Leaders approve every join and leave request before unlocking the official digital QR gate pass.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Interactive 3D Floating Dual-Sided Holographic Pass */}
            <div style={{ perspective: 1400 }}>
              <Tilt3DCard maxTilt={9} glowColor="rgba(255, 176, 0, 0.25)" className="rounded-3xl">
                <motion.div
                  animate={{ rotateY: passFlipped ? 180 : 0 }}
                  transition={{ type: 'spring', stiffness: 160, damping: 20 }}
                  style={{ transformStyle: 'preserve-3d' }}
                  className="relative"
                >
                  {/* FRONT FACE */}
                  <div
                    className="relative rounded-3xl border-2 border-orange/35 p-6 sm:p-8 overflow-hidden shadow-2xl shadow-black/50"
                    style={{
                      backfaceVisibility: 'hidden',
                      background:
                        'radial-gradient(circle at top right, rgba(255,107,26,0.22), transparent 52%), radial-gradient(circle at bottom left, rgba(34,197,94,0.12), transparent 48%), linear-gradient(155deg, #0E1F33 0%, #07111F 100%)',
                    }}
                  >
                    {/* Pass Mode Interactive Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-6 pb-4 border-b border-white/10">
                      <div className="flex items-center gap-2 text-xs text-amber font-bold uppercase tracking-wider">
                        <Layers className="w-4 h-4" /> Interactive 3D Pass
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="inline-flex bg-navy/90 border border-white/10 rounded-lg p-0.5 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={() => setPassMode('team')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${passMode === 'team' ? 'bg-orange text-white' : 'text-gray-cool hover:text-white'
                              }`}
                          >
                            Team Squad
                          </button>
                          <button
                            type="button"
                            onClick={() => setPassMode('solo')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${passMode === 'solo' ? 'bg-emerald text-white' : 'text-gray-cool hover:text-white'
                              }`}
                          >
                            Solo (1)
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPassFlipped(true)}
                          className="p-1.5 rounded-lg bg-white/5 hover:bg-orange/20 border border-white/15 text-gray-cool hover:text-orange transition-colors"
                          title="Flip 3D Pass to Verification Specs"
                          aria-label="Flip 3D Pass"
                        >
                          <Rotate3d className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Raised 3D Inner Display */}
                    <div style={{ transform: 'translateZ(26px)' }} className="text-center">
                      <div className="text-xs font-bold uppercase tracking-[0.28em] text-amber mb-1.5">
                        Team-Wise Equipment Pool
                      </div>
                      <div className="font-display text-6xl sm:text-7xl font-bold gradient-text leading-none">
                        ₹25L
                      </div>
                      <div className="font-display text-xl sm:text-2xl font-bold text-white uppercase tracking-wider mt-1.5">
                        Worth of Sports Equipments
                      </div>

                      <div className="mt-5 p-4 rounded-2xl bg-navy/85 border border-white/15 text-left flex items-center justify-between gap-4">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-gray-cool">
                            {passMode === 'team' ? 'Example Squad · Cricket / Handball' : 'Example Solo · Athletics / Skating'}
                          </div>
                          <div className="text-white font-display text-lg uppercase mt-0.5">
                            {passMode === 'team' ? 'Leader-Verified Roster' : '1-Person Valid Entry'}
                          </div>
                          <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald font-semibold mt-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {passMode === 'team'
                              ? 'QR Unlocked When All Slots Fill'
                              : 'QR Unlocked Immediately'}
                          </div>
                        </div>
                        <div className="w-14 h-14 rounded-xl bg-white/95 text-navy flex items-center justify-center flex-shrink-0 shadow-lg">
                          {passMode === 'team' ? <QrCode className="w-9 h-9" /> : <UserCheck className="w-8 h-8 text-emerald-700" />}
                        </div>
                      </div>

                      <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                        <Link to="/register" className="btn-primary text-sm flex-1 px-6 py-3">
                          Register Your Account <ArrowRight className="w-4 h-4" />
                        </Link>
                        <Link to="/login" className="btn-secondary text-sm px-5 py-3">
                          Portal Login
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* BACK FACE */}
                  <div
                    className="absolute inset-0 rounded-3xl border-2 border-emerald/40 p-6 sm:p-8 overflow-hidden shadow-2xl shadow-black/50 flex flex-col justify-between"
                    style={{
                      backfaceVisibility: 'hidden',
                      transform: 'rotateY(180deg)',
                      background:
                        'radial-gradient(circle at top left, rgba(34,197,94,0.20), transparent 55%), linear-gradient(155deg, #0E1F33 0%, #07111F 100%)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 pb-4 border-b border-white/10">
                      <div className="flex items-center gap-2 text-xs text-emerald font-bold uppercase tracking-wider">
                        <ShieldCheck className="w-4 h-4" /> Pass Security Specs
                      </div>
                      <button
                        type="button"
                        onClick={() => setPassFlipped(false)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-emerald/20 border border-white/15 text-xs text-white transition-colors"
                      >
                        <Rotate3d className="w-3.5 h-3.5 text-emerald" /> Front View
                      </button>
                    </div>

                    <div className="space-y-3 text-left my-auto py-4">
                      {[
                        { label: 'Credential Format', value: 'Non-PII QR Token (v1)', tone: 'text-white' },
                        { label: 'Join / Leave Control', value: 'Team Leader Permission', tone: 'text-amber' },
                        { label: 'Sport Switch Rule', value: 'Unrestricted While Unassigned', tone: 'text-emerald' },
                        { label: 'Gate Verification', value: 'Real-Time Camera + PNG Upload', tone: 'text-orange' },
                      ].map((spec) => (
                        <div key={spec.label} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-navy/85 border border-white/10 text-xs">
                          <span className="text-gray-cool">{spec.label}</span>
                          <span className={`font-semibold ${spec.tone}`}>{spec.value}</span>
                        </div>
                      ))}
                    </div>

                    <Link to="/register" className="btn-primary text-sm w-full py-3">
                      Claim Your Pass Now <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </motion.div>
              </Tilt3DCard>
            </div>
          </div>
        </div>
      </section>

      {/* ─── FOOTER ─── */}
      <footer className="bg-midnight border-t border-white/10 py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
            <div className="md:col-span-2">
              <div className="mb-3">
                <BrandLogos variant="footer" />
              </div>
              <p className="text-gray-cool text-sm leading-relaxed max-w-md">
                {eventSettings?.clubInfo ||
                  'UBA Club — Rajalakshmi Institute of Technology, Chennai.'}
              </p>
            </div>

            <div>
              <div className="text-white font-semibold text-sm uppercase tracking-wider mb-3">
                Navigation
              </div>
              <div className="flex flex-col gap-2 text-sm">
                <Link to="/register" className="text-gray-cool hover:text-orange transition-colors py-0.5">
                  Student Registration
                </Link>
                <Link to="/login" className="text-gray-cool hover:text-orange transition-colors py-0.5">
                  Student Login
                </Link>
                <a href="/#sports" className="text-gray-cool hover:text-orange transition-colors py-0.5">
                  Sports Categories
                </a>
                <Link to="/admin/login" className="text-gray-cool hover:text-orange transition-colors py-0.5">
                  Admin Portal
                </Link>
              </div>
            </div>

            <div>
              <div className="text-white font-semibold text-sm uppercase tracking-wider mb-3">
                Contact Info
              </div>
              <div className="flex flex-col gap-2 text-sm text-gray-cool">
                <span>{eventSettings?.collegeName || 'Rajalakshmi Institute of Technology'}</span>
                {eventSettings?.contactEmail && (
                  <a
                    href={`mailto:${eventSettings.contactEmail}`}
                    className="hover:text-orange transition-colors"
                  >
                    {eventSettings.contactEmail}
                  </a>
                )}
                {eventSettings?.contactPhone && <span>{eventSettings.contactPhone}</span>}
                {whatsappLink && (
                  <a
                    href={whatsappLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald hover:underline"
                  >
                    Official WhatsApp Group
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-cool">
            <div>© 2026 UBA Club. All rights reserved.</div>
            <div>Official Event Platform · {eventSettings?.collegeName || 'RIT Chennai'}</div>
          </div>
        </div>
      </footer>
    </div>
  );
}
