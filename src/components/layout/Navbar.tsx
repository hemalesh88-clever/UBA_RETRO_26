import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  SignIn,
  UserPlus,
  SquaresFour,
  SignOut,
  ShieldCheck,
  Compass,
  Trophy,
  Medal,
  CalendarBlank,
} from '@phosphor-icons/react';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';
import ThemeToggle from '../ui/ThemeToggle';
import toast from 'react-hot-toast';

const SECTION_LINKS = [
  { id: 'sports', label: 'Sports' },
  { id: 'partner', label: 'Partner' },
  { id: 'schedule', label: 'Programme' },
  { id: 'rewards', label: 'Pass & Rules' },
] as const;

const MOBILE_SECTION_LINKS = [
  { id: 'sports', label: 'Sports', icon: Trophy },
  { id: 'partner', label: 'Partner', icon: Compass },
  { id: 'schedule', label: 'Programme', icon: CalendarBlank },
  { id: 'rewards', label: 'Pass', icon: Medal },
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
  const navTextTone = solidBar ? 'auto' : 'light';

  return (
    <>
      <motion.nav
        aria-label="Primary navigation"
        className={`fixed top-0 left-0 right-0 z-50 safe-area-top transition-all duration-300 ${
          solidBar
            ? 'glass-surface border-x-0 border-t-0 shadow-theme-md text-charcoal'
            : 'bg-gradient-to-b from-[#0B0F14]/90 via-[#0B0F14]/50 to-transparent text-[#FFF4E8]'
        }`}
        initial={{ y: -80 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      >
      {solidBar && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 luminous-divider opacity-80" />
      )}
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
              className="flex items-center min-w-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <BrandLogos variant="navbar" showEventTitle={false} textTone={navTextTone} />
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
                  className={`relative py-1.5 transition-colors text-xs lg:text-sm font-medium whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded ${
                    activeSection
                      ? solidBar
                        ? 'text-brand-ink font-semibold'
                        : 'text-brand-light font-semibold'
                      : solidBar
                      ? 'text-charcoal-muted hover:text-charcoal'
                      : 'text-[#FFF4E8]/85 hover:text-white'
                  }`}
                >
                  {item.label}
                  {activeSection && (
                    <motion.span
                      layoutId="navbar-active-underline"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-brand via-brand-light to-brand-amber rounded-full shadow-[0_0_8px_rgba(255,106,0,0.45)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right: Theme Toggle BEFORE Auth / Portal Actions */}
          <div className="hidden md:flex items-center justify-end gap-2 lg:gap-2.5 md:justify-self-end flex-shrink-0">
            <ThemeToggle tone={solidBar ? 'auto' : 'dark-surface'} className="w-10 h-10 min-w-[40px] min-h-[40px]" />

            {user ? (
              <>
                <Link
                  to={isAdmin ? '/admin' : '/dashboard'}
                  className={`inline-flex items-center gap-2 font-semibold text-xs lg:text-sm py-2 px-4 rounded-full transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    solidBar
                      ? 'border border-brand/55 bg-brand-highlight hover:bg-brand-surfaceHover text-brand-ink'
                      : 'border border-brand-light/60 bg-white/10 hover:bg-white/20 text-[#FFF4E8]'
                  }`}
                >
                  {isAdmin ? <ShieldCheck className="w-4 h-4 text-brand" /> : <SquaresFour className="w-4 h-4 text-brand" />}
                  {isAdmin ? 'Admin Console' : 'Dashboard'}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className={`font-medium text-xs lg:text-sm py-2 px-3.5 rounded-full inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    solidBar
                      ? 'text-charcoal-muted hover:text-charcoal hover:bg-brand-highlight'
                      : 'text-[#FFF4E8]/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <SignOut className="w-4 h-4" />
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className={`active:scale-[0.98] font-semibold text-xs lg:text-sm py-2 px-4 rounded-full inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    solidBar
                      ? 'border border-stone-dark bg-cream-elevated hover:bg-brand-highlight hover:border-brand text-charcoal'
                      : 'border-2 border-[#FFF4E8]/75 bg-[#0B0F14]/55 hover:bg-white/15 text-[#FFF4E8]'
                  }`}
                >
                  <SignIn className="w-4 h-4" />
                  Login
                </Link>
                <Link
                  to="/register"
                  style={{ backgroundImage: 'linear-gradient(135deg, #FF6A00 0%, #E65100 100%)' }}
                  className="hover:brightness-110 hover:shadow-theme-glow-strong active:scale-[0.98] text-white font-bold text-xs lg:text-sm py-2 px-4 lg:px-5 rounded-full inline-flex items-center gap-1.5 border border-brand-light/35 shadow-theme-accent transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
                >
                  <UserPlus className="w-4 h-4" />
                  Register
                </Link>
              </>
            )}
          </div>

          {/* Mobile Right Theme Toggle BEFORE Circular Controls */}
          <div className="md:hidden flex items-center gap-1.5 flex-shrink-0">
            <ThemeToggle tone={solidBar ? 'auto' : 'dark-surface'} className="w-10 h-10 min-w-[40px] min-h-[40px]" />

            {user ? (
              <>
                <Link
                  to={isAdmin ? '/admin' : '/dashboard'}
                  aria-label={isAdmin ? 'Admin Console' : 'Participant Dashboard'}
                  title={isAdmin ? 'Admin Console' : 'Participant Dashboard'}
                  className={`w-10 h-10 inline-flex items-center justify-center rounded-full border active:scale-[0.97] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    solidBar
                      ? 'border-brand/55 bg-brand-highlight hover:bg-brand-surfaceHover text-brand-ink'
                      : 'border-brand-light/60 bg-white/10 hover:bg-white/20 text-brand-light'
                  }`}
                >
                  {isAdmin ? <ShieldCheck className="w-[18px] h-[18px]" /> : <SquaresFour className="w-[18px] h-[18px]" />}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign Out"
                  title="Sign Out"
                  className={`w-10 h-10 inline-flex items-center justify-center rounded-full border active:scale-[0.97] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    solidBar
                      ? 'border-stone-dark bg-cream-elevated hover:bg-brand-highlight text-charcoal'
                      : 'border-[#FFF4E8]/35 bg-[#0B0F14]/45 hover:bg-white/15 text-[#FFF4E8]'
                  }`}
                >
                  <SignOut className="w-[18px] h-[18px]" />
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  aria-label="Participant Login"
                  title="Participant Login"
                  className={`w-10 h-10 inline-flex items-center justify-center rounded-full border active:scale-[0.97] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                    solidBar
                      ? 'border-stone-dark bg-cream-elevated hover:bg-brand-highlight text-charcoal'
                      : 'border-2 border-[#FFF4E8]/75 bg-[#0B0F14]/55 hover:bg-white/15 text-[#FFF4E8]'
                  }`}
                >
                  <SignIn className="w-[18px] h-[18px]" />
                </Link>
                <Link
                  to="/register"
                  aria-label="Register"
                  title="Register"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-full bg-brand hover:bg-brand-deep active:scale-[0.97] text-white shadow-theme-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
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
          className="md:hidden fixed bottom-0 inset-x-0 z-40 glass-surface border-x-0 border-b-0 pt-1.5 safe-area-bottom shadow-theme-lg"
        >
          <div className="grid grid-cols-4 min-h-[52px] max-w-md mx-auto">
            {MOBILE_SECTION_LINKS.map((item) => {
              const Icon = item.icon;
              const activeSection = activeSectionId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSectionNav(item.id)}
                  aria-current={activeSection ? 'location' : undefined}
                  className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset ${
                    activeSection ? 'text-brand-ink font-semibold' : 'text-charcoal-muted hover:text-charcoal'
                  }`}
                >
                  {activeSection && (
                    <motion.span
                      layoutId="mobile-bottom-active-bar"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute top-0 inset-x-4 h-0.5 bg-brand rounded-full"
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
