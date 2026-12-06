import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, BuildingOffice } from '@phosphor-icons/react';
import BrandLogos from '../ui/BrandLogos';
import RetroLogo from '../ui/RetroLogo';
import ThemeToggle from '../ui/ThemeToggle';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import { PARTNER_STORE_IMAGE } from '../../data/partnerShowcase';
import { type SportData, useAppStore } from '../../store/appStore';
import {
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportImage,
} from '../../utils/helpers';
import { AuthShowcaseContext } from './authShowcaseContext';

// Matches RIT Digital Twin AuthLayout easing & timing choreography
const EASE_TWIN = [0.4, 0, 0.2, 1] as const;

function useIsDesktopLg(): boolean {
  const [isDesktop, setIsDesktop] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(min-width: 1024px)');
    const update = () => setIsDesktop(mq.matches);
    update();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  return isDesktop;
}

/**
 * Symmetric 50/50 Animated Auth Layout for Sign In and Sign Up (inspired by RIT Digital Twin):
 * - Sign In (`/login`): Saravana Stores showcase on LEFT half, form card on RIGHT half.
 * - Sign Up (`/register`): Brand showcase smoothly glides to RIGHT half (`x: '100%'`),
 *   form panel glides symmetrically to LEFT half (`x: '-100%'`).
 * - Mobile/Tablet (< lg) & Reduced Motion: Clean stacked layout without horizontal sliding.
 */
export function AuthSplitLayout() {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const isDesktopLg = useIsDesktopLg();
  const { eventSettings, sports } = useAppStore();
  const [selectedSport, setSelectedSport] = useState<SportData | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const prevPathRef = useRef(location.pathname);

  const isLogin = location.pathname !== '/register';
  const enableSplitGlide = isDesktopLg && !prefersReducedMotion;

  useEffect(() => {
    if (prevPathRef.current === location.pathname) return;
    prevPathRef.current = location.pathname;
    const focusTimer = window.setTimeout(() => {
      const container = mainRef.current;
      if (!container) return;
      const heading = container.querySelector<HTMLElement>('h1, h2');
      if (heading) {
        if (!heading.hasAttribute('tabindex')) {
          heading.setAttribute('tabindex', '-1');
        }
        heading.focus({ preventScroll: true });
      }
    }, 60);
    return () => window.clearTimeout(focusTimer);
  }, [location.pathname]);

  const panelVariants = {
    login: {
      x: 0,
      transition: { duration: enableSplitGlide ? 0.4 : 0, ease: EASE_TWIN },
    },
    signup: {
      x: enableSplitGlide ? '100%' : 0,
      transition: { duration: enableSplitGlide ? 0.4 : 0, ease: EASE_TWIN },
    },
  };

  const formPanelVariants = {
    login: {
      x: 0,
      transition: { duration: enableSplitGlide ? 0.4 : 0, ease: EASE_TWIN },
    },
    signup: {
      x: enableSplitGlide ? '-100%' : 0,
      transition: { duration: enableSplitGlide ? 0.4 : 0, ease: EASE_TWIN },
    },
  };

  const textVariants = {
    initial: prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 15 },
    animate: {
      opacity: 1,
      y: 0,
      transition: prefersReducedMotion
        ? { duration: 0 }
        : { delay: isDesktopLg ? 0.15 : 0.05, duration: 0.3, ease: EASE_TWIN },
    },
    exit: prefersReducedMotion
      ? { opacity: 1, y: 0 }
      : { opacity: 0, y: -15, transition: { duration: 0.15, ease: EASE_TWIN } },
  };

  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const activeSports = getPublicActiveSports(sports);
  const activeShowcaseSport = !isLogin ? selectedSport : null;
  const fallbackBg = getSportImage(
    activeShowcaseSport || activeSports[0] || { id: 'cricket', name: 'Cricket' },
    1400
  );

  return (
    <AuthShowcaseContext.Provider value={{ selectedSport, setSelectedSport }}>
      <div className="viewport-dynamic w-full bg-cream relative overflow-x-clip">
        {/* Desktop floating top-right Theme Toggle */}
        <div className="hidden lg:block fixed top-5 right-5 z-40">
          <ThemeToggle />
        </div>

        {/* Mobile/Tablet compact top bar */}
        <div className="lg:hidden sticky top-0 z-30 bg-cream-surface/95 backdrop-blur-md text-charcoal px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-3 rounded-b-[24px] border-b border-stone shadow-theme-md flex items-center justify-between gap-3">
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

        <div className="relative z-10 w-full viewport-auth-main overflow-x-clip flex flex-col lg:block">
          {/* Desktop Brand Panel (50%): Glides symmetrically LEFT (/login) <-> RIGHT (/register) */}
          <motion.aside
            aria-label="Saravana Stores event partner showcase"
            data-testid="auth-store-showcase"
            data-auth-mode={isLogin ? 'login' : 'signup'}
            initial={false}
            animate={isLogin ? 'login' : 'signup'}
            variants={panelVariants}
            style={{ willChange: enableSplitGlide ? 'transform' : undefined }}
            className={`hidden lg:flex lg:w-1/2 lg:min-h-full lg:fixed lg:inset-y-0 lg:left-0 z-20 overflow-hidden bg-shell-deep text-shell-ink shadow-theme-lg ${
              isLogin ? 'border-r border-stone/30' : 'border-l border-stone/30'
            }`}
          >
            <div className="relative w-full h-full flex flex-col justify-between overflow-hidden">
              <img
                src={PARTNER_STORE_IMAGE.src}
                alt={PARTNER_STORE_IMAGE.alt}
                width={PARTNER_STORE_IMAGE.width}
                height={PARTNER_STORE_IMAGE.height}
                loading="eager"
                fetchPriority="high"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = fallbackBg;
                }}
                style={{ objectPosition: 'center 22%' }}
                className="absolute inset-0 w-full h-full object-cover"
              />

              {/* Subtle sky-corner tint + compact bottom scrim leaving both roof and ground Saravana Stores signage clear */}
              <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#0B0F14]/50 to-transparent" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[34%] bg-gradient-to-t from-[#0B0F14]/95 via-[#0B0F14]/78 to-transparent" />

              {/* Top-left Home Brand Pill (tucked in sky corner away from building facade) */}
              <div className="relative z-10 p-6 xl:p-7 flex items-center justify-between">
                <Link
                  to="/"
                  aria-label="Return to RETRO Landing Page"
                  title="Go to Home Page"
                  className="inline-flex items-center px-3.5 py-2 rounded-2xl bg-[#0B0F14]/78 hover:bg-[#0B0F14]/90 border border-white/15 backdrop-blur-md shadow-theme-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-light"
                >
                  <BrandLogos variant="compact" textTone="light" />
                </Link>
              </div>

              {/* Compact Bottom-anchored Partner & Portal Caption */}
              <div className="relative z-10 px-6 pb-6 pt-3 xl:px-8 xl:pb-7">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={isLogin ? 'login-copy' : `register-copy-${activeShowcaseSport?.id || 'default'}`}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    variants={textVariants}
                    className="max-w-lg space-y-1.5"
                  >
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#151C26]/88 border border-brand-light/35 backdrop-blur-sm text-brand-light text-[10px] font-bold uppercase tracking-[0.16em]">
                      <RetroLogo size={16} decorative className="w-4 h-4 rounded-full" />
                      <span>Saravana Stores · Official Event Partner</span>
                    </div>

                    <h2 className="font-display text-3xl xl:text-4xl font-bold text-[#FFF4E8] uppercase leading-[0.98]">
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

                    <p className="text-[#FFF4E8]/90 text-xs xl:text-sm leading-relaxed">
                      {isLogin
                        ? `Access your ${eventTitle} participant portal, select your official sport and meal, and open your Unique QR Pass.`
                        : activeShowcaseSport
                        ? activeShowcaseSport.description
                        : `Create your ${eventTitle} participant account in seconds, customize your profile, and unlock your Unique QR Pass.`}
                    </p>
                  </motion.div>
                </AnimatePresence>

                <div className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#FFF4E8]/80">
                  <span>{eventSettings?.clubInfo || RETRO_OFFICIAL_IDENTITY.officialEventTitle}</span>
                  <span className="font-semibold text-brand-light">
                    {RETRO_OFFICIAL_IDENTITY.officialEventDateShort}
                  </span>
                </div>
              </div>
            </div>
          </motion.aside>

          {/* Form Panel (Desktop 50% glides RIGHT <-> LEFT cleanly) / Mobile full width */}
          <motion.main
            ref={mainRef}
            aria-label="Authentication form"
            data-testid="auth-form-panel"
            data-auth-mode={isLogin ? 'login' : 'signup'}
            initial={false}
            animate={isLogin ? 'login' : 'signup'}
            variants={formPanelVariants}
            style={{ willChange: enableSplitGlide ? 'transform' : undefined }}
            className="w-full lg:w-1/2 viewport-dynamic lg:ml-auto z-10 flex flex-col items-center justify-start lg:justify-center px-4 sm:px-6 lg:px-8 pt-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] lg:py-6 bg-cream"
          >
            {/* Mobile/Tablet compact Company Store Image Banner — taller visual prominence, minimal gaps */}
            <div
              data-testid="auth-mobile-store-banner"
              className={`lg:hidden w-full mx-auto mb-3 ${isLogin ? 'max-w-[400px]' : 'max-w-[460px]'}`}
            >
              <div className="relative h-48 sm:h-56 w-full rounded-2xl overflow-hidden border border-stone shadow-theme-md bg-shell-deep">
                <img
                  src={PARTNER_STORE_IMAGE.src}
                  alt={PARTNER_STORE_IMAGE.alt}
                  width={PARTNER_STORE_IMAGE.width}
                  height={PARTNER_STORE_IMAGE.height}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = fallbackBg;
                  }}
                  style={{ objectPosition: 'center 34%' }}
                  className="w-full h-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0B0F14]/95 via-[#0B0F14]/65 to-transparent" />
                <div className="absolute bottom-2.5 left-3.5 right-3.5 flex items-center justify-between gap-2 text-[#FFF4E8]">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-light drop-shadow-sm">
                    <BuildingOffice weight="duotone" className="w-3.5 h-3.5" /> Saravana Stores
                  </span>
                  <span className="text-[11px] font-semibold text-[#FFF4E8] drop-shadow-sm">
                    Official Event Partner
                  </span>
                </div>
              </div>
            </div>

            <div className={`w-full mx-auto lg:my-auto ${isLogin ? 'max-w-[400px]' : 'max-w-[460px]'}`}>
              <motion.div
                key={isLogin ? 'form-login' : 'form-register'}
                initial={
                  prefersReducedMotion
                    ? false
                    : { opacity: 0, y: isDesktopLg ? 8 : 6, scale: 0.99 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  duration: prefersReducedMotion ? 0 : 0.28,
                  delay: enableSplitGlide ? 0.12 : 0,
                  ease: EASE_TWIN,
                }}
              >
                <Outlet />
              </motion.div>
            </div>
          </motion.main>
        </div>
      </div>
    </AuthShowcaseContext.Provider>
  );
}

export default AuthSplitLayout;
