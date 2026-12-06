import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  FileXls,
  FileText,
  DownloadSimple,
  UsersThree,
  Barbell,
  SpinnerGap,
  CaretLeft,
  CaretRight,
  ArrowsClockwise,
  WarningCircle,
  Trophy,
  ForkKnife,
  SlidersHorizontal,
  Stack,
  ShieldCheck,
  ChartBar,
  Check,
  Plus,
} from '@phosphor-icons/react';
import AdminLayout from '../../components/layout/AdminLayout';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import { TableSkeleton } from '../../components/ui/Skeleton';
import {
  getAllSportsAdmin,
  getAllStudentsComplete,
  getAuditLogsPage,
  getTeamsByStatus,
} from '../../lib/firestore';
import {
  calculateSportsAllocations,
  OFFICIAL_ACTIVE_SPORT_IDS,
} from '../../data/officialSports';
import { formatGoodsSummary } from '../../data/officialGoods';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import {
  exportReportCSV,
  exportReportPDF,
  exportReportXLSX,
} from '../../lib/reportExports';
import {
  useAppStore,
  type AuditLogRecord,
  type SportData,
  type StudentProfile,
  type TeamData,
} from '../../store/appStore';
import {
  formatDate,
  formatDateTime,
  getSportById,
  getSportCategoryLabel,
  getSportName,
} from '../../utils/helpers';
import toast from 'react-hot-toast';

type ReportLevelKey = 'overview' | 'students' | 'audit';
type ReportKey =
  | 'goods_allocation'
  | 'sport_summary'
  | 'team_summary'
  | 'all_participants'
  | 'sport_participants'
  | 'student_goods_qr'
  | 'audit_trail';

interface ReportDefinition {
  key: ReportKey;
  level: ReportLevelKey;
  label: string;
  desc: string;
  icon: typeof UsersThree;
}

const REPORT_DEFINITIONS: ReportDefinition[] = [
  // Level 1: Event, Goods Allocation & Sport Level
  {
    key: 'goods_allocation',
    level: 'overview',
    label: 'Goods & Kit Allocation',
    desc: 'Qualifying full-team kits (Cricket 11, Throwball 12, Volleyball 12) & individual gear vs distributed counts',
    icon: Stack,
  },
  {
    key: 'sport_summary',
    level: 'overview',
    label: 'Sport & Meal Summary',
    desc: 'Registrations, participation mode, Veg/Non-Veg meal counts & E-Passes per sport',
    icon: Trophy,
  },
  {
    key: 'team_summary',
    level: 'overview',
    label: 'Teams & Squad Rosters',
    desc: 'Team-wise roster strength, capacity fulfillment, captains & member counts',
    icon: Trophy,
  },
  // Level 2: Participant & Meal Pass Level
  {
    key: 'all_participants',
    level: 'students',
    label: 'All Participants',
    desc: 'Complete event participant registration records',
    icon: UsersThree,
  },
  {
    key: 'student_goods_qr',
    level: 'students',
    label: 'Meal Orders & QR E-Passes',
    desc: 'Veg/Non-Veg meal choices, E-Pass hashes & delivery state',
    icon: ForkKnife,
  },
  {
    key: 'sport_participants',
    level: 'students',
    label: 'Sport-Wise Participants',
    desc: 'Sport-wise participant breakdown with team & review notes',
    icon: Barbell,
  },
  // Level 3: Governance & Immutable Audit Trail
  {
    key: 'audit_trail',
    level: 'audit',
    label: 'Immutable Audit Trail',
    desc: 'Append-only log of QR verifications, meal handovers, corrections & admin edits',
    icon: ShieldCheck,
  },
];

const LEVEL_META: Array<{ key: ReportLevelKey; badge: string; title: string; subtitle: string }> = [
  {
    key: 'overview',
    badge: 'Level 1',
    title: 'Event, Sports & Teams',
    subtitle: 'Registrations, team rosters, E-Passes & Veg/Non-Veg meals per sport',
  },
  {
    key: 'students',
    badge: 'Level 2',
    title: 'Participants & Meal E-Passes',
    subtitle: 'All event participants, team memberships, Meal preferences & QR status',
  },
  {
    key: 'audit',
    badge: 'Level 3',
    title: 'Audit Trail',
    subtitle: 'Append-only admin & QR verification logs',
  },
];

const PAGE_SIZE = 25;

export default function AdminReports() {
  const { eventSettings } = useAppStore();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'audit' ? 'audit' : 'students';
  const [students, setStudents] = useState<StudentProfile[]>([]);

  const [sports, setSports] = useState<SportData[]>([]);
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [auditCursor, setAuditCursor] = useState<QueryDocumentSnapshot | undefined>(undefined);
  const [hasMoreAudit, setHasMoreAudit] = useState(false);
  const [loadingMoreAudit, setLoadingMoreAudit] = useState(false);
  const [auditActionFilter, setAuditActionFilter] = useState<string>('all');

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeLevel, setActiveLevel] = useState<ReportLevelKey>(initialTab);
  const [selectedReport, setSelectedReport] = useState<ReportKey>(
    initialTab === 'audit' ? 'audit_trail' : 'all_participants'
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'outdoor' | 'indoor'>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [generatedAt, setGeneratedAt] = useState<Date>(() => new Date());

  // Custom selected attributes per report key (persists cleanly while switching views)
  const [customColumnsByReport, setCustomColumnsByReport] = useState<Record<string, string[]>>({});
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [pdfProgress, setPdfProgress] = useState(0);

  const loadReportsData = useCallback(async (force = false) => {
    const [sRes, spRes, tRes, aRes] = await Promise.all([
      getAllStudentsComplete(force),
      getAllSportsAdmin(),
      getTeamsByStatus(undefined, true).catch(() => []),
      getAuditLogsPage(100, undefined, auditActionFilter),
    ]);
    return {
      students: sRes.students,
      sports: spRes,
      teams: tRes,
      auditLogs: aRes.logs,
      auditCursor: aRes.docs[aRes.docs.length - 1],
      hasMoreAudit: aRes.hasMore,
    };
  }, [auditActionFilter]);

  const handleLoadMoreAudit = async () => {
    if (!hasMoreAudit || !auditCursor || loadingMoreAudit) return;
    setLoadingMoreAudit(true);
    try {
      const next = await getAuditLogsPage(100, auditCursor, auditActionFilter);
      setAuditLogs((prev) => {
        const seen = new Set(prev.map((l) => l.id));
        return [...prev, ...next.logs.filter((l) => !seen.has(l.id))];
      });
      setAuditCursor(next.docs[next.docs.length - 1]);
      setHasMoreAudit(next.hasMore);
    } catch {
      toast.error('Unable to load additional audit logs');
    } finally {
      setLoadingMoreAudit(false);
    }
  };

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await loadReportsData(true);
      setStudents(res.students);
      setSports(res.sports);
      setTeams(res.teams);
      setAuditLogs(res.auditLogs);
      setAuditCursor(res.auditCursor);
      setHasMoreAudit(res.hasMoreAudit);
      setGeneratedAt(new Date());
    } catch {
      setLoadError('Unable to load report datasets. Check your connection and retry.');
      toast.error('Failed to load report datasets');
    } finally {
      setLoading(false);
    }
  }, [loadReportsData]);

  useEffect(() => {
    let active = true;
    loadReportsData(false)
      .then((res) => {
        if (!active) return;
        setStudents(res.students);
        setSports(res.sports);
        setTeams(res.teams);
        setAuditLogs(res.auditLogs);
        setAuditCursor(res.auditCursor);
        setHasMoreAudit(res.hasMoreAudit);
        setGeneratedAt(new Date());
        setLoadError(null);
      })
      .catch(() => {
        if (!active) return;
        setLoadError('Unable to load report datasets. Check your connection and retry.');
        toast.error('Failed to load report datasets');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadReportsData]);

  const teamById = useMemo(() => {
    const map = new Map<string, TeamData>();
    teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [teams]);

  const buildRowsForReport = useCallback(
    (reportKey: ReportKey): Record<string, unknown>[] => {
      const getCategoryForSport = (sportId: string) =>
        getSportCategoryLabel(getSportById(sportId, sports)?.category);

      const matchesSport = (sportId: string) => {
        if (sportFilter !== 'all' && sportId !== sportFilter) return false;
        if (categoryFilter === 'all') return true;
        const cat = getSportById(sportId, sports)?.category;
        return categoryFilter === 'indoor' ? cat === 'indoor' : cat !== 'indoor';
      };

      switch (reportKey) {
        case 'sport_summary': {
          const orderedSports = [...sports].sort((a, b) => a.displayOrder - b.displayOrder);
          return orderedSports
            .filter((sp) => {
              if (!matchesSport(sp.id)) return false;
              const regCount = students.filter((s) => s.selectedSport === sp.id).length;
              return sp.active !== false || regCount > 0;
            })
            .map((sp) => {
              const sportStudents = students.filter((s) => s.selectedSport === sp.id);
              const goodsLockedCount = sportStudents.filter((s) => Boolean(s.studentQrCredentialId)).length;
              const vegCount = sportStudents.filter((s) =>
                s.purchasedGoods?.some((g) => g.variant === 'Veg' || g.variant === 'Vegetarian')
              ).length;
              const nonVegCount = sportStudents.filter((s) =>
                s.purchasedGoods?.some((g) => g.variant === 'Non-Veg' || g.variant === 'Non-Vegetarian')
              ).length;
              const deliveredCount = sportStudents.filter((s) => s.goodsDelivered === true).length;
              const isRetired = !OFFICIAL_ACTIVE_SPORT_IDS.has(sp.id);
              return {
                Category: getSportCategoryLabel(sp.category),
                Sport: sp.name,
                Participation:
                  sp.participationModel === 'team' ? `Team (${sp.teamCapacity})` : 'Individual',
                Registrations: sportStudents.length,
                'E-Passes Issued': goodsLockedCount,
                'Veg Meals': vegCount,
                'Non-Veg Meals': nonVegCount,
                'Meals Delivered': deliveredCount,
                Status: isRetired ? 'Retired / Historical' : sp.active !== false ? 'Active' : 'Inactive',
              };
            });
        }

        case 'team_summary': {
          return teams
            .filter((t) => matchesSport(t.sportId))
            .map((t) => ({
              Team: t.name,
              Code: t.code,
              Sport: getSportName(t.sportId, sports),
              'Team Lead / Contact': t.leaderName || '—',
              Members: `${t.memberCount} / ${t.capacity}`,
              'Status': t.status === 'full' ? 'Qualifying (Full)' : t.status,
              'Kit Checked In': t.checkedIn ? 'Yes' : 'Pending',
              'Updated': formatDate(t.updatedAt),
            }));
        }

        case 'goods_allocation': {
          const allocReport = calculateSportsAllocations(students, teams, sports);
          return allocReport.bySport
            .filter((row) => matchesSport(row.sportId))
            .map((row) => ({
              Sport: row.sportName,
              Track: row.participationModel === 'team' ? `Team (${row.qualifyingSize})` : 'Individual',
              Registered: row.participantsCount,
              'Qualifying Teams': row.participationModel === 'team' ? row.qualifyingTeamsCount : '—',
              'Incomplete Teams': row.participationModel === 'team' ? row.incompleteTeamsCount : '—',
              'Allocation Rule': row.allocationSummary,
              'Expected Kits / Units': row.expectedUnits,
              'Items Expected':
                row.itemTotals.map((i) => `${i.name}: ${i.expectedQuantity}`).join(', ') || '—',
              'Distributed / Checked In': row.distributedUnits,
              Pending: row.pendingUnits,
              'Confirmation Flag': row.confirmationRequired ? 'Needs Confirmation' : 'Confirmed',
            }));
        }

        case 'all_participants':
          return students
            .filter((s) => matchesSport(s.selectedSport))
            .map((s) => {
              const sp = getSportById(s.selectedSport, sports);
              const teamObj = s.teamId ? teamById.get(s.teamId) : undefined;
              return {
                'Participant Name': s.name,
                Phone: s.mobile || '—',
                Email: s.email || '—',
                Category: getCategoryForSport(s.selectedSport),
                Sport: getSportName(s.selectedSport, sports),
                Participation:
                  sp?.participationModel === 'team' ? `Team (${sp.teamCapacity})` : 'Individual',
                Team: teamObj ? `${teamObj.name}${s.teamRole === 'leader' ? ' (Lead)' : ''}` : 'Individual',
                'Meal Order': formatGoodsSummary(s.purchasedGoods),
                'Meal Delivered': s.goodsDelivered ? 'Yes' : 'No',
                'Registered Date': formatDate(s.registrationDate),
              };
            });

        case 'student_goods_qr':
          return students
            .filter((s) => matchesSport(s.selectedSport))
            .map((s) => ({
              'Participant Name': s.name,
              Phone: s.mobile || '—',
              Email: s.email || '—',
              Sport: getSportName(s.selectedSport, sports),
              'Meal Preference': formatGoodsSummary(s.purchasedGoods),
              'Order Ref': s.goodsPurchaseRef || '—',
              'E-Pass QR ID': s.studentQrCredentialId || 'Not Issued',
              'Delivery Status': !s.studentQrCredentialId
                ? 'QR Pending'
                : s.goodsDelivered
                ? 'Delivered'
                : 'Ready for Pickup',
              'Locked At': s.goodsLockedAt ? formatDateTime(s.goodsLockedAt) : '—',
            }));

        case 'sport_participants':
          return students
            .filter((s) => matchesSport(s.selectedSport))
            .map((s) => {
              const teamObj = s.teamId ? teamById.get(s.teamId) : undefined;
              return {
                Category: getCategoryForSport(s.selectedSport),
                Sport: getSportName(s.selectedSport, sports),
                Team: teamObj ? teamObj.name : 'Individual',
                'Participant Name': s.name,
                Phone: s.mobile || '—',
                Email: s.email || '—',
                'Meal Order': formatGoodsSummary(s.purchasedGoods),
                'Extra Info': s.extraFields
                  ? Object.entries(s.extraFields)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join('; ')
                  : '—',
              };
            });

        case 'audit_trail':
          return auditLogs
            .filter((log) => auditActionFilter === 'all' || log.action === auditActionFilter)
            .map((log) => ({
              Timestamp: formatDateTime(log.timestamp),
              Action: log.action,
              Target: log.target,
              Actor: log.actorId,
              Summary: log.summary,
            }));
      }
    },
    [categoryFilter, sportFilter, sports, students, teams, teamById, auditLogs, auditActionFilter]
  );

  const filterRowsBySearch = useCallback(
    (rows: Record<string, unknown>[]) => {
      const q = searchQuery.trim().toLowerCase();
      if (!q) return rows;
      return rows.filter((row) =>
        Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q))
      );
    },
    [searchQuery]
  );

  const projectAttributes = (
    rows: Record<string, unknown>[],
    reportKey: ReportKey
  ): Record<string, unknown>[] => {
    if (rows.length === 0) return rows;
    const allKeys = Object.keys(rows[0]);
    const custom = customColumnsByReport[reportKey];
    const activeKeys =
      custom && custom.length > 0 ? allKeys.filter((k) => custom.includes(k)) : allKeys;
    const finalKeys = activeKeys.length > 0 ? activeKeys : allKeys;
    return rows.map((row) => {
      const projected: Record<string, unknown> = {};
      for (const k of finalKeys) {
        projected[k] = row[k];
      }
      return projected;
    });
  };

  const activeReportMeta =
    REPORT_DEFINITIONS.find((r) => r.key === selectedReport) || REPORT_DEFINITIONS[0];

  const rawRows = useMemo(
    () => filterRowsBySearch(buildRowsForReport(selectedReport)),
    [filterRowsBySearch, buildRowsForReport, selectedReport]
  );

  const availableAttributes = useMemo(
    () => (rawRows.length > 0 ? Object.keys(rawRows[0]) : []),
    [rawRows]
  );

  const selectedAttributes = useMemo(() => {
    const saved = customColumnsByReport[selectedReport];
    if (!saved || saved.length === 0) return availableAttributes;
    const valid = availableAttributes.filter((k) => saved.includes(k));
    return valid.length > 0 ? valid : availableAttributes;
  }, [availableAttributes, customColumnsByReport, selectedReport]);

  const reportData = useMemo(
    () => projectAttributes(rawRows, selectedReport),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawRows, selectedReport, customColumnsByReport]
  );

  const totalPages = Math.max(1, Math.ceil(reportData.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = reportData.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const toggleAttribute = (attr: string) => {
    const current = selectedAttributes;
    if (current.includes(attr)) {
      if (current.length <= 1) {
        toast.error('At least one attribute must remain selected');
        return;
      }
      setCustomColumnsByReport((prev) => ({
        ...prev,
        [selectedReport]: current.filter((a) => a !== attr),
      }));
    } else {
      const ordered = availableAttributes.filter((a) => a === attr || current.includes(a));
      setCustomColumnsByReport((prev) => ({
        ...prev,
        [selectedReport]: ordered,
      }));
    }
  };

  const selectAllAttributes = () => {
    setCustomColumnsByReport((prev) => {
      const copy = { ...prev };
      delete copy[selectedReport];
      return copy;
    });
  };

  const selectCompactAttributes = () => {
    if (availableAttributes.length <= 5) return;
    setCustomColumnsByReport((prev) => ({
      ...prev,
      [selectedReport]: availableAttributes.slice(0, 5),
    }));
  };

  const runDownload = async (
    format: 'csv' | 'xlsx' | 'pdf',
    reportKey: ReportKey,
    scopeLabel?: string
  ) => {
    const def = REPORT_DEFINITIONS.find((d) => d.key === reportKey) || activeReportMeta;
    const rowsForKey = projectAttributes(
      filterRowsBySearch(buildRowsForReport(reportKey)),
      reportKey
    );
    if (!rowsForKey.length) {
      toast.error(`No records in "${def.label}" matching current filters`);
      return;
    }

    const opKey = `${reportKey}:${format}`;
    setExportingKey(opKey);
    if (format === 'pdf') setPdfProgress(5);

    try {
      const fileStem = `retro-${reportKey}`;
      if (format === 'csv') {
        exportReportCSV(rowsForKey, fileStem);
        toast.success(`${def.label} CSV downloaded`);
      } else if (format === 'xlsx') {
        await exportReportXLSX([{ name: def.label, data: rowsForKey }], fileStem);
        toast.success(`${def.label} Excel (.xlsx) downloaded`);
      } else {
        const categoryName =
          categoryFilter === 'all'
            ? 'All Categories'
            : categoryFilter === 'indoor'
            ? 'Indoor Sports'
            : 'Outdoor Sports';
        const sportName =
          sportFilter === 'all' ? 'All Sports' : getSportName(sportFilter, sports);
        const filterParts = [`Category: ${categoryName}`, `Sport: ${sportName}`];
        if (searchQuery.trim()) filterParts.push(`Search: "${searchQuery.trim()}"`);

        await exportReportPDF(
          rowsForKey,
          {
            title: scopeLabel || def.label,
            subtitle: def.desc,
            institution: eventSettings?.collegeName
              ? `${RETRO_OFFICIAL_IDENTITY.primaryBrand} · ${RETRO_OFFICIAL_IDENTITY.officialEventTitle} · ${eventSettings.collegeName}`
              : `${RETRO_OFFICIAL_IDENTITY.primaryBrand} · ${RETRO_OFFICIAL_IDENTITY.officialEventTitle}`,
            generatedAt,
            filterSummary: filterParts.join('  |  '),
          },
          fileStem,
          setPdfProgress
        );
        toast.success(`${def.label} A4 PDF downloaded`);
      }
    } catch {
      toast.error(`Unable to export ${format.toUpperCase()} report`);
    } finally {
      setExportingKey(null);
      setPdfProgress(0);
    }
  };

  const levelReports = REPORT_DEFINITIONS.filter((r) => r.level === activeLevel);
  const currentLevelMeta = LEVEL_META.find((l) => l.key === activeLevel) || LEVEL_META[0];

  const handleSelectLevel = (lvl: ReportLevelKey) => {
    setActiveLevel(lvl);
    const first = REPORT_DEFINITIONS.find((r) => r.level === lvl);
    if (first) {
      setSelectedReport(first.key);
      setPage(1);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-5">
        {/* Header + Global Refresh */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-cream-surface border border-stone rounded-2xl p-4 sm:p-5 shadow-elevation-base">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="icon-box w-11 h-11 bg-brand-highlight border-brand/30 text-brand">
              <ChartBar weight="duotone" className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-none">
                Reports &amp; Exports
              </h1>
              <p className="text-charcoal-muted text-xs sm:text-sm mt-1">
                Complete event participant reporting, team roster summaries, custom attributes &amp; branded A4 PDF output
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || exportingKey !== null}
            className="btn-secondary text-xs sm:text-sm py-2.5 px-4 self-start lg:self-auto"
          >
            <ArrowsClockwise className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Data
          </button>
        </div>

        {/* 3 Structured Report Levels — Each Level Has Direct Download Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {LEVEL_META.map((lvl) => {
            const isCurrent = activeLevel === lvl.key;
            const defaultReportForLevel =
              isCurrent
                ? selectedReport
                : REPORT_DEFINITIONS.find((r) => r.level === lvl.key)?.key || 'sport_summary';
            const lvlRowCount = filterRowsBySearch(buildRowsForReport(defaultReportForLevel)).length;

            return (
              <div
                key={lvl.key}
                className={`rounded-2xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? 'bg-shell text-[#FFF4E8] border-brand shadow-elevation-selected ring-2 ring-brand/40'
                    : 'bg-cream-surface border-stone hover:border-brand/50 shadow-elevation-base'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectLevel(lvl.key)}
                  className="text-left w-full"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg inline-flex items-center gap-1 ${
                        isCurrent ? 'bg-brand text-white' : 'bg-brand-highlight text-brand-ink'
                      }`}
                    >
                      <Stack weight="duotone" className="w-3 h-3" /> {lvl.badge}
                    </span>
                    <span
                      className={`text-xs font-mono font-bold tabular-nums ${
                        isCurrent ? 'text-brand-light' : 'text-charcoal-muted'
                      }`}
                    >
                      {loading ? '—' : `${lvlRowCount} rows`}
                    </span>
                  </div>
                  <div className={`font-display text-lg uppercase font-bold ${isCurrent ? 'text-[#FFF4E8]' : 'text-charcoal'}`}>
                    {lvl.title}
                  </div>
                  <div className={`text-xs mt-0.5 ${isCurrent ? 'text-[#FFF4E8]/80' : 'text-charcoal-muted'}`}>
                    {lvl.subtitle}
                  </div>
                </button>

                {/* Per-Level Direct Download Controls */}
                <div className={`pt-3 border-t flex items-center gap-1.5 ${isCurrent ? 'border-white/15' : 'border-stone'}`}>
                  {(['csv', 'xlsx', 'pdf'] as const).map((fmt) => {
                    const busy = exportingKey === `${defaultReportForLevel}:${fmt}`;
                    return (
                      <button
                        key={fmt}
                        type="button"
                        disabled={loading || exportingKey !== null || lvlRowCount === 0}
                        onClick={() => runDownload(fmt, defaultReportForLevel)}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-bold uppercase inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-45 ${
                          fmt === 'pdf'
                            ? 'bg-brand text-white hover:bg-brand-deep'
                            : isCurrent
                            ? 'bg-white/10 text-[#FFF4E8] hover:bg-white/20 border border-white/15'
                            : 'bg-cream border border-stone-dark text-charcoal hover:bg-brand-highlight'
                        }`}
                      >
                        {busy ? (
                          <SpinnerGap className="w-3 h-3 animate-spin" />
                        ) : fmt === 'pdf' ? (
                          <FileText weight="duotone" className="w-3 h-3" />
                        ) : fmt === 'xlsx' ? (
                          <FileXls weight="duotone" className="w-3 h-3" />
                        ) : (
                          <DownloadSimple className="w-3 h-3" />
                        )}
                        {fmt === 'pdf' && busy ? `${pdfProgress}%` : fmt}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Sub-Reports Inside Active Level */}
        <div className="flex flex-wrap gap-2">
          {levelReports.map((rep) => {
            const active = selectedReport === rep.key;
            return (
              <button
                key={rep.key}
                type="button"
                onClick={() => {
                  setSelectedReport(rep.key);
                  setPage(1);
                }}
                className={`px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-forest text-cream border-forest shadow-elevation-base'
                    : 'bg-cream-surface text-charcoal border-stone hover:border-forest/50'
                }`}
              >
                <rep.icon weight={active ? 'duotone' : 'regular'} className={`w-4 h-4 ${active ? 'text-gold' : 'text-forest'}`} />
                {rep.label}
              </button>
            );
          })}
        </div>

        {/* Live Data Summary Strip for Reports (strictly real database metrics) */}
        {!loading && activeLevel !== 'audit' && students.length > 0 && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Dataset Completeness',
                value: `${students.length} records`,
                sub: '100% cursor-paginated',
                icon: UsersThree,
                tone: 'text-forest',
              },
              {
                label: 'Sports Covered',
                value: `${new Set(students.map((s) => s.selectedSport).filter(Boolean)).size} active`,
                sub: `${teams.length} team squad(s)`,
                icon: Trophy,
                tone: 'text-brand-ink',
              },
              {
                label: 'E-Pass Readiness',
                value: `${students.filter((s) => Boolean(s.studentQrCredentialId)).length} / ${students.length}`,
                sub: `${Math.round((students.filter((s) => Boolean(s.studentQrCredentialId)).length / students.length) * 100)}% QR issued`,
                icon: ForkKnife,
                tone: 'text-success',
              },
              {
                label: 'Current View Rows',
                value: `${reportData.length}`,
                sub: activeReportMeta.label,
                icon: ChartBar,
                tone: 'text-gold-ink',
              },
            ].map((item) => (
              <div key={item.label} className="stat-card py-3 px-4 gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                    {item.label}
                  </span>
                  <item.icon weight="duotone" className={`w-4 h-4 ${item.tone}`} />
                </div>
                <div className={`font-display text-lg sm:text-xl font-bold tabular-nums ${item.tone}`}>
                  {item.value}
                </div>
                <div className="text-[11px] text-charcoal-muted truncate">{item.sub}</div>
              </div>
            ))}
          </div>
        )}

        {/* Structured Search & Filters */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3 items-center">
            <div className="col-span-2 lg:col-span-6">
              <StructuredSearchInput
                value={searchQuery}
                onChange={(val) => {
                  setSearchQuery(val);
                  setPage(1);
                }}
                placeholder="Search records by name, team, phone, QR ID..."
                ariaLabel="Search reports"
              />
            </div>
            <div className="col-span-1 lg:col-span-3">
              {activeLevel === 'audit' ? (
                <select
                  value={auditActionFilter}
                  onChange={(e) => {
                    setAuditActionFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter audit logs by action"
                  className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm"
                >
                  <option value="all">All Audit Actions</option>
                  <option value="VERIFY_STUDENT_GOODS_QR">E-Pass QR Verification</option>
                  <option value="DELIVER_STUDENT_GOODS">Meal Handover</option>
                  <option value="CORRECT_STUDENT_GOODS_QR">Meal Order Correction</option>
                  <option value="UPDATE_STUDENT">Participant Updates</option>
                  <option value="UPDATE_EVENT_SETTINGS">Event Settings</option>
                </select>
              ) : (
                <select
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value as 'all' | 'outdoor' | 'indoor');
                    setSportFilter('all');
                    setPage(1);
                  }}
                  aria-label="Filter report by sport category"
                  className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm"
                >
                  <option value="all">All Categories</option>
                  <option value="outdoor">Outdoor Sports</option>
                  <option value="indoor">Indoor Sports</option>
                </select>
              )}
            </div>
            <div className="col-span-1 lg:col-span-3">
              <select
                value={sportFilter}
                onChange={(e) => {
                  setSportFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter report by sport"
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm"
              >
                <option value="all">All Sports</option>
                {sports
                  .filter((sp) =>
                    categoryFilter === 'all'
                      ? true
                      : categoryFilter === 'indoor'
                      ? sp.category === 'indoor'
                      : sp.category !== 'indoor'
                  )
                  .map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>

        {/* Custom Attribute / Column Picker */}
        {availableAttributes.length > 0 && (
          <div className="card p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-forest flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-gold-ink" />
                Choose Attributes to Include ({selectedAttributes.length} / {availableAttributes.length})
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={selectAllAttributes}
                  className="text-forest hover:underline font-semibold"
                >
                  Select All
                </button>
                <span className="text-stone-dark">·</span>
                <button
                  type="button"
                  onClick={selectCompactAttributes}
                  className="text-gold-ink hover:underline font-semibold"
                >
                  Compact 5-Col Print Fit
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {availableAttributes.map((attr) => {
                const picked = selectedAttributes.includes(attr);
                return (
                  <button
                    key={attr}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => toggleAttribute(attr)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border inline-flex items-center gap-1 transition-colors ${
                      picked
                        ? 'bg-forest/10 border-forest/45 text-forest font-semibold'
                        : 'bg-cream border-stone text-charcoal-muted hover:border-stone-dark'
                    }`}
                  >
                    {picked ? (
                      <Check weight="bold" className="w-3 h-3" />
                    ) : (
                      <Plus className="w-3 h-3" />
                    )}
                    <span>{attr}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active View Preview & Direct Custom-Attribute Downloads */}
        <div className="card overflow-hidden p-0">
          <div className="p-4 border-b border-stone flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-forest flex items-center gap-2">
                <span className="text-xs font-bold uppercase text-gold-ink">{currentLevelMeta.badge}</span>
                <span>·</span>
                <span>{activeReportMeta.label} ({reportData.length} rows)</span>
              </div>
              <div className="text-xs text-charcoal-muted mt-0.5">
                {selectedAttributes.length} attributes selected · Page {safePage} of {totalPages}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeLevel === 'audit' && hasMoreAudit && (
                <button
                  type="button"
                  onClick={handleLoadMoreAudit}
                  disabled={loadingMoreAudit}
                  className="btn-secondary text-xs py-2 px-3"
                >
                  {loadingMoreAudit ? <SpinnerGap className="w-3.5 h-3.5 animate-spin" /> : null}
                  Load Next Audit Page
                </button>
              )}
              <button
                type="button"
                onClick={() => runDownload('csv', selectedReport)}
                disabled={loading || exportingKey !== null || reportData.length === 0}
                className="btn-secondary text-xs py-2 px-3"
              >
                <DownloadSimple className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => runDownload('xlsx', selectedReport)}
                disabled={loading || exportingKey !== null || reportData.length === 0}
                className="btn-secondary text-xs py-2 px-3 border-gold text-gold-ink hover:bg-gold/15"
              >
                <FileXls weight="duotone" className="w-3.5 h-3.5" /> Excel
              </button>
              <button
                type="button"
                onClick={() => runDownload('pdf', selectedReport)}
                disabled={loading || exportingKey !== null || reportData.length === 0}
                className="btn-primary text-xs py-2 px-3.5"
              >
                <FileText weight="duotone" className="w-3.5 h-3.5" />
                {exportingKey === `${selectedReport}:pdf` ? `A4 PDF (${pdfProgress}%)` : 'Print A4 PDF'}
              </button>

              {totalPages > 1 && (
                <div className="flex items-center gap-1 ml-1">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={safePage <= 1}
                    aria-label="Previous report page"
                    className="p-1.5 rounded-lg bg-cream-elevated border border-stone-dark text-charcoal-muted hover:text-forest disabled:opacity-40"
                  >
                    <CaretLeft className="w-4 h-4" />
                  </button>
                  <span className="text-xs text-charcoal font-mono tabular-nums px-1">
                    {safePage}/{totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    aria-label="Next report page"
                    className="p-1.5 rounded-lg bg-cream-elevated border border-stone-dark text-charcoal-muted hover:text-forest disabled:opacity-40"
                  >
                    <CaretRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            {loading ? (
              <TableSkeleton rows={6} cols={5} />
            ) : loadError ? (
              <div className="text-center py-14 px-4">
                <WarningCircle weight="duotone" className="w-10 h-10 text-terracotta mx-auto mb-3" />
                <p className="text-sm text-charcoal font-medium mb-2">{loadError}</p>
                <button type="button" onClick={handleRefresh} className="btn-secondary text-xs py-2 px-4">
                  <ArrowsClockwise className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : reportData.length === 0 ? (
              <div className="text-center py-14 text-charcoal-muted text-sm">
                No records match the selected report category and filters.
              </div>
            ) : (
              <table className="w-full">
                <thead className="border-b border-stone sticky top-0 z-10">
                  <tr>
                    {selectedAttributes.map((col) => (
                      <th key={col} className="table-header">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.map((row, idx) => (
                    <tr key={(safePage - 1) * PAGE_SIZE + idx} className="table-row">
                      {selectedAttributes.map((col) => (
                        <td key={col} className="table-cell text-xs whitespace-nowrap tabular-nums">
                          {String(row[col] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
