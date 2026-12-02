import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  cancelTeamRequest,
  getPublicTeams,
  requestToJoinTeam,
  requestToJoinTeamByCode,
  subscribeTeamRequestsForStudent,
} from '../../lib/firestore';
import { useAppStore, type PublicTeamData, type TeamRequestData } from '../../store/appStore';
import {
  getSportById,
  getSportFallbackImage,
  getSportImage,
  getSportName,
  getStatusColor,
  groupSportsByCategory,
} from '../../utils/helpers';
import toast from 'react-hot-toast';
import {
  UserPlus,
  Loader2,
  ArrowLeft,
  KeyRound,
  Users,
  ShieldCheck,
  Clock,
  SlidersHorizontal,
  Edit2,
  X,
  Lock,
} from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import StudentMobileNav from '../../components/layout/StudentMobileNav';
import BackToTop from '../../components/ui/BackToTop';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import PortalStage3D from '../../components/three/PortalStage3D';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';

type SortOption = 'date' | 'name' | 'slots';

export default function JoinTeamPage() {
  const { studentProfile, sports } = useAppStore();
  const navigate = useNavigate();

  const [code, setCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);

  const [teams, setTeams] = useState<PublicTeamData[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [myRequests, setMyRequests] = useState<TeamRequestData[]>([]);
  const [search, setSearch] = useState('');
  const [sportFilterOverride, setSportFilterOverride] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('slots');
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [changeSportOpen, setChangeSportOpen] = useState(false);

  const sportFilter = sportFilterOverride ?? (studentProfile?.selectedSport || 'all');
  const mySport = getSportById(studentProfile?.selectedSport, sports);

  const fetchTeams = async (force = false, filterVal = sportFilter) => {
    setLoadingTeams(true);
    try {
      const list = await getPublicTeams(filterVal !== 'all' ? filterVal : undefined, force);
      setTeams(list.filter((t) => t.status !== 'disbanded'));
    } catch {
      toast.error('Failed to load teams');
    } finally {
      setLoadingTeams(false);
    }
  };

  useEffect(() => {
    let active = true;
    getPublicTeams(sportFilter !== 'all' ? sportFilter : undefined, false)
      .then((list) => {
        if (!active) return;
        setTeams(list.filter((t) => t.status !== 'disbanded'));
      })
      .catch(() => {
        if (active) toast.error('Failed to load teams');
      })
      .finally(() => {
        if (active) setLoadingTeams(false);
      });
    return () => {
      active = false;
    };
  }, [sportFilter]);

  useEffect(() => {
    if (!studentProfile?.uid) return;
    return subscribeTeamRequestsForStudent(studentProfile.uid, setMyRequests);
  }, [studentProfile?.uid]);

  const joinRequestByTeamId = useMemo(() => {
    const map = new Map<string, TeamRequestData>();
    myRequests
      .filter((r) => r.type === 'join')
      .forEach((r) => {
        if (!map.has(r.teamId)) map.set(r.teamId, r);
      });
    return map;
  }, [myRequests]);

  const activePendingJoinRequests = useMemo(
    () => myRequests.filter((r) => r.type === 'join' && r.status === 'pending'),
    [myRequests]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teams
      .filter((t) => {
        const matchSport = sportFilter === 'all' || t.sportId === sportFilter;
        const matchSearch =
          !q ||
          t.name.toLowerCase().includes(q) ||
          getSportName(t.sportId, sports).toLowerCase().includes(q);
        return matchSport && matchSearch;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'slots') {
          const slotsA = Math.max(0, a.capacity - a.memberCount);
          const slotsB = Math.max(0, b.capacity - b.memberCount);
          return slotsB - slotsA;
        }
        return b.createdAt.getTime() - a.createdAt.getTime();
      });
  }, [teams, sportFilter, search, sortBy, sports]);

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !studentProfile) {
      toast.error('Please enter a valid team code');
      return;
    }

    if (studentProfile.teamId) {
      toast.error('Leave your current team (with team leader permission) before joining another squad.');
      return;
    }

    setJoiningCode(true);
    try {
      const res = await requestToJoinTeamByCode(studentProfile.uid, code.trim());
      if (res.success) {
        toast.success(res.message);
        setCode('');
      } else {
        toast.error(res.message);
      }
    } finally {
      setJoiningCode(false);
    }
  };

  const handleRequestJoinCard = async (team: PublicTeamData) => {
    if (!studentProfile) return;
    if (studentProfile.teamId === team.id) {
      navigate('/my-team');
      return;
    }
    if (studentProfile.teamId) {
      toast.error('Leave your current team (with team leader permission) before joining another team.');
      return;
    }
    if (team.sportId !== studentProfile.selectedSport) {
      toast.error(`Sport mismatch: you are registered for ${mySport?.name || 'another sport'}.`);
      return;
    }

    setJoiningId(team.id);
    try {
      const res = await requestToJoinTeam(studentProfile.uid, team.id);
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
        fetchTeams(true);
      }
    } finally {
      setJoiningId(null);
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    if (!studentProfile) return;
    setCancellingId(reqId);
    try {
      await cancelTeamRequest(reqId, studentProfile.uid);
      toast.success('Join request cancelled');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel request');
    } finally {
      setCancellingId(null);
    }
  };

  const alreadyInTeam = Boolean(studentProfile?.teamId);
  const totalOpenSlots = useMemo(
    () =>
      filteredTeams.reduce(
        (sum, t) => sum + (t.status === 'incomplete' ? Math.max(0, t.capacity - t.memberCount) : 0),
        0
      ),
    [filteredTeams]
  );

  return (
    <div className="min-h-screen bg-cream relative overflow-hidden">
      <PortalStage3D accent="orange" />

      <Navbar />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-24 pb-24 md:pb-16">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <Link to="/dashboard" className="btn-ghost text-sm inline-flex">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>
          {!alreadyInTeam && studentProfile && (
            <button
              type="button"
              onClick={() => setChangeSportOpen(true)}
              className="btn-secondary text-xs py-2 px-3.5"
            >
              <Edit2 className="w-3.5 h-3.5" />
              {mySport?.name ? `Change Sport (${mySport.name})` : 'Select Priority Sport'}
            </button>
          )}
        </div>

        {/* Top Split: Header + Request By Code Card */}
        <div className="grid lg:grid-cols-12 gap-6 mb-8 items-start">
          <div className="lg:col-span-7">
            <div className="text-gold-ink text-xs font-bold uppercase tracking-[0.22em] mb-2">
              Team Discovery &amp; Leader Approval
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-forest uppercase leading-none mb-3">
              Request to Join a Team
            </h1>
            <p className="text-charcoal-muted text-sm sm:text-base max-w-xl leading-relaxed">
              Browse open squads for <strong className="text-charcoal">{mySport?.name || 'your sport'}</strong> or enter a team code. Joining requires acceptance from the team leader.
            </p>

            {alreadyInTeam && (
              <div className="mt-4 p-3.5 rounded-xl bg-gold/15 border border-gold/45 text-gold-ink text-xs flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <Lock className="w-4 h-4 flex-shrink-0" />
                  You already belong to a team. Request permission from your current Team Leader to leave before joining another squad.
                </span>
                <Link to="/my-team" className="underline text-forest font-semibold whitespace-nowrap">
                  Open My Team →
                </Link>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 rounded-2xl">
            <div className="card border-stone h-full">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-forest/10 border border-forest/25 rounded-xl flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-forest" />
                </div>
                <div>
                  <h2 className="text-forest font-semibold">Request by Team Code</h2>
                  <p className="text-charcoal-muted text-xs">Sends join request directly to team leader</p>
                </div>
              </div>
              <form onSubmit={handleCodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="input-field font-mono text-base tracking-widest uppercase flex-1"
                  placeholder="UBA-XXXXXX"
                  maxLength={14}
                  disabled={alreadyInTeam}
                />
                <button
                  type="submit"
                  disabled={alreadyInTeam || joiningCode || !code.trim()}
                  className="btn-primary text-sm px-5 py-3 whitespace-nowrap"
                >
                  {joiningCode ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <UserPlus className="w-4 h-4" />
                  )}
                  Request Join
                </button>
              </form>
            </div>
          </div>
        </div>

        {/* Real-time Discovery Radar Strip */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: 'Matching Squads', value: filteredTeams.length, color: 'text-forest' },
            { label: 'Open Slots', value: totalOpenSlots, color: 'text-success' },
            { label: 'Pending Requests', value: activePendingJoinRequests.length, color: 'text-gold-ink' },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl">
              <div className="stat-card py-3 px-4 text-center">
                <div className={`font-display text-2xl font-bold ${item.color}`}>
                  {loadingTeams ? '—' : item.value}
                </div>
                <div className="text-[10px] sm:text-xs text-charcoal-muted uppercase tracking-wider font-medium">
                  {item.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Pending Join Requests Summary */}
        {activePendingJoinRequests.length > 0 && (
          <div className="card border-gold/45 mb-6">
            <div className="flex items-center gap-2 text-gold-ink font-display text-lg uppercase mb-3">
              <Clock className="w-5 h-5" /> Your Pending Join Requests ({activePendingJoinRequests.length})
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {activePendingJoinRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-cream border border-stone"
                >
                  <div className="min-w-0">
                    <div className="text-forest text-sm font-semibold truncate">{req.teamName}</div>
                    <div className="text-xs text-charcoal-muted">
                      {req.teamCode ? (
                        <>
                          Code: <span className="font-mono text-forest font-semibold">{req.teamCode}</span> ·{' '}
                        </>
                      ) : null}
                      Awaiting Team Leader approval
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCancelRequest(req.id)}
                    disabled={cancellingId === req.id}
                    className="btn-ghost text-xs py-1.5 px-2.5 text-terracotta-dark hover:bg-terracotta/10 border border-terracotta/30 flex-shrink-0"
                  >
                    {cancellingId === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Structured Search & Sort Filter Toolbar */}
        <div className="card mb-6 p-3 sm:p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center">
            <div className="sm:col-span-8">
              <StructuredSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search open squads by team name or sport..."
                ariaLabel="Search open teams"
              />
            </div>

            <div className="sm:col-span-4 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-charcoal-muted hidden sm:block flex-shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm w-full"
                aria-label="Sort teams"
              >
                <option value="slots">Sort: Available Slots</option>
                <option value="name">Sort: Team Name (A–Z)</option>
                <option value="date">Sort: Creation Date (Newest)</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setLoadingTeams(true);
                setSportFilterOverride('all');
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${sportFilter === 'all'
                  ? 'bg-forest text-white shadow-sm'
                  : 'bg-cream border border-stone text-charcoal-muted hover:text-forest'
                }`}
            >
              All Sports
            </button>
            {[
              ...groupSportsByCategory(sports.filter((s) => s.active !== false)).outdoor,
              ...groupSportsByCategory(sports.filter((s) => s.active !== false)).indoor,
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setLoadingTeams(true);
                  setSportFilterOverride(s.id);
                }}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${sportFilter === s.id
                    ? 'bg-forest text-white shadow-sm'
                    : 'bg-cream border border-stone text-charcoal-muted hover:text-forest'
                  }`}
              >
                {s.name}
                {s.id === studentProfile?.selectedSport ? ' ★' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Team Discovery Grid (2 per row mobile/small, 4 per row large screens) */}
        {loadingTeams ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-forest" />
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="card text-center py-14">
            <Users className="w-12 h-12 text-charcoal-muted mx-auto mb-3" />
            <h3 className="text-forest font-semibold text-lg mb-1">No Matching Teams Found</h3>
            <p className="text-charcoal-muted text-sm mb-5">
              Be the first to start a team for your sport or adjust your filters.
            </p>
            {!alreadyInTeam && (
              <Link to="/create-team" className="btn-primary inline-flex">
                Create a New Team
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 lg:gap-5">
            {filteredTeams.map((team) => {
              const sport = getSportById(team.sportId, sports);
              const availableSlots = Math.max(0, team.capacity - team.memberCount);
              const isMySport = team.sportId === studentProfile?.selectedSport;
              const isCurrentTeam = team.id === studentProfile?.teamId;
              const existingReq = joinRequestByTeamId.get(team.id);
              const isPending = existingReq?.status === 'pending';
              const wasRejected = existingReq?.status === 'rejected';
              const canRequestJoin =
                !alreadyInTeam &&
                isMySport &&
                team.status === 'incomplete' &&
                availableSlots > 0;

              return (
                <div key={team.id} className="rounded-2xl min-w-0">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`card-hover h-full flex flex-col justify-between p-0 overflow-hidden ${isCurrentTeam ? 'border-success/60' : isPending ? 'border-gold' : ''
                      }`}
                  >
                    <div>
                      <div className="relative h-20 sm:h-28 bg-forest-deep">
                        <img
                          src={getSportImage(sport || { id: team.sportId }, 480)}
                          alt={sport?.name || getSportName(team.sportId, sports)}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = getSportFallbackImage(
                              sport || { id: team.sportId },
                              480
                            );
                          }}
                          className="w-full h-full object-cover object-center opacity-75"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/25 to-transparent" />
                        <div className="absolute top-2 left-2 flex items-center gap-1 max-w-[62%]">
                          <span className="px-2 py-0.5 rounded bg-forest/95 border border-gold/40 text-[10px] sm:text-[11px] font-semibold text-cream truncate">
                            {getSportName(team.sportId, sports)}
                          </span>
                        </div>
                        <div className="absolute top-2 right-2">
                          <span className={`${getStatusColor(team.status)} text-[9px] sm:text-[10px]`}>{team.status}</span>
                        </div>
                      </div>

                      <div className="p-2.5 sm:p-4">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 mb-1.5">
                          <h3 className="font-display text-sm sm:text-lg font-bold text-forest uppercase truncate">
                            {team.name}
                          </h3>
                          <span className="font-mono text-[10px] sm:text-xs text-forest font-bold bg-stone/55 border border-stone-dark px-1.5 py-0.5 rounded self-start flex-shrink-0">
                            {team.memberCount}/{team.capacity}
                          </span>
                        </div>

                        <div className="text-[11px] sm:text-xs text-charcoal-muted flex items-center gap-1 mb-2.5 truncate">
                          <ShieldCheck className="w-3 h-3 text-forest flex-shrink-0" />
                          <span className="text-charcoal font-medium truncate">
                            {team.status === 'incomplete'
                              ? 'Leader Approval Required'
                              : team.status === 'full'
                                ? 'Roster Complete'
                                : 'Closed to Requests'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1 sm:gap-2 text-center bg-cream border border-stone rounded-xl p-1.5 sm:p-2 mb-2.5">
                          <div>
                            <div className="text-[9px] sm:text-[10px] text-charcoal-muted uppercase">Curr</div>
                            <div className="text-charcoal font-bold text-xs sm:text-sm">{team.memberCount}</div>
                          </div>
                          <div>
                            <div className="text-[9px] sm:text-[10px] text-charcoal-muted uppercase">Cap</div>
                            <div className="text-charcoal font-bold text-xs sm:text-sm">{team.capacity}</div>
                          </div>
                          <div>
                            <div className="text-[9px] sm:text-[10px] text-charcoal-muted uppercase">Open</div>
                            <div
                              className={`font-bold text-xs sm:text-sm ${availableSlots > 0 ? 'text-success' : 'text-charcoal-muted'
                                }`}
                            >
                              {availableSlots}
                            </div>
                          </div>
                        </div>

                        {wasRejected && !isPending && (
                          <div className="text-[10px] sm:text-[11px] text-terracotta-dark bg-terracotta/10 border border-terracotta/30 rounded-lg px-2 py-1 mb-1.5 font-medium">
                            Declined earlier.
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="px-2.5 sm:px-4 pb-3 sm:pb-4">
                      {isCurrentTeam ? (
                        <Link to="/my-team" className="btn-secondary w-full text-[11px] sm:text-xs py-2 border-success/60 text-success">
                          Your Team
                        </Link>
                      ) : alreadyInTeam ? (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 rounded-xl bg-[#E4DCCB] text-[#6E7B73] text-[11px] sm:text-xs font-medium cursor-not-allowed truncate px-2"
                        >
                          Leave Team First
                        </button>
                      ) : !isMySport ? (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 rounded-xl bg-[#E4DCCB] text-[#6E7B73] text-[11px] sm:text-xs font-medium cursor-not-allowed truncate px-2"
                        >
                          {mySport?.name || 'Other Sport'}
                        </button>
                      ) : isPending && existingReq ? (
                        <div className="flex gap-1.5">
                          <div className="flex-1 py-2 px-2 rounded-xl bg-gold/18 border border-gold/45 text-gold-ink text-[10px] sm:text-xs font-semibold flex items-center justify-center gap-1 truncate">
                            <Clock className="w-3 h-3 flex-shrink-0" /> Pending
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCancelRequest(existingReq.id)}
                            disabled={cancellingId === existingReq.id}
                            className="btn-ghost text-[11px] py-1.5 px-2 text-terracotta-dark border border-terracotta/35 hover:bg-terracotta/10"
                          >
                            {cancellingId === existingReq.id ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Cancel'}
                          </button>
                        </div>
                      ) : canRequestJoin ? (
                        <button
                          type="button"
                          onClick={() => handleRequestJoinCard(team)}
                          disabled={joiningId === team.id}
                          className="btn-primary w-full text-[11px] sm:text-xs py-2"
                        >
                          {joiningId === team.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserPlus className="w-3.5 h-3.5" />
                          )}
                          {wasRejected ? 'Request Again' : 'Request Join'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="w-full py-2 rounded-xl bg-[#E4DCCB] text-[#6E7B73] text-[11px] sm:text-xs font-medium cursor-not-allowed"
                        >
                          {team.status === 'full' ? 'Team Full' : 'Closed'}
                        </button>
                      )}
                    </div>
                  </motion.div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {studentProfile && !studentProfile.teamId && (
        <ChangeSportModal
          open={changeSportOpen}
          onClose={() => setChangeSportOpen(false)}
          student={studentProfile}
          sports={sports}
        />
      )}
      <StudentMobileNav />
      <BackToTop hasMobileBottomNav />
    </div>
  );
}
