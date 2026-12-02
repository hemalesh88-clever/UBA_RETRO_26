import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Users,
  Trophy,
  QrCode,
  Settings,
  FileBarChart,
  LogOut,
  Menu,
  X,
  Shield,
  Dumbbell,
  UserCircle2,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { clearLocalSessionId } from '../../lib/firestore';
import { useAppStore } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';
import BackToTop from '../ui/BackToTop';
import PortalStage3D from '../three/PortalStage3D';
import toast from 'react-hot-toast';

interface NavItem {
  path: string;
  icon: LucideIcon;
  label: string;
  end?: boolean;
}

const navGroups: Array<{ section: string; items: NavItem[] }> = [
  {
    section: 'Overview',
    items: [{ path: '/admin', icon: LayoutDashboard, label: 'Overview', end: true }],
  },
  {
    section: 'Operations',
    items: [
      { path: '/admin/sports', icon: Dumbbell, label: 'Sports' },
      { path: '/admin/students', icon: Users, label: 'Students' },
      { path: '/admin/teams', icon: Trophy, label: 'Teams' },
      { path: '/admin/scanner', icon: QrCode, label: 'QR Scanner' },
    ],
  },
  {
    section: 'Governance',
    items: [
      { path: '/admin/reports', icon: FileBarChart, label: 'Reports & Exports' },
      { path: '/admin/settings', icon: SlidersHorizontal, label: 'Event Settings' },
    ],
  },
];

interface SidebarContentProps {
  currentPath: string;
  onNavigate?: () => void;
  navIdPrefix: string;
}

function SidebarContent({
  currentPath,
  onNavigate,
  navIdPrefix,
}: SidebarContentProps) {
  const isActive = (path: string, end?: boolean) =>
    end ? currentPath === path : currentPath.startsWith(path);

  return (
    <>
      <Link
        to="/admin"
        onClick={onNavigate}
        aria-label="Admin Console Home"
        className="flex items-center px-4 h-16 border-b border-white/15 hover:bg-white/[0.04] transition-colors flex-shrink-0"
      >
        <BrandLogos variant="sidebar" />
      </Link>

      <nav className="flex-1 px-3 py-4 space-y-4 overflow-hidden">
        {navGroups.map((group) => (
          <div key={group.section}>
            <div className="text-[10px] font-bold text-gold/80 uppercase tracking-[0.2em] px-3.5 mb-1.5">
              {group.section}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.path, item.end);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={onNavigate}
                    className={`relative admin-sidebar-item py-2.5 ${active ? 'text-white' : ''}`}
                  >
                    {active && (
                      <motion.span
                        layoutId={`${navIdPrefix}-active-pill`}
                        transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                        className="absolute inset-0 rounded-xl bg-white/15 border-l-2 border-gold"
                      />
                    )}
                    <item.icon className={`w-4 h-4 flex-shrink-0 relative z-10 ${active ? 'text-gold' : ''}`} />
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

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profilePopoverRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAppStore();

  useEffect(() => {
    if (!profileOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (profilePopoverRef.current && !profilePopoverRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [profileOpen]);

  const handleLogout = async () => {
    setProfileOpen(false);
    clearLocalSessionId(user?.uid);
    await signOut(auth);
    toast.success('Signed out from Admin Portal');
    navigate('/admin/login');
  };

  const handleQuickScanClick = () => {
    setProfileOpen(false);
    navigate(`/admin/scanner?autostart=1&t=${Date.now()}`);
  };

  return (
    <div className="min-h-screen bg-cream text-charcoal flex relative overflow-x-hidden">
      <PortalStage3D accent="amber" showCanvas={false} />
      {/* Desktop Sidebar — Deep Forest Green (No scrollbar, clean compact nav) */}
      <aside className="hidden md:flex flex-col w-60 bg-forest text-cream border-r border-forest-pressed fixed inset-y-0 left-0 z-30 shadow-xl shadow-charcoal/15">
        <SidebarContent
          currentPath={location.pathname}
          navIdPrefix="desktop-sidebar"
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
              className="fixed inset-0 bg-charcoal/60 z-40 md:hidden backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="fixed inset-y-0 left-0 w-64 bg-forest text-cream border-r border-forest-pressed z-50 md:hidden flex flex-col shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="absolute top-4 right-3 p-1.5 rounded-lg text-cream/80 hover:text-white hover:bg-white/10"
                aria-label="Close sidebar"
              >
                <X className="w-5 h-5" />
              </button>
              <SidebarContent
                currentPath={location.pathname}
                onNavigate={() => setSidebarOpen(false)}
                navIdPrefix="mobile-sidebar"
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="relative z-10 flex-1 md:ml-60 flex flex-col min-h-screen min-w-0">
        <header className="sticky top-0 z-20 bg-cream-surface/95 backdrop-blur-md border-b border-stone px-3 sm:px-5 md:px-6 h-14 flex items-center justify-between gap-2 shadow-sm shadow-charcoal/5">
          <button
            type="button"
            className="md:hidden p-2 -ml-1 rounded-lg text-charcoal-muted hover:text-forest hover:bg-stone/40 flex-shrink-0"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex-1" />

          {/* Right Icon Controls: QR Camera Launch, Admin Profile Popover, Personal Settings, Logout */}
          <div className="flex items-center gap-2 flex-shrink-0" ref={profilePopoverRef}>
            <button
              type="button"
              onClick={handleQuickScanClick}
              aria-label="Open QR Camera Scanner"
              title="Scan QR Code (Auto-starts Camera)"
              className="w-9 h-9 rounded-xl bg-forest text-cream hover:bg-forest-hover active:scale-[0.97] inline-flex items-center justify-center transition-all shadow-sm border border-gold/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest"
            >
              <QrCode className="w-[18px] h-[18px] text-gold" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                aria-label="Admin Profile Details"
                aria-expanded={profileOpen}
                title="Admin Profile"
                className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${
                  profileOpen
                    ? 'bg-forest text-gold border-forest'
                    : 'bg-cream-elevated border-stone-dark text-forest hover:border-forest'
                }`}
              >
                <UserCircle2 className="w-[18px] h-[18px]" />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.97 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-72 rounded-2xl bg-cream-surface border border-stone-dark shadow-xl shadow-charcoal/15 p-4 z-50"
                  >
                    <div className="flex items-center gap-3 pb-3 border-b border-stone">
                      <div className="w-10 h-10 rounded-full bg-forest text-gold flex items-center justify-center flex-shrink-0 font-bold text-sm">
                        {(user?.displayName || user?.email || 'A').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-forest truncate">
                          {user?.displayName || 'Authorized Admin'}
                        </div>
                        <div className="text-xs text-charcoal-muted truncate">{user?.email}</div>
                      </div>
                    </div>

                    <div className="py-2.5 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-charcoal-muted">Role</span>
                        <span className="badge badge-gold text-[10px] inline-flex items-center gap-1">
                          <Shield className="w-3 h-3" /> Authorized Admin
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-charcoal-muted">Account ID</span>
                        <span className="font-mono text-[11px] text-charcoal truncate max-w-[145px]">
                          {user?.uid || '—'}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-stone flex flex-col gap-1.5">
                      <Link
                        to="/admin/profile"
                        onClick={() => setProfileOpen(false)}
                        className="w-full py-2 px-3 rounded-xl bg-cream-elevated hover:bg-stone/40 text-forest text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <Settings className="w-3.5 h-3.5" /> Personal Profile &amp; Settings
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full py-2 px-3 rounded-xl bg-terracotta/10 hover:bg-terracotta/20 text-terracotta-dark text-xs font-semibold inline-flex items-center gap-2 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Sign Out
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link
              to="/admin/profile"
              aria-label="Personal Profile & Account Settings"
              title="Personal Profile & Account Settings"
              className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest ${
                location.pathname === '/admin/profile'
                  ? 'bg-forest text-gold border-forest'
                  : 'bg-cream-elevated border-stone-dark text-charcoal hover:text-forest hover:border-forest'
              }`}
            >
              <Settings className="w-[18px] h-[18px]" />
            </Link>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Sign Out"
              title="Sign Out"
              className="w-9 h-9 rounded-xl bg-cream-elevated border border-stone-dark text-terracotta-dark hover:bg-terracotta/15 hover:border-terracotta/50 inline-flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-full overflow-x-hidden">{children}</main>
      </div>
      <BackToTop />
    </div>
  );
}
