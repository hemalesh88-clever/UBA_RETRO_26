import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  cancelTeamRequest,
  createTeam,
  getPublicTeams,
  getTeam,
  requestToJoinTeam,
  requestToJoinTeamByCode,
  subscribePublicTeams,
  subscribeTeamRequestsForStudent,
} from '../../lib/firestore';
import { useAppStore, type PublicTeamData, type TeamRequestData } from '../../store/appStore';
import {
  buildWhatsAppInviteUrl,
  getPublicActiveSports,
  getSportById,
  getSportFallbackImage,
  getSportImage,
  getSportName,
  getStatusColor,
  groupSportsByCategory,
} from '../../utils/helpers';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Trophy,
  Loader2,
  KeyRound,
  Users,
  ShieldCheck,
  Clock,
  SlidersHorizontal,
  Edit2,
  X,
  Lock,
  UserPlus,
  Copy,
  Check,
  QrCode,
  RefreshCw,
  Sparkles,
  MessageCircle,
  Plus,
} from 'lucide-react';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';

type SortOption = 'date' | 'name' | 'slots';

export default function SquadHub() {
  const { studentProfile, sports } = useAppStore();
  const navigate = useNavigate();

  // Create Team State
  const [teamName, setTeamName] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [created, setCreated] = useState<{
    id: string;
    name: string;
    code: string;
    status: string;
  } | null>(null);
  const [copiedCreated, setCopiedCreated] = useState(false);
  const submittingCreateRef = useRef(false);
  const submittingCodeRef = useRef(false);
  const submittingJoinCardRef = useRef<string | null>(null);
  const cancellingReqRef = useRef<string | null>(null);

  // Join & Discovery State
  const [code, setCode] = useState('');
  const [joiningCode, setJoiningCode] = useState(false);
  const [teams, setTeams] = useState<PublicTeamData[]>([]);
  const [loadingTeams, setLoadingTeams] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [myRequests, setMyRequests] = useState<TeamRequestData[]>([]);
  const [search, setSearch] = useState('');
  const [sportFilterOverride, setSportFilterOverride] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('slots');
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [changeSportOpen, setChangeSportOpen] = useState(false);

  const sportFilter = sportFilterOverride ?? (studentProfile?.selectedSport || 'all');
  const publicActiveSports = useMemo(() => getPublicActiveSports(sports), [sports]);
  const mySport = getSportById(studentProfile?.selectedSport, sports);
  const myAllocation = getOfficialSportAllocationSpec(mySport?.id);
  const isIndividualSport = mySport?.participationModel === 'individual' || mySport?.teamCapacity === 1;
  const alreadyInTeam = Boolean(studentProfile?.teamId);

  const fetchTeams = useCallback(async (force = false) => {
    setSyncError(null);
    try {
      const list = await getPublicTeams(undefined, force);
      setTeams(list);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to refresh squads right now.';
      setSyncError(msg);
      toast.error('Failed to refresh teams');
    } finally {
      setLoadingTeams(false);
    }
  }, []);

  useEffect(() => {
    const unsub = subscribePublicTeams(
      (list) => {
        setTeams(list);
        setSyncError(null);
        setLoadingTeams(false);
      },
      () => {
        // Fallback one-time read if real-time listener is interrupted
        getPublicTeams(undefined, true)
          .then((list) => {
            setTeams(list);
            setSyncError(null);
          })
          .catch(() => {
            setSyncError('Live squad updates disconnected. Tap Retry to reload.');
            toast.error('Failed to load teams');
          })
          .finally(() => setLoadingTeams(false));
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    if (!studentProfile?.uid) return;
    return subscribeTeamRequestsForStudent(
      studentProfile.uid,
      setMyRequests,
      () => setSyncError('Unable to sync your pending join requests. Tap Retry.')
    );
  }, [studentProfile?.uid]);

  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const liveTeams = useMemo(() => teams.filter((t) => t.status !== 'disbanded'), [teams]);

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
    () =>
      alreadyInTeam
        ? []
        : myRequests.filter((r) => {
            if (r.type !== 'join' || r.status !== 'pending') return false;
            const targetTeam = teamById.get(r.teamId);
            return !targetTeam || targetTeam.status !== 'disbanded';
          }),
    [myRequests, alreadyInTeam, teamById]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    return liveTeams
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
          const openA = a.status === 'incomplete' ? Math.max(0, a.capacity - a.memberCount) : 0;
          const openB = b.status === 'incomplete' ? Math.max(0, b.capacity - b.memberCount) : 0;
          if (openB !== openA) return openB - openA;
          const myA = a.sportId === studentProfile?.selectedSport ? 1 : 0;
          const myB = b.sportId === studentProfile?.selectedSport ? 1 : 0;
          if (myB !== myA) return myB - myA;
        }
        return b.createdAt.getTime() - a.createdAt.getTime();
      });
  }, [liveTeams, sportFilter, search, sortBy, sports, studentProfile?.selectedSport]);

  const openSquadsCount = useMemo(
    () => filteredTeams.filter((t) => t.status === 'incomplete' && t.memberCount < t.capacity).length,
    [filteredTeams]
  );

  const totalOpenSlots = useMemo(
    () =>
      filteredTeams.reduce(
        (sum, t) => sum + (t.status === 'incomplete' ? Math.max(0, t.capacity - t.memberCount) : 0),
        0
      ),
    [filteredTeams]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCreateRef.current || creatingTeam) return;
    if (!studentProfile) return;
    if (studentProfile.status !== 'active') {
      toast.error('Your student account is inactive and cannot create a squad.');
      return;
    }
    if (studentProfile.teamId) {
      toast.error('You are already assigned to a team.');
      return;
    }
    if (!mySport || mySport.active === false) {
      toast.error('Choose an active priority sport first before creating a squad.');
      setChangeSportOpen(true);
      return;
    }
    if (isIndividualSport) {
      toast.error(`${mySport.name} is an individual event — no team creation needed.`);
      return;
    }
    const cleanName = teamName.trim();
    if (cleanName.length < 2) {
      toast.error('Team name must be at least 2 characters');
      return;
    }

    submittingCreateRef.current = true;
    setCreatingTeam(true);
    try {
      const teamId = await createTeam(
        studentProfile.uid,
        cleanName,
        studentProfile.selectedSport,
        mySport.teamCapacity
      );
      const team = await getTeam(teamId);
      setCreated({
        id: teamId,
        name: cleanName,
        code: team?.code || '',
        status: team?.status || (mySport.teamCapacity === 1 ? 'full' : 'incomplete'),
      });
      setTeamName('');
      toast.success('Squad created successfully!');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create team';
      toast.error(msg);
    } finally {
      submittingCreateRef.current = false;
      setCreatingTeam(false);
    }
  };

  const handleCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingCodeRef.current || joiningCode) return;
    if (!code.trim() || !studentProfile) {
      toast.error('Please enter a valid team code');
      return;
    }
    if (isIndividualSport) {
      toast.error('Individual sports do not support joining teams.');
      return;
    }
    if (studentProfile.teamId) {
      toast.error('Leave your current team (with team leader permission) before joining another squad.');
      return;
    }
    submittingCodeRef.current = true;
    setJoiningCode(true);
    try {
      const res = await requestToJoinTeamByCode(studentProfile.uid, code.trim());
      if (res.success) {
        toast.success(res.message);
        setCode('');
      } else {
        toast.error(res.message);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to process team code right now.');
    } finally {
      submittingCodeRef.current = false;
      setJoiningCode(false);
    }
  };

  const handleRequestJoinCard = async (team: PublicTeamData) => {
    if (!studentProfile || submittingJoinCardRef.current === team.id) return;
    if (isIndividualSport) {
      toast.error('Individual sports do not support joining teams.');
      return;
    }
    if (studentProfile.teamId === team.id) {
      navigate('/my-team');
      return;
    }
    if (studentProfile.teamId) {
      toast.error('Leave your current team (with team leader permission) before joining another team.');
      return;
    }
    if (team.sportId !== studentProfile.selectedSport) {
      toast.error(
        mySport?.name
          ? `Sport mismatch: you are registered for ${mySport.name}.`
          : 'Select a matching priority sport first before requesting to join.'
      );
      return;
    }

    submittingJoinCardRef.current = team.id;
    setJoiningId(team.id);
    try {
      const res = await requestToJoinTeam(studentProfile.uid, team.id);
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
        void fetchTeams(true);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to send join request right now.');
    } finally {
      submittingJoinCardRef.current = null;
      setJoiningId(null);
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    if (!studentProfile || cancellingReqRef.current === reqId) return;
    cancellingReqRef.current = reqId;
    setCancellingId(reqId);
    try {
      await cancelTeamRequest(reqId, studentProfile.uid);
      toast.success('Join request cancelled');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel request');
    } finally {
      cancellingReqRef.current = null;
      setCancellingId(null);
    }
  };

  const copyCreatedCode = () => {
    if (!created?.code) return;
    navigator.clipboard.writeText(created.code);
    setCopiedCreated(true);
    setTimeout(() => setCopiedCreated(false), 2000);
    toast.success('Team code copied!');
  };

  return (
    <StudentLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Institutional Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-5 sm:p-6 bg-shell text-[#FFF4E8] border border-brand-light/40 shadow-theme-lg flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-light mb-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Squad Formation &amp; Discovery Hub
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] uppercase">
              {isIndividualSport ? 'Individual Event Participation' : 'Create or Join a Squad'}
            </h1>
            <p className="text-[#FFF4E8]/80 text-xs sm:text-sm mt-1 max-w-2xl">
              {mySport
                ? isIndividualSport
                  ? `Active Sport: ${mySport.name} (Individual Registration). Team creation is only required for team events (Cricket: 11, Throwball: 12, Volleyball: 12).`
                  : `Active Sport: ${mySport.name} (${mySport.teamCapacity} players per qualifying team). ${myAllocation?.summary || ''}`
                : 'Select your sport first, then create a new squad or request to join an existing team.'}
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 flex-shrink-0">
            {alreadyInTeam ? (
              <Link to="/my-team" className="inline-flex items-center gap-2 bg-brand hover:bg-brand-deep text-white font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl shadow-theme-accent">
                <Users className="w-4 h-4" /> Open My Team
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setChangeSportOpen(true)}
                className="inline-flex items-center gap-2 border border-brand-light/55 bg-white/10 hover:bg-white/20 text-[#FFF4E8] font-semibold text-xs sm:text-sm py-2.5 px-4 rounded-xl transition-colors"
              >
                <Edit2 className="w-3.5 h-3.5 text-brand-light" />
                {mySport?.name ? `Sport: ${mySport.name}` : 'Select Priority Sport'}
              </button>
            )}
          </div>
        </motion.div>

        {syncError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-terracotta/12 border border-terracotta/40 text-terracotta-dark text-xs flex flex-wrap items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {syncError}
            </span>
            <button
              type="button"
              onClick={() => void fetchTeams(true)}
              className="btn-secondary text-xs py-1.5 px-3 min-h-[34px]"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        )}

        {alreadyInTeam && !created && (
          <div className="p-4 rounded-2xl bg-gold/15 border border-gold/45 text-gold-ink text-xs flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 flex-shrink-0" />
              You already belong to a squad. Request permission from your current Team Leader to leave before creating or joining another squad.
            </span>
            <Link to="/my-team" className="underline text-forest font-semibold whitespace-nowrap">
              Manage My Team →
            </Link>
          </div>
        )}

        {/* Celebratory Banner right after Team Creation */}
        {created && (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="card border-2 border-success/50 bg-cream-surface shadow-lg p-5 sm:p-6"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 bg-success/12 border border-success/35 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <Trophy className="w-7 h-7 text-success" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-success">
                    Squad Created Successfully
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
                    {created.name}
                  </h2>
                  <p className="text-charcoal-muted text-xs sm:text-sm mt-0.5">
                    {created.status === 'full'
                      ? 'Your roster is complete and your official Team QR Pass is unlocked!'
                      : 'Share this auto-generated invite code with your teammates to fill remaining slots.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="bg-cream border border-stone-dark rounded-xl px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="font-mono font-bold text-forest text-lg sm:text-xl tracking-widest">
                    {created.code}
                  </span>
                  <button
                    type="button"
                    onClick={copyCreatedCode}
                    aria-label="Copy team code"
                    className="p-1.5 bg-forest/10 hover:bg-forest/20 rounded-lg text-forest transition-colors"
                  >
                    {copiedCreated ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link to="/my-team" className="btn-primary text-xs sm:text-sm px-4 py-2.5">
                    <Users className="w-4 h-4" /> My Team
                  </Link>
                  {created.status !== 'full' ? (
                    <a
                      href={buildWhatsAppInviteUrl(created.name, created.code, mySport?.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary text-xs sm:text-sm px-4 py-2.5 border-success/45 text-success hover:bg-success/10"
                    >
                      <MessageCircle className="w-4 h-4" /> WhatsApp Invite
                    </a>
                  ) : (
                    <Link to="/profile" className="btn-secondary text-xs sm:text-sm px-4 py-2.5 border-success/60 text-success hover:bg-success/10">
                      <QrCode className="w-4 h-4" /> Open Profile &amp; E-Pass
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {isIndividualSport && mySport ? (
          <div className="card border-brand/45 bg-cream-elevated p-5 sm:p-6 space-y-5 shadow-theme-md">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-stone">
              <div className="space-y-1.5 min-w-0">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-ink">
                  <ShieldCheck className="w-4 h-4" /> Individual Event Participation
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-forest uppercase">
                  {mySport.name} — No Squad Required
                </h2>
                <p className="text-sm text-charcoal-muted max-w-2xl">
                  Your registration is confirmed for an individual event. No squad creation, team invite code, or team leader approval is required.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 flex-shrink-0">
                <Link to="/profile" className="btn-primary text-xs sm:text-sm px-4 py-2.5">
                  <QrCode className="w-4 h-4" /> Profile &amp; E-Pass
                </Link>
                {!studentProfile?.studentQrCredentialId && (
                  <button
                    type="button"
                    onClick={() => setChangeSportOpen(true)}
                    className="btn-secondary text-xs sm:text-sm px-4 py-2.5"
                  >
                    Change Sport
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { label: 'Selected Sport', value: mySport.name },
                { label: 'Participation Type', value: 'Individual' },
                {
                  label: 'Equipment Allocation',
                  value: myAllocation?.summary || mySport.equipmentRequirements || 'Official allocation',
                },
                {
                  label: 'QR E-Pass Status',
                  value: studentProfile?.studentQrCredentialId ? 'Active & Locked' : 'Ready in Profile',
                },
              ].map((cell) => (
                <div key={cell.label} className="p-3.5 rounded-xl bg-cream border border-stone">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                    {cell.label}
                  </div>
                  <div className="text-sm font-semibold text-forest mt-1 leading-snug">
                    {cell.value}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
        {/* Merged Dual Action Cards: Create Team + Join By Team Code */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Create a Squad */}
          <div className="lg:col-span-6 card border-stone shadow-md flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-brand text-white rounded-xl flex items-center justify-center shadow-sm">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-forest uppercase">
                      Create Your Squad
                    </h2>
                    <p className="text-xs text-charcoal-muted">
                      Launch a team for your registered sport &amp; become leader
                    </p>
                  </div>
                </div>
                {mySport && (
                  <span className="text-xs font-semibold text-gold-ink flex-shrink-0">
                    {isIndividualSport ? 'Individual Track' : `${mySport.teamCapacity} Players / Team`}
                  </span>
                )}
              </div>

              {mySport ? (
                <div className="p-3.5 rounded-xl bg-shell text-[#FFF4E8] border border-brand-light/40 shadow-sm flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={getSportImage(mySport, 200)}
                      alt={mySport.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getSportFallbackImage(mySport, 200);
                      }}
                      className="w-12 h-12 rounded-lg object-cover border border-brand-light/40 flex-shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-brand-light">
                        Live Squad Preview
                      </div>
                      <div className="font-display text-lg font-bold text-[#FFF4E8] uppercase truncate">
                        {teamName.trim() || 'Your Squad Name'}
                      </div>
                      <div className="text-[11px] text-[#FFF4E8]/80 truncate">{mySport.name}</div>
                    </div>
                  </div>
                  {!alreadyInTeam && (
                    <button
                      type="button"
                      onClick={() => setChangeSportOpen(true)}
                      className="text-xs font-semibold text-brand-light hover:underline flex-shrink-0"
                    >
                      Change
                    </button>
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-gold/12 border border-gold/45 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-forest uppercase">No Priority Sport Selected</div>
                    <div className="text-[11px] text-charcoal-muted">
                      Pick a team sport first to unlock squad creation.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChangeSportOpen(true)}
                    className="btn-primary text-xs py-2 px-3.5 flex-shrink-0"
                  >
                    Select Sport
                  </button>
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="label mb-0">Team / Squad Name *</label>
                    <span className="text-[11px] text-charcoal-muted font-mono">{teamName.length}/40</span>
                  </div>
                  <input
                    value={teamName}
                    onChange={(e) => setTeamName(e.target.value)}
                    disabled={alreadyInTeam || isIndividualSport}
                    className="input-field"
                    placeholder={isIndividualSport ? 'Switch to Cricket, Throwball, or Volleyball to create a team' : 'Enter your squad name'}
                    maxLength={40}
                    required
                  />
                </div>

                <div className="p-3 bg-cream border border-stone rounded-xl text-[11px] text-charcoal-muted space-y-1">
                  <div className="flex items-center gap-1.5 text-forest font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 text-forest" /> Squad &amp; Equipment Kit Rules
                  </div>
                  <div>• Unique team invite code is generated automatically (`RETRO-XXXXXX`).</div>
                  <div>
                    {myAllocation
                      ? `• Equipment Rule: ${myAllocation.summary}.`
                      : '• Team QR & kit eligibility unlock once full squad capacity is met.'}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={alreadyInTeam || creatingTeam || !mySport || isIndividualSport}
                  className="btn-primary w-full py-3 text-sm"
                >
                  {creatingTeam ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trophy className="w-4 h-4" />}
                  {isIndividualSport
                    ? 'Individual Sport (No Team Needed)'
                    : creatingTeam
                    ? 'Creating Squad...'
                    : 'Create Squad & Generate Code'}
                </button>
              </form>
            </div>
          </div>

          {/* Right: Join by Team Code + Discovery Radar KPIs */}
          <div className="lg:col-span-6 flex flex-col gap-4 justify-between">
            <div className="card border-stone shadow-md space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-forest/10 border border-forest/25 rounded-xl flex items-center justify-center">
                  <KeyRound className="w-5 h-5 text-forest" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-forest uppercase">
                    Join with Team Code
                  </h2>
                  <p className="text-charcoal-muted text-xs">
                    Have a code from your captain? Send an instant approval request.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCodeSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  className="input-field font-mono text-base tracking-widest uppercase flex-1"
                  placeholder="RETRO-XXXXXX"
                  maxLength={14}
                  disabled={alreadyInTeam || isIndividualSport}
                />
                <button
                  type="submit"
                  disabled={alreadyInTeam || isIndividualSport || joiningCode || !code.trim()}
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

            {/* Real-time Discovery Radar Strip */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Open Squads', value: openSquadsCount, color: 'text-forest' },
                { label: 'Open Slots', value: totalOpenSlots, color: 'text-success' },
                { label: 'My Requests', value: activePendingJoinRequests.length, color: 'text-gold-ink' },
              ].map((item) => (
                <div key={item.label} className="stat-card py-4 px-3 text-center shadow-sm">
                  <div className={`font-display text-2xl sm:text-3xl font-bold ${item.color}`}>
                    {loadingTeams ? '—' : item.value}
                  </div>
                  <div className="text-[10px] sm:text-xs text-charcoal-muted uppercase tracking-wider font-medium">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>

            {activePendingJoinRequests.length > 0 && (
              <div className="card border-gold/45 space-y-2.5">
                <div className="flex items-center gap-2 text-gold-ink font-display text-base uppercase">
                  <Clock className="w-4 h-4" /> Pending Join Requests ({activePendingJoinRequests.length})
                </div>
                <div className="space-y-2">
                  {activePendingJoinRequests.map((req) => {
                    const targetTeam = teamById.get(req.teamId);
                    const statusLabel = !targetTeam
                      ? `${req.teamCode ? `Code: ${req.teamCode} · ` : ''}Awaiting Team Leader approval`
                      : targetTeam.status === 'disbanded'
                        ? 'Squad disbanded — cancel request'
                        : targetTeam.status === 'full' || targetTeam.memberCount >= targetTeam.capacity
                          ? 'Squad is now full — cancel request'
                          : targetTeam.status === 'closed'
                            ? 'Squad closed to new requests — cancel request'
                            : `${req.teamCode ? `Code: ${req.teamCode} · ` : ''}${Math.max(0, targetTeam.capacity - targetTeam.memberCount)} slot${targetTeam.capacity - targetTeam.memberCount === 1 ? '' : 's'} left · Awaiting approval`;
                    const isStaleTarget =
                      Boolean(targetTeam) &&
                      (targetTeam!.status !== 'incomplete' || targetTeam!.memberCount >= targetTeam!.capacity);
                    return (
                      <div
                        key={req.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border ${
                          isStaleTarget
                            ? 'bg-terracotta/5 border-terracotta/30'
                            : 'bg-cream border-stone'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-forest text-xs sm:text-sm font-semibold truncate">{req.teamName}</div>
                          <div className={`text-[11px] ${isStaleTarget ? 'text-terracotta-dark font-medium' : 'text-charcoal-muted'}`}>
                            {statusLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCancelRequest(req.id)}
                          disabled={cancellingId === req.id}
                          className="btn-ghost text-xs py-1 px-2.5 text-terracotta-dark hover:bg-terracotta/10 border border-terracotta/30 flex-shrink-0"
                        >
                          {cancellingId === req.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                          Cancel
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Structured Search & Sort Filter Toolbar */}
        <div className="card p-3 sm:p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xl font-bold text-forest uppercase">
              Browse Open Squads
            </h2>
            <span className="text-xs font-semibold text-charcoal-muted">
              {filteredTeams.length} squad{filteredTeams.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 sm:gap-3 items-center">
            <div className="sm:col-span-6">
              <StructuredSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search open squads by team name or sport..."
                ariaLabel="Search open teams"
              />
            </div>

            <div className="sm:col-span-3">
              <select
                value={sportFilter}
                onChange={(e) => setSportFilterOverride(e.target.value)}
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm w-full"
                aria-label="Filter teams by sport"
              >
                <option value="all">All Sports</option>
                {(() => {
                  const grouped = groupSportsByCategory(publicActiveSports);
                  return (
                    <>
                      {grouped.outdoor.length > 0 && (
                        <optgroup label="Outdoor Sports">
                          {grouped.outdoor.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} {s.id === studentProfile?.selectedSport ? '★' : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {grouped.indoor.length > 0 && (
                        <optgroup label="Indoor Sports">
                          {grouped.indoor.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} {s.id === studentProfile?.selectedSport ? '★' : ''}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </>
                  );
                })()}
              </select>
            </div>

            <div className="sm:col-span-3 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-charcoal-muted hidden sm:block flex-shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="input-field h-10 sm:h-11 py-1.5 text-xs sm:text-sm w-full"
                aria-label="Sort teams"
              >
                <option value="slots">Sort: Most Open Slots</option>
                <option value="date">Sort: Newly Created</option>
                <option value="name">Sort: Squad Name (A-Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Team Discovery Grid (2 cards/row mobile & small, 4 cards/row large screens) */}
        {loadingTeams ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-8 h-8 animate-spin text-forest" />
          </div>
        ) : filteredTeams.length === 0 ? (
          <div className="card text-center py-12">
            <Users className="w-12 h-12 text-charcoal-muted mx-auto mb-3" />
            <h3 className="text-forest font-semibold text-lg mb-1">No Matching Squads Found</h3>
            <p className="text-charcoal-muted text-sm">
              Create your own squad above or switch filters to explore other sports.
            </p>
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
                <div
                  key={team.id}
                  className="card p-0 overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-forest/45"
                >
                  <div>
                    <div className="relative h-24 sm:h-28 bg-shell-deep overflow-hidden">
                      <img
                        src={getSportImage(sport || { id: team.sportId }, 480)}
                        alt={sport?.name || getSportName(team.sportId, sports)}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getSportFallbackImage(sport || { id: team.sportId }, 480);
                        }}
                        className="w-full h-full object-cover object-center opacity-75"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-shell-deep via-shell-deep/25 to-transparent" />
                      <div className="absolute top-2 left-2 flex items-center gap-1 max-w-[62%]">
                        <span className="px-2 py-0.5 rounded bg-shell/95 border border-brand-light/40 text-[10px] sm:text-[11px] font-semibold text-[#FFF4E8] truncate">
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
                            className={`font-bold text-xs sm:text-sm ${
                              availableSlots > 0 ? 'text-success' : 'text-charcoal-muted'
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
                        className="w-full py-2 rounded-xl bg-stone/60 text-charcoal-muted text-[11px] sm:text-xs font-medium cursor-not-allowed truncate px-2"
                      >
                        Leave Team First
                      </button>
                    ) : !isMySport ? (
                      <button
                        type="button"
                        disabled
                        className="w-full py-2 rounded-xl bg-stone/60 text-charcoal-muted text-[11px] sm:text-xs font-medium cursor-not-allowed truncate px-2"
                      >
                        {mySport?.name || 'Pick Sport'}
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
                        className="w-full py-2 rounded-xl bg-stone/60 text-charcoal-muted text-[11px] sm:text-xs font-medium cursor-not-allowed"
                      >
                        {team.status === 'full' ? 'Team Full' : 'Closed'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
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
    </StudentLayout>
  );
}
