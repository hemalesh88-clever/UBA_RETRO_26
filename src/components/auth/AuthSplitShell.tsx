import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, QrCode, ShieldCheck, UserCheck, Utensils } from 'lucide-react';
import BrandLogos from '../ui/BrandLogos';
import PortalStage3D from '../three/PortalStage3D';
import ThemeToggle from '../ui/ThemeToggle';
import { type SportData, useAppStore } from '../../store/appStore';
import {
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportImage,
} from '../../utils/helpers';
import { AuthShowcaseContext } from './authShowcaseContext';

const EASE_TWIN = [0.4, 0, 0.2, 1] as const;

/**
 * Persistent full-screen 50/50 Auth Layout:
 * - Zero top header navbar; clickable RETRO logo in the showcase & mobile bar redirects to `/`.
 * - Switching between `/login` and `/register` glides the 50% showcase and 50% form panels smoothly.
 */
export function AuthSplitLayout() {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const { eventSettings, sports } = useAppStore();
  const [selectedSport, setSelectedSport] = useState<SportData | null>(null);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const isLogin = location.pathname !== '/register';

  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const activeSports = getPublicActiveSports(sports);
  const activeShowcaseSport = !isLogin ? selectedSport : null;
  const bgSrc = getSportImage(activeShowcaseSport || activeSports[0] || { id: 'cricket', name: 'Cricket' }, 1400);

  const panelTransition = prefersReducedMotion
    ? { duration: 0 }
    : { duration: 0.44, ease: EASE_TWIN };

  return (
    <AuthShowcaseContext.Provider value={{ selectedSport, setSelectedSport }}>
      <div className="min-h-screen w-full bg-cream relative overflow-x-clip">
        <PortalStage3D
          accent={activeShowcaseSport?.teamCapacity === 1 ? 'emerald' : 'orange'}
          showCanvas={false}
        />

        {/* Desktop floating top-right Theme Toggle */}
        <div className="hidden lg:block fixed top-5 right-5 z-40">
          <ThemeToggle />
        </div>

        {/* Mobile/Tablet compact top logo banner (clicks redirect to landing page) */}
        <div className="lg:hidden sticky top-0 z-30 bg-cream-surface/95 backdrop-blur-md text-charcoal px-4 py-3 rounded-b-[28px] border-b border-stone shadow-theme-md flex items-center justify-between gap-3">
          <Link
            to="/"
            aria-label="Return to Landing Page"
            className="inline-flex items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <BrandLogos variant="navbar" showEventTitle={false} />
          </Link>
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="text-xs font-semibold text-charcoal-muted hover:text-brand-ink inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-1.5 rounded-xl hover:bg-brand-highlight transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </Link>
            <ThemeToggle className="w-10 h-10 min-w-[40px] min-h-[40px]" />
          </div>
        </div>

        <div className="relative z-10 w-full min-h-[calc(100vh-64px)] lg:min-h-screen flex flex-col lg:block">
          {/* Desktop 50% Dark Obsidian Showcase Panel — glides x: 0% <-> 100% */}
          <motion.aside
            aria-label="Event showcase"
            initial={false}
            animate={{ x: isDesktop ? (isLogin ? '0%' : '100%') : '0%' }}
            transition={panelTransition}
            className="hidden lg:flex lg:w-1/2 lg:min-h-full lg:absolute lg:left-0 lg:top-0 lg:bottom-0 z-20 overflow-hidden bg-shell-deep text-shell-ink"
          >
            <div className="relative w-full h-full flex overflow-hidden">
              <motion.img
                key={bgSrc}
                src={bgSrc}
                alt={activeShowcaseSport?.name || eventTitle}
                initial={{ opacity: 0.45, scale: 1.04 }}
                animate={{ opacity: 0.65, scale: 1 }}
                transition={{ duration: 0.5 }}
                className="absolute inset-0 w-full h-full object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-br from-[#0B0F14]/82 via-[#151C26]/58 to-[#25160B]/85" />

              <div className="relative z-10 flex flex-col items-center justify-center text-center p-10 xl:p-12 w-full">
                {/* Clickable brand logo -> Landing Page */}
                <Link
                  to="/"
                  aria-label="Return to RETRO Landing Page"
                  title="Go to Home Page"
                  className="inline-flex items-center justify-center p-2.5 mb-7 rounded-2xl hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
                >
                  <BrandLogos variant="navbar" showEventTitle={false} textTone="light" />
                </Link>

                {/* Centered showcase copy */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={isLogin ? 'login-copy' : `register-copy-${activeShowcaseSport?.id || 'default'}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -12 }}
                    transition={{ duration: 0.28, ease: EASE_TWIN }}
                    className="max-w-md mx-auto flex flex-col items-center"
                  >
                    <div className="text-brand-light text-xs font-bold uppercase tracking-[0.22em] mb-2">
                      {isLogin
                        ? `${eventTitle} · Participant Portal`
                        : activeShowcaseSport
                        ? `${activeShowcaseSport.name} · ${activeShowcaseSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}`
                        : `${eventTitle} · Registration`}
                    </div>

                    <h2 className="font-display text-4xl xl:text-5xl font-bold text-[#FFF4E8] uppercase leading-[0.96] mb-3">
                      {isLogin ? (
                        <>
                          Your Arena <span className="text-brand-light">Awaits</span>
                        </>
                      ) : activeShowcaseSport ? (
                        <>
                          {activeShowcaseSport.name}{' '}
                          <span className="text-brand-light">Entry</span>
                        </>
                      ) : (
                        <>
                          Compete with <span className="text-brand-light">Pride</span>
                        </>
                      )}
                    </h2>

                    <p className="text-[#FFF4E8]/85 text-sm leading-relaxed max-w-sm">
                      {isLogin
                        ? 'Access your personal dashboard, choose your sport & meal option, and open your Virtual QR E-Pass.'
                        : activeShowcaseSport
                        ? activeShowcaseSport.description
                        : 'Complete your personal & academic profile, select your sport, and unlock your Virtual QR E-Pass.'}
                    </p>

                    {activeShowcaseSport ? (
                      <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-shell-surface/85 border border-brand-light/45 text-xs font-semibold text-[#FFF4E8]">
                        <UserCheck className="w-3.5 h-3.5 text-brand-light" />
                        <span>Individual Registration</span>
                      </div>
                    ) : (
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-shell-surface/85 border border-brand-light/35 text-[11px] font-semibold text-[#FFF4E8]">
                          <UserCheck className="w-3.5 h-3.5 text-brand-light" /> Individual Entry
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-shell-surface/85 border border-brand-light/35 text-[11px] font-semibold text-[#FFF4E8]">
                          <Utensils className="w-3.5 h-3.5 text-brand-light" /> Veg &amp; Non-Veg Meal
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-shell-surface/85 border border-brand-light/35 text-[11px] font-semibold text-[#FFF4E8]">
                          <QrCode className="w-3.5 h-3.5 text-brand-light" /> Virtual E-Pass
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-shell-surface/85 border border-brand-light/35 text-[11px] font-semibold text-[#FFF4E8]">
                          <ShieldCheck className="w-3.5 h-3.5 text-brand-light" /> Any Email Domain
                        </span>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="mt-8 pt-4 border-t border-white/15 text-xs text-[#FFF4E8]/75">
                  {eventSettings?.clubInfo || 'RETRO Event Operations'}
                </div>
              </div>
            </div>
          </motion.aside>

          {/* 50% Heritage Cream Form Panel — glides symmetrically x: 0% <-> -100% on lg+ */}
          <motion.main
            aria-label="Authentication form"
            initial={false}
            animate={{ x: isDesktop ? (isLogin ? '0%' : '-100%') : '0%' }}
            transition={panelTransition}
            className="w-full lg:w-1/2 lg:min-h-screen lg:ml-auto z-10 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-4 sm:py-5 bg-cream"
          >
            <div className={`w-full my-auto ${isLogin ? 'max-w-[400px]' : 'max-w-[460px]'}`}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={isLogin ? 'form-login' : 'form-register'}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease: EASE_TWIN }}
                >
                  <Outlet />
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.main>
        </div>
      </div>
    </AuthShowcaseContext.Provider>
  );
}

export default AuthSplitLayout;
