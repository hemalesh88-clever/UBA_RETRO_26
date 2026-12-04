import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  LogIn,
  UserPlus,
  LayoutDashboard,
  LogOut,
  Shield,
  Compass,
  Trophy,
  Award,
  CalendarClock,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';
import { MagneticWrap } from '../ui/MotionPrimitives';
import toast from 'react-hot-toast';

const SECTION_LINKS = [
  { id: 'about', label: 'Overview' },
  { id: 'sports', label: 'Sports' },
  { id: 'rewards', label: 'Benefits & Pass' },
] as const;

const MOBILE_SECTION_LINKS = [
  { id: 'about', label: 'Overview', icon: Compass },
  { id: 'sports', label: 'Sports', icon: Trophy },
  { id: 'rewards', label: 'Benefits', icon: Award },
  { id: 'schedule', label: 'Timeline', icon: CalendarClock },
] as const;

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const { user, isAdmin } = useAppStore();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Scroll-spy for animated active navigation underline when on '/'
  useEffect(() => {
    if (location.pathname !== '/') {
      return;
    }

    const targets = MOBILE_SECTION_LINKS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 180) {
          setActiveSectionId(null);
          return;
        }
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSectionId(visible[0].target.id);
        }
      },
      { rootMargin: '-28% 0px -50% 0px', threshold: [0.05, 0.25, 0.5] }
    );

    targets.forEach((el) => observer.observe(el));

    const handleTopReset = () => {
      if (window.scrollY < 180) setActiveSectionId(null);
    };
    window.addEventListener('scroll', handleTopReset, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleTopReset);
    };
  }, [location.pathname]);

  const handleSectionNav = (sectionId: string) => {
    const scrollToTarget = () => {
      const el = document.getElementById(sectionId);
      if (el) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      }
    };

    if (location.pathname !== '/') {
      navigate(`/#${sectionId}`);
      setTimeout(scrollToTarget, 140);
      return;
    }
    scrollToTarget();
  };

  const handleLogout = async () => {
    try {
      clearLocalSessionId(user?.uid);
      await signOut(auth);
      toast.success('Signed out successfully');
      navigate('/');
    } catch {
      toast.error('Sign out failed');
    }
  };

  const solidBar = location.pathname !== '/' || scrolled;

  return (
    <>
      <motion.nav
        aria-label="Primary navigation"
        className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-200 ${
          solidBar
            ? 'bg-forest/95 backdrop-blur-xl border-b border-gold/30 shadow-lg shadow-charcoal/20'
            : 'bg-gradient-to-b from-forest/75 via-forest/40 to-transparent'
        }`}
        initial={{ y: -80 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex md:grid md:grid-cols-[1fr_auto_1fr] items-center justify-between h-16 md:h-[72px] gap-3">
          {/* Left: Brand Lockup */}
          <div className="flex items-center min-w-0 md:justify-self-start">
            <Link
              to="/"
              onClick={() => {
                if (location.pathname === '/') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              aria-label="RETRO Home"
              className="flex items-center min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            >
              <BrandLogos variant="navbar" showEventTitle={false} />
            </Link>
          </div>

          {/* Center: Navigation Links (Centered with smooth scroll-spy underline) */}
          <div className="hidden md:flex items-center justify-center gap-6 lg:gap-8 md:justify-self-center">
            {SECTION_LINKS.map((item) => {
              const activeSection =
                location.pathname === '/' &&
                (activeSectionId === item.id || (!activeSectionId && location.hash === `#${item.id}`));
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSectionId(item.id);
                    handleSectionNav(item.id);
                  }}
                  className={`relative py-1.5 transition-colors text-xs lg:text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold rounded ${
                    activeSection ? 'text-gold' : 'text-cream/85 hover:text-white'
                  }`}
                >
                  {item.label}
                  {activeSection && (
                    <motion.span
                      layoutId="navbar-active-underline"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-gold rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Auth / Portal Actions (No vertical divider bar) */}
          <div className="hidden md:flex items-center justify-end gap-2.5 lg:gap-3 md:justify-self-end flex-shrink-0">
            {user ? (
              <>
                <Link
                  to={isAdmin ? '/admin' : '/dashboard'}
                  className="inline-flex items-center gap-2 border border-gold/60 bg-white/10 hover:bg-white/20 text-cream font-semibold text-xs lg:text-sm py-2 px-4 rounded-full transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  {isAdmin ? <Shield className="w-4 h-4 text-gold" /> : <LayoutDashboard className="w-4 h-4 text-gold" />}
                  {isAdmin ? 'Admin Console' : 'Dashboard'}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-cream/80 hover:text-white hover:bg-white/10 font-medium text-xs lg:text-sm py-2 px-3.5 rounded-full inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  <LogOut className="w-4 h-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <MagneticWrap strength={3}>
                  <Link
                    to="/login"
                    className="border-2 border-cream/75 bg-forest-deep/55 hover:bg-white/15 active:scale-[0.98] text-cream font-semibold text-xs lg:text-sm py-2 px-4 rounded-full inline-flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                  >
                    <LogIn className="w-4 h-4" />
                    Login
                  </Link>
                </MagneticWrap>
                <MagneticWrap strength={3}>
                  <Link
                    to="/register"
                    className="bg-gold hover:bg-[#d6ab56] active:scale-[0.98] text-forest-deep font-bold text-xs lg:text-sm py-2 px-4 lg:px-5 rounded-full inline-flex items-center gap-1.5 border border-gold shadow-md shadow-charcoal/20 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
                  >
                    <UserPlus className="w-4 h-4" />
                    Register
                  </Link>
                </MagneticWrap>
              </>
            )}
          </div>

          {/* Mobile Direct Circular Auth Icon Buttons */}
          <div className="md:hidden flex items-center gap-2 flex-shrink-0">
            {user ? (
              <>
                <Link
                  to={isAdmin ? '/admin' : '/dashboard'}
                  aria-label={isAdmin ? 'Admin Console' : 'Student Dashboard'}
                  title={isAdmin ? 'Admin Console' : 'Student Dashboard'}
                  className="w-10 h-10 inline-flex items-center justify-center rounded-full border border-gold/60 bg-white/10 hover:bg-white/20 active:scale-[0.97] text-gold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  {isAdmin ? <Shield className="w-[18px] h-[18px]" /> : <LayoutDashboard className="w-[18px] h-[18px]" />}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign Out"
                  title="Sign Out"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-full border border-cream/35 bg-forest-deep/45 hover:bg-white/15 active:scale-[0.97] text-cream transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  <LogOut className="w-[18px] h-[18px]" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  aria-label="Participant Login"
                  title="Participant Login"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-full border-2 border-cream/75 bg-forest-deep/55 hover:bg-white/15 active:scale-[0.97] text-cream transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  <LogIn className="w-[18px] h-[18px]" />
                </Link>
                <Link
                  to="/register"
                  aria-label="Register"
                  title="Register"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-full bg-gold hover:bg-[#d6ab56] active:scale-[0.97] text-forest-deep border border-gold shadow-md shadow-charcoal/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
                >
                  <UserPlus className="w-[18px] h-[18px]" />
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
      </motion.nav>

      {/* Mobile Bottom Navigation Bar on Landing Page */}
      {location.pathname === '/' && (
        <nav
          aria-label="Mobile section navigation"
          data-testid="landing-mobile-bottom-nav"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-forest/95 backdrop-blur-xl border-t border-gold/30 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_28px_rgba(11,36,25,0.32)]"
        >
          <div className="grid grid-cols-4 h-16 max-w-md mx-auto">
            {MOBILE_SECTION_LINKS.map((item) => {
              const Icon = item.icon;
              const activeSection = activeSectionId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSectionNav(item.id)}
                  aria-current={activeSection ? 'location' : undefined}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-inset ${
                    activeSection ? 'text-gold font-semibold' : 'text-cream/90 hover:text-white'
                  }`}
                >
                  {activeSection && (
                    <motion.span
                      layoutId="mobile-bottom-active-bar"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute top-0 inset-x-4 h-0.5 bg-gold rounded-full"
                    />
                  )}
                  <Icon className="w-4 h-4" />
                  <span className="text-[11px] leading-none">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
}
