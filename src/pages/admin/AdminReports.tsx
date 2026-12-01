import { useEffect, useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Download,
  Users,
  CheckCircle,
  Clock,
  UserX,
  Dumbbell,
  Crown,
  ClipboardList,
  Loader2,
} from 'lucide-react';
import AdminLayout from '../../components/layout/AdminLayout';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import { getAllSportsAdmin, getAllStudents, getTeamsByStatus } from '../../lib/firestore';
import type { SportData, StudentProfile, TeamData } from '../../store/appStore';
import {
  downloadCSV,
  downloadXLSX,
  formatDate,
  formatStudentAcademic,
  getSportName,
} from '../../utils/helpers';
import toast from 'react-hot-toast';

type ReportKey =
  | 'all_participants'
  | 'full_teams'
  | 'incomplete_teams'
  | 'unassigned_students'
  | 'sport_participants'
  | 'team_leaders'
  | 'team_member_details';

export default function AdminReports() {
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedReport, setSelectedReport] = useState<ReportKey>('all_participants');
  const [sportFilter, setSportFilter] = useState<string>('all');

  useEffect(() => {
    const load = async () => {
      try {
        const [sRes, tRes, spRes] = await Promise.all([
          getAllStudents(5000),
          getTeamsByStatus(),
          getAllSportsAdmin(),
        ]);
        setStudents(sRes.students);
        setTeams(tRes);
        setSports(spRes);
      } catch {
        toast.error('Failed to load report datasets');
      } finally {
        setLoading(false);
      }
    };
    load();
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

  const reportData = useMemo((): Record<string, unknown>[] => {
    switch (selectedReport) {
      case 'all_participants':
        return students.map((s) => {
          const t = s.teamId ? teamMap.get(s.teamId) : undefined;
          return {
            'Student Name': s.name,
            'Roll Number': s.rollNumber,
            Class: s.className,
            Department: s.department || '—',
            Section: s.section,
            Mobile: s.mobile,
            Email: s.email,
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
          .filter((t) => t.status === 'full')
          .map((t) => {
            const leader = studentMap.get(t.leaderId);
            return {
              'Team Name': t.name,
              'Team Code': t.code,
              Sport: getSportName(t.sportId, sports),
              'Team Leader': leader?.name || t.leaderName || '—',
              'Leader Mobile': leader?.mobile || '—',
              'Leader Email': leader?.email || '—',
              'Members Count': t.memberCount,
              Capacity: t.capacity,
              Status: 'full',
              'QR Credential ID': t.qrCredentialId || '—',
              'Created Date': formatDate(t.createdAt),
            };
          });

      case 'incomplete_teams':
        return teams
          .filter((t) => t.status === 'incomplete')
          .map((t) => {
            const leader = studentMap.get(t.leaderId);
            return {
              'Team Name': t.name,
              'Team Code': t.code,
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
          .filter((s) => !s.teamId)
          .map((s) => ({
            'Student Name': s.name,
            'Roll Number': s.rollNumber,
            Class: s.className,
            Department: s.department || '—',
            Section: s.section,
            Mobile: s.mobile,
            Email: s.email,
            'Selected Sport': getSportName(s.selectedSport, sports),
            'Registered Date': formatDate(s.registrationDate),
          }));

      case 'sport_participants':
        return students
          .filter((s) => sportFilter === 'all' || s.selectedSport === sportFilter)
          .map((s) => {
            const t = s.teamId ? teamMap.get(s.teamId) : undefined;
            return {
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

      case 'team_leaders':
        return teams
          .filter((t) => t.status !== 'disbanded')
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
              Sport: getSportName(t.sportId, sports),
              'Team Progress': `${t.memberCount}/${t.capacity}`,
              'Team Status': t.status,
            };
          });

      case 'team_member_details': {
        const rows: Record<string, unknown>[] = [];
        teams
          .filter((t) => t.status !== 'disbanded')
          .forEach((t) => {
            t.memberIds.forEach((uid) => {
              const s = studentMap.get(uid);
              if (!s) return;
              rows.push({
                'Team Name': t.name,
                'Team Code': t.code,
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
  }, [selectedReport, sportFilter, students, teams, sports, studentMap, teamMap]);

  const reportCards: Array<{ key: ReportKey; label: string; desc: string; icon: typeof Users }> = [
    { key: 'all_participants', label: 'Complete Participant List', desc: 'All registered students', icon: Users },
    { key: 'full_teams', label: 'Full-Team List', desc: 'Completed QR-ready squads only', icon: CheckCircle },
    { key: 'incomplete_teams', label: 'Incomplete-Team List', desc: 'Teams still needing members', icon: Clock },
    { key: 'unassigned_students', label: 'Unassigned Students', desc: 'Students not yet in a team', icon: UserX },
    { key: 'sport_participants', label: 'Sport-Wise Participants', desc: 'Filter or export by sport', icon: Dumbbell },
    { key: 'team_leaders', label: 'Team Leader List', desc: 'Squad captains & contact info', icon: Crown },
    { key: 'team_member_details', label: 'Complete Team Member Details', desc: 'Full roster-to-member mapping', icon: ClipboardList },
  ];

  const handleExportCSV = () => {
    if (!reportData.length) {
      toast.error('No records available in this report');
      return;
    }
    downloadCSV(reportData, `uba-event-${selectedReport}`);
    toast.success('CSV report downloaded!');
  };

  const handleExportXLSX = () => {
    if (!reportData.length) {
      toast.error('No records available in this report');
      return;
    }
    downloadXLSX([{ name: selectedReport, data: reportData }], `uba-event-${selectedReport}`);
    toast.success('Excel (.xlsx) report downloaded!');
  };

  const columns = reportData.length > 0 ? Object.keys(reportData[0]) : [];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
              Reports & Exports
            </h1>
            <p className="text-gray-cool text-sm">
              Separate, clean Excel (.xlsx) and CSV (.csv) exports respecting team completion boundaries
            </p>
          </div>
          <div className="flex gap-2.5">
            <button type="button" onClick={handleExportCSV} className="btn-secondary text-sm py-2.5 px-4">
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button type="button" onClick={handleExportXLSX} className="btn-primary text-sm py-2.5 px-4">
              <FileSpreadsheet className="w-4 h-4" /> Export Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* Report Selector Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {reportCards.map((rc) => {
            const active = selectedReport === rc.key;
            return (
              <Tilt3DCard key={rc.key} maxTilt={5} className="rounded-xl">
                <button
                  type="button"
                  onClick={() => setSelectedReport(rc.key)}
                  className={`w-full h-full text-left p-4 rounded-xl border transition-all ${
                    active
                      ? 'bg-orange/15 border-orange shadow-lg shadow-orange/15'
                      : 'bg-midnight border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <rc.icon className={`w-4 h-4 ${active ? 'text-orange' : 'text-gray-cool'}`} />
                    <span className="text-white font-semibold text-sm">{rc.label}</span>
                  </div>
                  <div className="text-xs text-gray-cool">{rc.desc}</div>
                </button>
              </Tilt3DCard>
            );
          })}
        </div>

        {/* Sport Sub-filter when Sport-wise Report is active */}
        {selectedReport === 'sport_participants' && (
          <div className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-white font-medium">Filter Sport-Wise Export:</div>
            <select
              value={sportFilter}
              onChange={(e) => setSportFilter(e.target.value)}
              className="input-field sm:w-64 py-2 text-sm"
            >
              <option value="all">All Sports</option>
              {sports.map((sp) => (
                <option key={sp.id} value={sp.id}>{sp.name}</option>
              ))}
            </select>
          </div>
        )}

        {/* Preview Table */}
        <div className="card overflow-hidden p-0">
          <div className="p-4 border-b border-white/10 flex items-center justify-between">
            <div className="text-sm font-semibold text-white">
              Live Preview ({reportData.length} rows)
            </div>
            <span className="text-xs text-gray-cool">Showing first 50 rows</span>
          </div>

          <div className="overflow-x-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="w-7 h-7 animate-spin text-orange" />
              </div>
            ) : reportData.length === 0 ? (
              <div className="text-center py-14 text-gray-cool text-sm">
                No records found for this report category.
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-white/5 border-b border-white/10">
                  <tr>
                    {columns.map((col) => (
                      <th key={col} className="table-header">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {reportData.slice(0, 50).map((row, idx) => (
                    <tr key={idx} className="table-row">
                      {columns.map((col) => (
                        <td key={col} className="table-cell text-xs whitespace-nowrap">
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
