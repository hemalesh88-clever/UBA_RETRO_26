import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Users,
  Dumbbell,
  QrCode,
  CheckCircle,
  Clock,
  RefreshCw,
  UserCheck,
  ArrowRight,
  Sparkles,
  Utensils,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import { getAllSportsAdmin, getAllStudentsComplete, getAuditLogs, getTeamsByStatus } from '../../lib/firestore';
import { useAppStore, type AuditLogRecord, type SportData, type StudentProfile, type TeamData } from '../../store/appStore';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import { calculateSportsAllocations } from '../../data/officialSports';
import { formatDateTime, getSportName } from '../../utils/helpers';
import { formatGoodsSummary } from '../../data/officialGoods';

const AdminOverviewCharts = lazy(() => import('../../components/admin/AdminOverviewCharts'));

export default function AdminDashboard() {
  useAppStore();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [recentAudit, setRecentAudit] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const eventTitle = RETRO_OFFICIAL_IDENTITY.primaryBrand;

  const fetchAll = useCallback(async (force = false) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [studentsRes, sportsRes, teamsRes, auditRes] = await Promise.all([
        getAllStudentsComplete(force),
        getAllSportsAdmin(),
        getTeamsByStatus(undefined, true),
        getAuditLogs(6, force),
      ]);
      setStudents(studentsRes.students);
      setSports(sportsRes);
      setTeams(teamsRes);
      setRecentAudit(auditRes);
    } catch (err) {
      console.error('Dashboard load error:', err);
      setLoadError('Unable to load all live overview metrics cleanly. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getAllStudentsComplete(),
      getAllSportsAdmin(),
      getTeamsByStatus(undefined, true),
      getAuditLogs(6),
    ])
      .then(([studentsRes, sportsRes, teamsRes, auditRes]) => {
        if (!active) return;
        setStudents(studentsRes.students);
        setSports(sportsRes);
        setTeams(teamsRes);
        setRecentAudit(auditRes);
        setLoadError(null);
      })
      .catch((err) => {
        console.error('Dashboard load error:', err);
        if (active) {
          setLoadError('Unable to load all live overview metrics cleanly. Check your connection and retry.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const allocationReport = useMemo(
    () => calculateSportsAllocations(students, teams, sports),
    [students, teams, sports]
  );

  const stats = useMemo(() => {
    const withSport = students.filter((s) => Boolean(s.selectedSport)).length;
    const qrIssued = students.filter((s) => Boolean(s.studentQrCredentialId)).length;
    const delivered = students.filter((s) => s.goodsDelivered === true).length;
    const vegCount = students.filter((s) =>
      s.purchasedGoods?.some((g) => g.variant === 'Veg' || g.variant === 'Vegetarian')
    ).length;
    const nonVegCount = students.filter((s) =>
      s.purchasedGoods?.some((g) => g.variant === 'Non-Veg' || g.variant === 'Non-Vegetarian')
    ).length;
    const pendingCount = Math.max(0, students.length - qrIssued);
    const qrCompletionPct =
      students.length > 0 ? Math.round((qrIssued / students.length) * 100) : 0;

    return {
      totalStudents: students.length,
      withSport,
      qrIssued,
      delivered,
      vegCount,
      nonVegCount,
      pendingCount,
      qualifyingTeams: allocationReport.totalQualifyingTeams,
      expectedTeamKits: allocationReport.totalExpectedKits,
      distributedKits: allocationReport.totalDistributedKits,
      totalSports: sports.filter((s) => s.active).length,
      qrCompletionPct,
    };
  }, [students, sports, allocationReport]);

  const studentsBySportChart = useMemo(() => {
    const counts = new Map<string, number>();
    students.forEach((s) => {
      const name = getSportName(s.selectedSport, sports);
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return [...sports]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .filter((sp) => sp.active !== false || (counts.get(sp.name) || 0) > 0)
      .map((sp) => ({
        name: sp.name.length > 10 ? sp.name.slice(0, 9) + '…' : sp.name,
        fullName: sp.name,
        students: counts.get(sp.name) || 0,
      }));
  }, [students, sports]);

  const mealDistributionChart = useMemo(() => {
    return [
      { name: 'Veg Meal', value: stats.vegCount, color: '#22C55E' },
      { name: 'Non-Veg Meal', value: stats.nonVegCount, color: '#FF6A00' },
      { name: 'Pending QR', value: stats.pendingCount, color: '#FFC107' },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const statCards = [
    { icon: Users, label: 'Total Students', value: stats.totalStudents, color: 'text-forest', bg: 'bg-forest/10' },
    { icon: UserCheck, label: 'Qualifying Teams', value: stats.qualifyingTeams, color: 'text-success', bg: 'bg-success/10' },
    { icon: Dumbbell, label: 'Team Kits Expected', value: stats.expectedTeamKits, color: 'text-brand-ink', bg: 'bg-brand-highlight' },
    { icon: CheckCircle, label: 'Kits Checked In', value: stats.distributedKits, color: 'text-success', bg: 'bg-success/10' },
    { icon: QrCode, label: 'E-Pass Issued', value: stats.qrIssued, color: 'text-forest', bg: 'bg-forest/10' },
    { icon: Utensils, label: 'Veg Meals', value: stats.vegCount, color: 'text-success', bg: 'bg-success/10' },
    { icon: Utensils, label: 'Non-Veg Meals', value: stats.nonVegCount, color: 'text-gold-ink', bg: 'bg-gold/18' },
    { icon: Clock, label: 'Active Sports', value: stats.totalSports, color: 'text-charcoal', bg: 'bg-stone/50' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Operations Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-4 sm:p-6 bg-shell text-[#FFF4E8] border border-brand-light/40 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-theme-lg"
          style={{
            backgroundImage:
              'radial-gradient(ellipse at 12% 18%, rgba(255,106,0,0.22), transparent 55%)',
          }}
        >
          <div className="pointer-events-none absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-light mb-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {eventTitle} · {RETRO_OFFICIAL_IDENTITY.officialEventTitle} · {RETRO_OFFICIAL_IDENTITY.officialEventDate}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] uppercase">
              Admin Overview
            </h1>
            <p className="text-[#FFF4E8]/80 text-sm mt-1">
              Live participant registrations, qualifying team kits, individual gear allocations, and QR verification.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-3 flex-shrink-0">
            <button
              type="button"
              onClick={() => void fetchAll(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 border border-brand-light/45 bg-white/10 hover:bg-white/20 text-[#FFF4E8] font-semibold text-sm py-2.5 px-4 rounded-xl transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <Link
              to="/admin/scanner"
              className="inline-flex items-center gap-2 bg-brand hover:bg-brand-deep text-white font-semibold text-sm py-2.5 px-5 rounded-xl shadow-theme-accent transition-colors"
            >
              <QrCode className="w-4 h-4" /> Open QR Scanner
            </Link>
            <Link
              to="/admin/settings"
              className="inline-flex items-center gap-2 border border-brand-light/55 bg-white/10 hover:bg-white/20 text-[#FFF4E8] font-semibold text-sm py-2.5 px-4 rounded-xl transition-colors"
            >
              Configure Event <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </motion.div>

        {loadError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-terracotta/12 border border-terracotta/40 text-terracotta-dark text-xs flex flex-wrap items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {loadError}
            </span>
            <button
              type="button"
              onClick={() => void fetchAll(true)}
              className="btn-secondary text-xs py-1.5 px-3 min-h-[34px]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {/* KPI Grid (2 cards per row mobile/small, 4 per row large screens) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {statCards.map((card, i) => (
            <div key={card.label} className="rounded-2xl min-w-0">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                className="stat-card h-full hover:border-forest/45 active:scale-[0.98]"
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
            mealDistributionChart={mealDistributionChart}
            qrCompletionPct={stats.qrCompletionPct}
            vegCount={stats.vegCount}
            nonVegCount={stats.nonVegCount}
            pendingCount={stats.pendingCount}
          />
        </Suspense>

        {/* Sports Goods & Kit Allocation Summary Matrix */}
        <div className="card p-0 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-stone flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-forest font-display text-lg uppercase">
                Goods &amp; Equipment Allocation Overview
              </h2>
              <p className="text-xs text-charcoal-muted">
                Team kits require full squads (Cricket: 11, Throwball: 12, Volleyball: 12); Athletics &amp; Badminton allocate per participant.
              </p>
            </div>
            <Link to="/admin/reports" className="text-xs text-forest font-semibold hover:underline">
              Full Allocation Report →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-stone">
                <tr>
                  <th className="table-header">Sport</th>
                  <th className="table-header">Model</th>
                  <th className="table-header">Registered</th>
                  <th className="table-header">Qualifying Teams</th>
                  <th className="table-header">Allocation Rule</th>
                  <th className="table-header">Expected Units</th>
                  <th className="table-header">Distributed</th>
                </tr>
              </thead>
              <tbody>
                {allocationReport.bySport.map((row) => (
                  <tr key={row.sportId} className="table-row">
                    <td className="table-cell font-semibold text-charcoal">{row.sportName}</td>
                    <td className="table-cell text-xs">
                      {row.participationModel === 'team' ? `Team (${row.qualifyingSize})` : 'Individual'}
                    </td>
                    <td className="table-cell font-mono text-xs">{row.participantsCount}</td>
                    <td className="table-cell text-xs">
                      {row.participationModel === 'team' ? (
                        <span>
                          <strong className="text-forest">{row.qualifyingTeamsCount}</strong> full
                          {row.incompleteTeamsCount > 0 && (
                            <span className="text-charcoal-muted"> ({row.incompleteTeamsCount} incomplete)</span>
                          )}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="table-cell text-xs">
                      <span className={row.confirmationRequired ? 'text-gold-ink font-medium' : 'text-charcoal'}>
                        {row.allocationSummary}
                      </span>
                    </td>
                    <td className="table-cell font-mono font-bold text-forest">
                      {row.expectedUnits}
                    </td>
                    <td className="table-cell font-mono text-xs font-semibold text-success">
                      {row.distributedUnits}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {allocationReport.historicalParticipantsCount > 0 && (
            <div className="px-4 py-2.5 bg-cream border-t border-stone text-xs text-charcoal-muted">
              Preserving {allocationReport.historicalParticipantsCount} historical registration(s) from retired sports ({allocationReport.historicalSportIds.join(', ')}).
            </div>
          )}
        </div>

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
                    <th className="table-header">Participant</th>
                    <th className="table-header">Sport</th>
                    <th className="table-header">Meal / QR</th>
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
                            {s.email}{s.mobile ? ` · ${s.mobile}` : ''}
                          </div>
                        </td>
                        <td className="table-cell">{getSportName(s.selectedSport, sports)}</td>
                        <td className="table-cell">
                          <span className={`text-xs font-semibold ${s.studentQrCredentialId ? 'text-success' : 'text-charcoal-muted'}`}>
                            {s.purchasedGoods?.length
                              ? formatGoodsSummary(s.purchasedGoods)
                              : 'Pending'}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Meal & Handover Summary */}
          <div className="card p-0 overflow-hidden">
            <div className="p-5 border-b border-stone flex items-center justify-between">
              <h2 className="text-forest font-display text-lg uppercase">E-Pass &amp; Meal Handovers</h2>
              <Link to="/admin/scanner" className="text-xs text-forest font-semibold hover:underline">
                Scan QR →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-stone">
                  <tr>
                    <th className="table-header">Participant</th>
                    <th className="table-header">Meal</th>
                    <th className="table-header">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {students.filter((s) => Boolean(s.studentQrCredentialId)).length === 0 ? (
                    <tr>
                      <td colSpan={3} className="table-cell text-center py-8 text-charcoal-muted">
                        No Meal E-Passes issued yet
                      </td>
                    </tr>
                  ) : (
                    students
                      .filter((s) => Boolean(s.studentQrCredentialId))
                      .slice(0, 6)
                      .map((s) => (
                        <tr key={s.uid} className="table-row">
                          <td className="table-cell">
                            <div className="font-medium text-charcoal">{s.name}</div>
                            <div className="text-xs font-mono text-forest font-semibold">
                              {(s.mobile || s.email)} · {getSportName(s.selectedSport, sports)}
                            </div>
                          </td>
                          <td className="table-cell text-xs font-semibold">
                            {s.purchasedGoods?.[0]?.variant || 'Veg'}
                          </td>
                          <td className="table-cell">
                            <span className={`text-xs font-semibold ${s.goodsDelivered ? 'text-success' : 'text-gold-ink'}`}>
                              {s.goodsDelivered ? 'Delivered' : 'Ready'}
                            </span>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Immutable Recent Audit Log Feed */}
        <div className="card p-0 overflow-hidden">
          <div className="p-5 border-b border-stone flex items-center justify-between gap-3">
            <div>
              <h2 className="text-forest font-display text-lg uppercase">Recent Immutable Audit Trail</h2>
              <p className="text-xs text-charcoal-muted">
                Append-only verification, meal handover, correction, and admin activity log
              </p>
            </div>
            <Link to="/admin/reports?tab=audit" className="text-xs text-forest font-semibold hover:underline whitespace-nowrap">
              Open Full Audit Trail →
            </Link>
          </div>
          <div className="divide-y divide-stone/70">
            {recentAudit.length === 0 ? (
              <div className="px-5 py-6 text-xs text-charcoal-muted text-center">
                No audit events recorded yet.
              </div>
            ) : (
              recentAudit.map((entry) => (
                <div key={entry.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-brand-ink">{entry.action}</span>
                      <span className="font-mono text-charcoal-muted truncate">{entry.target}</span>
                    </div>
                    <div className="text-charcoal mt-1 truncate">{entry.summary}</div>
                  </div>
                  <div className="text-[11px] text-charcoal-muted whitespace-nowrap flex-shrink-0">
                    {formatDateTime(entry.timestamp)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
