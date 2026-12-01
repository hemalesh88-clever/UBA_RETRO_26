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
      <div className="p-4 border-b border-white/10">
        <BrandLogos variant="sidebar" />
      </div>

      <nav className="flex-1 p-4 space-y-5 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.section}>
            <div className="text-[10px] font-bold text-gray-cool/55 uppercase tracking-[0.2em] px-4 mb-2">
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
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-orange/25 to-orange/5 border-l-2 border-orange"
                      />
                    )}
                    <item.icon className={`w-4 h-4 flex-shrink-0 relative z-10 ${active ? 'text-orange' : ''}`} />
                    <span className="relative z-10">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-4 border-t border-white/10 bg-navy/40">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 bg-orange/20 border border-orange/30 rounded-full flex items-center justify-center flex-shrink-0">
            <Shield className="w-4 h-4 text-orange" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-white truncate">{userEmail}</div>
            <div className="text-[11px] text-emerald font-medium">Authorized Admin</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="admin-sidebar-item w-full text-red-400 hover:text-red-300 hover:bg-red-500/10"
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
    <div className="min-h-screen bg-navy flex relative overflow-x-hidden">
      <PortalStage3D accent="orange" showCanvas={false} />
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 bg-midnight/95 backdrop-blur-md border-r border-white/10 fixed inset-y-0 left-0 z-30">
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
              className="fixed inset-0 bg-black/70 z-40 md:hidden backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 26, stiffness: 260 }}
              className="fixed inset-y-0 left-0 w-72 bg-midnight border-r border-white/10 z-50 md:hidden flex flex-col"
            >
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="absolute top-4 right-4 p-1.5 rounded-lg text-gray-cool hover:text-white hover:bg-white/10"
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
        <header className="sticky top-0 z-20 bg-midnight/95 backdrop-blur-md border-b border-white/10 px-3 sm:px-4 md:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
          <button
            type="button"
            className="md:hidden p-2 -ml-1 rounded-lg text-gray-cool hover:text-white hover:bg-white/10 flex-shrink-0"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>

          <nav className="flex items-center gap-2 text-sm text-gray-cool flex-1 min-w-0">
            <img
              src="/logos/uba-logo.png"
              alt="UBA"
              className="md:hidden w-7 h-7 rounded-full object-cover border border-amber/40 flex-shrink-0"
            />
            <span className="text-orange font-semibold hidden sm:inline flex-shrink-0">Admin</span>
            <ChevronRight className="w-4 h-4 flex-shrink-0 hidden sm:inline" />
            <span className="text-white font-semibold truncate">{currentNavLabel}</span>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
            <Link
              to="/admin/scanner"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange/15 border border-orange/30 text-orange hover:bg-orange/25 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5" /> Quick Scan
            </Link>
            <Link
              to="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-gray-cool hover:text-white transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">Public Site</span>
              <span className="sm:hidden">Site</span>
              <ExternalLink className="w-3 h-3 flex-shrink-0" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 md:p-6 max-w-full overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}
