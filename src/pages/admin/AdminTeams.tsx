import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  adminAssignStudentToTeam,
  adminChangeTeamLeader,
  adminUpdateTeamDetails,
  getAllSportsAdmin,
  getAllStudentsComplete,
  getTeamsByStatus,
  removeMemberFromTeam,
  setTeamCheckInStatus,
} from '../../lib/firestore';
import {
  getOfficialSportAllocationSpec,
  isOfficialActiveSportId,
} from '../../data/officialSports';
import { useAppStore, type SportData, type StudentProfile, type TeamData } from '../../store/appStore';
import AdminLayout from '../../components/layout/AdminLayout';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import {
  WarningCircle as AlertCircle,
  Trophy,
  UsersThree as Users,
  X,
  Crown,
  UserMinus as UserX,
  UserPlus,
  Lock,
  LockOpen as Unlock,
  ArrowsClockwise as RefreshCw,
  Trash as Trash2,
  SpinnerGap as Loader2,
  Check,
} from '@phosphor-icons/react';
import { formatDate, getSportName, getStatusColor } from '../../utils/helpers';
import toast from 'react-hot-toast';

export default function AdminTeams() {
  const { user } = useAppStore();
  const [teams, setTeams] = useState<TeamData[]>([]);
  const [students, setStudents] = useState<StudentProfile[]>([]);
  const [sports, setSports] = useState<SportData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tab, setTab] = useState<'all' | 'full' | 'incomplete' | 'unassigned'>('all');
  const [search, setSearch] = useState('');
  const [filterSport, setFilterSport] = useState('all');

  const [selectedTeam, setSelectedTeam] = useState<TeamData | null>(null);
  const [teamNameDraft, setTeamNameDraft] = useState('');
  const [addStudentId, setAddStudentId] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [tRes, sRes, spRes] = await Promise.all([
        getTeamsByStatus(undefined, true),
        getAllStudentsComplete(true),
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
      setLoadError('Failed to load teams and rosters. Check your connection and retry.');
      toast.error('Failed to load teams');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([getTeamsByStatus(), getAllStudentsComplete(), getAllSportsAdmin()])
      .then(([tRes, sRes, spRes]) => {
        if (!active) return;
        setTeams(tRes);
        setStudents(sRes.students);
        setSports(spRes);
        setLoadError(null);
      })
      .catch(() => {
        if (active) {
          setLoadError('Failed to load teams and rosters. Check your connection and retry.');
          toast.error('Failed to load teams');
        }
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
        const sp = sports.find((x) => x.id === s.selectedSport);
        const isTeamTrack = sp
          ? sp.participationModel === 'team'
          : isOfficialActiveSportId(s.selectedSport) && !['athletics', 'badminton'].includes(s.selectedSport);
        if (!isTeamTrack) return false;
        const matchSport = filterSport === 'all' || s.selectedSport === filterSport;
        const q = search.trim().toLowerCase();
        const matchSearch =
          !q ||
          s.name.toLowerCase().includes(q) ||
          (s.mobile || '').includes(q) ||
          s.email.toLowerCase().includes(q);
        return !s.teamId && matchSport && matchSearch;
      }),
    [students, sports, filterSport, search]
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
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
              Team Management
            </h1>
            <p className="text-charcoal-muted text-sm">
              View squads, reassign members, change leaders, or manage team status
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="btn-secondary text-xs py-2 px-3.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>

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
              onClick={() => void loadAll()}
              className="btn-secondary text-xs py-1.5 px-3 min-h-[34px]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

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
              label: `Team-Sport Unassigned (${
                students.filter((s) => {
                  if (s.teamId) return false;
                  const sp = sports.find((x) => x.id === s.selectedSport);
                  return sp ? sp.participationModel === 'team' : isOfficialActiveSportId(s.selectedSport);
                }).length
              })`,
            },
          ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`relative px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  tab === item.id
                    ? 'text-white'
                    : 'bg-cream-surface border border-stone text-charcoal-muted hover:text-forest'
                }`}
              >
                {tab === item.id && (
                  <motion.span
                    layoutId="admin-team-tab-pill"
                    transition={{ type: 'spring', bounce: 0.2, duration: 0.35 }}
                    className="absolute inset-0 bg-forest rounded-xl shadow-sm shadow-forest/20"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
          ))}
        </div>

        {/* Structured Search & Sport Filter */}
        <div className="card p-3 sm:p-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center">
            <div className="sm:col-span-8">
              <StructuredSearchInput
                value={search}
                onChange={setSearch}
                placeholder={
                  tab === 'unassigned'
                    ? 'Search unassigned participant by name or email...'
                    : 'Search by team name, code, or leader...'
                }
                ariaLabel="Search teams"
              />
            </div>
            <div className="sm:col-span-4">
              <select
                value={filterSport}
                onChange={(e) => setFilterSport(e.target.value)}
                aria-label="Filter teams by sport"
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm"
              >
                <option value="all">All Sports</option>
                <optgroup label="Outdoor Sports">
                  {sports
                    .filter((sp) => sp.active !== false && sp.category !== 'indoor')
                    .map((sp) => (
                      <option key={sp.id} value={sp.id}>{sp.name}</option>
                    ))}
                </optgroup>
                <optgroup label="Indoor Sports">
                  {sports
                    .filter((sp) => sp.active !== false && sp.category === 'indoor')
                    .map((sp) => (
                      <option key={sp.id} value={sp.id}>{sp.name}</option>
                    ))}
                </optgroup>
                {sports.some((sp) => sp.active === false) && (
                  <optgroup label="Inactive / Historical">
                    {sports
                      .filter((sp) => sp.active === false)
                      .map((sp) => (
                        <option key={sp.id} value={sp.id}>{sp.name} (Inactive)</option>
                      ))}
                  </optgroup>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Content Table */}
        {tab === 'unassigned' ? (
          <div className="card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-stone">
                  <tr>
                    <th className="table-header">Participant</th>
                    <th className="table-header">Sport</th>
                    <th className="table-header">Phone</th>
                  </tr>
                </thead>
                <tbody>
                  {unassignedStudents.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="table-cell text-center py-12 text-charcoal-muted">
                        No unassigned participants found
                      </td>
                    </tr>
                  ) : (
                    unassignedStudents.map((s) => (
                      <tr key={s.uid} className="table-row">
                        <td className="table-cell">
                          <div className="font-medium text-charcoal">{s.name}</div>
                          <div className="text-xs text-charcoal-muted">{s.email}</div>
                        </td>
                        <td className="table-cell">{getSportName(s.selectedSport, sports)}</td>
                        <td className="table-cell font-mono text-xs">{s.mobile || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Team Cards (2 per row) */}
            <div className="md:hidden grid grid-cols-2 gap-2.5 sm:gap-3">
              {loading ? (
                <div className="col-span-2 card text-center py-8 text-charcoal-muted text-sm">Loading teams...</div>
              ) : filteredTeams.length === 0 ? (
                <div className="col-span-2 card text-center py-8 text-charcoal-muted text-sm">No teams found</div>
              ) : (
                filteredTeams.map((team) => {
                  const leader = studentById.get(team.leaderId);
                  return (
                    <div key={team.id} className="card p-3 flex flex-col justify-between gap-2.5 min-w-0">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-start justify-between gap-1">
                          <div className="font-display text-sm sm:text-base font-bold text-forest uppercase truncate">
                            {team.name}
                          </div>
                          <span className={`${getStatusColor(team.status)} text-[9px] flex-shrink-0`}>{team.status}</span>
                        </div>
                        <div className="text-[11px] font-mono text-forest font-semibold truncate">{team.code}</div>
                        <div className="text-[11px] text-charcoal font-medium truncate">{getSportName(team.sportId, sports)}</div>
                        <div className="text-[10px] text-charcoal-muted truncate">
                          {leader?.name || team.leaderName || '—'} · {team.memberCount}/{team.capacity}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openManageModal(team)}
                        className="btn-secondary w-full py-1.5 text-[11px] min-h-[34px]"
                      >
                        <Trophy className="w-3 h-3" /> Manage
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="hidden md:block card overflow-hidden p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-stone">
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
                      <td colSpan={8} className="table-cell text-center py-12 text-charcoal-muted">
                        Loading teams...
                      </td>
                    </tr>
                  ) : filteredTeams.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="table-cell text-center py-12 text-charcoal-muted">
                        No teams found
                      </td>
                    </tr>
                  ) : (
                    filteredTeams.map((team) => {
                      const leader = studentById.get(team.leaderId);
                      return (
                        <tr key={team.id} className="table-row">
                          <td className="table-cell font-semibold text-charcoal">{team.name}</td>
                          <td className="table-cell font-mono text-forest text-xs font-bold">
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
                          <td className="table-cell text-xs text-charcoal-muted">
                            {formatDate(team.createdAt)}
                          </td>
                          <td className="table-cell text-right">
                            <button
                              type="button"
                              onClick={() => openManageModal(team)}
                              className="btn-secondary py-1.5 px-3 text-xs min-h-[34px]"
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
            className="fixed inset-0 z-50 bg-charcoal/70 backdrop-blur-sm flex items-center justify-center p-4 safe-area-top safe-area-bottom"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Manage ${selectedTeam.name}`}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="card max-w-2xl w-full border-stone shadow-2xl viewport-modal-panel"
            >
              <div className="flex items-start justify-between gap-4 mb-5">
                <div>
                  <div className="text-xs text-gold-ink font-bold uppercase tracking-wider">
                    {getSportName(selectedTeam.sportId, sports)} · {selectedTeam.code}
                  </div>
                  <h2 className="font-display text-2xl font-bold text-forest uppercase">
                    {selectedTeam.name}
                  </h2>
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className={getStatusColor(selectedTeam.status)}>{selectedTeam.status}</span>
                    <span className="text-xs text-charcoal-muted">
                      {selectedTeam.memberCount}/{selectedTeam.capacity} Members
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTeam(null)}
                  aria-label="Close modal"
                  className="p-1.5 text-charcoal-muted hover:text-forest rounded-lg"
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

              {/* Status & Kit Handover Actions */}
              <div className="flex flex-wrap gap-2 mb-6 pb-5 border-b border-stone">
                {selectedTeam.status === 'full' && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (!user) return;
                      setBusy(true);
                      try {
                        const nextChecked = !selectedTeam.checkedIn;
                        await setTeamCheckInStatus(selectedTeam.id, nextChecked, user.uid);
                        toast.success(nextChecked ? 'Team marked checked-in / kit handed over' : 'Check-in reverted');
                        await loadAll();
                      } catch (err: unknown) {
                        toast.error(err instanceof Error ? err.message : 'Unable to update team check-in');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    disabled={busy}
                    className={`btn-secondary text-xs py-2 px-3 min-h-[36px] ${
                      selectedTeam.checkedIn
                        ? 'border-success/60 text-success bg-success/10'
                        : 'border-brand text-brand-ink hover:bg-brand-highlight'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {selectedTeam.checkedIn
                      ? 'Checked In / Kit Handed Over'
                      : `Mark Gate & Kit Check-In (${getOfficialSportAllocationSpec(selectedTeam.sportId)?.summary || '1 Kit'})`}
                  </button>
                )}
                {selectedTeam.status !== 'closed' && selectedTeam.status !== 'disbanded' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('closed')}
                    disabled={busy}
                    className="btn-secondary text-xs py-2 px-3 min-h-[36px] border-gold text-gold-ink hover:bg-gold/15"
                  >
                    <Lock className="w-3.5 h-3.5" /> Close Team
                  </button>
                )}
                {selectedTeam.status === 'closed' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('incomplete')}
                    disabled={busy}
                    className="btn-secondary text-xs py-2 px-3 min-h-[36px] border-success/60 text-success hover:bg-success/10"
                  >
                    <Unlock className="w-3.5 h-3.5" /> Reopen Team
                  </button>
                )}
                {selectedTeam.status !== 'disbanded' && (
                  <button
                    type="button"
                    onClick={() => handleStatusChange('disbanded')}
                    disabled={busy}
                    className="btn-destructive text-xs py-2 px-3 min-h-[36px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Disband Team
                  </button>
                )}
              </div>

              {/* Add Unassigned Member */}
              {selectedTeam.status !== 'disbanded' &&
                selectedTeam.memberCount < selectedTeam.capacity && (
                  <div className="mb-6 p-4 rounded-xl bg-cream border border-stone">
                    <div className="text-xs font-semibold text-forest uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <UserPlus className="w-4 h-4 text-forest" /> Assign Unassigned Participant
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={addStudentId}
                        onChange={(e) => setAddStudentId(e.target.value)}
                        className="input-field py-2 text-xs flex-1"
                      >
                        <option value="">
                          Select unassigned {getSportName(selectedTeam.sportId, sports)} participant...
                        </option>
                        {eligibleUnassignedForTeam.map((s) => (
                          <option key={s.uid} value={s.uid}>
                            {s.name} ({s.email})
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
                <div className="text-xs font-semibold text-charcoal-muted uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Users className="w-4 h-4 text-forest" /> Current Roster ({selectedTeamMembers.length})
                </div>
                <div className="space-y-2">
                  {selectedTeamMembers.length === 0 ? (
                    <div className="text-xs text-charcoal-muted py-4 text-center">No members in team</div>
                  ) : (
                    selectedTeamMembers.map((m) => (
                      <div
                        key={m.uid}
                        className="flex items-center justify-between gap-3 p-3 rounded-xl bg-cream border border-stone"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-charcoal flex items-center gap-2">
                            <span className="truncate">{m.name}</span>
                            {m.uid === selectedTeam.leaderId && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-ink">
                                <Crown className="w-3 h-3" /> Leader
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-charcoal-muted truncate">
                            {m.email}{m.mobile ? ` · ${m.mobile}` : ''}
                          </div>
                        </div>

                        {m.uid !== selectedTeam.leaderId && (
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleChangeLeader(m.uid)}
                              disabled={busy}
                              aria-label={`Make ${m.name} team leader`}
                              className="p-2 rounded-lg text-gold-ink hover:bg-gold/18 transition-colors"
                              title="Make Team Leader"
                            >
                              <Crown className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m.uid)}
                              disabled={busy}
                              aria-label={`Remove ${m.name} from team`}
                              className="p-2 rounded-lg text-terracotta hover:bg-terracotta/12 transition-colors"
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
