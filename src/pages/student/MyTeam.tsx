import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import QRCode from 'react-qr-code';
import {
  cancelTeamRequest,
  disbandSoloTeam,
  getTeam,
  getTeamMembersByIds,
  removeMemberFromTeam,
  requestToLeaveTeam,
  respondToTeamRequest,
  subscribeTeam,
  subscribeTeamRequestsForLeader,
  subscribeTeamRequestsForStudent,
} from '../../lib/firestore';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import {
  useAppStore,
  type StudentProfile,
  type TeamData,
  type TeamRequestData,
} from '../../store/appStore';
import {
  buildWhatsAppInviteUrl,
  getSportById,
  getSportFallbackImage,
  getSportImage,
  getStatusColor,
} from '../../utils/helpers';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  Users,
  Copy,
  Check,
  QrCode,
  Crown,
  UserX,
  Loader2,
  LogOut,
  UserPlus,
  Bell,
  Clock,
  Download,
  RefreshCw,
  X,
  ShieldCheck,
  MessageCircle,
  UserCheck,
  Edit2,
} from 'lucide-react';
import BrandLogos from '../../components/ui/BrandLogos';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import StudentLayout from '../../components/layout/StudentLayout';

export default function MyTeamPage() {
  const { studentProfile, sports } = useAppStore();
  const navigate = useNavigate();
  const [rawTeam, setRawTeam] = useState<TeamData | null>(null);
  const [rawMembers, setRawMembers] = useState<StudentProfile[]>([]);
  const [rawLeaderRequests, setRawLeaderRequests] = useState<TeamRequestData[]>([]);
  const [myRequests, setMyRequests] = useState<TeamRequestData[]>([]);
  const [rawLoading, setRawLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [resolvingReqId, setResolvingReqId] = useState<string | null>(null);
  const [disbanding, setDisbanding] = useState(false);
  const [downloadingTeamQr, setDownloadingTeamQr] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const teamPassRef = useRef<HTMLDivElement>(null);
  const resolvingReqRef = useRef<string | null>(null);
  const disbandingRef = useRef(false);

  const handleDownloadTeamPass = async () => {
    if (!teamPassRef.current || !team) return;
    setDownloadingTeamQr(true);
    try {
      const { default: html2canvas } = await import('html2canvas');
      const isDark = document.documentElement.classList.contains('dark');
      const canvas = await html2canvas(teamPassRef.current, {
        backgroundColor: isDark ? '#0B0F14' : '#FFF4E8',
        scale: 2,
        scrollX: 0,
        scrollY: 0,
        useCORS: true,
      });
      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `${team.code}-RETRO-Team-Pass.png`;
      a.click();
    } catch {
      toast.error('Unable to export Team QR Pass image');
    } finally {
      setDownloadingTeamQr(false);
    }
  };

  // Member leave permission request modal
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [changeSportOpen, setChangeSportOpen] = useState(false);

  const teamIdParam = studentProfile?.teamId;
  const team = teamIdParam ? rawTeam : null;
  const members = teamIdParam ? rawMembers : [];
  const loading = Boolean(teamIdParam) && rawLoading;

  const sport = getSportById(team?.sportId, sports);
  const registeredSport = getSportById(studentProfile?.selectedSport, sports);
  const isIndividualSport =
    registeredSport?.participationModel === 'individual' || registeredSport?.teamCapacity === 1;
  const registeredAllocation = getOfficialSportAllocationSpec(registeredSport?.id);
  const isLeader = Boolean(studentProfile?.uid && team?.leaderId === studentProfile.uid);
  const leaderRequests = isLeader ? rawLeaderRequests : [];

  const reloadTeamSnapshot = useCallback(async () => {
    if (!teamIdParam) return;
    setRawLoading(true);
    setSyncError(null);
    try {
      const t = await getTeam(teamIdParam);
      setRawTeam(t);
      if (t) {
        const list = await getTeamMembersByIds(t.memberIds || []);
        setRawMembers(list);
      } else {
        setRawMembers([]);
      }
    } catch {
      setSyncError('Unable to load squad details right now. Check your connection and retry.');
    } finally {
      setRawLoading(false);
    }
  }, [teamIdParam]);

  useEffect(() => {
    if (!teamIdParam) return;
    let active = true;
    const unsub = subscribeTeam(
      teamIdParam,
      async (t) => {
        if (!active) return;
        setRawTeam(t);
        setSyncError(null);
        if (t) {
          try {
            const list = await getTeamMembersByIds(t.memberIds || []);
            if (active) setRawMembers(list);
          } catch {
            if (active) {
              setSyncError('Unable to load full member roster. Tap Retry.');
            }
          }
        } else {
          setRawMembers([]);
        }
        if (active) setRawLoading(false);
      },
      () => {
        if (!active) return;
        setSyncError('Real-time squad connection lost. Tap Retry.');
        setRawLoading(false);
      }
    );

    return () => {
      active = false;
      unsub();
    };
  }, [teamIdParam]);

  const activeTeamId = team?.id;
  const activeTeamLeaderId = team?.leaderId;
  const studentUid = studentProfile?.uid;

  useEffect(() => {
    if (!studentUid || !activeTeamId || activeTeamLeaderId !== studentUid) return;
    return subscribeTeamRequestsForLeader(
      studentUid,
      (list) => {
        setRawLeaderRequests(list.filter((r) => r.teamId === activeTeamId && r.status === 'pending'));
      },
      () => setSyncError('Unable to sync incoming join/leave requests. Tap Retry.')
    );
  }, [studentUid, activeTeamId, activeTeamLeaderId]);

  useEffect(() => {
    if (!studentProfile?.uid) return;
    return subscribeTeamRequestsForStudent(
      studentProfile.uid,
      setMyRequests,
      () => setSyncError('Unable to sync your team requests. Tap Retry.')
    );
  }, [studentProfile?.uid]);

  const myLeaveRequest = team
    ? myRequests.find((r) => r.type === 'leave' && r.teamId === team.id)
    : undefined;
  const hasPendingLeave = myLeaveRequest?.status === 'pending';

  const joinRequests = leaderRequests.filter((r) => r.type === 'join');
  const leaveRequests = leaderRequests.filter((r) => r.type === 'leave');

  const copyCode = () => {
    if (!team?.code) return;
    navigator.clipboard.writeText(team.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success('Team code copied!');
  };

  const handleRemoveMember = async (memberId: string, name: string) => {
    if (!team || !studentProfile) return;
    if (!window.confirm(`Remove ${name} from the team? Any issued team QR will be revoked.`)) return;
    setRemovingId(memberId);
    try {
      await removeMemberFromTeam(team.id, memberId, studentProfile.uid, false);
      toast.success('Member removed from squad');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove member');
    } finally {
      setRemovingId(null);
    }
  };

  const handleDisbandSolo = async () => {
    if (!studentProfile || !team || disbandingRef.current) return;
    if (!window.confirm('Disband your solo team? This will unassign you so you can change sport or join another team.')) {
      return;
    }
    disbandingRef.current = true;
    setDisbanding(true);
    try {
      await disbandSoloTeam(team.id, studentProfile.uid);
      toast.success('Team disbanded');
      navigate('/dashboard');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to disband team');
    } finally {
      disbandingRef.current = false;
      setDisbanding(false);
    }
  };

  const handleSubmitLeaveRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentProfile || !team) return;
    setSubmittingLeave(true);
    try {
      const res = await requestToLeaveTeam(studentProfile.uid, team.id, leaveReason);
      if (res.success) {
        toast.success(res.message);
        setLeaveModalOpen(false);
        setLeaveReason('');
      } else {
        toast.error(res.message);
      }
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleCancelLeaveRequest = async () => {
    if (!myLeaveRequest || !studentProfile) return;
    setSubmittingLeave(true);
    try {
      await cancelTeamRequest(myLeaveRequest.id, studentProfile.uid);
      toast.success('Leave request cancelled');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel leave request');
    } finally {
      setSubmittingLeave(false);
    }
  };

  const handleLeaderDecision = async (req: TeamRequestData, decision: 'approved' | 'rejected') => {
    if (!studentProfile || resolvingReqRef.current === req.id) return;
    resolvingReqRef.current = req.id;
    setResolvingReqId(req.id);
    try {
      const res = await respondToTeamRequest(req.id, studentProfile.uid, decision);
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to process request right now.');
    } finally {
      resolvingReqRef.current = null;
      setResolvingReqId(null);
    }
  };

  const progress = team ? Math.min(100, Math.round((team.memberCount / team.capacity) * 100)) : 0;

  return (
    <StudentLayout>
      <div className="max-w-4xl mx-auto">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          {syncError && (
            <div
              role="alert"
              className="mb-4 p-3.5 rounded-2xl bg-terracotta/12 border border-terracotta/40 text-terracotta-dark text-xs flex flex-wrap items-center justify-between gap-3"
            >
              <span className="flex items-center gap-2 font-medium">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {syncError}
              </span>
              <button
                type="button"
                onClick={() => void reloadTeamSnapshot()}
                className="btn-secondary text-xs py-1.5 px-3 min-h-[34px]"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-forest" />
            </div>
          ) : !team && isIndividualSport && registeredSport ? (
            <div className="card border-brand/45 p-6 sm:p-8 space-y-6 shadow-theme-md">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-stone">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-brand/12 border border-brand/35 flex items-center justify-center text-brand flex-shrink-0">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-brand-ink">
                      Individual Participation Track
                    </div>
                    <h1 className="text-forest font-display text-2xl sm:text-3xl font-bold uppercase mt-0.5">
                      Individual Event — No Team Required
                    </h1>
                    <p className="text-charcoal-muted text-sm mt-1">
                      You are registered for an individual event. Team creation and joining are not required for your participation.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-success self-start flex-shrink-0">
                  Individual Entry
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-cream border border-stone">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                    Registered Sport
                  </div>
                  <div className="text-sm font-bold text-forest mt-1">{registeredSport.name}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-cream border border-stone">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                    Equipment Allocation
                  </div>
                  <div className="text-sm font-semibold text-charcoal mt-1 leading-snug">
                    {registeredAllocation?.summary || registeredSport.equipmentRequirements || 'Official allocation'}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-cream border border-stone">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-charcoal-muted">
                    QR E-Pass Status
                  </div>
                  <div className="text-sm font-semibold text-forest mt-1">
                    {studentProfile?.studentQrCredentialId ? 'Active & Locked' : 'Ready in Profile'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/profile" className="btn-primary text-sm">
                  <QrCode className="w-4 h-4" /> Open Profile &amp; E-Pass
                </Link>
                {!studentProfile?.studentQrCredentialId && (
                  <button
                    type="button"
                    onClick={() => setChangeSportOpen(true)}
                    className="btn-secondary text-sm"
                  >
                    <Edit2 className="w-4 h-4" /> Change Sport
                  </button>
                )}
              </div>
            </div>
          ) : !team ? (
            <div className="rounded-2xl">
              <div className="card text-center py-14">
                <Users className="w-12 h-12 text-charcoal-muted mx-auto mb-4" />
                <h2 className="text-forest font-display text-2xl uppercase mb-2">No Team Assigned</h2>
                <p className="text-charcoal-muted text-sm mb-6">
                  Create a squad or request to join an existing team (approval required from team leader).
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <Link to="/squads" className="btn-primary">Create or Join Squad</Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Institutional Team Header */}
              <div className="rounded-2xl">
                <div className="card overflow-hidden p-0 relative">
                  <div className="relative h-36 bg-shell">
                    <img
                      src={getSportImage(sport || { id: team.sportId }, 960)}
                      alt={sport?.name || team.sportId}
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getSportFallbackImage(
                          sport || { id: team.sportId },
                          960
                        );
                      }}
                      className="w-full h-full object-cover object-center opacity-75"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-shell/90 via-shell/35 to-transparent" />
                  </div>
                  <div className="p-6">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5">
                      <div>
                        <div className="text-gold-ink text-xs font-bold uppercase tracking-widest mb-1">
                          {sport?.name}
                        </div>
                        <h1 className="font-display text-3xl font-bold text-forest uppercase">{team.name}</h1>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={getStatusColor(team.status)}>{team.status}</span>
                          {team.capacity === 1 && team.status === 'full' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                              <ShieldCheck className="w-3.5 h-3.5" /> Verified Solo Entry
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {/* Live SVG Completion Dial */}
                        <div className="flex items-center gap-2 bg-cream border border-stone rounded-xl px-3 py-2">
                          <svg className="w-9 h-9 -rotate-90" viewBox="0 0 36 36">
                            <circle cx="18" cy="18" r="14" fill="none" stroke="#D8D0BC" strokeWidth="3" />
                            <circle
                              cx="18"
                              cy="18"
                              r="14"
                              fill="none"
                              stroke={team.status === 'full' ? '#1F6B43' : '#173F32'}
                              strokeWidth="3"
                              strokeDasharray={`${(progress * 87.96) / 100} 87.96`}
                              strokeLinecap="round"
                            />
                          </svg>
                          <div className="text-left">
                            <div className="text-xs font-bold text-forest leading-none">{progress}%</div>
                            <div className="text-[10px] text-charcoal-muted uppercase mt-0.5">Ready</div>
                          </div>
                        </div>

                        {team.status === 'full' && (
                          <Link
                            to="/profile"
                            className="btn-primary text-sm py-2.5 px-4 bg-success hover:bg-[#195736]"
                          >
                            <QrCode className="w-4 h-4" /> My Profile &amp; Pass
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Equipment Kit Allocation Status */}
                    {(() => {
                      const spec = getOfficialSportAllocationSpec(team.sportId);
                      const qualified = team.status === 'full' && team.memberCount >= team.capacity;
                      return (
                        <div
                          className={`p-3.5 rounded-xl border mb-5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                            qualified
                              ? 'bg-success/10 border-success/35 text-success'
                              : 'bg-cream border-stone text-charcoal-muted'
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="font-bold uppercase tracking-wider">
                              {qualified
                                ? 'Qualifies for 1 Team Kit Allocation'
                                : `Incomplete Squad (${team.memberCount}/${team.capacity}) — 0 Kits Until Full`}
                            </span>
                            {spec && (
                              <div className="text-[11px] opacity-90 mt-0.5">
                                {spec.summary}
                              </div>
                            )}
                          </div>
                          {qualified && (
                            <span className="text-[11px] font-semibold text-gold-ink flex-shrink-0">
                              {team.checkedIn ? 'Kit & Gate Checked In' : 'Ready for Gate Scan'}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    {/* Team Code Box */}
                    <div className="flex flex-wrap items-center gap-2.5 p-4 bg-cream border border-stone rounded-xl mb-5">
                      <div className="flex-1 min-w-[160px]">
                        <div className="text-charcoal-muted text-xs uppercase tracking-wider mb-0.5 font-medium">
                          Shareable Team Code
                        </div>
                        <div className="font-mono font-bold text-forest text-2xl tracking-[0.18em]">
                          {team.code}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={copyCode}
                        className="btn-secondary py-2 px-3.5 text-xs"
                      >
                        {copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                      {isLeader && team.status === 'incomplete' && (
                        <a
                          href={buildWhatsAppInviteUrl(team.name, team.code, sport?.name)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary py-2 px-3.5 text-xs border-success/45 text-success hover:bg-success/10"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Invite via WhatsApp
                        </a>
                      )}
                    </div>

                    {/* Progress */}
                    <div>
                      <div className="flex justify-between text-xs mb-2">
                        <span className="text-charcoal-muted uppercase tracking-wider font-medium">Roster Completion</span>
                        <span className="text-charcoal font-semibold">
                          {team.memberCount}/{team.capacity} {team.capacity === 1 ? 'Member' : 'Members'} ({progress}%)
                        </span>
                      </div>
                      <div className="h-2.5 bg-stone/60 rounded-full overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${
                            team.status === 'full'
                              ? 'bg-success'
                              : 'bg-gradient-to-r from-forest to-gold'
                          }`}
                          initial={{ width: 0 }}
                          animate={{ width: `${progress}%` }}
                          transition={{ duration: 0.8 }}
                        />
                      </div>
                      {team.status !== 'full' && (
                        <div className="text-gold-ink font-medium text-xs mt-2">
                          {team.capacity - team.memberCount} more member
                          {team.capacity - team.memberCount === 1 ? '' : 's'} required to unlock Team QR verification pass.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Team Entry Pass & Kit Handover QR Code (Unlocked when qualifying roster reaches 100%) */}
              {team.status === 'full' && team.qrCredentialId && (
                <div className="space-y-3">
                  <div
                    ref={teamPassRef}
                    className="relative rounded-2xl overflow-hidden bg-cream-surface border-2 border-brand/50 shadow-theme-lg text-charcoal"
                  >
                    <div className="relative bg-shell text-[#FFF4E8] px-4 sm:px-5 py-3.5 border-b-2 border-brand">
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber" />
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <BrandLogos variant="pass" />
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light leading-normal">
                              Qualifying Team Credential
                            </div>
                            <div className="font-display text-base sm:text-lg font-bold uppercase tracking-wide text-[#FFF4E8] leading-snug pb-0.5">
                              Team Entry &amp; Kit Pass
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-brand-light bg-black/35 px-2.5 py-1 rounded-lg border border-brand-light/35">
                            {team.code}
                          </span>
                          <span
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                              team.checkedIn
                                ? 'bg-[#22C55E] text-white'
                                : 'bg-[#FFF4E8] text-[#1F1F1F]'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" />
                            {team.checkedIn ? 'Checked In' : 'Pending Gate Scan'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 sm:gap-5 items-center">
                      <div className="sm:col-span-5 flex flex-col items-center justify-center">
                        <div className="p-3 bg-white rounded-2xl border border-stone shadow-theme-sm">
                          <QRCode
                            value={JSON.stringify({
                              ver: 1,
                              kind: 'team',
                              credId: team.qrCredentialId,
                              teamId: team.id,
                              code: team.code,
                            })}
                            size={152}
                            level="M"
                            bgColor="#FFFFFF"
                            fgColor="#1F1F1F"
                          />
                        </div>
                        <span className="mt-2 text-[11px] font-semibold text-charcoal-muted">
                          Present at Gate &amp; Kit Desk
                        </span>
                      </div>

                      <div className="sm:col-span-7 space-y-3 min-w-0">
                        <div>
                          <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-ink leading-normal">
                            Registered Squad
                          </div>
                          <h2 className="font-display text-2xl font-bold text-charcoal uppercase leading-snug pb-0.5 break-words">
                            {team.name}
                          </h2>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs">
                          <div className="rounded-xl bg-cream border border-stone px-3 py-2">
                            <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                              Sport
                            </div>
                            <div className="font-semibold text-brand-ink mt-0.5">
                              {sport?.name || team.sportId}
                            </div>
                          </div>
                          <div className="rounded-xl bg-cream border border-stone px-3 py-2">
                            <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                              Squad Size
                            </div>
                            <div className="font-mono font-bold text-success mt-0.5">
                              {team.memberCount}/{team.capacity} Verified
                            </div>
                          </div>
                          <div className="col-span-2 rounded-xl bg-cream border border-stone px-3 py-2">
                            <div className="text-[10px] uppercase tracking-wider text-charcoal-muted">
                              Equipment Allocation Rule
                            </div>
                            <div className="font-semibold text-charcoal mt-0.5 leading-snug">
                              {getOfficialSportAllocationSpec(team.sportId)?.summary ||
                                sport?.equipmentRequirements ||
                                '1 team kit per qualifying full squad'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDownloadTeamPass()}
                    disabled={downloadingTeamQr}
                    className="btn-primary w-full py-3 text-sm"
                  >
                    {downloadingTeamQr ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                    Download Team Entry &amp; Kit QR Pass
                  </button>
                </div>
              )}

              {/* Team Leader Approval Queue */}
              {isLeader && team.capacity > 1 && (
                <div className={`card ${leaderRequests.length > 0 ? 'border-gold' : ''}`}>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-forest font-display text-xl uppercase tracking-wide flex items-center gap-2">
                      <Bell className="w-5 h-5 text-gold-ink" />
                      Join &amp; Leave Requests ({leaderRequests.length})
                    </h2>
                    <span className="text-xs text-charcoal-muted">Leader approval required</span>
                  </div>

                  {leaderRequests.length === 0 ? (
                    <div className="p-5 rounded-xl bg-cream border border-dashed border-stone-dark text-center text-xs text-charcoal-muted">
                      No pending join or leave requests right now. Students requesting to join using code{' '}
                      <span className="font-mono text-forest font-semibold">{team.code}</span> or asking to leave will appear here for your approval.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {joinRequests.length > 0 && (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-semibold uppercase tracking-wider text-success flex items-center gap-1.5">
                              <UserPlus className="w-3.5 h-3.5" /> Incoming Join Requests ({joinRequests.length})
                            </div>
                            {(team.status !== 'incomplete' || team.memberCount >= team.capacity) && (
                              <span className="text-[11px] text-gold-ink font-medium">
                                Roster full — decline extra requests or free a slot first
                              </span>
                            )}
                          </div>
                          {joinRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3.5 rounded-xl bg-cream border border-success/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-charcoal text-sm font-semibold truncate">{req.studentName}</div>
                                <div className="text-charcoal-muted text-[11px] truncate mt-0.5">
                                  {req.studentEmail}{req.studentMobile ? ` · ${req.studentMobile}` : ''}
                                </div>
                                {req.reason && (
                                  <div className="text-xs text-gold-ink mt-1">&ldquo;{req.reason}&rdquo;</div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'rejected')}
                                  disabled={resolvingReqId === req.id}
                                  className="btn-ghost text-xs py-2 px-3 border border-terracotta/35 text-terracotta-dark hover:bg-terracotta/10"
                                >
                                  Decline
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'approved')}
                                  disabled={resolvingReqId === req.id || team.status !== 'incomplete' || team.memberCount >= team.capacity}
                                  className="btn-primary text-xs py-2 px-3.5"
                                >
                                  {resolvingReqId === req.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  Accept
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {leaveRequests.length > 0 && (
                        <div className="space-y-2.5">
                          <div className="text-xs font-semibold uppercase tracking-wider text-gold-ink flex items-center gap-1.5">
                            <LogOut className="w-3.5 h-3.5" /> Member Leave Permission Requests ({leaveRequests.length})
                          </div>
                          {leaveRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3.5 rounded-xl bg-cream border border-gold/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-charcoal text-sm font-semibold truncate">{req.studentName}</div>
                                <div className="text-charcoal-muted text-xs mt-0.5">
                                  {req.studentEmail}{req.studentMobile ? ` · ${req.studentMobile}` : ''}
                                </div>
                                {req.reason && (
                                  <div className="text-xs text-gold-ink mt-1">Reason: &ldquo;{req.reason}&rdquo;</div>
                                )}
                                {team.status === 'full' && (
                                  <div className="text-[11px] text-terracotta-dark font-medium mt-1">
                                    Note: Approving removes {req.studentName} and revokes the current Team QR until filled again.
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'rejected')}
                                  disabled={resolvingReqId === req.id}
                                  className="btn-secondary text-xs py-2 px-3"
                                >
                                  Decline
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'approved')}
                                  disabled={resolvingReqId === req.id}
                                  className="btn-destructive text-xs py-2 px-3.5"
                                >
                                  {resolvingReqId === req.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Check className="w-3.5 h-3.5" />
                                  )}
                                  Approve Leave
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Roster Members */}
              <div className="card">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2 className="text-forest font-display text-xl uppercase tracking-wide flex items-center gap-2">
                    <Users className="w-5 h-5 text-forest" /> Squad Roster ({members.length}/{team.capacity})
                  </h2>
                  {isLeader && team.memberCount === 1 && (
                    <button
                      type="button"
                      onClick={handleDisbandSolo}
                      disabled={disbanding}
                      className="text-xs text-terracotta-dark hover:bg-terracotta/10 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 font-semibold"
                    >
                      {disbanding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                      Disband Team
                    </button>
                  )}
                  {!isLeader && !hasPendingLeave && (
                    <button
                      type="button"
                      onClick={() => setLeaveModalOpen(true)}
                      className="text-xs text-gold-ink hover:text-forest bg-gold/15 hover:bg-gold/25 border border-gold/45 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 font-semibold"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Request Leave
                    </button>
                  )}
                </div>

                {/* Member Leave Status Notice */}
                {!isLeader && hasPendingLeave && (
                  <div className="mb-4 p-3.5 rounded-xl bg-gold/18 border border-gold/45 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-gold-ink font-medium">
                      <Clock className="w-4 h-4 flex-shrink-0" />
                      Leave request sent — waiting for Team Leader permission to leave.
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelLeaveRequest}
                      disabled={submittingLeave}
                      className="text-forest underline hover:text-terracotta-dark font-semibold"
                    >
                      Cancel Request
                    </button>
                  </div>
                )}

                {!isLeader && myLeaveRequest?.status === 'rejected' && (
                  <div className="mb-4 p-3 rounded-xl bg-terracotta/10 border border-terracotta/30 text-terracotta-dark text-xs font-medium">
                    Your previous leave request was declined by the team leader.
                  </div>
                )}

                <div className="space-y-3">
                  {members.map((member) => (
                    <div
                      key={member.uid}
                      className="flex items-center justify-between p-3.5 bg-cream border border-stone rounded-xl"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-forest/10 border border-forest/25 rounded-full flex items-center justify-center font-bold text-forest text-sm flex-shrink-0">
                          {member.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-charcoal text-sm font-semibold flex items-center gap-2 flex-wrap">
                            <span className="truncate">{member.name}</span>
                            {member.uid === team.leaderId && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gold-ink">
                                <Crown className="w-3 h-3" /> Leader
                              </span>
                            )}
                            {member.uid === studentProfile?.uid && (
                              <span className="text-xs text-forest font-semibold">(You)</span>
                            )}
                          </div>
                          <div className="text-charcoal-muted text-xs truncate mt-0.5">
                            {member.email}{member.mobile ? ` · ${member.mobile}` : ''}
                          </div>
                        </div>
                      </div>

                      {isLeader && member.uid !== team.leaderId && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.uid, member.name)}
                          disabled={removingId === member.uid}
                          aria-label={`Remove ${member.name}`}
                          className="p-2 text-terracotta hover:bg-terracotta/12 rounded-lg transition-all disabled:opacity-50"
                          title="Remove member"
                        >
                          {removingId === member.uid ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <UserX className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>
                  ))}

                  {Array.from({ length: Math.max(0, team.capacity - members.length) }).map((_, i) => (
                    <div
                      key={`slot-${i}`}
                      className="flex items-center gap-3 p-3.5 bg-cream-elevated/60 border border-dashed border-stone-dark rounded-xl"
                    >
                      <div className="w-10 h-10 bg-stone/40 rounded-full flex items-center justify-center text-charcoal-muted text-sm">
                        +
                      </div>
                      <div className="text-charcoal-muted text-xs">
                        Open roster slot — teammates can request to join using code{' '}
                        <span className="font-mono text-forest font-semibold">{team.code}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* Request Leave Modal */}
      <AnimatePresence>
        {leaveModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-charcoal/70 backdrop-blur-sm flex items-center justify-center p-4 safe-area-top safe-area-bottom"
            role="dialog"
            aria-modal="true"
            aria-label="Request Leave Permission"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="card max-w-md w-full border-stone shadow-2xl viewport-modal-panel"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-xl font-bold text-forest uppercase">
                  Request Leave Permission
                </h3>
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 text-charcoal-muted hover:text-forest transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-charcoal-muted text-xs leading-relaxed mb-4">
                Leaving <strong className="text-charcoal">{team?.name}</strong> requires permission from your Team Leader ({team?.leaderName || 'Leader'}). Once approved, you will be unassigned cleanly.
              </p>
              <form onSubmit={handleSubmitLeaveRequest} className="space-y-4">
                <div>
                  <label className="label">Reason (Optional)</label>
                  <textarea
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    className="input-field resize-none text-sm"
                    rows={3}
                    maxLength={300}
                    placeholder="e.g. Switching sport or joining another squad..."
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setLeaveModalOpen(false)}
                    className="btn-secondary flex-1 text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingLeave}
                    className="btn-primary flex-1 text-sm"
                  >
                    {submittingLeave ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                    Send Request
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
