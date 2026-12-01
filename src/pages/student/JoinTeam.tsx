import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  cancelTeamRequest,
  getTeamsBySport,
  getTeamsByStatus,
  requestToJoinTeam,
  requestToJoinTeamByCode,
  subscribeTeamRequestsForStudent,
} from '../../lib/firestore';
import { useAppStore, type TeamData, type TeamRequestData } from '../../store/appStore';
import { getSportById, getSportName, getStatusColor, optimizeImageUrl } from '../../utils/helpers';
import toast from 'react-hot-toast';
import {
  UserPlus,
  Loader2,
  ArrowLeft,
  Search,
  KeyRound,
  Users,
  Crown,
  Clock,
  SlidersHorizontal,
  Edit2,
  X,
  Lock,
} from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import StudentMobileNav from '../../components/layout/StudentMobileNav';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import PortalStage3D from '../../components/three/PortalStage3D';
import Tilt3DCard from '../../components/ui/Tilt3DCard';

type SortOption = 'date' | 'name' | 'slots';

export default function JoinTeamPage() {
  const { studentProfile, sports } = useAppStore();
  const navigate = useNavigate();

  const [code, setCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);

  const [teams, setTeams] = useState<TeamData[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [myRequests, setMyRequests] = useState<TeamRequestData[]>([]);
  const [search, setSearch] = useState('');
  const [sportFilterOverride, setSportFilterOverride] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('slots');
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [changeSportOpen, setChangeSportOpen] = useState(false);

  const sportFilter = sportFilterOverride ?? studentProfile?.selectedSport ?? 'all';
  const mySport = getSportById(studentProfile?.selectedSport, sports);
  const activeBgSport =
    sportFilter !== 'all' ? getSportById(sportFilter, sports) : mySport;

  const fetchTeams = async (force = false, filterVal = sportFilter) => {
    setLoadingTeams(true);
    try {
      const list =
        filterVal !== 'all'
          ? await getTeamsBySport(filterVal, force)
          : await getTeamsByStatus(undefined, force);
      setTeams(list.filter((t) => t.status !== 'disbanded'));
    } catch {
      toast.error('Failed to load teams');
    } finally {
      setLoadingTeams(false);
    }
  };

  useEffect(() => {
    let active = true;
    const req =
      sportFilter !== 'all'
        ? getTeamsBySport(sportFilter, false)
        : getTeamsByStatus(undefined, false);
    req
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
          t.code.toLowerCase().includes(q) ||
          (t.leaderName || '').toLowerCase().includes(q);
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
  }, [teams, sportFilter, search, sortBy]);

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

  const handleRequestJoinCard = async (team: TeamData) => {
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
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PortalStage3D accent="orange" />
      {/* Dynamic background matching active sport */}
      {activeBgSport?.imageUrl && (
        <div className="hidden md:block fixed inset-0 z-0 pointer-events-none">
          <img
            src={optimizeImageUrl(activeBgSport.imageUrl, 960)}
            alt=""
            decoding="async"
            className="w-full h-full object-cover opacity-20 transition-opacity duration-300"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-navy/85 via-navy/70 to-navy/90" />
        </div>
      )}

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
              Change Sport ({mySport?.name || studentProfile.selectedSport})
            </button>
          )}
        </div>

        {/* Top Split: Header + Request By Code Card */}
        <div className="grid lg:grid-cols-12 gap-6 mb-8 items-start">
          <div className="lg:col-span-7">
            <div className="text-orange text-xs font-bold uppercase tracking-[0.22em] mb-2">
              Team Discovery &amp; Leader Approval
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white uppercase leading-none mb-3">
              Request to Join a Team
            </h1>
            <p className="text-gray-cool text-sm sm:text-base max-w-xl leading-relaxed">
              Browse open squads for <strong className="text-white">{mySport?.name || 'your sport'}</strong> or enter a team code. Joining requires acceptance from the team leader.
            </p>

            {alreadyInTeam && (
              <div className="mt-4 p-3.5 rounded-xl bg-amber/10 border border-amber/30 text-amber text-xs flex flex-wrap items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <Lock className="w-4 h-4 flex-shrink-0" />
                  You already belong to a team. Request permission from your current Team Leader to leave before joining another squad.
                </span>
                <Link to="/my-team" className="underline text-white font-semibold whitespace-nowrap">
                  Open My Team →
                </Link>
              </div>
            )}
          </div>

          <Tilt3DCard maxTilt={3.5} scale={1.005} glowColor="rgba(255, 107, 26, 0.16)" className="lg:col-span-5 rounded-xl">
            <div className="card border-orange/30 h-full">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 bg-orange/15 border border-orange/30 rounded-lg flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-orange" />
                </div>
                <div>
                  <h2 className="text-white font-semibold">Request by Team Code</h2>
                  <p className="text-gray-cool text-xs">Sends join request directly to team leader</p>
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
          </Tilt3DCard>
        </div>

        {/* Real-time Discovery Radar Strip */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          {[
            { label: 'Matching Squads', value: filteredTeams.length, color: 'text-white' },
            { label: 'Open Slots', value: totalOpenSlots, color: 'text-emerald' },
            { label: 'Pending Requests', value: activePendingJoinRequests.length, color: 'text-amber' },
          ].map((item) => (
            <Tilt3DCard key={item.label} maxTilt={5} className="rounded-xl">
              <div className="stat-card py-3 px-4 text-center">
                <div className={`font-display text-2xl font-bold ${item.color}`}>
                  {loadingTeams ? '—' : item.value}
                </div>
                <div className="text-[10px] sm:text-xs text-gray-cool uppercase tracking-wider">
                  {item.label}
                </div>
              </div>
            </Tilt3DCard>
          ))}
        </div>

        {/* Pending Join Requests Summary */}
        {activePendingJoinRequests.length > 0 && (
          <div className="card border-amber/35 mb-6">
            <div className="flex items-center gap-2 text-amber font-display text-lg uppercase mb-3">
              <Clock className="w-5 h-5" /> Your Pending Join Requests ({activePendingJoinRequests.length})
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {activePendingJoinRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-navy/80 border border-white/10"
                >
                  <div className="min-w-0">
                    <div className="text-white text-sm font-semibold truncate">{req.teamName}</div>
                    <div className="text-xs text-gray-cool">
                      Code: <span className="font-mono text-orange">{req.teamCode}</span> · Awaiting Team Leader approval
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCancelRequest(req.id)}
                    disabled={cancellingId === req.id}
                    className="btn-ghost text-xs py-1.5 px-2.5 text-red-400 hover:bg-red-500/10 border border-red-500/25 flex-shrink-0"
                  >
                    {cancellingId === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                    Cancel
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filter & Sort Bar */}
        <div className="card mb-6 p-4">
          <div className="flex flex-col md:flex-row gap-3 mb-4">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-cool absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input-field pl-10 py-2.5 text-sm"
                placeholder="Search by team name, code, or team leader..."
              />
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-gray-cool hidden sm:block" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="input-field py-2.5 text-sm w-full md:w-52"
                aria-label="Sort teams"
              >
                <option value="slots">Sort: Available Slots</option>
                <option value="name">Sort: Team Name (A–Z)</option>
                <option value="date">Sort: Creation Date (Newest)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setLoadingTeams(true);
                setSportFilterOverride('all');
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                sportFilter === 'all'
                  ? 'bg-orange text-white'
                  : 'bg-white/5 text-gray-cool hover:text-white'
              }`}
            >
              All Sports
            </button>
            {sports.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setLoadingTeams(true);
                  setSportFilterOverride(s.id);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  sportFilter === s.id
                    ? 'bg-orange text-white'
                    : 'bg-white/5 text-gray-cool hover:text-white'
                }`}
              >
                {s.name}
                {s.id === studentProfile?.selectedSport ? ' ★' : ''}
              </button>
            ))}
          </div>
        </div>

        {/* Team Discovery Grid */}
        {loadingTeams ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-orange" />
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="card text-center py-14">
            <Users className="w-12 h-12 text-gray-cool mx-auto mb-3" />
            <h3 className="text-white font-semibold text-lg mb-1">No Matching Teams Found</h3>
            <p className="text-gray-cool text-sm mb-5">
              Be the first to start a team for your sport or adjust your filters.
            </p>
            {!alreadyInTeam && (
              <Link to="/create-team" className="btn-primary inline-flex">
                Create a New Team
              </Link>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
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
                <Tilt3DCard
                  key={team.id}
                  maxTilt={5.5}
                  glowColor={isCurrentTeam ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255, 107, 26, 0.18)'}
                  className="rounded-xl"
                >
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`card-hover h-full flex flex-col justify-between p-0 overflow-hidden ${
                      isCurrentTeam ? 'border-emerald/50' : isPending ? 'border-amber/50' : ''
                    }`}
                  >
                  <div>
                    <div className="relative h-28 bg-navy">
                      {sport?.imageUrl && (
                        <img
                          src={optimizeImageUrl(sport.imageUrl, 480)}
                          alt={sport.name}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full h-full object-cover opacity-75"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/25 to-transparent" />
                      <div className="absolute top-3 left-3 flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded bg-navy/85 border border-white/15 text-[11px] font-semibold text-white">
                          {getSportName(team.sportId, sports)}
                        </span>
                      </div>
                      <div className="absolute top-3 right-3">
                        <span className={getStatusColor(team.status)}>{team.status}</span>
                      </div>
                    </div>

                    <div className="p-5">
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <h3 className="font-display text-xl font-bold text-white uppercase truncate">
                          {team.name}
                        </h3>
                        <span className="font-mono text-xs text-orange font-bold bg-orange/10 px-2 py-0.5 rounded">
                          {team.code}
                        </span>
                      </div>

                      <div className="text-xs text-gray-cool flex items-center gap-1.5 mb-4">
                        <Crown className="w-3.5 h-3.5 text-amber" />
                        Leader: <span className="text-white font-medium">{team.leaderName || 'Student Leader'}</span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center bg-navy/70 border border-white/10 rounded-xl p-2.5 mb-4">
                        <div>
                          <div className="text-[10px] text-gray-cool uppercase">Current</div>
                          <div className="text-white font-bold text-sm">{team.memberCount}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-gray-cool uppercase">Capacity</div>
                          <div className="text-white font-bold text-sm">{team.capacity}</div>
                        </div>
                        <div>
                          <div className="text-[10px] text-gray-cool uppercase">Open Slots</div>
                          <div
                            className={`font-bold text-sm ${
                              availableSlots > 0 ? 'text-emerald' : 'text-gray-cool'
                            }`}
                          >
                            {availableSlots}
                          </div>
                        </div>
                      </div>

                      {wasRejected && !isPending && (
                        <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/25 rounded-lg px-2.5 py-1.5 mb-2">
                          Your previous join request was declined by the team leader.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-5 pb-5">
                    {isCurrentTeam ? (
                      <Link to="/my-team" className="btn-secondary w-full text-xs py-2.5 border-emerald/50 text-emerald">
                        Your Current Team
                      </Link>
                    ) : alreadyInTeam ? (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2.5 rounded-lg bg-white/5 text-gray-cool/70 text-xs font-medium cursor-not-allowed"
                      >
                        Leave Current Team First
                      </button>
                    ) : !isMySport ? (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2.5 rounded-lg bg-white/5 text-gray-cool/70 text-xs font-medium cursor-not-allowed"
                      >
                        Different Sport ({mySport?.name || 'Mismatch'})
                      </button>
                    ) : isPending && existingReq ? (
                      <div className="flex gap-2">
                        <div className="flex-1 py-2.5 px-3 rounded-lg bg-amber/15 border border-amber/35 text-amber text-xs font-semibold flex items-center justify-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" /> Request Pending
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCancelRequest(existingReq.id)}
                          disabled={cancellingId === existingReq.id}
                          className="btn-ghost text-xs py-2 px-3 text-red-400 border border-red-500/30 hover:bg-red-500/10"
                        >
                          {cancellingId === existingReq.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Cancel'}
                        </button>
                      </div>
                    ) : canRequestJoin ? (
                      <button
                        type="button"
                        onClick={() => handleRequestJoinCard(team)}
                        disabled={joiningId === team.id}
                        className="btn-primary w-full text-xs py-2.5"
                      >
                        {joiningId === team.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <UserPlus className="w-4 h-4" />
                        )}
                        {wasRejected ? 'Request Again' : 'Request to Join'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2.5 rounded-lg bg-white/5 text-gray-cool/70 text-xs font-medium cursor-not-allowed"
                      >
                        {team.status === 'full' ? 'Team Full' : 'Not Accepting Members'}
                      </button>
                    )}
                  </div>
                </motion.div>
                </Tilt3DCard>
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
    </div>
  );
}
