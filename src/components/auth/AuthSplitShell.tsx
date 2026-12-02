import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, QrCode, ShieldCheck, UserCheck, Utensils } from 'lucide-react';
import BrandLogos from '../ui/BrandLogos';
import PortalStage3D from '../three/PortalStage3D';
import { type SportData, useAppStore } from '../../store/appStore';
import {
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportImage,
} from '../../utils/helpers';
import { AuthShowcaseContext } from './authShowcaseContext';

const EASE_TWIN = [0.4, 0, 0.2, 1] as const;

/**
 * Persistent full-screen 50/50 Auth Layout modeled after RIT Digital Twin's sliding split:
 * - Zero top header navbar; clickable RIT + UBA logo in the showcase & mobile bar redirects to `/`.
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

        {/* Mobile/Tablet compact top logo banner (clicks redirect to landing page) */}
        <div className="lg:hidden sticky top-0 z-30 bg-forest text-cream px-4 py-3 rounded-b-[28px] border-b border-gold/40 shadow-md flex items-center justify-between gap-3">
          <Link
            to="/"
            aria-label="Return to Landing Page"
            className="inline-flex items-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          >
            <BrandLogos variant="navbar" showEventTitle={false} />
          </Link>
          <Link
            to="/"
            className="text-xs font-medium text-cream/85 hover:text-gold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Home
          </Link>
        </div>

        <div className="relative z-10 w-full min-h-[calc(100vh-64px)] lg:min-h-screen flex flex-col lg:block">
          {/* Desktop 50% Forest Showcase Panel — glides x: 0% <-> 100% */}
          <motion.aside
            aria-label="Event showcase"
            initial={false}
            animate={{ x: isDesktop ? (isLogin ? '0%' : '100%') : '0%' }}
            transition={panelTransition}
            className="hidden lg:flex lg:w-1/2 lg:min-h-full lg:absolute lg:left-0 lg:top-0 lg:bottom-0 z-20 overflow-hidden bg-forest"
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
              <div className="absolute inset-0 bg-gradient-to-br from-forest/70 via-forest/48 to-forest/75" />

              <div className="relative z-10 flex flex-col items-center justify-center text-center p-10 xl:p-12 w-full">
                {/* Clickable institutional logo -> Landing Page */}
                <Link
                  to="/"
                  aria-label="Return to RETRO 26 Landing Page"
                  title="Go to Home Page"
                  className="inline-flex items-center justify-center p-2.5 mb-7 rounded-2xl hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
                >
                  <BrandLogos variant="navbar" showEventTitle={false} />
                </Link>

                {/* Centered showcase copy aligned with RIT Digital Twin */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={isLogin ? 'login-copy' : `register-copy-${activeShowcaseSport?.id || 'default'}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -12 }}
                    transition={{ duration: 0.28, ease: EASE_TWIN }}
                    className="max-w-md mx-auto flex flex-col items-center"
                  >
                    <div className="text-gold text-xs font-bold uppercase tracking-[0.22em] mb-2">
                      {isLogin
                        ? `${eventTitle} · Student Portal`
                        : activeShowcaseSport
                        ? `${activeShowcaseSport.name} · ${activeShowcaseSport.category === 'indoor' ? 'Indoor' : 'Outdoor'}`
                        : `${eventTitle} · Registration`}
                    </div>

                    <h2 className="font-display text-4xl xl:text-5xl font-bold text-cream uppercase leading-[0.96] mb-3">
                      {isLogin ? (
                        <>
                          Your Arena <span className="text-gold">Awaits</span>
                        </>
                      ) : activeShowcaseSport ? (
                        <>
                          {activeShowcaseSport.name}{' '}
                          <span className="text-gold">Entry</span>
                        </>
                      ) : (
                        <>
                          Compete with <span className="text-gold">Pride</span>
                        </>
                      )}
                    </h2>

                    <p className="text-cream/85 text-sm leading-relaxed max-w-sm">
                      {isLogin
                        ? 'Access your personal dashboard, choose your sport & meal option, and open your Virtual QR E-Pass.'
                        : activeShowcaseSport
                        ? activeShowcaseSport.description
                        : 'Complete your personal & academic profile, select your sport, and unlock your Virtual QR E-Pass.'}
                    </p>

                    {activeShowcaseSport ? (
                      <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-forest-deep/75 border border-gold/45 text-xs font-semibold text-cream">
                        <UserCheck className="w-3.5 h-3.5 text-gold" />
                        <span>Individual Registration</span>
                      </div>
                    ) : (
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-deep/75 border border-gold/35 text-[11px] font-semibold text-cream">
                          <UserCheck className="w-3.5 h-3.5 text-gold" /> Individual Entry
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-deep/75 border border-gold/35 text-[11px] font-semibold text-cream">
                          <Utensils className="w-3.5 h-3.5 text-gold" /> Veg &amp; Non-Veg Meal
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-deep/75 border border-gold/35 text-[11px] font-semibold text-cream">
                          <QrCode className="w-3.5 h-3.5 text-gold" /> Virtual E-Pass
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-forest-deep/75 border border-gold/35 text-[11px] font-semibold text-cream">
                          <ShieldCheck className="w-3.5 h-3.5 text-gold" /> Verified RIT Login
                        </span>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                <div className="mt-8 pt-4 border-t border-white/15 text-xs text-cream/70">
                  {eventSettings?.clubInfo || 'UBA Club · Rajalakshmi Institute of Technology'}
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
