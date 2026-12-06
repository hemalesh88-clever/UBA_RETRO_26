import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  SquaresFour,
  Compass,
  SlidersHorizontal,
  SignOut,
  List,
  X,
  IdentificationCard,
  UserPlus,
  Users,
  UserCircle,
  type Icon,
} from '@phosphor-icons/react';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import { getSportName, scrollPortalToTop } from '../../utils/helpers';
import BrandLogos from '../ui/BrandLogos';
import BackToTop from '../ui/BackToTop';
import ThemeToggle from '../ui/ThemeToggle';
import MobileBottomNav, { type MobileBottomNavItem } from './MobileBottomNav';

interface NavItem {
  path: string;
  icon: Icon;
  label: string;
  end?: boolean;
}

const isStudentNavActive = (currentPath: string, path: string, end?: boolean): boolean => {
  if (path === '/squads') {
    return (
      currentPath.startsWith('/squads') ||
      currentPath.startsWith('/join-team') ||
      currentPath.startsWith('/create-team')
    );
  }
  if (path === '/my-team') {
    return currentPath.startsWith('/my-team') || currentPath.startsWith('/team-qr');
  }
  return end ? currentPath === path : currentPath.startsWith(path);
};

const STUDENT_BOTTOM_NAV_SPECS: NavItem[] = [
  { path: '/dashboard', icon: SquaresFour, label: 'Overview', end: true },
  { path: '/sports', icon: Compass, label: 'Sports' },
  { path: '/squads', icon: UserPlus, label: 'Squads' },
  { path: '/my-team', icon: Users, label: 'My Team' },
  { path: '/profile', icon: IdentificationCard, label: 'E-Pass' },
];

const studentNavGroups: Array<{ section: string; items: NavItem[] }> = [
  {
    section: 'Overview',
    items: [{ path: '/dashboard', icon: SquaresFour, label: 'Overview', end: true }],
  },
  {
    section: 'Sports & Squads',
    items: [
      { path: '/sports', icon: Compass, label: 'Discover Sports' },
      { path: '/squads', icon: UserPlus, label: 'Join / Create Team' },
      { path: '/my-team', icon: Users, label: 'My Team' },
    ],
  },
  {
    section: 'Pass & Account',
    items: [
      { path: '/profile', icon: IdentificationCard, label: 'My Profile & E-Pass' },
      { path: '/settings', icon: SlidersHorizontal, label: 'Settings' },
    ],
  },
];

interface StudentSidebarProps {
  currentPath: string;
  onNavigate?: () => void;
  navIdPrefix: string;
}

function StudentSidebarContent({
  currentPath,
  onNavigate,
  navIdPrefix,
}: StudentSidebarProps) {
  return (
    <>
      <Link
        to="/dashboard"
        onClick={() => {
          scrollPortalToTop();
          onNavigate?.();
        }}
        aria-label="Participant Portal Home"
        className="flex items-center px-4 h-16 border-b border-stone hover:bg-brand-highlight/60 transition-colors flex-shrink-0"
      >
        <BrandLogos variant="sidebar" />
      </Link>

      <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto" aria-label="Participant portal navigation">
        {studentNavGroups.map((group) => (
          <div key={group.section}>
            <div className="text-[10px] font-bold text-brand-ink uppercase tracking-[0.2em] px-3.5 mb-1.5">
              {group.section}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isStudentNavActive(currentPath, item.path, item.end);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={() => {
                      scrollPortalToTop();
                      onNavigate?.();
                    }}
                    className={`relative admin-sidebar-item py-2.5 ${active ? 'text-brand-ink font-semibold' : ''}`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`${navIdPrefix}-active-pill`}
                        transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                        className="absolute inset-0 rounded-xl bg-brand-highlight border-l-2 border-brand shadow-theme-sm"
                      />
                    )}
                    <item.icon
                      weight={active ? 'duotone' : 'regular'}
                      className={`w-[18px] h-[18px] flex-shrink-0 relative z-10 transition-colors ${active ? 'text-brand' : ''}`}
                    />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </>
  );
}

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profilePopoverRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, studentProfile, sports } = useAppStore();
  const eventTitle = RETRO_OFFICIAL_IDENTITY.primaryBrand;

  useEffect(() => {
    if (!profileOpen && !sidebarOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profilePopoverRef.current && !profilePopoverRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen, sidebarOpen]);

  const handleLogout = async () => {
    setProfileOpen(false);
    clearLocalSessionId(user?.uid);
    await signOut(auth);
    navigate('/');
  };

  const sportLabel = getSportName(studentProfile?.selectedSport, sports);

  const mobileBottomItems: MobileBottomNavItem[] = STUDENT_BOTTOM_NAV_SPECS.map((item) => ({
    kind: 'link',
    key: item.path,
    to: item.path,
    label: item.label,
    icon: item.icon,
    active: isStudentNavActive(location.pathname, item.path, item.end),
    onClick: () => {
      scrollPortalToTop();
      setProfileOpen(false);
      setSidebarOpen(false);
    },
  }));

  return (
    <div className="viewport-dynamic participant-workspace-bg text-charcoal flex relative overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-forest focus:text-cream focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Fixed Sidebar — Theme-Aware Heritage Surface */}
      <aside className="hidden md:flex flex-col w-60 bg-cream-surface/95 backdrop-blur-sm text-charcoal border-r border-stone fixed inset-y-0 left-0 z-30 shadow-elevation-floating">
        <StudentSidebarContent
          currentPath={location.pathname}
          navIdPrefix="student-desktop-sidebar"
        />
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-40 md:hidden backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="fixed inset-y-0 left-0 w-64 viewport-dynamic max-h-[100dvh] overflow-y-auto overscroll-contain safe-area-top safe-area-bottom bg-cream-surface text-charcoal border-r border-stone z-50 md:hidden flex flex-col shadow-theme-lg"
            >
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="absolute top-3 right-2.5 w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-charcoal-muted hover:text-charcoal hover:bg-brand-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                aria-label="Close sidebar"
              >
                <X className="w-5 h-5" />
              </button>
              <StudentSidebarContent
                currentPath={location.pathname}
                onNavigate={() => setSidebarOpen(false)}
                navIdPrefix="student-mobile-sidebar"
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="relative z-10 flex-1 md:ml-60 flex flex-col viewport-dynamic min-w-0">
        <header className="sticky top-0 z-30 glass-surface border-x-0 border-t-0 safe-area-top px-3 sm:px-5 md:px-6 min-h-14 py-1.5 flex items-center justify-between gap-2 shadow-theme-sm">
          <div className="flex items-center gap-1.5 min-w-0 md:hidden">
            <button
              type="button"
              className="w-10 h-10 min-w-[40px] min-h-[40px] rounded-full text-charcoal-muted hover:text-brand-ink hover:bg-brand-highlight active:scale-[0.95] inline-flex items-center justify-center flex-shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <List className="w-5 h-5" />
            </button>
            <Link
              to="/dashboard"
              onClick={() => {
                scrollPortalToTop();
                setProfileOpen(false);
                setSidebarOpen(false);
              }}
              aria-label={`${eventTitle} Participant Dashboard Home`}
              className="inline-flex items-center gap-2 min-w-0 min-h-[40px] px-2 -ml-1 rounded-xl hover:bg-brand-highlight/70 active:scale-[0.97] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <BrandLogos variant="compact" />
            </Link>
          </div>

          <div className="flex-1 min-w-0" />

          {/* Right Circular Icon Controls: Theme Toggle + Profile Popover */}
          <div className="flex items-center gap-2 flex-shrink-0" ref={profilePopoverRef}>
            <ThemeToggle className="w-10 h-10 min-w-[40px] min-h-[40px]" />

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-label="Participant Profile Details"
                aria-expanded={profileOpen}
                title="Participant Profile"
                className={`w-10 h-10 rounded-full border inline-flex items-center justify-center transition-all shadow-theme-sm hover:scale-[1.04] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
                  profileOpen
                    ? 'bg-brand text-white border-brand ring-2 ring-brand/25'
                    : 'bg-cream-elevated border-stone-dark text-charcoal hover:border-brand hover:bg-brand-highlight'
                }`}
              >
                <UserCircle weight={profileOpen ? 'duotone' : 'regular'} className="w-[20px] h-[20px]" />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 mt-2 w-[min(18rem,calc(100vw-1.5rem))] floating-surface border-stone-dark p-4 z-50"
                  >
                    <div className="flex items-center gap-3 pb-3 border-b border-stone">
                      <div className="w-10 h-10 rounded-full bg-brand text-white flex items-center justify-center flex-shrink-0 font-bold text-sm shadow-theme-accent">
                        {(studentProfile?.name || user?.displayName || user?.email || 'P')
                          .charAt(0)
                          .toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-charcoal truncate">
                          {studentProfile?.name || user?.displayName || 'Participant'}
                        </div>
                        <div className="text-xs text-charcoal-muted truncate">
                          {studentProfile?.email || user?.email || 'No email on file'}
                        </div>
                      </div>
                    </div>

                    <div className="py-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-charcoal-muted">Phone</span>
                        <span className="font-semibold text-charcoal tabular-nums truncate">
                          {studentProfile?.mobile || 'Not added'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-charcoal-muted">Sport</span>
                        <span className="font-semibold text-forest truncate">
                          {sportLabel}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-stone flex flex-col gap-1.5">
                      <Link
                        to="/profile"
                        onClick={() => {
                          scrollPortalToTop();
                          setProfileOpen(false);
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-brand-highlight/60 hover:bg-brand-surfaceHover text-charcoal text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <IdentificationCard className="w-3.5 h-3.5 text-brand" /> My Profile &amp; E-Pass
                      </Link>
                      <Link
                        to="/settings"
                        onClick={() => {
                          scrollPortalToTop();
                          setProfileOpen(false);
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-brand-highlight/60 hover:bg-brand-surfaceHover text-charcoal text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5 text-brand" /> Settings
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full py-2 px-3 rounded-xl bg-[#EF4444]/10 hover:bg-[#EF4444]/20 text-terracotta-dark text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <SignOut className="w-3.5 h-3.5" /> Sign Out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-3 sm:p-5 md:p-6 safe-area-mobile-main w-full max-w-7xl mx-auto min-w-0 overflow-x-clip focus:outline-none">{children}</main>
      </div>
      <MobileBottomNav
        items={mobileBottomItems}
        ariaLabel="Participant mobile navigation"
        layoutId="student-mobile-bottom-active-bar"
        testId="student-mobile-bottom-nav"
      />
      <BackToTop hasMobileBottomNav />
    </div>
  );
}
