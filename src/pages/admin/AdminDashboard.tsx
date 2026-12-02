import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  Trophy,
  Dumbbell,
  QrCode,
  UserX,
  CheckCircle,
  Clock,
  UserCheck,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import { getAllStudents, getTeamsByStatus, getAllSportsAdmin } from '../../lib/firestore';
import { useAppStore, type StudentProfile, type TeamData, type SportData } from '../../store/appStore';
import { formatDate, formatStudentAcademic, getDisplayEventTitle, getSportName, getStatusColor } from '../../utils/helpers';

const AdminOverviewCharts = lazy(() => import('../../components/admin/AdminOverviewCharts'));

export default function AdminDashboard() {
  const { eventSettings } = useAppStore();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [loading, setLoading] = useState(true);

  const { title: eventTitle, isOfficial } = getDisplayEventTitle(eventSettings);

  useEffect(() => {
    const fetchAll = async () => {
      try {
        const [studentsRes, teamsRes, sportsRes] = await Promise.all([
          getAllStudents(5000),
          getTeamsByStatus(),
          getAllSportsAdmin(),
        ]);
        setStudents(studentsRes.students);
        setTeams(teamsRes);
        setSports(sportsRes);
      } catch (err) {
        console.error('Dashboard load error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  const stats = useMemo(() => {
    const activeTeams = teams.filter((t) => t.status !== 'disbanded');
    const fullTeams = teams.filter((t) => t.status === 'full').length;
    const incompleteTeams = teams.filter((t) => t.status === 'incomplete').length;
    const closedTeams = teams.filter((t) => t.status === 'closed').length;
    const participating = students.filter((s) => Boolean(s.teamId)).length;
    const unassigned = students.filter((s) => !s.teamId).length;
    const completionPct =
      activeTeams.length > 0 ? Math.round((fullTeams / activeTeams.length) * 100) : 0;

    return {
      totalStudents: students.length,
      participating,
      unassigned,
      totalSports: sports.filter((s) => s.active).length,
      totalTeams: activeTeams.length,
      fullTeams,
      incompleteTeams,
      closedTeams,
      completionPct,
    };
  }, [students, teams, sports]);

  const studentsBySportChart = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((s) => {
      const name = getSportName(s.selectedSport, sports);
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return sports.map((sp) => ({
      name: sp.name.length > 10 ? sp.name.slice(0, 9) + '…' : sp.name,
      fullName: sp.name,
      students: counts.get(sp.name) || 0,
    }));
  }, [students, sports]);

  const teamStatusChart = useMemo(() => {
    return [
      { name: 'Full Teams', value: stats.fullTeams, color: '#1F6B43' },
      { name: 'Incomplete', value: stats.incompleteTeams, color: '#173F32' },
      { name: 'Closed', value: stats.closedTeams, color: '#C69A45' },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const statCards = [
    { icon: Users, label: 'Total Students', value: stats.totalStudents, color: 'text-forest', bg: 'bg-forest/10' },
    { icon: UserCheck, label: 'In Teams', value: stats.participating, color: 'text-success', bg: 'bg-success/10' },
    { icon: UserX, label: 'Unassigned', value: stats.unassigned, color: 'text-gold-ink', bg: 'bg-gold/18' },
    { icon: Dumbbell, label: 'Active Sports', value: stats.totalSports, color: 'text-forest', bg: 'bg-stone/50' },
    { icon: Trophy, label: 'Active Teams', value: stats.totalTeams, color: 'text-charcoal', bg: 'bg-stone/50' },
    { icon: CheckCircle, label: 'Full Teams', value: stats.fullTeams, color: 'text-success', bg: 'bg-success/10' },
    { icon: Clock, label: 'Incomplete', value: stats.incompleteTeams, color: 'text-gold-ink', bg: 'bg-gold/18' },
    { icon: QrCode, label: 'Completion', value: `${stats.completionPct}%`, color: 'text-forest', bg: 'bg-forest/10' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Institutional Operations Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-6 bg-forest text-cream border border-gold/40 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-lg shadow-charcoal/15"
        >
          <ArenaBackdrop3D variant="panel" accent="orange" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold mb-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {isOfficial ? 'Official Title Published' : 'Temporary Identity Active'} · {eventTitle}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-cream uppercase">
              Admin Overview
            </h1>
            <p className="text-cream/80 text-sm mt-1">
              Live registrations, team completion, and gate check-in status.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-2.5">
            <Link
              to="/admin/scanner"
              className="inline-flex items-center gap-2 bg-cream hover:bg-cream-elevated text-forest font-semibold text-sm py-2.5 px-5 rounded-xl border border-gold/55 shadow-sm transition-colors"
            >
              <QrCode className="w-4 h-4" /> Open QR Scanner
            </Link>
            <Link
              to="/admin/settings"
              className="inline-flex items-center gap-2 border border-gold/60 bg-white/10 hover:bg-white/20 text-cream font-semibold text-sm py-2.5 px-4 rounded-xl transition-colors"
            >
              Configure Event <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </motion.div>

        {/* KPI Grid (2 cards per row mobile/small, 4 per row large screens) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {statCards.map((card, i) => (
            <div key={card.label} className="rounded-2xl">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="stat-card p-4 h-full hover:border-forest/45 transition-colors"
              >
                <div className={`w-8 h-8 ${card.bg} rounded-lg flex items-center justify-center`}>
                  <card.icon className={`w-4 h-4 ${card.color}`} />
                </div>
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider mt-1 font-medium">
                  {card.label}
                </div>
                <div className={`font-display text-2xl font-bold ${card.color}`}>
                  {loading ? '—' : card.value}
                </div>
              </motion.div>
            </div>
          ))}
        </div>

        {/* Lazy-Loaded Charts Row */}
        <Suspense
          fallback={
            <div className="grid lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 card h-80 animate-pulse bg-cream-surface" />
              <div className="lg:col-span-4 card h-80 animate-pulse bg-cream-surface" />
            </div>
          }
        >
          <AdminOverviewCharts
            studentsBySportChart={studentsBySportChart}
            teamStatusChart={teamStatusChart}
            completionPct={stats.completionPct}
            fullTeams={stats.fullTeams}
            incompleteTeams={stats.incompleteTeams}
            closedTeams={stats.closedTeams}
          />
        </Suspense>

        {/* Recent Activity Tables */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Recent Registrations */}
          <div className="card p-0 overflow-hidden">
            <div className="p-5 border-b border-stone flex items-center justify-between">
              <h2 className="text-forest font-display text-lg uppercase">Recent Registrations</h2>
              <Link to="/admin/students" className="text-xs text-forest font-semibold hover:underline">
                View All →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-stone">
                  <tr>
                    <th className="table-header">Student</th>
                    <th className="table-header">Sport</th>
                    <th className="table-header">Team</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="table-cell text-center py-8 text-charcoal-muted">
                        No students registered yet
                      </td>
                    </tr>
                  ) : (
                    students.slice(0, 6).map((s) => (
                      <tr key={s.uid} className="table-row">
                        <td className="table-cell">
                          <div className="font-medium text-charcoal">{s.name}</div>
                          <div className="text-xs text-charcoal-muted">
                            {formatStudentAcademic(s)} · {s.rollNumber}
                          </div>
                        </td>
                        <td className="table-cell">{getSportName(s.selectedSport, sports)}</td>
                        <td className="table-cell">
                          <span className={`badge ${s.teamId ? 'badge-green' : 'badge-stone'}`}>
                            {s.teamId ? 'Assigned' : 'Unassigned'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Team Creation Activity */}
          <div className="card p-0 overflow-hidden">
            <div className="p-5 border-b border-stone flex items-center justify-between">
              <h2 className="text-forest font-display text-lg uppercase">Recent Team Activity</h2>
              <Link to="/admin/teams" className="text-xs text-forest font-semibold hover:underline">
                View All →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-stone">
                  <tr>
                    <th className="table-header">Team</th>
                    <th className="table-header">Sport</th>
                    <th className="table-header">Roster</th>
                    <th className="table-header">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="table-cell text-center py-8 text-charcoal-muted">
                        No teams created yet
                      </td>
                    </tr>
                  ) : (
                    teams.slice(0, 6).map((t) => (
                      <tr key={t.id} className="table-row">
                        <td className="table-cell">
                          <div className="font-medium text-charcoal">{t.name}</div>
                          <div className="text-xs font-mono text-forest font-semibold">
                            {t.code} · {formatDate(t.createdAt)}
                          </div>
                        </td>
                        <td className="table-cell">{getSportName(t.sportId, sports)}</td>
                        <td className="table-cell">
                          {t.memberCount}/{t.capacity}
                        </td>
                        <td className="table-cell">
                          <span className={getStatusColor(t.status)}>{t.status}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
