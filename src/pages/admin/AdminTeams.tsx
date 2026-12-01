import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  adminAssignStudentToTeam,
  adminChangeTeamLeader,
  adminUpdateTeamDetails,
  getAllSportsAdmin,
  getAllStudents,
  getTeamsByStatus,
  removeMemberFromTeam,
} from '../../lib/firestore';
import { useAppStore, type SportData, type StudentProfile, type TeamData } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import {
  Search,
  Trophy,
  Users,
  X,
  Crown,
  UserX,
  UserPlus,
  Lock,
  Unlock,
  Trash2,
  Loader2,
  Check,
} from 'lucide-react';
import { formatDate, formatStudentAcademic, getSportName, getStatusColor } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function AdminTeams() {
  const { user } = useAppStore();
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<'all' | 'full' | 'incomplete' | 'unassigned'>('all');
  const [search, setSearch] = useState('');
  const [filterSport, setFilterSport] = useState('all');

  const [selectedTeam, setSelectedTeam] = useState<TeamData | null>(null);
  const [teamNameDraft, setTeamNameDraft] = useState('');
  const [addStudentId, setAddStudentId] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tRes, sRes, spRes] = await Promise.all([
        getTeamsByStatus(),
        getAllStudents(2000),
        getAllSportsAdmin(),
      ]);
      setTeams(tRes);
      setStudents(sRes.students);
      setSports(spRes);
      if (selectedTeam) {
        const updated = tRes.find((t) => t.id === selectedTeam.id) || null;
        setSelectedTeam(updated);
      }
    } catch {
      toast.error('Failed to load teams');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([getTeamsByStatus(), getAllStudents(5000), getAllSportsAdmin()])
      .then(([tRes, sRes, spRes]) => {
        if (!active) return;
        setTeams(tRes);
        setStudents(sRes.students);
        setSports(spRes);
      })
      .catch(() => {
        if (active) toast.error('Failed to load teams');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const studentById = useMemo(() => {
    const map = new Map<string, StudentProfile>();
    students.forEach((s) => map.set(s.uid, s));
    return map;
  }, [students]);

  const unassignedStudents = useMemo(
    () =>
      students.filter((s) => {
        const matchSport = filterSport === 'all' || s.selectedSport === filterSport;
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          s.name.toLowerCase().includes(q) ||
          s.rollNumber.toLowerCase().includes(q) ||
          s.email.toLowerCase().includes(q);
        return !s.teamId && matchSport && matchSearch;
      }),
    [students, filterSport, search]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams.filter((t) => {
      const matchTab =
        tab === 'all'
          ? true
          : tab === 'full'
          ? t.status === 'full'
          : t.status === 'incomplete';
      const matchSport = filterSport === 'all' || t.sportId === filterSport;
      const leader = studentById.get(t.leaderId);
      const matchSearch =
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        (leader?.name || '').toLowerCase().includes(q);
      return matchTab && matchSport && matchSearch;
    });
  }, [teams, tab, filterSport, search, studentById]);

  const openManageModal = (team: TeamData) => {
    setSelectedTeam(team);
    setTeamNameDraft(team.name);
    setAddStudentId('');
  };

  const selectedTeamMembers = useMemo(() => {
    if (!selectedTeam) return [];
    return selectedTeam.memberIds
      .map((id) => studentById.get(id))
      .filter((m): m is StudentProfile => Boolean(m));
  }, [selectedTeam, studentById]);

  const eligibleUnassignedForTeam = useMemo(() => {
    if (!selectedTeam) return [];
    return students.filter((s) => !s.teamId && s.selectedSport === selectedTeam.sportId);
  }, [students, selectedTeam]);

  const handleRename = async () => {
    if (!selectedTeam || !user || !teamNameDraft.trim()) return;
    setBusy(true);
    try {
      await adminUpdateTeamDetails(selectedTeam.id, { name: teamNameDraft.trim() }, user.uid);
      toast.success('Team name updated');
      await loadAll();
    } catch {
      toast.error('Failed to rename team');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignStudent = async () => {
    if (!selectedTeam || !user || !addStudentId) return;
    setBusy(true);
    try {
      await adminAssignStudentToTeam(selectedTeam.id, addStudentId, user.uid);
      toast.success('Student added to team');
      setAddStudentId('');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to assign student');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    if (!selectedTeam || !user) return;
    if (!window.confirm('Remove this member from the team?')) return;
    setBusy(true);
    try {
      await removeMemberFromTeam(selectedTeam.id, memberId, user.uid, true);
      toast.success('Member removed');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to remove member');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeLeader = async (memberId: string) => {
    if (!selectedTeam || !user) return;
    setBusy(true);
    try {
      await adminChangeTeamLeader(selectedTeam.id, memberId, user.uid);
      toast.success('Team leader updated');
      await loadAll();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to change leader');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (status: 'closed' | 'incomplete' | 'disbanded') => {
    if (!selectedTeam || !user) return;
    if (
      status === 'disbanded' &&
      !window.confirm('Disband this team? All members will be unassigned and its QR revoked.')
    ) {
      return;
    }
    setBusy(true);
    try {
      await adminUpdateTeamDetails(selectedTeam.id, { status }, user.uid);
      toast.success(`Team status updated`);
      await loadAll();
    } catch {
      toast.error('Failed to change team status');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white uppercase">
            Team Management
          </h1>
          <p className="text-gray-cool text-sm">
            Inspect squads, reassign members, change leaders, close/reopen/disband teams
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All Teams (${teams.length})` },
            { id: 'full', label: `Full Teams (${teams.filter((t) => t.status === 'full').length})` },
            {
              id: 'incomplete',
              label: `Incomplete (${teams.filter((t) => t.status === 'incomplete').length})`,
            },
            {
              id: 'unassigned',
              label: `Unassigned Students (${students.filter((s) => !s.teamId).length})`,
            },
          ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  tab === item.id
                    ? 'text-white'
                    : 'bg-midnight border border-white/10 text-gray-cool hover:text-white'
                }`}
              >
                {tab === item.id && (
                  <motion.span
                    layoutId="admin-team-tab-pill"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                    className="absolute inset-0 bg-orange rounded-xl shadow-lg shadow-orange/20"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-cool" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-field pl-10 py-2.5 text-sm"
              placeholder={
                tab === 'unassigned'
                  ? 'Search unassigned student by name or roll...'
                  : 'Search by team name, code, or leader...'
              }
            />
          </div>
          <select
            value={filterSport}
            onChange={(e) => setFilterSport(e.target.value)}
            className="input-field sm:w-56 py-2.5 text-sm"
          >
            <option value="all">All Sports</option>
            {sports.map((sp) => (
              <option key={sp.id} value={sp.id}>{sp.name}</option>
            ))}
          </select>
        </div>

        {/* Content Table */}
        {tab === 'unassigned' ? (
          <div className="card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-white/10 bg-white/5">
                  <tr>
                    <th className="table-header">Student</th>
                    <th className="table-header">Roll Number</th>
                    <th className="table-header">Class</th>
                    <th className="table-header">Sport</th>
                    <th className="table-header">Mobile</th>
                  </tr>
                </thead>
                <tbody>
                  {unassignedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="table-cell text-center py-12 text-gray-cool">
                        No unassigned students found
                      </td>
                    </tr>
                  ) : (
                    unassignedStudents.map((s) => (
                      <tr key={s.uid} className="table-row">
                        <td className="table-cell">
                          <div className="font-medium text-white">{s.name}</div>
                          <div className="text-xs text-gray-cool">{s.email}</div>
                        </td>
                        <td className="table-cell font-mono text-amber text-xs">{s.rollNumber}</td>
                        <td className="table-cell text-xs">{formatStudentAcademic(s)}</td>
                        <td className="table-cell">{getSportName(s.selectedSport, sports)}</td>
                        <td className="table-cell font-mono text-xs">{s.mobile}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Team Cards */}
            <div className="md:hidden space-y-3">
              {loading ? (
                <div className="card text-center py-8 text-gray-cool text-sm">Loading teams...</div>
              ) : filteredTeams.length === 0 ? (
                <div className="card text-center py-8 text-gray-cool text-sm">No teams found</div>
              ) : (
                filteredTeams.map((team) => {
                  const leader = studentById.get(team.leaderId);
                  return (
                    <Tilt3DCard key={team.id} maxTilt={4.5} className="rounded-xl">
                      <div className="card p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-display text-lg font-bold text-white uppercase truncate">
                              {team.name}
                            </div>
                            <div className="text-xs font-mono text-orange">{team.code}</div>
                          </div>
                          <span className={getStatusColor(team.status)}>{team.status}</span>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-gray-cool">
                          <span className="text-white font-medium">{getSportName(team.sportId, sports)}</span>
                          <span>•</span>
                          <span>Leader: {leader?.name || team.leaderName || '—'}</span>
                          <span>•</span>
                          <span>{team.memberCount}/{team.capacity} Members</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => openManageModal(team)}
                          className="btn-secondary w-full py-2 text-xs min-h-[40px]"
                        >
                          <Trophy className="w-3.5 h-3.5" /> Manage Team
                        </button>
                      </div>
                    </Tilt3DCard>
                  );
                })
              )}
            </div>

            <div className="hidden md:block card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-white/10 bg-white/5">
                  <tr>
                    <th className="table-header">Team</th>
                    <th className="table-header">Code</th>
                    <th className="table-header">Sport</th>
                    <th className="table-header">Leader</th>
                    <th className="table-header">Roster</th>
                    <th className="table-header">Status</th>
                    <th className="table-header">Created</th>
                    <th className="table-header text-right">Manage</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="table-cell text-center py-12 text-gray-cool">
                        Loading teams...
                      </td>
                    </tr>
                  ) : filteredTeams.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="table-cell text-center py-12 text-gray-cool">
                        No teams found
                      </td>
                    </tr>
                  ) : (
                    filteredTeams.map((team) => {
                      const leader = studentById.get(team.leaderId);
                      return (
                        <tr key={team.id} className="table-row">
                          <td className="table-cell font-semibold text-white">{team.name}</td>
                          <td className="table-cell font-mono text-orange text-xs font-bold">
                            {team.code}
                          </td>
                          <td className="table-cell">{getSportName(team.sportId, sports)}</td>
                          <td className="table-cell text-xs">
                            {leader?.name || team.leaderName || '—'}
                          </td>
                          <td className="table-cell font-medium">
                            {team.memberCount}/{team.capacity}
                          </td>
                          <td className="table-cell">
                            <span className={getStatusColor(team.status)}>{team.status}</span>
                          </td>
                          <td className="table-cell text-xs text-gray-cool">
                            {formatDate(team.createdAt)}
                          </td>
                          <td className="table-cell text-right">
                            <button
                              type="button"
                              onClick={() => openManageModal(team)}
                              className="btn-secondary py-1.5 px-3 text-xs"
                            >
                              <Trophy className="w-3.5 h-3.5" /> Manage
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          </>
        )}
      </div>

      {/* Team Management Modal */}
      <AnimatePresence>
        {selectedTeam && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="card max-w-2xl w-full border-orange/40 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <div className="text-xs text-orange font-bold uppercase tracking-wider">
                    {getSportName(selectedTeam.sportId, sports)} · {selectedTeam.code}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-white uppercase">
                    {selectedTeam.name}
                  </h2>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className={getStatusColor(selectedTeam.status)}>{selectedTeam.status}</span>
                    <span className="text-xs text-gray-cool">
                      {selectedTeam.memberCount}/{selectedTeam.capacity} Members
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTeam(null)}
                  className="p-1.5 text-gray-cool hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Rename Team */}
              <div className="flex gap-2 mb-5">
                <input
                  value={teamNameDraft}
                  onChange={(e) => setTeamNameDraft(e.target.value)}
                  className="input-field py-2 text-sm flex-1"
                  placeholder="Team name"
                />
                <button
                  type="button"
                  onClick={handleRename}
                  disabled={busy}
                  className="btn-secondary py-2 px-4 text-xs"
                >
                  <Check className="w-3.5 h-3.5" /> Rename
                </button>
              </div>

              {/* Status Actions */}
              <div className="flex flex-wrap gap-2 mb-6 pb-5 border-b border-white/10">
                {selectedTeam.status !== 'closed' && selectedTeam.status !== 'disbanded' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('closed')}
                    disabled={busy}
                    className="btn-ghost text-xs py-2 px-3 border border-amber/30 text-amber"
                  >
                    <Lock className="w-3.5 h-3.5" /> Close Team
                  </button>
                )}
                {selectedTeam.status === 'closed' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('incomplete')}
                    disabled={busy}
                    className="btn-ghost text-xs py-2 px-3 border border-emerald/30 text-emerald"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Reopen Team
                  </button>
                )}
                {selectedTeam.status !== 'disbanded' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('disbanded')}
                    disabled={busy}
                    className="btn-ghost text-xs py-2 px-3 border border-red-500/30 text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Disband Team
                  </button>
                )}
              </div>

              {/* Add Unassigned Member */}
              {selectedTeam.status !== 'disbanded' &&
                selectedTeam.memberCount < selectedTeam.capacity && (
                  <div className="mb-6 p-4 rounded-xl bg-navy/70 border border-white/10">
                    <div className="text-xs font-semibold text-white uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-orange" /> Assign Unassigned Student
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={addStudentId}
                        onChange={(e) => setAddStudentId(e.target.value)}
                        className="input-field py-2 text-xs flex-1"
                      >
                        <option value="">
                          Select unassigned {getSportName(selectedTeam.sportId, sports)} student...
                        </option>
                        {eligibleUnassignedForTeam.map((s) => (
                          <option key={s.uid} value={s.uid}>
                            {s.name} ({s.rollNumber} · {formatStudentAcademic(s)})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAssignStudent}
                        disabled={busy || !addStudentId}
                        className="btn-primary py-2 px-4 text-xs"
                      >
                        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Add Member'}
                      </button>
                    </div>
                  </div>
                )}

              {/* Members List */}
              <div>
                <div className="text-xs font-semibold text-gray-cool uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4 text-orange" /> Current Roster ({selectedTeamMembers.length})
                </div>
                <div className="space-y-2">
                  {selectedTeamMembers.length === 0 ? (
                    <div className="text-xs text-gray-cool py-4 text-center">No members in team</div>
                  ) : (
                    selectedTeamMembers.map((m) => (
                      <div
                        key={m.uid}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-navy/80 border border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white flex items-center gap-2">
                            <span className="truncate">{m.name}</span>
                            {m.uid === selectedTeam.leaderId && (
                              <span className="badge badge-amber text-[10px]">
                                <Crown className="w-3 h-3" /> Leader
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-gray-cool truncate">
                            {m.rollNumber} · {formatStudentAcademic(m)} · {m.mobile}
                          </div>
                        </div>

                        {m.uid !== selectedTeam.leaderId && (
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleChangeLeader(m.uid)}
                              disabled={busy}
                              className="p-2 rounded-lg text-amber hover:bg-amber/15 transition-colors"
                              title="Make Team Leader"
                            >
                              <Crown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.uid)}
                              disabled={busy}
                              className="p-2 rounded-lg text-red-400 hover:bg-red-500/15 transition-colors"
                              title="Remove from Team"
                            >
                              <UserX className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </AdminLayout>
  );
}
