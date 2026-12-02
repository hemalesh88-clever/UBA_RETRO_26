import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, UserPlus, QrCode, Plus } from 'lucide-react';
import { useAppStore } from '../../store/appStore';

export default function StudentMobileNav() {
  const location = useLocation();
  const { studentProfile } = useAppStore();
  const hasTeam = Boolean(studentProfile?.teamId);

  const items = hasTeam
    ? [
        { path: '/dashboard', icon: LayoutDashboard, label: 'Home' },
        { path: '/my-team', icon: Users, label: 'My Team' },
        { path: '/join-team', icon: UserPlus, label: 'Browse' },
        { path: '/team-qr', icon: QrCode, label: 'Team QR' },
      ]
    : [
        { path: '/dashboard', icon: LayoutDashboard, label: 'Home' },
        { path: '/create-team', icon: Plus, label: 'Create' },
        { path: '/join-team', icon: UserPlus, label: 'Join Team' },
        { path: '/my-team', icon: Users, label: 'Team' },
      ];

  return (
    <nav
      className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-cream-surface/95 border-t border-stone backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-lg shadow-charcoal/10"
      aria-label="Student mobile navigation"
    >
      <div className="grid grid-cols-4 h-16 max-w-lg mx-auto">
        {items.map((item) => {
          const active = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                active ? 'text-forest' : 'text-charcoal-muted hover:text-forest'
              }`}
            >
              <item.icon className={`w-5 h-5 ${active ? 'text-forest' : ''}`} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
