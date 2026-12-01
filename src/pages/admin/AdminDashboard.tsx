import { useEffect, useMemo, useState } from 'react';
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
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import AdminLayout from '../../components/layout/AdminLayout';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import { getAllStudents, getTeamsByStatus, getAllSportsAdmin } from '../../lib/firestore';
import { useAppStore, type StudentProfile, type TeamData, type SportData } from '../../store/appStore';
import { formatDate, formatStudentAcademic, getDisplayEventTitle, getSportName, getStatusColor } from '../../utils/helpers';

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
      { name: 'Full Teams', value: stats.fullTeams, color: '#22C55E' },
      { name: 'Incomplete', value: stats.incompleteTeams, color: '#FF6B1A' },
      { name: 'Closed', value: stats.closedTeams, color: '#FFB000' },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const statCards = [
    { icon: Users, label: 'Total Students', value: stats.totalStudents, color: 'text-white', bg: 'bg-white/10' },
    { icon: UserCheck, label: 'In Teams', value: stats.participating, color: 'text-emerald', bg: 'bg-emerald/15' },
    { icon: UserX, label: 'Unassigned', value: stats.unassigned, color: 'text-amber', bg: 'bg-amber/15' },
    { icon: Dumbbell, label: 'Active Sports', value: stats.totalSports, color: 'text-orange', bg: 'bg-orange/15' },
    { icon: Trophy, label: 'Active Teams', value: stats.totalTeams, color: 'text-white', bg: 'bg-white/10' },
    { icon: CheckCircle, label: 'Full Teams', value: stats.fullTeams, color: 'text-emerald', bg: 'bg-emerald/15' },
    { icon: Clock, label: 'Incomplete', value: stats.incompleteTeams, color: 'text-orange', bg: 'bg-orange/15' },
    { icon: QrCode, label: 'Completion', value: `${stats.completionPct}%`, color: 'text-amber', bg: 'bg-amber/15' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* 3D Interactive Operations Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-6 bg-gradient-to-r from-orange/25 via-midnight to-navy border border-orange/30 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xl"
        >
          <ArenaBackdrop3D variant="panel" accent="orange" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber mb-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {isOfficial ? 'Official Title Published' : 'Temporary Identity Active'} · {eventTitle}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
              Operations Overview
            </h1>
            <p className="text-gray-cool text-sm mt-1">
              Real-time registrations, squad completion, and QR verification readiness.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-2.5">
            <Link to="/admin/scanner" className="btn-primary text-sm py-2.5 px-5">
              <QrCode className="w-4 h-4" /> Open QR Scanner
            </Link>
            <Link to="/admin/settings" className="btn-secondary text-sm py-2.5 px-4">
              Configure Event <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </motion.div>

        {/* Interactive 3D KPI Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {statCards.map((card, i) => (
            <Tilt3DCard key={card.label} maxTilt={6} className="rounded-xl">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="stat-card p-4 h-full hover:border-orange/35 transition-colors"
              >
                <div className={`w-8 h-8 ${card.bg} rounded-lg flex items-center justify-center`}>
                  <card.icon className={`w-4 h-4 ${card.color}`} />
                </div>
                <div className="text-[11px] text-gray-cool uppercase tracking-wider mt-1">
                  {card.label}
                </div>
                <div className={`font-display text-2xl font-bold ${card.color}`}>
                  {loading ? '—' : card.value}
                </div>
              </motion.div>
            </Tilt3DCard>
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Students by Sport BarChart */}
          <Tilt3DCard maxTilt={2} scale={1.003} className="lg:col-span-8 rounded-xl">
            <div className="card h-full">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-white font-display text-lg uppercase">Students by Sport</h2>
                <p className="text-gray-cool text-xs">Distribution across configured categories</p>
              </div>
              <Link to="/admin/sports" className="text-xs text-orange hover:underline">
                Manage Sports →
              </Link>
            </div>
            <div className="h-72 w-full">
              {studentsBySportChart.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={studentsBySportChart} margin={{ top: 10, right: 10, left: -16, bottom: 20 }}>
                    <XAxis
                      dataKey="name"
                      stroke="#AAB6C5"
                      fontSize={11}
                      tickLine={false}
                      interval={0}
                      angle={-25}
                      textAnchor="end"
                    />
                    <YAxis stroke="#AAB6C5" fontSize={11} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#07111F',
                        border: '1px solid rgba(255,107,26,0.4)',
                        borderRadius: '10px',
                        color: '#fff',
                      }}
                    />
                    <Bar dataKey="students" fill="#FF6B1A" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-gray-cool text-sm">
                  No sport data available yet
                </div>
              )}
            </div>
          </div>
          </Tilt3DCard>

          {/* Team Completion Donut */}
          <Tilt3DCard maxTilt={2.5} scale={1.004} glowColor="rgba(34, 197, 94, 0.16)" className="lg:col-span-4 rounded-xl">
            <div className="card h-full flex flex-col justify-between">
            <div>
              <h2 className="text-white font-display text-lg uppercase">Team Completion</h2>
              <p className="text-gray-cool text-xs">Full QR-ready teams vs incomplete squads</p>
            </div>
            <div className="h-56 w-full flex items-center justify-center relative">
              {teamStatusChart.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={teamStatusChart}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={4}
                    >
                      {teamStatusChart.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#07111F',
                        border: '1px solid rgba(255,255,255,0.15)',
                        borderRadius: '10px',
                        color: '#fff',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-gray-cool text-sm">No teams created yet</div>
              )}
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <div className="font-display text-3xl font-bold text-white">{stats.completionPct}%</div>
                <div className="text-[10px] text-gray-cool uppercase tracking-wider">Full</div>
              </div>
            </div>
            <div className="space-y-1.5 text-xs pt-2 border-t border-white/10">
              <div className="flex justify-between">
                <span className="text-emerald">● Full (QR Eligible)</span>
                <span className="text-white font-semibold">{stats.fullTeams}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-orange">● Incomplete</span>
                <span className="text-white font-semibold">{stats.incompleteTeams}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-amber">● Closed</span>
                <span className="text-white font-semibold">{stats.closedTeams}</span>
              </div>
            </div>
          </div>
          </Tilt3DCard>
        </div>

        {/* Recent Activity Tables */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Recent Registrations */}
          <div className="card p-0 overflow-hidden">
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <h2 className="text-white font-display text-lg uppercase">Recent Registrations</h2>
              <Link to="/admin/students" className="text-xs text-orange hover:underline">
                View All →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-white/5 border-b border-white/10">
                  <tr>
                    <th className="table-header">Student</th>
                    <th className="table-header">Sport</th>
                    <th className="table-header">Team</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="table-cell text-center py-8 text-gray-cool">
                        No students registered yet
                      </td>
                    </tr>
                  ) : (
                    students.slice(0, 6).map((s) => (
                      <tr key={s.uid} className="table-row">
                        <td className="table-cell">
                          <div className="font-medium text-white">{s.name}</div>
                          <div className="text-xs text-gray-cool">
                            {formatStudentAcademic(s)} · {s.rollNumber}
                          </div>
                        </td>
                        <td className="table-cell">{getSportName(s.selectedSport, sports)}</td>
                        <td className="table-cell">
                          <span className={`badge ${s.teamId ? 'badge-green' : 'badge-gray'}`}>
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
            <div className="p-5 border-b border-white/10 flex items-center justify-between">
              <h2 className="text-white font-display text-lg uppercase">Recent Team Activity</h2>
              <Link to="/admin/teams" className="text-xs text-orange hover:underline">
                View All →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-white/5 border-b border-white/10">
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
                      <td colSpan={4} className="table-cell text-center py-8 text-gray-cool">
                        No teams created yet
                      </td>
                    </tr>
                  ) : (
                    teams.slice(0, 6).map((t) => (
                      <tr key={t.id} className="table-row">
                        <td className="table-cell">
                          <div className="font-medium text-white">{t.name}</div>
                          <div className="text-xs font-mono text-orange">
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
