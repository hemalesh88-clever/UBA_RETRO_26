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
  Search,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  Trophy,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import { TableSkeleton } from '../../components/ui/Skeleton';
import { getAllSportsAdmin, getAllStudents, getTeamsByStatus } from '../../lib/firestore';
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

type ReportKey =
  | 'all_participants'
  | 'full_teams'
  | 'incomplete_teams'
  | 'unassigned_students'
  | 'sport_participants'
  | 'sport_summary'
  | 'team_leaders'
  | 'team_member_details';

const PAGE_SIZE = 25;

export default function AdminReports() {
  const { eventSettings } = useAppStore();
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedReport, setSelectedReport] = useState<ReportKey>('all_participants');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'outdoor' | 'indoor'>('all');
  const [sportFilter, setSportFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [generatedAt, setGeneratedAt] = useState<Date>(() => new Date());

  const [exportingType, setExportingType] = useState<'csv' | 'xlsx' | 'pdf' | null>(null);
  const [pdfProgress, setPdfProgress] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [sRes, tRes, spRes] = await Promise.all([
        getAllStudents(5000),
        getTeamsByStatus(undefined, true),
        getAllSportsAdmin(),
      ]);
      setStudents(sRes.students);
      setTeams(tRes);
      setSports(spRes);
      setGeneratedAt(new Date());
    } catch {
      setLoadError('Unable to load report datasets. Check your connection and retry.');
      toast.error('Failed to load report datasets');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      getAllStudents(5000),
      getTeamsByStatus(undefined, true),
      getAllSportsAdmin(),
    ])
      .then(([sRes, tRes, spRes]) => {
        if (!active) return;
        setStudents(sRes.students);
        setTeams(tRes);
        setSports(spRes);
        setGeneratedAt(new Date());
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
  }, []);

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

  const baseReportData = useMemo((): Record<string, unknown>[] => {
    const getCategoryForSport = (sportId: string) =>
      getSportCategoryLabel(getSportById(sportId, sports)?.category);

    const matchesSport = (sportId: string) => {
      if (sportFilter !== 'all' && sportId !== sportFilter) return false;
      if (categoryFilter === 'all') return true;
      const cat = getSportById(sportId, sports)?.category;
      return categoryFilter === 'indoor' ? cat === 'indoor' : cat !== 'indoor';
    };

    switch (selectedReport) {
      case 'all_participants':
        return students
          .filter((s) => matchesSport(s.selectedSport))
          .map((s) => {
            const t = s.teamId ? teamMap.get(s.teamId) : undefined;
            return {
              'Student Name': s.name,
              'Roll Number': s.rollNumber,
              Class: s.className,
              Department: s.department || '—',
              Section: s.section,
              Mobile: s.mobile,
              Email: s.email,
              Category: getCategoryForSport(s.selectedSport),
              Sport: getSportName(s.selectedSport, sports),
              'Team Name': t?.name || 'Unassigned',
              'Team Code': t?.code || '—',
              'Team Role': s.teamRole || '—',
              'Team Status': t?.status || 'unassigned',
              'Account Status': s.status,
              'Registered Date': formatDate(s.registrationDate),
            };
          });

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
              'Members Count': t.memberCount,
              Capacity: t.capacity,
              'Checked In': t.checkedIn ? 'Yes' : 'No',
              'QR Credential ID': t.qrCredentialId || '—',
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
              'Remaining Slots': Math.max(0, t.capacity - t.memberCount),
              Status: 'incomplete',
              'Created Date': formatDate(t.createdAt),
            };
          });

      case 'unassigned_students':
        return students
          .filter((s) => !s.teamId && matchesSport(s.selectedSport))
          .map((s) => ({
            'Student Name': s.name,
            'Roll Number': s.rollNumber,
            Class: s.className,
            Department: s.department || '—',
            Section: s.section,
            Mobile: s.mobile,
            Email: s.email,
            Category: getCategoryForSport(s.selectedSport),
            'Selected Sport': getSportName(s.selectedSport, sports),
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
              Class: s.className,
              Department: s.department || '—',
              Section: s.section,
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
            const regCount = students.filter((s) => s.selectedSport === sp.id).length;
            const sportTeams = teams.filter((t) => t.sportId === sp.id && t.status !== 'disbanded');
            const fullCount = sportTeams.filter((t) => t.status === 'full').length;
            const checkedInCount = sportTeams.filter((t) => t.checkedIn).length;
            return {
              Order: sp.displayOrder,
              Category: getSportCategoryLabel(sp.category),
              Sport: sp.name,
              Status: sp.active !== false ? 'Active' : 'Inactive (Historical)',
              Capacity: sp.teamCapacity,
              Registrations: regCount,
              'Active Teams': sportTeams.length,
              'Full Teams': fullCount,
              'Checked-In Teams': checkedInCount,
            };
          });
      }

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
              Class: formatStudentAcademic(leader),
              'Team Name': t.name,
              'Team Code': t.code,
              Category: getSportCategoryLabel(getSportById(t.sportId, sports)?.category),
              Sport: getSportName(t.sportId, sports),
              'Team Progress': `${t.memberCount}/${t.capacity}`,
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
                Category: getSportCategoryLabel(getSportById(t.sportId, sports)?.category),
                Sport: getSportName(t.sportId, sports),
                'Team Status': t.status,
                'Team Size': `${t.memberCount}/${t.capacity}`,
                'Member Name': s.name,
                Role: uid === t.leaderId ? 'Leader' : 'Member',
                'Roll Number': s.rollNumber,
                Class: formatStudentAcademic(s),
                Mobile: s.mobile,
                Email: s.email,
              });
            });
          });
        return rows;
      }
    }
  }, [selectedReport, categoryFilter, sportFilter, students, teams, sports, studentMap, teamMap]);

  const reportData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseReportData;
    return baseReportData.filter((row) =>
      Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q))
    );
  }, [baseReportData, searchQuery]);

  const reportCards: Array<{ key: ReportKey; label: string; desc: string; icon: typeof Users }> = [
    { key: 'all_participants', label: 'Complete Participant List', desc: 'All registered students', icon: Users },
    { key: 'full_teams', label: 'Full-Team List', desc: 'Completed QR-ready squads only', icon: CheckCircle },
    { key: 'incomplete_teams', label: 'Incomplete-Team List', desc: 'Teams still needing members', icon: Clock },
    { key: 'unassigned_students', label: 'Unassigned Students', desc: 'Students not yet in a team', icon: UserX },
    { key: 'sport_participants', label: 'Sport-Wise Participants', desc: 'Filter or export by sport', icon: Dumbbell },
    { key: 'sport_summary', label: 'Sport Summary', desc: 'Counts by sport & category', icon: Trophy },
    { key: 'team_leaders', label: 'Team Leader List', desc: 'Squad captains & contact info', icon: Crown },
    { key: 'team_member_details', label: 'Complete Team Member Details', desc: 'Full roster-to-member mapping', icon: ClipboardList },
  ];

  const activeReportMeta = reportCards.find((r) => r.key === selectedReport) || reportCards[0];
  const totalPages = Math.max(1, Math.ceil(reportData.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = reportData.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const columns = reportData.length > 0 ? Object.keys(reportData[0]) : [];

  const handleExportCSV = () => {
    if (!reportData.length) {
      toast.error('No records available in this report');
      return;
    }
    setExportingType('csv');
    try {
      exportReportCSV(reportData, `uba-retro26-${selectedReport}`);
      toast.success('CSV report downloaded');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportXLSX = async () => {
    if (!reportData.length) {
      toast.error('No records available in this report');
      return;
    }
    setExportingType('xlsx');
    try {
      await exportReportXLSX(
        [{ name: activeReportMeta.label, data: reportData }],
        `uba-retro26-${selectedReport}`
      );
      toast.success('Excel (.xlsx) report downloaded');
    } catch {
      toast.error('Unable to generate Excel file');
    } finally {
      setExportingType(null);
    }
  };

  const handleExportPDF = async () => {
    if (!reportData.length) {
      toast.error('No records available in this report');
      return;
    }
    setExportingType('pdf');
    setPdfProgress(5);
    try {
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
        reportData,
        {
          title: activeReportMeta.label,
          subtitle: activeReportMeta.desc,
          institution: `RETRO 26 · ${eventSettings?.collegeName || 'Rajalakshmi Institute of Technology'}`,
          generatedAt,
          filterSummary: filterParts.join('  |  '),
        },
        `uba-retro26-${selectedReport}`,
        setPdfProgress
      );
      toast.success('A4 PDF report downloaded');
    } catch {
      toast.error('Unable to generate PDF document');
    } finally {
      setExportingType(null);
      setPdfProgress(0);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
              Reports &amp; Exports
            </h1>
            <p className="text-charcoal-muted text-sm">
              Filter, preview, and export formatted A4 PDF, Excel (.xlsx), and CSV reports
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadData}
              disabled={loading || exportingType !== null}
              className="btn-secondary text-xs sm:text-sm py-2.5 px-3"
              aria-label="Refresh report data"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={loading || exportingType !== null || reportData.length === 0}
              className="btn-secondary text-xs sm:text-sm py-2.5 px-3.5"
            >
              <Download className="w-4 h-4" /> CSV
            </button>
            <button
              type="button"
              onClick={handleExportXLSX}
              disabled={loading || exportingType !== null || reportData.length === 0}
              className="btn-secondary text-xs sm:text-sm py-2.5 px-4 border-gold text-gold-ink hover:bg-gold/15"
            >
              {exportingType === 'xlsx' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportPDF}
              disabled={loading || exportingType !== null || reportData.length === 0}
              className="btn-primary text-xs sm:text-sm py-2.5 px-4"
            >
              {exportingType === 'pdf' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              {exportingType === 'pdf' ? `PDF (${pdfProgress}%)` : 'Export A4 PDF'}
            </button>
          </div>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="stat-card py-3.5 px-4">
            <div className="text-[11px] text-charcoal-muted uppercase tracking-wider font-medium">Records in Report</div>
            <div className="font-display text-2xl font-bold text-forest tabular-nums">
              {loading ? '—' : reportData.length}
            </div>
          </div>
          <div className="stat-card py-3.5 px-4">
            <div className="text-[11px] text-charcoal-muted uppercase tracking-wider font-medium">Total Registered</div>
            <div className="font-display text-2xl font-bold text-charcoal tabular-nums">
              {loading ? '—' : students.length}
            </div>
          </div>
          <div className="stat-card py-3.5 px-4">
            <div className="text-[11px] text-charcoal-muted uppercase tracking-wider font-medium">Full QR-Ready Teams</div>
            <div className="font-display text-2xl font-bold text-success tabular-nums">
              {loading ? '—' : teams.filter((t) => t.status === 'full').length}
            </div>
          </div>
          <div className="stat-card py-3.5 px-4">
            <div className="text-[11px] text-charcoal-muted uppercase tracking-wider font-medium">Dataset Synced</div>
            <div className="text-sm font-semibold text-charcoal mt-1 truncate">
              {formatDateTime(generatedAt)}
            </div>
          </div>
        </div>

        {/* Report Category Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {reportCards.map((rc) => {
            const active = selectedReport === rc.key;
            return (
              <Tilt3DCard key={rc.key} maxTilt={3.5} className="rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedReport(rc.key);
                    setPage(1);
                  }}
                  className={`w-full h-full text-left p-4 rounded-2xl border transition-colors ${
                    active
                      ? 'bg-forest text-cream border-forest shadow-md shadow-forest/15 ring-2 ring-gold/55'
                      : 'bg-cream-surface border-stone hover:border-forest/50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <rc.icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-gold' : 'text-forest'}`} />
                    <span className={`font-semibold text-sm ${active ? 'text-cream' : 'text-forest'}`}>{rc.label}</span>
                  </div>
                  <div className={`text-xs ${active ? 'text-cream/80' : 'text-charcoal-muted'}`}>{rc.desc}</div>
                </button>
              </Tilt3DCard>
            );
          })}
        </div>

        {/* Search, Category & Sport Filters */}
        <div className="card p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-charcoal-muted" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search records by name, roll number, team, code, email..."
              aria-label="Search report records"
              className="input-field pl-10 py-2.5 text-sm"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as 'all' | 'outdoor' | 'indoor');
              setSportFilter('all');
              setPage(1);
            }}
            aria-label="Filter report by sport category"
            className="input-field sm:w-48 py-2.5 text-sm"
          >
            <option value="all">All Categories</option>
            <option value="outdoor">Outdoor Sports</option>
            <option value="indoor">Indoor Sports</option>
          </select>
          <select
            value={sportFilter}
            onChange={(e) => {
              setSportFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter report by sport"
            className="input-field sm:w-60 py-2.5 text-sm"
          >
            <option value="all">All Sports</option>
            {(categoryFilter === 'all' || categoryFilter === 'outdoor') && (
              <optgroup label="Outdoor Sports">
                {sports
                  .filter((sp) => sp.active !== false && sp.category !== 'indoor')
                  .map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
              </optgroup>
            )}
            {(categoryFilter === 'all' || categoryFilter === 'indoor') && (
              <optgroup label="Indoor Sports">
                {sports
                  .filter((sp) => sp.active !== false && sp.category === 'indoor')
                  .map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
              </optgroup>
            )}
            {sports.some((sp) => sp.active === false) && (
              <optgroup label="Inactive / Historical Sports">
                {sports
                  .filter((sp) => sp.active === false)
                  .map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name} (Inactive)
                    </option>
                  ))}
              </optgroup>
            )}
          </select>
        </div>

        {/* Preview Table */}
        <div className="card overflow-hidden p-0">
          <div className="p-4 border-b border-stone flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-semibold text-forest">
                {activeReportMeta.label} ({reportData.length} rows)
              </div>
              <div className="text-xs text-charcoal-muted">
                Page {safePage} of {totalPages} · Generated {formatDateTime(generatedAt)}
              </div>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  aria-label="Previous report page"
                  className="p-2 rounded-lg bg-cream-elevated border border-stone-dark text-charcoal-muted hover:text-forest disabled:opacity-40"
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
                  className="p-2 rounded-lg bg-cream-elevated border border-stone-dark text-charcoal-muted hover:text-forest disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <TableSkeleton rows={6} cols={6} />
            ) : loadError ? (
              <div className="text-center py-14 px-4">
                <AlertCircle className="w-10 h-10 text-terracotta mx-auto mb-3" />
                <p className="text-sm text-charcoal font-medium mb-2">{loadError}</p>
                <button type="button" onClick={loadData} className="btn-secondary text-xs py-2 px-4">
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
                    {columns.map((col) => (
                      <th key={col} className="table-header">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.map((row, idx) => (
                    <tr key={(safePage - 1) * PAGE_SIZE + idx} className="table-row">
                      {columns.map((col) => (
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
