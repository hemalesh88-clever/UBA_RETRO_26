import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  cancelTeamRequest,
  disbandSoloTeam,
  getTeamMembersByIds,
  removeMemberFromTeam,
  requestToLeaveTeam,
  respondToTeamRequest,
  subscribeTeam,
  subscribeTeamRequestsForLeader,
  subscribeTeamRequestsForStudent,
} from '../../lib/firestore';
import {
  useAppStore,
  type StudentProfile,
  type TeamData,
  type TeamRequestData,
} from '../../store/appStore';
import { formatStudentAcademic, getSportById, getStatusColor } from '../../utils/helpers';
import toast from 'react-hot-toast';
import {
  Users,
  Copy,
  Check,
  QrCode,
  Crown,
  UserX,
  ArrowLeft,
  Loader2,
  LogOut,
  UserPlus,
  Bell,
  Clock,
  X,
  ShieldCheck,
} from 'lucide-react';
import Navbar from '../../components/layout/Navbar';
import StudentMobileNav from '../../components/layout/StudentMobileNav';
import PortalStage3D from '../../components/three/PortalStage3D';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import Tilt3DCard from '../../components/ui/Tilt3DCard';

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

  // Member leave permission request modal
  const [leaveModalOpen, setLeaveModalOpen] = useState(false);
  const [leaveReason, setLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const teamIdParam = studentProfile?.teamId;
  const team = teamIdParam ? rawTeam : null;
  const members = teamIdParam ? rawMembers : [];
  const loading = Boolean(teamIdParam) && rawLoading;

  const sport = getSportById(team?.sportId, sports);
  const isLeader = Boolean(studentProfile?.uid && team?.leaderId === studentProfile.uid);
  const leaderRequests = isLeader ? rawLeaderRequests : [];

  useEffect(() => {
    if (!teamIdParam) return;

    const unsub = subscribeTeam(teamIdParam, async (t) => {
      setRawTeam(t);
      if (t) {
        try {
          const list = await getTeamMembersByIds(t.memberIds || []);
          setRawMembers(list);
        } catch {
          setRawMembers([]);
        }
      }
      setRawLoading(false);
    });

    return unsub;
  }, [teamIdParam]);

  const activeTeamId = team?.id;
  const activeTeamLeaderId = team?.leaderId;
  const studentUid = studentProfile?.uid;

  useEffect(() => {
    if (!studentUid || !activeTeamId || activeTeamLeaderId !== studentUid) return;
    return subscribeTeamRequestsForLeader(studentUid, (list) => {
      setRawLeaderRequests(list.filter((r) => r.teamId === activeTeamId && r.status === 'pending'));
    });
  }, [studentUid, activeTeamId, activeTeamLeaderId]);

  useEffect(() => {
    if (!studentProfile?.uid) return;
    return subscribeTeamRequestsForStudent(studentProfile.uid, setMyRequests);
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
    if (!studentProfile || !team) return;
    if (!window.confirm('Disband your solo team? This will unassign you so you can change sport or join another team.')) {
      return;
    }
    setDisbanding(true);
    try {
      await disbandSoloTeam(team.id, studentProfile.uid);
      toast.success('Team disbanded');
      navigate('/dashboard');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to disband team');
    } finally {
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
    if (!studentProfile) return;
    setResolvingReqId(req.id);
    try {
      const res = await respondToTeamRequest(req.id, studentProfile.uid, decision);
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setResolvingReqId(null);
    }
  };

  const progress = team ? Math.min(100, Math.round((team.memberCount / team.capacity) * 100)) : 0;

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PortalStage3D accent={team?.status === 'full' ? 'emerald' : 'orange'} showCanvas={false} />
      <Navbar />
      <div className="relative z-10 max-w-3xl mx-auto px-4 pt-24 pb-24 md:pb-16">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }}>
          <Link to="/dashboard" className="btn-ghost text-sm mb-6 inline-flex">
            <ArrowLeft className="w-4 h-4" /> Back to Dashboard
          </Link>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-orange" />
            </div>
          ) : !team ? (
            <Tilt3DCard maxTilt={5} className="rounded-xl">
              <div className="card text-center py-14">
                <Users className="w-12 h-12 text-gray-cool mx-auto mb-4" />
                <h2 className="text-white font-display text-2xl uppercase mb-2">No Team Assigned</h2>
                <p className="text-gray-cool text-sm mb-6">
                  Create a squad or request to join an existing team (approval required from team leader).
                </p>
                <div className="flex flex-col sm:flex-row gap-3 justify-center">
                  <Link to="/create-team" className="btn-primary">Create Team</Link>
                  <Link to="/join-team" className="btn-secondary">Request to Join Team</Link>
                </div>
              </div>
            </Tilt3DCard>
          ) : (
            <div className="space-y-6">
              {/* 3D Interactive Team Header */}
              <Tilt3DCard maxTilt={3.5} scale={1.005} glowColor="rgba(255, 107, 26, 0.16)" className="rounded-xl">
                <div className="card overflow-hidden p-0 relative">
                  {sport?.imageUrl && (
                    <div className="relative h-36">
                      <img src={sport.imageUrl} alt={sport.name} className="w-full h-full object-cover opacity-65" />
                      <div className="absolute inset-0 bg-gradient-to-t from-midnight via-midnight/35 to-transparent" />
                      <ArenaBackdrop3D variant="subtle" accent={team.status === 'full' ? 'emerald' : 'orange'} />
                    </div>
                  )}
                  <div className="p-6">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-5">
                      <div>
                        <div className="text-orange text-xs font-bold uppercase tracking-widest mb-1">
                          {sport?.name}
                        </div>
                        <h1 className="font-display text-3xl font-bold text-white uppercase">{team.name}</h1>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={getStatusColor(team.status)}>{team.status}</span>
                          {team.capacity === 1 && team.status === 'full' && (
                            <span className="badge badge-green">
                              <ShieldCheck className="w-3 h-3" /> Solo Valid Team
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        {/* Live SVG Completion Dial */}
                        <div className="flex items-center gap-2 bg-navy/80 border border-white/10 rounded-xl px-3 py-2">
                          <svg className="w-9 h-9 -rotate-90" viewBox="0 0 36 36">
                            <circle cx="18" cy="18" r="14" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
                            <circle
                              cx="18"
                              cy="18"
                              r="14"
                              fill="none"
                              stroke={team.status === 'full' ? '#22C55E' : '#FF6B1A'}
                              strokeWidth="3"
                              strokeDasharray={`${(progress * 87.96) / 100} 87.96`}
                              strokeLinecap="round"
                            />
                          </svg>
                          <div className="text-left">
                            <div className="text-xs font-bold text-white leading-none">{progress}%</div>
                            <div className="text-[10px] text-gray-cool uppercase mt-0.5">Ready</div>
                          </div>
                        </div>

                        {team.status === 'full' && (
                          <Link
                            to="/team-qr"
                            className="btn-primary text-sm py-2.5 px-4 bg-emerald hover:bg-emerald/90 shadow-emerald/20"
                          >
                            <QrCode className="w-4 h-4" /> View Team QR
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Team Code Box */}
                    <div className="flex items-center gap-3 p-4 bg-navy/80 border border-orange/30 rounded-xl mb-5">
                      <div className="flex-1">
                        <div className="text-gray-cool text-xs uppercase tracking-wider mb-0.5">
                          Shareable Team Code
                        </div>
                        <div className="font-mono font-bold text-orange text-2xl tracking-[0.18em]">
                          {team.code}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={copyCode}
                        className="btn-secondary py-2 px-3.5 text-xs"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald" /> : <Copy className="w-4 h-4" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </div>

                    {/* Progress */}
                    <div>
                      <div className="flex justify-between text-xs mb-2">
                        <span className="text-gray-cool uppercase tracking-wider">Roster Completion</span>
                        <span className="text-white font-semibold">
                          {team.memberCount}/{team.capacity} {team.capacity === 1 ? 'Member' : 'Members'} ({progress}%)
                        </span>
                      </div>
                      <div className="h-2.5 bg-white/10 rounded-full overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${
                            team.status === 'full'
                              ? 'bg-emerald'
                              : 'bg-gradient-to-r from-orange to-amber'
                          }`}
                          initial={{ width: 0 }}
                          animate={{ width: `${progress}%` }}
                          transition={{ duration: 0.8 }}
                        />
                      </div>
                      {team.status !== 'full' && (
                        <div className="text-amber text-xs mt-2">
                          {team.capacity - team.memberCount} more member
                          {team.capacity - team.memberCount === 1 ? '' : 's'} required to unlock Team QR verification pass.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </Tilt3DCard>

              {/* Team Leader Approval Queue */}
              {isLeader && team.capacity > 1 && (
                <div className={`card ${leaderRequests.length > 0 ? 'border-amber/45' : ''}`}>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="text-white font-display text-xl uppercase tracking-wide flex items-center gap-2">
                      <Bell className="w-5 h-5 text-amber" />
                      Join &amp; Leave Requests ({leaderRequests.length})
                    </h2>
                    <span className="text-xs text-gray-cool">Leader approval required</span>
                  </div>

                  {leaderRequests.length === 0 ? (
                    <div className="p-5 rounded-xl bg-navy/60 border border-dashed border-white/10 text-center text-xs text-gray-cool">
                      No pending join or leave requests right now. Students requesting to join using code{' '}
                      <span className="font-mono text-orange">{team.code}</span> or asking to leave will appear here for your approval.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {joinRequests.length > 0 && (
                        <div className="space-y-2.5">
                          <div className="text-xs font-semibold uppercase tracking-wider text-emerald flex items-center gap-1.5">
                            <UserPlus className="w-3.5 h-3.5" /> Incoming Join Requests ({joinRequests.length})
                          </div>
                          {joinRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3.5 rounded-xl bg-navy/85 border border-emerald/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-white text-sm font-semibold truncate">{req.studentName}</div>
                                <div className="text-gray-cool text-xs mt-0.5">
                                  {req.studentAcademic} · Roll: <span className="text-white font-mono">{req.studentRollNumber}</span>
                                </div>
                                <div className="text-gray-cool text-[11px] truncate">
                                  {req.studentEmail} · {req.studentMobile}
                                </div>
                                {req.reason && (
                                  <div className="text-xs text-amber mt-1">&ldquo;{req.reason}&rdquo;</div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'rejected')}
                                  disabled={resolvingReqId === req.id}
                                  className="btn-ghost text-xs py-2 px-3 border border-red-500/30 text-red-400 hover:bg-red-500/10"
                                >
                                  Decline
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'approved')}
                                  disabled={resolvingReqId === req.id || team.status !== 'incomplete' || team.memberCount >= team.capacity}
                                  className="btn-primary text-xs py-2 px-3.5 bg-emerald hover:bg-emerald/90 shadow-emerald/20"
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
                          <div className="text-xs font-semibold uppercase tracking-wider text-amber flex items-center gap-1.5">
                            <LogOut className="w-3.5 h-3.5" /> Member Leave Permission Requests ({leaveRequests.length})
                          </div>
                          {leaveRequests.map((req) => (
                            <div
                              key={req.id}
                              className="p-3.5 rounded-xl bg-navy/85 border border-amber/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-white text-sm font-semibold truncate">{req.studentName}</div>
                                <div className="text-gray-cool text-xs mt-0.5">
                                  {req.studentAcademic} · Roll: <span className="text-white font-mono">{req.studentRollNumber}</span>
                                </div>
                                {req.reason && (
                                  <div className="text-xs text-amber mt-1">Reason: &ldquo;{req.reason}&rdquo;</div>
                                )}
                                {team.status === 'full' && (
                                  <div className="text-[11px] text-red-300 mt-1">
                                    Note: Approving removes {req.studentName} and revokes the current Team QR until filled again.
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'rejected')}
                                  disabled={resolvingReqId === req.id}
                                  className="btn-ghost text-xs py-2 px-3 border border-white/15"
                                >
                                  Decline
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleLeaderDecision(req, 'approved')}
                                  disabled={resolvingReqId === req.id}
                                  className="btn-primary text-xs py-2 px-3.5 bg-red-600 hover:bg-red-700"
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
                  <h2 className="text-white font-display text-xl uppercase tracking-wide flex items-center gap-2">
                    <Users className="w-5 h-5 text-orange" /> Squad Roster ({members.length}/{team.capacity})
                  </h2>
                  {isLeader && team.memberCount === 1 && (
                    <button
                      type="button"
                      onClick={handleDisbandSolo}
                      disabled={disbanding}
                      className="text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      {disbanding ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                      Disband Team
                    </button>
                  )}
                  {!isLeader && !hasPendingLeave && (
                    <button
                      type="button"
                      onClick={() => setLeaveModalOpen(true)}
                      className="text-xs text-amber hover:text-white bg-amber/10 hover:bg-amber/20 border border-amber/30 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Request Leave
                    </button>
                  )}
                </div>

                {/* Member Leave Status Notice */}
                {!isLeader && hasPendingLeave && (
                  <div className="mb-4 p-3.5 rounded-xl bg-amber/15 border border-amber/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-amber font-medium">
                      <Clock className="w-4 h-4 flex-shrink-0" />
                      Leave request sent — waiting for Team Leader permission to leave.
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelLeaveRequest}
                      disabled={submittingLeave}
                      className="text-white underline hover:text-amber font-semibold"
                    >
                      Cancel Request
                    </button>
                  </div>
                )}

                {!isLeader && myLeaveRequest?.status === 'rejected' && (
                  <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                    Your previous leave request was declined by the team leader.
                  </div>
                )}

                <div className="space-y-3">
                  {members.map((member) => (
                    <div
                      key={member.uid}
                      className="flex items-center justify-between p-3.5 bg-navy/75 border border-white/10 rounded-xl"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 bg-orange/20 border border-orange/30 rounded-full flex items-center justify-center font-bold text-orange text-sm flex-shrink-0">
                          {member.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-white text-sm font-semibold flex items-center gap-2 flex-wrap">
                            <span className="truncate">{member.name}</span>
                            {member.uid === team.leaderId && (
                              <span className="badge badge-amber text-[10px]">
                                <Crown className="w-3 h-3" /> Leader
                              </span>
                            )}
                            {member.uid === studentProfile?.uid && (
                              <span className="text-xs text-orange font-normal">(You)</span>
                            )}
                          </div>
                          <div className="text-gray-cool text-xs truncate mt-0.5">
                            {formatStudentAcademic(member)} · Roll: {member.rollNumber}
                          </div>
                        </div>
                      </div>

                      {isLeader && member.uid !== team.leaderId && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.uid, member.name)}
                          disabled={removingId === member.uid}
                          className="p-2 text-red-400 hover:bg-red-500/15 rounded-lg transition-all disabled:opacity-50"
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
                      className="flex items-center gap-3 p-3.5 bg-white/[0.02] border border-dashed border-white/15 rounded-xl"
                    >
                      <div className="w-10 h-10 bg-white/5 rounded-full flex items-center justify-center text-gray-cool/50 text-sm">
                        +
                      </div>
                      <div className="text-gray-cool/70 text-xs">
                        Open roster slot — teammates can request to join using code{' '}
                        <span className="font-mono text-orange">{team.code}</span>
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
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="card max-w-md w-full border-amber/40"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-xl font-bold text-white uppercase">
                  Request Leave Permission
                </h3>
                <button
                  type="button"
                  onClick={() => setLeaveModalOpen(false)}
                  className="p-1.5 text-gray-cool hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-gray-cool text-xs leading-relaxed mb-4">
                Leaving <strong className="text-white">{team?.name}</strong> requires permission from your Team Leader ({team?.leaderName || 'Leader'}). Once approved, you will be unassigned cleanly.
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
                    className="btn-ghost flex-1 border border-white/15 text-sm"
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

      <StudentMobileNav />
    </div>
  );
}
