import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Users,
  Trophy,
  QrCode,
  MessageCircle,
  Plus,
  UserPlus,
  ChevronRight,
  Dumbbell,
  Clock,
  Copy,
  Check,
  Sparkles,
  Edit2,
  Bell,
} from 'lucide-react';
import { useAppStore, type TeamData, type TeamRequestData } from '../../store/appStore';
import {
  cancelTeamRequest,
  subscribeTeam,
  subscribeTeamRequestsForLeader,
  subscribeTeamRequestsForStudent,
} from '../../lib/firestore';
import Navbar from '../../components/layout/Navbar';
import StudentMobileNav from '../../components/layout/StudentMobileNav';
import BackToTop from '../../components/ui/BackToTop';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import PortalStage3D from '../../components/three/PortalStage3D';
import {
  formatDate,
  formatStudentAcademic,
  getDisplayEventTitle,
  getSportById,
  getSportFallbackImage,
  getSportImage,
  getTimeUntil,
  sanitizeExternalUrl,
} from '../../utils/helpers';
import { formatGoodsSummary } from '../../data/officialGoods';
import toast from 'react-hot-toast';

function DashboardCountdown({ target }: { target: string }) {
  const [countdown, setCountdown] = useState(() => getTimeUntil(target));

  useEffect(() => {
    const timer = setInterval(() => setCountdown(getTimeUntil(target)), 1000);
    return () => clearInterval(timer);
  }, [target]);

  if (countdown.expired) return null;

  return (
    <div className="flex items-center gap-2 sm:gap-3 bg-forest-deep/85 border border-gold/35 rounded-xl p-3.5 backdrop-blur-md self-start lg:self-auto">
      {[
        { val: countdown.days, lbl: 'DAYS' },
        { val: countdown.hours, lbl: 'HRS' },
        { val: countdown.minutes, lbl: 'MIN' },
        { val: countdown.seconds, lbl: 'SEC' },
      ].map((u) => (
        <div key={u.lbl} className="text-center min-w-[44px] bg-forest rounded-lg px-2 py-1.5 border border-gold/35">
          <div className="font-display text-xl font-bold text-cream tabular-nums">
            {String(u.val).padStart(2, '0')}
          </div>
          <div className="text-[9px] text-gold font-semibold tracking-wider">{u.lbl}</div>
        </div>
      ))}
    </div>
  );
}

export default function StudentDashboard() {
  const { studentProfile, sports, eventSettings } = useAppStore();
  const [rawTeam, setRawTeam] = useState<TeamData | null>(null);
  const [rawLoadingTeam, setRawLoadingTeam] = useState(true);
  const [copied, setCopied] = useState(false);
  const [changeSportOpen, setChangeSportOpen] = useState(false);
  const [myRequests, setMyRequests] = useState<TeamRequestData[]>([]);
  const [rawLeaderRequests, setRawLeaderRequests] = useState<TeamRequestData[]>([]);
  const [browserAlertPerm, setBrowserAlertPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const requestsInitRef = useRef(false);
  const prevReqStatusRef = useRef<Map<string, string>>(new Map());
  const prevTeamStatusRef = useRef<string | null>(null);
  const prevGoodsDeliveredRef = useRef<boolean | null>(null);

  const sportData = getSportById(studentProfile?.selectedSport, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const whatsappLink = sanitizeExternalUrl(eventSettings?.whatsappLink);
  const countdownTarget = eventSettings?.countdownTarget || '2026-12-06T08:00:00+05:30';

  const teamIdParam = studentProfile?.teamId;
  const studentUid = studentProfile?.uid;
  const team = teamIdParam ? rawTeam : null;
  const loadingTeam = Boolean(teamIdParam) && rawLoadingTeam;
  const activeTeamId = team?.id;
  const activeTeamLeaderId = team?.leaderId;
  const leaderRequests =
    studentUid && activeTeamLeaderId === studentUid ? rawLeaderRequests : [];

  useEffect(() => {
    if (!teamIdParam) return;
    const unsub = subscribeTeam(teamIdParam, (t) => {
      setRawTeam(t);
      setRawLoadingTeam(false);
    });
    return unsub;
  }, [teamIdParam]);

  useEffect(() => {
    if (!studentUid) return;
    requestsInitRef.current = false;
    prevReqStatusRef.current = new Map();
    return subscribeTeamRequestsForStudent(studentUid, (reqs) => {
      if (requestsInitRef.current) {
        for (const req of reqs) {
          const prevStatus = prevReqStatusRef.current.get(req.id);
          if (prevStatus === 'pending' && req.status !== 'pending' && req.status !== 'cancelled') {
            const actionLabel = req.type === 'join' ? 'Join request' : 'Leave request';
            const title =
              req.status === 'approved'
                ? `${actionLabel} approved (${req.teamName})`
                : `${actionLabel} declined (${req.teamName})`;
            if (req.status === 'approved') {
              toast.success(title, { duration: 5000 });
            } else {
              toast(title, { icon: '⚠️', duration: 5000 });
            }
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              try {
                new Notification("RETRO'26 Portal Update", { body: title });
              } catch {
                // Ignore Notification errors on restricted mobile WebViews
              }
            }
          }
        }
      }
      prevReqStatusRef.current = new Map(reqs.map((r) => [r.id, r.status]));
      requestsInitRef.current = true;
      setMyRequests(reqs);
    });
  }, [studentUid]);

  useEffect(() => {
    if (!team) {
      prevTeamStatusRef.current = null;
      return;
    }
    if (prevTeamStatusRef.current && prevTeamStatusRef.current !== 'full' && team.status === 'full') {
      const msg = `Team "${team.name}" is now full! Your Team QR Pass is unlocked.`;
      toast.success(msg, { duration: 5500 });
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification("RETRO'26 Team QR Ready", { body: msg });
        } catch {
          // Ignore Notification errors
        }
      }
    }
    prevTeamStatusRef.current = team.status;
  }, [team]);

  useEffect(() => {
    const delivered = studentProfile?.goodsDelivered === true;
    if (prevGoodsDeliveredRef.current === false && delivered) {
      const msg = 'Your RETRO’26 merchandise handover has been marked delivered!';
      toast.success(msg, { duration: 5500 });
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification("RETRO'26 Goods Delivered", { body: msg });
        } catch {
          // Ignore Notification errors
        }
      }
    }
    prevGoodsDeliveredRef.current = delivered;
  }, [studentProfile?.goodsDelivered]);

  const enableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setBrowserAlertPerm(result);
      if (result === 'granted') {
        toast.success('Instant browser notifications enabled for approvals and QR updates!');
      }
    } catch {
      toast.error('Browser notifications are blocked in this browser.');
    }
  };

  useEffect(() => {
    if (!studentUid || !activeTeamId || activeTeamLeaderId !== studentUid) return;
    return subscribeTeamRequestsForLeader(studentUid, (reqs) => {
      setRawLeaderRequests(reqs.filter((r) => r.teamId === activeTeamId && r.status === 'pending'));
    });
  }, [studentUid, activeTeamId, activeTeamLeaderId]);

  const pendingJoinRequests = myRequests.filter((r) => r.type === 'join' && r.status === 'pending');
  const pendingLeaveRequest = team
    ? myRequests.find((r) => r.type === 'leave' && r.teamId === team.id && r.status === 'pending')
    : null;
  const isSoloSport = (sportData?.teamCapacity ?? 2) === 1;

  const copyCode = () => {
    if (!team?.code) return;
    navigator.clipboard.writeText(team.code);
    setCopied(true);
    toast.success('Team code copied!');
    setTimeout(() => setCopied(false), 2000);
  };

  const statCards = [
    {
      icon: Dumbbell,
      label: 'Priority Sport',
      value: sportData?.name || 'Not Selected',
      color: 'text-forest',
      bg: 'bg-forest/10 border-forest/25',
    },
    {
      icon: Users,
      label: 'Team Status',
      value: team ? team.status.toUpperCase() : 'UNASSIGNED',
      color: team?.status === 'full' ? 'text-success' : 'text-gold-ink',
      bg: team?.status === 'full' ? 'bg-success/10 border-success/30' : 'bg-gold/18 border-gold/45',
    },
    {
      icon: Trophy,
      label: 'Roster Slots',
      value: team ? `${team.memberCount} / ${team.capacity}` : `0 / ${sportData?.teamCapacity || '—'}`,
      color: 'text-charcoal',
      bg: 'bg-stone/45 border-stone-dark',
    },
    {
      icon: QrCode,
      label: 'Goods & QR Pass',
      value: studentProfile?.studentQrCredentialId
        ? 'LOCKED ✓'
        : team?.status === 'full'
        ? 'TEAM READY'
        : 'ISSUE QR',
      color: studentProfile?.studentQrCredentialId || team?.status === 'full' ? 'text-success' : 'text-gold-ink',
      bg:
        studentProfile?.studentQrCredentialId || team?.status === 'full'
          ? 'bg-success/10 border-success/30'
          : 'bg-gold/15 border-gold/40',
    },
  ];

  const extraEntries = Object.entries(studentProfile?.extraFields || {}).filter(([, val]) => val);

  return (
    <div className="min-h-screen bg-cream relative overflow-hidden">
      <PortalStage3D accent={team?.status === 'full' ? 'emerald' : 'orange'} showCanvas={false} />
      <Navbar />
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-24 pb-24 md:pb-16">
        {/* Sport-Themed Institutional Hero Banner */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-2xl overflow-hidden border border-gold/40 mb-8 shadow-xl shadow-charcoal/15 bg-forest-deep"
        >
          {(sportData || studentProfile?.selectedSport) && (
            <img
              src={getSportImage(sportData || { id: studentProfile?.selectedSport }, 960)}
              alt={sportData?.name || studentProfile?.selectedSport || 'Selected sport'}
              decoding="async"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = getSportFallbackImage(
                  sportData || { id: studentProfile?.selectedSport },
                  960
                );
              }}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-35"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-forest-deep/95 via-forest/85 to-forest-deep/75" />
          <ArenaBackdrop3D variant="panel" accent={team?.status === 'full' ? 'emerald' : 'orange'} />
          <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 bg-white/10 border border-gold/45 rounded-full px-3 py-1 mb-3">
                <Sparkles className="w-3.5 h-3.5 text-gold" />
                <span className="text-gold text-xs font-bold uppercase tracking-wider">
                  {eventTitle} · Student Portal
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-cream uppercase tracking-tight">
                Welcome, <span className="text-gold">{studentProfile?.name}</span>
              </h1>
              <p className="text-cream/85 text-sm mt-1.5 max-w-xl">
                {sportData
                  ? `Registered for ${sportData.name} (${sportData.teamCapacity} ${
                      sportData.teamCapacity === 1 ? 'player' : 'players'
                    } per team).`
                  : 'Complete your registration by picking a priority sport on your dashboard.'}
              </p>
            </div>

            <DashboardCountdown key={countdownTarget} target={countdownTarget} />
          </div>
        </motion.div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {statCards.map((card, i) => (
            <div key={card.label} className="rounded-2xl">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="stat-card h-full hover:border-forest/45 transition-colors"
              >
                <div className={`w-10 h-10 border rounded-xl flex items-center justify-center ${card.bg}`}>
                  <card.icon className={`w-5 h-5 ${card.color}`} />
                </div>
                <div className="text-xs text-charcoal-muted uppercase tracking-wider mt-1 font-medium">{card.label}</div>
                <div className={`font-display font-bold text-xl tracking-wide ${card.color}`}>
                  {card.value}
                </div>
              </motion.div>
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-2 gap-6 mb-6">
          {/* Student Profile Card */}
          <div className="rounded-2xl">
            <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="card h-full">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-forest font-display text-xl uppercase tracking-wide flex items-center gap-2">
                <span className="w-2 h-2 bg-forest rounded-full" />
                Participant Profile
              </h2>
              <span className="badge badge-green">{studentProfile?.status || 'active'}</span>
            </div>
            <div className="space-y-2.5">
              {[
                { label: 'Full Name', value: studentProfile?.name },
                { label: 'College Email', value: studentProfile?.email },
                { label: 'Mobile Number', value: studentProfile?.mobile },
                { label: 'Class & Dept', value: formatStudentAcademic(studentProfile) },
                { label: 'Department', value: studentProfile?.department || '—' },
                { label: 'Roll Number', value: studentProfile?.rollNumber },
                { label: 'Selected Sport', value: sportData?.name },
                {
                  label: 'Registered On',
                  value: studentProfile?.registrationDate ? formatDate(studentProfile.registrationDate) : '—',
                },
                {
                  label: 'Goods & QR',
                  value: studentProfile?.studentQrCredentialId
                    ? formatGoodsSummary(studentProfile.purchasedGoods)
                    : 'Not locked yet',
                },
                ...extraEntries.map(([k, v]) => ({ label: k.replace(/([A-Z])/g, ' $1').trim(), value: v })),
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex justify-between items-center text-sm py-2 border-b border-stone/65 last:border-0 gap-4"
                >
                  <span className="text-charcoal-muted capitalize">{item.label}</span>
                  <span className="text-charcoal font-medium text-right truncate max-w-[60%] flex items-center justify-end gap-2">
                    <span className="truncate">{item.value || '—'}</span>
                    {item.label === 'Selected Sport' && !studentProfile?.teamId && (
                      <button
                        type="button"
                        onClick={() => setChangeSportOpen(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-forest/10 hover:bg-forest/20 border border-forest/30 text-forest text-[11px] font-semibold flex-shrink-0 transition-colors"
                      >
                        <Edit2 className="w-3 h-3" /> Change
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
            {studentProfile?.teamId && (
              <p className="text-[11px] text-charcoal-muted mt-3 pt-2 border-t border-stone">
                To change your registered sport, leave your current team with team leader permission first.
              </p>
            )}
            <Link
              to="/team-qr"
              className="mt-4 btn-secondary w-full py-2.5 text-xs border-gold/55 text-forest hover:bg-gold/15"
            >
              <QrCode className="w-4 h-4 text-gold-ink" />
              {studentProfile?.studentQrCredentialId
                ? 'View My Immutable Student & Goods QR'
                : 'Select Purchased Goods & Generate My QR'}
            </Link>
            </motion.div>
          </div>

          {/* Team Management Card */}
          <div className="rounded-2xl">
            <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="card h-full flex flex-col justify-between">
            <div>
              <h2 className="text-forest font-display text-xl uppercase tracking-wide mb-4 flex items-center gap-2">
                <span className="w-2 h-2 bg-gold rounded-full" />
                Team Management
              </h2>

              {loadingTeam ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-7 h-7 border-2 border-stone border-t-forest rounded-full animate-spin" />
                </div>
              ) : team ? (
                <div className="space-y-4">
                  <div className="p-4 bg-cream border border-stone rounded-xl">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-display text-xl font-bold text-forest uppercase">
                        {team.name}
                      </span>
                      <span
                        className={`badge ${
                          team.status === 'full'
                            ? 'badge-green'
                            : team.status === 'closed'
                            ? 'badge-gold'
                            : 'badge-forest'
                        }`}
                      >
                        {team.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-cream-elevated rounded-lg px-3 py-2 border border-stone-dark mt-3">
                      <div>
                        <div className="text-[11px] text-charcoal-muted uppercase font-medium">Team Code</div>
                        <div className="text-forest font-mono font-bold text-base tracking-widest">
                          {team.code}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={copyCode}
                        aria-label="Copy team code"
                        className="p-2 rounded-lg bg-forest/10 hover:bg-forest/20 text-forest transition-colors"
                        title="Copy team code"
                      >
                        {copied ? <Check className="w-4 h-4 text-success" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="text-xs text-charcoal-muted mt-3 flex justify-between">
                      <span>
                        Your Role: <strong className="text-charcoal capitalize">{studentProfile?.teamRole}</strong>
                      </span>
                      <span>
                        Slots Left:{' '}
                        <strong className="text-gold-ink">{Math.max(0, team.capacity - team.memberCount)}</strong>
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-charcoal-muted uppercase tracking-wider font-medium">Completion Progress</span>
                      <span className="text-charcoal font-semibold">
                        {team.memberCount}/{team.capacity} Members (
                        {Math.round((team.memberCount / team.capacity) * 100)}%)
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
                        animate={{ width: `${Math.min(100, (team.memberCount / team.capacity) * 100)}%` }}
                        transition={{ duration: 0.8 }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                    <Link to="/my-team" className="btn-primary text-sm py-2.5">
                      <Users className="w-4 h-4" /> My Team
                    </Link>
                    {team.status === 'full' ? (
                      <Link to="/team-qr" className="btn-secondary text-sm py-2.5 border-success/65 text-success hover:bg-success/10">
                        <QrCode className="w-4 h-4" /> Open Team QR
                      </Link>
                    ) : (
                      <Link to="/my-team" className="btn-secondary text-sm py-2.5">
                        <Bell className="w-4 h-4" />
                        {team.leaderId === studentProfile?.uid
                          ? `Requests (${leaderRequests.length})`
                          : pendingLeaveRequest
                          ? 'Leave Pending'
                          : 'Team Roster'}
                      </Link>
                    )}
                  </div>

                  {team.leaderId === studentProfile?.uid && leaderRequests.length > 0 && (
                    <Link
                      to="/my-team"
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-gold/18 border border-gold/45 text-gold-ink text-xs font-semibold hover:bg-gold/25 transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Bell className="w-4 h-4" />
                        {leaderRequests.length} pending team {leaderRequests.length === 1 ? 'request' : 'requests'} waiting for your approval
                      </span>
                      <ChevronRight className="w-4 h-4 flex-shrink-0" />
                    </Link>
                  )}

                  {pendingLeaveRequest && (
                    <div className="p-3 rounded-xl bg-gold/15 border border-gold/40 text-gold-ink text-xs flex items-center justify-between gap-2 font-medium">
                      <span>Leave request sent — waiting for team leader permission.</span>
                      <button
                        type="button"
                        onClick={() => cancelTeamRequest(pendingLeaveRequest.id, studentProfile!.uid)}
                        className="underline hover:text-forest whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-6 bg-cream border border-dashed border-stone-dark rounded-xl text-center">
                    <Clock className="w-9 h-9 text-gold-ink mx-auto mb-2.5" />
                    <div className="text-forest font-semibold">
                      {!studentProfile?.selectedSport
                        ? 'Choose Your Priority Sport'
                        : 'Not Assigned to a Team Yet'}
                    </div>
                    <p className="text-charcoal-muted text-xs mt-1">
                      {!studentProfile?.selectedSport
                        ? 'Select one event sport on your dashboard to create a squad or request to join an existing team.'
                        : isSoloSport
                        ? `${sportData?.name} is a solo event (1 player valid). Click Create Team below to activate your entry and unlock your QR Pass.`
                        : `Create a new squad or request to join an existing ${sportData?.name || ''} team (requires team leader approval).`}
                    </p>
                    {!studentProfile?.selectedSport && (
                      <button
                        type="button"
                        onClick={() => setChangeSportOpen(true)}
                        className="btn-primary text-xs py-2.5 px-5 mt-4 inline-flex"
                      >
                        <Dumbbell className="w-4 h-4" /> Select Priority Sport
                      </button>
                    )}
                  </div>

                  {pendingJoinRequests.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-gold/15 border border-gold/40 space-y-2">
                      <div className="text-xs font-semibold text-gold-ink uppercase tracking-wider">
                        Pending Join Requests ({pendingJoinRequests.length})
                      </div>
                      {pendingJoinRequests.map((req) => (
                        <div key={req.id} className="flex items-center justify-between gap-2 text-xs text-charcoal">
                          <span className="truncate">
                            <strong>{req.teamName}</strong>
                            {req.teamCode ? ` (${req.teamCode})` : ''} — awaiting leader
                          </span>
                          <button
                            type="button"
                            onClick={() => cancelTeamRequest(req.id, studentProfile!.uid)}
                            className="text-terracotta-dark hover:underline font-semibold flex-shrink-0"
                          >
                            Cancel
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className={`grid grid-cols-1 ${isSoloSport ? '' : 'sm:grid-cols-2'} gap-3`}>
                    <Link to="/create-team" className="btn-primary text-sm py-3">
                      <Plus className="w-4 h-4" /> {isSoloSport ? 'Activate Solo Team' : 'Create Team'}
                    </Link>
                    {!isSoloSport && (
                      <Link to="/join-team" className="btn-secondary text-sm py-3">
                        <UserPlus className="w-4 h-4" /> Request to Join Team
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
            </motion.div>
          </div>
        </div>

        {/* Optional Browser Live Alerts Opt-In */}
        {browserAlertPerm === 'default' && (
          <div className="mb-6 p-4 rounded-2xl bg-gold/12 border border-gold/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gold/20 border border-gold/40 rounded-xl flex items-center justify-center flex-shrink-0">
                <Bell className="w-5 h-5 text-gold-ink" />
              </div>
              <div>
                <div className="text-sm font-bold text-forest">Real-Time Status Alerts</div>
                <div className="text-xs text-charcoal-muted">
                  Enable browser alerts for instant team join/leave approvals, QR pass unlocks, and merchandise delivery confirmations.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={enableBrowserAlerts}
              className="btn-secondary text-xs py-2 px-4 border-gold/55 text-gold-ink hover:bg-gold/18 whitespace-nowrap self-start sm:self-center"
            >
              <Bell className="w-3.5 h-3.5" /> Enable Live Alerts
            </button>
          </div>
        )}

        {/* Official WhatsApp Group CTA */}
        <div className="rounded-2xl">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          {whatsappLink ? (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-5 bg-forest text-cream border border-gold/45 rounded-2xl hover:bg-forest-hover transition-all group shadow-md"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white/10 border border-gold/40 rounded-xl flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-6 h-6 text-gold" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-cream uppercase tracking-wide">
                    JOIN OFFICIAL WHATSAPP GROUP
                  </div>
                  <div className="text-cream/80 text-sm">
                    Receive official schedules, reporting times, and match announcements directly from the UBA Club.
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-gold group-hover:translate-x-1 transition-transform flex-shrink-0" />
            </a>
          ) : (
            <div className="flex items-center justify-between p-5 bg-cream-surface border border-stone rounded-2xl">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-stone/50 rounded-xl flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-6 h-6 text-charcoal-muted" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-forest uppercase tracking-wide">
                    JOIN OFFICIAL WHATSAPP GROUP
                  </div>
                  <div className="text-charcoal-muted text-sm">
                    Official WhatsApp invite link will appear here once published by the administrator.
                  </div>
                </div>
              </div>
              <span className="badge badge-stone">Pending Link</span>
            </div>
          )}
          </motion.div>
        </div>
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
