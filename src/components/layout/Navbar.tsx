import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, LogIn, UserPlus, LayoutDashboard, LogOut, Shield } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useAppStore } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';
import { MagneticWrap } from '../ui/MotionPrimitives';
import toast from 'react-hot-toast';

const SECTION_LINKS = [
  { id: 'about', label: 'Overview' },
  { id: 'sports', label: 'Sports' },
  { id: 'rewards', label: 'Benefits & Pass' },
] as const;

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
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

    const targets = SECTION_LINKS.map((s) => document.getElementById(s.id)).filter(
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
    setMenuOpen(false);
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
      await signOut(auth);
      toast.success('Signed out successfully');
      navigate('/');
    } catch {
      toast.error('Sign out failed');
    }
  };

  const solidBar = location.pathname !== '/' || scrolled || menuOpen;

  return (
    <motion.nav
      aria-label="Primary navigation"
      className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-200 ${
        solidBar
          ? 'bg-forest/95 backdrop-blur-xl border-b border-gold/30 shadow-lg shadow-charcoal/20'
          : 'bg-gradient-to-b from-forest-deep/95 via-forest-deep/70 to-transparent'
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
                setMenuOpen(false);
                if (location.pathname === '/') {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              aria-label="RETRO 26 Home"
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
                  className="inline-flex items-center gap-2 border border-gold/60 bg-white/10 hover:bg-white/20 text-cream font-semibold text-xs lg:text-sm py-2 px-3.5 lg:px-4 rounded-xl transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  {isAdmin ? <Shield className="w-4 h-4 text-gold" /> : <LayoutDashboard className="w-4 h-4 text-gold" />}
                  {isAdmin ? 'Admin Console' : 'Dashboard'}
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-cream/80 hover:text-white hover:bg-white/10 font-medium text-xs lg:text-sm py-2 px-3 rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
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
                    className="border-2 border-cream/75 bg-forest-deep/55 hover:bg-white/15 active:scale-[0.98] text-cream font-semibold text-xs lg:text-sm py-2 px-4 rounded-2xl inline-flex items-center gap-1.5 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                  >
                    <LogIn className="w-4 h-4" />
                    Login
                  </Link>
                </MagneticWrap>
                <MagneticWrap strength={3}>
                  <Link
                    to="/register"
                    className="bg-gold hover:bg-[#d6ab56] active:scale-[0.98] text-forest-deep font-bold text-xs lg:text-sm py-2 px-4 lg:px-5 rounded-2xl inline-flex items-center gap-1.5 border border-gold shadow-md shadow-charcoal/20 transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
                  >
                    <UserPlus className="w-4 h-4" />
                    Register
                  </Link>
                </MagneticWrap>
              </>
            )}
          </div>

          {/* Mobile Hamburger */}
          <button
            type="button"
            className="md:hidden p-2.5 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg text-cream/90 hover:text-white hover:bg-white/10 flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="md:hidden fixed inset-x-0 top-16 bottom-0 bg-forest-deep/80 backdrop-blur-md z-40"
              aria-hidden="true"
            />
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="md:hidden relative z-50 bg-forest border-b border-gold/30 shadow-2xl shadow-charcoal/40 overflow-hidden"
            >
              <div className="px-4 py-4 flex flex-col gap-1.5">
                {SECTION_LINKS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSectionNav(item.id)}
                    className="text-left text-cream/90 hover:text-white hover:bg-white/10 px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors"
                  >
                    {item.label}
                  </button>
                ))}
                <div className="border-t border-white/15 pt-3 mt-1 flex flex-col gap-2.5">
                  {user ? (
                    <>
                      <Link
                        to={isAdmin ? '/admin' : '/dashboard'}
                        className="inline-flex items-center justify-center gap-2 border border-gold/60 bg-white/10 text-cream font-semibold text-sm w-full py-2.5 rounded-xl"
                        onClick={() => setMenuOpen(false)}
                      >
                        {isAdmin ? <Shield className="w-4 h-4 text-gold" /> : <LayoutDashboard className="w-4 h-4 text-gold" />}
                        {isAdmin ? 'Admin Console' : 'Student Dashboard'}
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          handleLogout();
                          setMenuOpen(false);
                        }}
                        className="text-cream/85 hover:bg-white/10 text-sm w-full py-2.5 rounded-xl inline-flex items-center justify-center gap-2 font-medium"
                      >
                        <LogOut className="w-4 h-4" /> Sign Out
                      </button>
                    </>
                  ) : (
                    <>
                      <Link
                        to="/login"
                        className="inline-flex items-center justify-center gap-2 border-2 border-cream/75 bg-forest-deep/55 text-cream hover:bg-white/10 font-semibold text-sm w-full py-2.5 rounded-2xl"
                        onClick={() => setMenuOpen(false)}
                      >
                        <LogIn className="w-4 h-4" /> Student Login
                      </Link>
                      <Link
                        to="/register"
                        className="inline-flex items-center justify-center gap-2 bg-gold hover:bg-[#d6ab56] text-forest-deep font-bold text-sm w-full py-2.5 rounded-2xl border border-gold shadow-sm"
                        onClick={() => setMenuOpen(false)}
                      >
                        <UserPlus className="w-4 h-4" /> Register
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </motion.nav>
  );
}
