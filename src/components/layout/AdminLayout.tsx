import React, { useState } from 'react';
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
  ChevronRight,
  Dumbbell,
  ExternalLink,
  type LucideIcon,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useAppStore } from '../../store/appStore';
import BrandLogos from '../ui/BrandLogos';
import UbaLogoEmblem from '../ui/UbaLogoEmblem';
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
      { path: '/admin/sports', icon: Dumbbell, label: 'Sports Management' },
      { path: '/admin/students', icon: Users, label: 'Student Management' },
      { path: '/admin/teams', icon: Trophy, label: 'Team Management' },
      { path: '/admin/scanner', icon: QrCode, label: 'Team QR Scanner' },
    ],
  },
  {
    section: 'Governance',
    items: [
      { path: '/admin/reports', icon: FileBarChart, label: 'Reports & Exports' },
      { path: '/admin/settings', icon: Settings, label: 'Event Settings' },
    ],
  },
];

const allNavItems = navGroups.flatMap((g) => g.items);

interface SidebarContentProps {
  userEmail?: string | null;
  currentPath: string;
  onNavigate?: () => void;
  onLogout: () => void;
  navIdPrefix: string;
}

function SidebarContent({
  userEmail,
  currentPath,
  onNavigate,
  onLogout,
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
        className="block p-4 border-b border-white/15 hover:bg-white/[0.04] transition-colors"
      >
        <BrandLogos variant="sidebar" />
      </Link>

      <nav className="flex-1 p-4 space-y-5 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.section}>
            <div className="text-[10px] font-bold text-gold/80 uppercase tracking-[0.2em] px-4 mb-2">
              {group.section}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = isActive(item.path, item.end);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    onClick={onNavigate}
                    className={`relative admin-sidebar-item ${active ? 'text-white' : ''}`}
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

      <div className="p-4 border-t border-white/15 bg-forest-pressed/75">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 bg-gold/20 border border-gold/45 rounded-full flex items-center justify-center flex-shrink-0">
            <Shield className="w-4 h-4 text-gold" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-cream truncate">{userEmail}</div>
            <div className="text-[11px] text-gold font-medium">Authorized Admin</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="admin-sidebar-item w-full text-cream/90 hover:text-white hover:bg-terracotta/30"
        >
          <LogOut className="w-4 h-4" /> Sign Out
        </button>
      </div>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAppStore();

  const handleLogout = async () => {
    await signOut(auth);
    toast.success('Signed out from Admin Portal');
    navigate('/admin/login');
  };

  const isActive = (path: string, end?: boolean) => {
    if (end) return location.pathname === path;
    return location.pathname.startsWith(path);
  };

  const currentNavLabel =
    allNavItems.find((n) => isActive(n.path, n.end))?.label || 'Admin Portal';

  return (
    <div className="min-h-screen bg-cream text-charcoal flex relative overflow-x-hidden">
      <PortalStage3D accent="amber" showCanvas={false} />
      {/* Desktop Sidebar — Deep Forest Green */}
      <aside className="hidden md:flex flex-col w-64 bg-forest text-cream border-r border-forest-pressed fixed inset-y-0 left-0 z-30 shadow-xl shadow-charcoal/15">
        <SidebarContent
          userEmail={user?.email}
          currentPath={location.pathname}
          onLogout={handleLogout}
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
              className="fixed inset-y-0 left-0 w-72 bg-forest text-cream border-r border-forest-pressed z-50 md:hidden flex flex-col shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-cream/80 hover:text-white hover:bg-white/10"
                aria-label="Close sidebar"
              >
                <X className="w-5 h-5" />
              </button>
              <SidebarContent
                userEmail={user?.email}
                currentPath={location.pathname}
                onNavigate={() => setSidebarOpen(false)}
                onLogout={handleLogout}
                navIdPrefix="mobile-sidebar"
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="relative z-10 flex-1 md:ml-64 flex flex-col min-h-screen min-w-0">
        <header className="sticky top-0 z-20 bg-cream-surface/95 backdrop-blur-md border-b border-stone px-3 sm:px-4 md:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4 shadow-sm shadow-charcoal/5">
          <button
            type="button"
            className="md:hidden p-2 -ml-1 rounded-lg text-charcoal-muted hover:text-forest hover:bg-stone/40 flex-shrink-0"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <nav className="flex items-center gap-2 text-sm text-charcoal-muted flex-1 min-w-0" aria-label="Breadcrumb">
            <Link to="/" aria-label="UBA Home" className="md:hidden flex-shrink-0">
              <UbaLogoEmblem size={28} className="w-7 h-7 rounded-full border border-gold/50" />
            </Link>
            <span className="text-forest font-semibold hidden sm:inline flex-shrink-0">Admin</span>
            <ChevronRight className="w-4 h-4 flex-shrink-0 hidden sm:inline text-charcoal-muted" />
            <span className="text-charcoal font-semibold truncate">{currentNavLabel}</span>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            {location.pathname !== '/admin/scanner' && (
              <Link
                to="/admin/scanner"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-forest text-white hover:bg-forest-hover text-xs font-semibold transition-colors whitespace-nowrap shadow-sm"
              >
                <QrCode className="w-3.5 h-3.5 text-gold" /> Quick Scan
              </Link>
            )}
            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open public site in new tab"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cream-elevated border border-stone-dark text-xs text-charcoal-muted hover:text-forest hover:border-forest/40 transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">Public Site</span>
              <span className="sm:hidden">Site</span>
              <ExternalLink className="w-3 h-3 flex-shrink-0" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-full overflow-x-hidden">{children}</main>
      </div>
      <BackToTop />
    </div>
  );
}
