import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Users,
  CheckCircle,
  Clock,
  UserX,
  Dumbbell,
  Crown,
  ClipboardList,
  Loader2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  Trophy,
  ShoppingBag,
  SlidersHorizontal,
  Layers,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { getAllSportsAdmin, getAllStudents, getTeamsByStatus } from '../../lib/firestore';
import { formatGoodsSummary } from '../../data/officialGoods';
import {
  exportReportCSV,
  exportReportPDF,
  exportReportXLSX,
} from '../../lib/reportExports';
import {
  useAppStore,
  type SportData,
  type StudentProfile,
  type TeamData,
} from '../../store/appStore';
import {
  formatDate,
  formatDateTime,
  formatStudentAcademic,
  getSportById,
  getSportCategoryLabel,
  getSportName,
} from '../../utils/helpers';
import toast from 'react-hot-toast';

type ReportLevelKey = 'overview' | 'teams' | 'students';
type ReportKey =
  | 'sport_summary'
  | 'full_teams'
  | 'incomplete_teams'
  | 'team_leaders'
  | 'team_member_details'
  | 'all_participants'
  | 'unassigned_students'
  | 'sport_participants'
  | 'student_goods_qr';

interface ReportDefinition {
  key: ReportKey;
  level: ReportLevelKey;
  label: string;
  desc: string;
  icon: typeof Users;
}

const REPORT_DEFINITIONS: ReportDefinition[] = [
  // Level 1: Event & Discipline Level
  {
    key: 'sport_summary',
    level: 'overview',
    label: 'Discipline Summary',
    desc: 'Registrations, full teams, arrival check-ins & goods per sport',
    icon: Trophy,
  },
  // Level 2: Team & Squad Level
  {
    key: 'full_teams',
    level: 'teams',
    label: 'Full Teams (QR Ready)',
    desc: 'Completed squads eligible for gate check-in',
    icon: CheckCircle,
  },
  {
    key: 'incomplete_teams',
    level: 'teams',
    label: 'Incomplete Squads',
    desc: 'Teams needing additional members',
    icon: Clock,
  },
  {
    key: 'team_leaders',
    level: 'teams',
    label: 'Team Leaders',
    desc: 'Captains and direct contact details',
    icon: Crown,
  },
  {
    key: 'team_member_details',
    level: 'teams',
    label: 'Full Team Rosters',
    desc: 'Team-to-member expanded directory',
    icon: ClipboardList,
  },
  // Level 3: Student & Goods Level
  {
    key: 'all_participants',
    level: 'students',
    label: 'All Students',
    desc: 'Complete individual registration records',
    icon: Users,
  },
  {
    key: 'student_goods_qr',
    level: 'students',
    label: 'Goods & QR Passes',
    desc: 'Student purchases, locked hashes & handover state',
    icon: ShoppingBag,
  },
  {
    key: 'unassigned_students',
    level: 'students',
    label: 'Unassigned Students',
    desc: 'Registered participants not yet in a squad',
    icon: UserX,
  },
  {
    key: 'sport_participants',
    level: 'students',
    label: 'Sport-Wise Players',
    desc: 'Individual player breakdown with custom sport fields',
    icon: Dumbbell,
  },
];

const LEVEL_META: Array<{ key: ReportLevelKey; badge: string; title: string; subtitle: string }> = [
  {
    key: 'overview',
    badge: 'Level 1',
    title: 'Event & Sport Summary',
    subtitle: 'High-level discipline totals & readiness',
  },
  {
    key: 'teams',
    badge: 'Level 2',
    title: 'Team & Squad Operations',
    subtitle: 'Full teams, rosters, leaders & check-in',
  },
  {
    key: 'students',
    badge: 'Level 3',
    title: 'Students & Purchased Goods',
    subtitle: 'Individual participants, locked goods & QR state',
  },
];

const PAGE_SIZE = 25;

export default function AdminReports() {
  const { eventSettings } = useAppStore();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeLevel, setActiveLevel] = useState<ReportLevelKey>('students');
  const [selectedReport, setSelectedReport] = useState<ReportKey>('all_participants');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'outdoor' | 'indoor'>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [generatedAt, setGeneratedAt] = useState<Date>(() => new Date());

  // Custom selected attributes per report key (persists cleanly while switching views)
  const [customColumnsByReport, setCustomColumnsByReport] = useState<Record<string, string[]>>({});
  const [exportingKey, setExportingKey] = useState<string | null>(null);
  const [pdfProgress, setPdfProgress] = useState(0);

  const loadReportsData = useCallback(async () => {
    const [sRes, tRes, spRes] = await Promise.all([
      getAllStudents(5000),
      getTeamsByStatus(undefined, true),
      getAllSportsAdmin(),
    ]);
    return { students: sRes.students, teams: tRes, sports: spRes };
  }, []);

  const handleRefresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await loadReportsData();
      setStudents(res.students);
      setTeams(res.teams);
      setSports(res.sports);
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
    loadReportsData()
      .then((res) => {
        if (!active) return;
        setStudents(res.students);
        setTeams(res.teams);
        setSports(res.sports);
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

  const studentMap = useMemo(() => {
    const m = new Map<string, StudentProfile>();
    students.forEach((s) => m.set(s.uid, s));
    return m;
  }, [students]);

  const teamMap = useMemo(() => {
    const m = new Map<string, TeamData>();
    teams.forEach((t) => m.set(t.id, t));
    return m;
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
              const sportTeams = teams.filter((t) => t.sportId === sp.id && t.status !== 'disbanded');
              return sp.active !== false || regCount > 0 || sportTeams.length > 0;
            })
            .map((sp) => {
              const sportStudents = students.filter((s) => s.selectedSport === sp.id);
              const sportTeams = teams.filter((t) => t.sportId === sp.id && t.status !== 'disbanded');
              const fullCount = sportTeams.filter((t) => t.status === 'full').length;
              const checkedInCount = sportTeams.filter((t) => t.checkedIn).length;
              const goodsLockedCount = sportStudents.filter((s) => Boolean(s.studentQrCredentialId)).length;
              return {
                Category: getSportCategoryLabel(sp.category),
                Sport: sp.name,
                Capacity: sp.teamCapacity,
                Registrations: sportStudents.length,
                'Active Teams': sportTeams.length,
                'Full Teams': fullCount,
                'Checked-In Teams': checkedInCount,
                'Goods QR Issued': goodsLockedCount,
                Status: sp.active !== false ? 'Active' : 'Inactive',
              };
            });
        }

        case 'full_teams':
          return teams
            .filter((t) => t.status === 'full' && matchesSport(t.sportId))
            .map((t) => {
              const leader = studentMap.get(t.leaderId);
              return {
                'Team Name': t.name,
                'Team Code': t.code,
                Category: getCategoryForSport(t.sportId),
                Sport: getSportName(t.sportId, sports),
                'Team Leader': leader?.name || t.leaderName || '—',
                'Leader Mobile': leader?.mobile || '—',
                'Leader Email': leader?.email || '—',
                Members: `${t.memberCount}/${t.capacity}`,
                'Checked In': t.checkedIn ? 'Yes' : 'No',
                'QR Credential': t.qrCredentialId || '—',
                'Created Date': formatDate(t.createdAt),
              };
            });

        case 'incomplete_teams':
          return teams
            .filter((t) => t.status === 'incomplete' && matchesSport(t.sportId))
            .map((t) => {
              const leader = studentMap.get(t.leaderId);
              return {
                'Team Name': t.name,
                'Team Code': t.code,
                Category: getCategoryForSport(t.sportId),
                Sport: getSportName(t.sportId, sports),
                'Team Leader': leader?.name || t.leaderName || '—',
                'Leader Mobile': leader?.mobile || '—',
                'Current Members': t.memberCount,
                Capacity: t.capacity,
                'Slots Open': Math.max(0, t.capacity - t.memberCount),
                'Created Date': formatDate(t.createdAt),
              };
            });

        case 'team_leaders':
          return teams
            .filter((t) => t.status !== 'disbanded' && matchesSport(t.sportId))
            .map((t) => {
              const leader = studentMap.get(t.leaderId);
              return {
                'Leader Name': leader?.name || t.leaderName || '—',
                'Roll Number': leader?.rollNumber || '—',
                Mobile: leader?.mobile || '—',
                Email: leader?.email || '—',
                Academic: formatStudentAcademic(leader),
                'Team Name': t.name,
                'Team Code': t.code,
                Sport: getSportName(t.sportId, sports),
                Progress: `${t.memberCount}/${t.capacity}`,
                'Team Status': t.status,
              };
            });

        case 'team_member_details': {
          const rows: Record<string, unknown>[] = [];
          teams
            .filter((t) => t.status !== 'disbanded' && matchesSport(t.sportId))
            .forEach((t) => {
              t.memberIds.forEach((uid) => {
                const s = studentMap.get(uid);
                if (!s) return;
                rows.push({
                  'Team Name': t.name,
                  'Team Code': t.code,
                  Sport: getSportName(t.sportId, sports),
                  'Team Status': t.status,
                  'Member Name': s.name,
                  Role: uid === t.leaderId ? 'Leader' : 'Member',
                  'Roll Number': s.rollNumber,
                  Academic: formatStudentAcademic(s),
                  Mobile: s.mobile,
                  Email: s.email,
                  'Goods Purchased': formatGoodsSummary(s.purchasedGoods),
                });
              });
            });
          return rows;
        }

        case 'all_participants':
          return students
            .filter((s) => matchesSport(s.selectedSport))
            .map((s) => {
              const t = s.teamId ? teamMap.get(s.teamId) : undefined;
              return {
                'Student Name': s.name,
                'Roll Number': s.rollNumber,
                Department: s.department || '—',
                Class: s.className,
                Section: s.section,
                Mobile: s.mobile,
                Email: s.email,
                Category: getCategoryForSport(s.selectedSport),
                Sport: getSportName(s.selectedSport, sports),
                'Team Name': t?.name || 'Unassigned',
                'Team Code': t?.code || '—',
                'Team Role': s.teamRole || '—',
                'Goods Purchased': formatGoodsSummary(s.purchasedGoods),
                'Goods Delivered': s.goodsDelivered ? 'Yes' : 'No',
                'Registered Date': formatDate(s.registrationDate),
              };
            });

        case 'student_goods_qr':
          return students
            .filter((s) => matchesSport(s.selectedSport))
            .map((s) => ({
              'Student Name': s.name,
              'Roll Number': s.rollNumber,
              Academic: formatStudentAcademic(s),
              Mobile: s.mobile,
              Sport: getSportName(s.selectedSport, sports),
              'Goods Purchased': formatGoodsSummary(s.purchasedGoods),
              'Purchase Ref': s.goodsPurchaseRef || '—',
              'Student QR ID': s.studentQrCredentialId || 'Not Issued',
              'Delivery Status': !s.studentQrCredentialId
                ? 'QR Pending'
                : s.goodsDelivered
                ? 'Delivered'
                : 'Ready for Pickup',
              'Locked At': s.goodsLockedAt ? formatDateTime(s.goodsLockedAt) : '—',
            }));

        case 'unassigned_students':
          return students
            .filter((s) => !s.teamId && matchesSport(s.selectedSport))
            .map((s) => ({
              'Student Name': s.name,
              'Roll Number': s.rollNumber,
              Department: s.department || '—',
              Class: s.className,
              Section: s.section,
              Mobile: s.mobile,
              Email: s.email,
              Sport: getSportName(s.selectedSport, sports),
              'Goods Purchased': formatGoodsSummary(s.purchasedGoods),
              'Registered Date': formatDate(s.registrationDate),
            }));

        case 'sport_participants':
          return students
            .filter((s) => matchesSport(s.selectedSport))
            .map((s) => {
              const t = s.teamId ? teamMap.get(s.teamId) : undefined;
              return {
                Category: getCategoryForSport(s.selectedSport),
                Sport: getSportName(s.selectedSport, sports),
                'Student Name': s.name,
                'Roll Number': s.rollNumber,
                Academic: formatStudentAcademic(s),
                Mobile: s.mobile,
                Email: s.email,
                'Team Name': t?.name || 'Unassigned',
                'Team Role': s.teamRole || '—',
                'Extra Info': s.extraFields
                  ? Object.entries(s.extraFields)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join('; ')
                  : '—',
              };
            });
      }
    },
    [categoryFilter, sportFilter, sports, students, teams, studentMap, teamMap]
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
      const fileStem = `uba-retro26-${reportKey}`;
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
            institution: `RETRO 26 · ${eventSettings?.collegeName || 'Rajalakshmi Institute of Technology'}`,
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
        {/* Top-Left Institutional RIT Brand Header + Global Refresh */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-cream-surface border border-stone rounded-2xl p-4 sm:p-5 shadow-sm">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="bg-forest px-3 py-2 rounded-xl border border-gold/40 flex-shrink-0 shadow-sm">
              <img
                src="/logos/rit-logo.png"
                alt="Rajalakshmi Institute of Technology"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase leading-none">
                Reports &amp; Exports
              </h1>
              <p className="text-charcoal-muted text-xs sm:text-sm mt-1 truncate">
                Structured multi-level reporting with custom attribute selection &amp; branded A4 PDF output
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading || exportingKey !== null}
            className="btn-secondary text-xs sm:text-sm py-2.5 px-4 self-start lg:self-auto"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Data
          </button>
        </div>

        {/* 3 Structured Report Levels — Each Level Has Direct Download Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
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
                    ? 'bg-forest text-cream border-forest shadow-lg shadow-forest/15 ring-2 ring-gold/60'
                    : 'bg-cream-surface border-stone hover:border-forest/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectLevel(lvl.key)}
                  className="text-left w-full"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                        isCurrent ? 'bg-gold text-forest-deep' : 'bg-forest/10 text-forest'
                      }`}
                    >
                      <Layers className="w-3 h-3" /> {lvl.badge}
                    </span>
                    <span
                      className={`text-xs font-mono font-bold ${
                        isCurrent ? 'text-gold' : 'text-charcoal-muted'
                      }`}
                    >
                      {loading ? '—' : `${lvlRowCount} rows`}
                    </span>
                  </div>
                  <div className={`font-display text-lg uppercase font-bold ${isCurrent ? 'text-cream' : 'text-forest'}`}>
                    {lvl.title}
                  </div>
                  <div className={`text-xs mt-0.5 ${isCurrent ? 'text-cream/80' : 'text-charcoal-muted'}`}>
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
                            ? isCurrent
                              ? 'bg-gold text-forest-deep hover:bg-[#d6ab56]'
                              : 'bg-forest text-cream hover:bg-forest-hover'
                            : isCurrent
                            ? 'bg-white/10 text-cream hover:bg-white/20 border border-white/15'
                            : 'bg-cream border border-stone-dark text-forest hover:bg-stone/35'
                        }`}
                      >
                        {busy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : fmt === 'pdf' ? (
                          <FileText className="w-3 h-3" />
                        ) : fmt === 'xlsx' ? (
                          <FileSpreadsheet className="w-3 h-3" />
                        ) : (
                          <Download className="w-3 h-3" />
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
                    ? 'bg-forest text-cream border-forest shadow-sm'
                    : 'bg-cream-surface text-charcoal border-stone hover:border-forest/50'
                }`}
              >
                <rep.icon className={`w-3.5 h-3.5 ${active ? 'text-gold' : 'text-forest'}`} />
                {rep.label}
              </button>
            );
          })}
        </div>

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
                placeholder="Search records by name, roll, team, goods, code..."
                ariaLabel="Search reports"
              />
            </div>
            <div className="col-span-1 lg:col-span-3">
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
                    onClick={() => toggleAttribute(attr)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      picked
                        ? 'bg-forest/10 border-forest/45 text-forest font-semibold'
                        : 'bg-cream border-stone text-charcoal-muted hover:border-stone-dark'
                    }`}
                  >
                    {picked ? '✓ ' : '+ '}
                    {attr}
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
                <span className="badge badge-gold text-[10px]">{currentLevelMeta.badge}</span>
                {activeReportMeta.label} ({reportData.length} rows)
              </div>
              <div className="text-xs text-charcoal-muted mt-0.5">
                {selectedAttributes.length} attributes selected · Page {safePage} of {totalPages}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => runDownload('csv', selectedReport)}
                disabled={loading || exportingKey !== null || reportData.length === 0}
                className="btn-secondary text-xs py-2 px-3"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => runDownload('xlsx', selectedReport)}
                disabled={loading || exportingKey !== null || reportData.length === 0}
                className="btn-secondary text-xs py-2 px-3 border-gold text-gold-ink hover:bg-gold/15"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
              </button>
              <button
                type="button"
                onClick={() => runDownload('pdf', selectedReport)}
                disabled={loading || exportingKey !== null || reportData.length === 0}
                className="btn-primary text-xs py-2 px-3.5"
              >
                <FileText className="w-3.5 h-3.5" />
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
                    <ChevronLeft className="w-4 h-4" />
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
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <TableSkeleton rows={6} cols={5} />
            ) : loadError ? (
              <div className="text-center py-14 px-4">
                <AlertCircle className="w-10 h-10 text-terracotta mx-auto mb-3" />
                <p className="text-sm text-charcoal font-medium mb-2">{loadError}</p>
                <button type="button" onClick={handleRefresh} className="btn-secondary text-xs py-2 px-4">
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            ) : reportData.length === 0 ? (
              <div className="text-center py-14 text-charcoal-muted text-sm">
                No records match the selected report category and filters.
              </div>
            ) : (
              <table className="w-full">
                <thead className="border-b border-stone">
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
