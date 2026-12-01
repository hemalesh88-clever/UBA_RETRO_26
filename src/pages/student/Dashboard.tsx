import { useEffect, useState } from 'react';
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
import ChangeSportModal from '../../components/student/ChangeSportModal';
import Tilt3DCard from '../../components/ui/Tilt3DCard';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import PortalStage3D from '../../components/three/PortalStage3D';
import { formatDate, formatStudentAcademic, getDisplayEventTitle, getSportById, getTimeUntil, optimizeImageUrl } from '../../utils/helpers';
import toast from 'react-hot-toast';

function DashboardCountdown({ target }: { target: string }) {
  const [countdown, setCountdown] = useState(() => getTimeUntil(target));

  useEffect(() => {
    const timer = setInterval(() => setCountdown(getTimeUntil(target)), 1000);
    return () => clearInterval(timer);
  }, [target]);

  if (countdown.expired) return null;

  return (
    <div className="flex items-center gap-2 sm:gap-3 bg-navy/85 border border-white/15 rounded-xl p-3.5 backdrop-blur-md self-start lg:self-auto">
      {[
        { val: countdown.days, lbl: 'DAYS' },
        { val: countdown.hours, lbl: 'HRS' },
        { val: countdown.minutes, lbl: 'MIN' },
        { val: countdown.seconds, lbl: 'SEC' },
      ].map((u) => (
        <div key={u.lbl} className="text-center min-w-[44px] bg-midnight rounded-lg px-2 py-1.5 border border-orange/25">
          <div className="font-display text-xl font-bold text-white tabular-nums">
            {String(u.val).padStart(2, '0')}
          </div>
          <div className="text-[9px] text-gray-cool font-semibold tracking-wider">{u.lbl}</div>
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

  const sportData = getSportById(studentProfile?.selectedSport, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const whatsappLink = eventSettings?.whatsappLink?.trim();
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
    return subscribeTeamRequestsForStudent(studentUid, setMyRequests);
  }, [studentUid]);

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
      color: 'text-orange',
      bg: 'bg-orange/15 border-orange/30',
    },
    {
      icon: Users,
      label: 'Team Status',
      value: team ? team.status.toUpperCase() : 'UNASSIGNED',
      color: team?.status === 'full' ? 'text-emerald' : 'text-amber',
      bg: team?.status === 'full' ? 'bg-emerald/15 border-emerald/30' : 'bg-amber/15 border-amber/30',
    },
    {
      icon: Trophy,
      label: 'Roster Slots',
      value: team ? `${team.memberCount} / ${team.capacity}` : `0 / ${sportData?.teamCapacity || '—'}`,
      color: 'text-white',
      bg: 'bg-white/5 border-white/15',
    },
    {
      icon: QrCode,
      label: 'Team QR Pass',
      value: team?.status === 'full' ? 'UNLOCKED' : 'LOCKED',
      color: team?.status === 'full' ? 'text-emerald' : 'text-gray-cool',
      bg: team?.status === 'full' ? 'bg-emerald/15 border-emerald/30' : 'bg-white/5 border-white/15',
    },
  ];

  const extraEntries = Object.entries(studentProfile?.extraFields || {}).filter(([, val]) => val);

  return (
    <div className="min-h-screen bg-navy relative overflow-hidden">
      <PortalStage3D accent={team?.status === 'full' ? 'emerald' : 'orange'} showCanvas={false} />
      <Navbar />
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-24 pb-24 md:pb-16">
        {/* 3D Interactive Sport-Themed Hero Banner */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative rounded-2xl overflow-hidden border border-white/15 mb-8 shadow-2xl"
        >
          {sportData?.imageUrl && (
            <img
              src={optimizeImageUrl(sportData.imageUrl, 960)}
              alt={sportData.name}
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover opacity-50"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-navy/90 via-navy/70 to-midnight/60" />
          <ArenaBackdrop3D variant="panel" accent={team?.status === 'full' ? 'emerald' : 'orange'} />
          <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div>
              <div className="inline-flex items-center gap-2 bg-orange/15 border border-orange/35 rounded-full px-3 py-1 mb-3">
                <Sparkles className="w-3.5 h-3.5 text-amber" />
                <span className="text-orange text-xs font-bold uppercase tracking-wider">
                  {eventTitle} · Student Portal
                </span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold text-white uppercase tracking-tight">
                Welcome, <span className="gradient-text">{studentProfile?.name}</span>
              </h1>
              <p className="text-gray-cool text-sm mt-1.5 max-w-xl">
                {sportData
                  ? `Registered for ${sportData.name} (${sportData.teamCapacity} ${
                      sportData.teamCapacity === 1 ? 'player' : 'players'
                    } per team).`
                  : 'Manage your registration and team status.'}
              </p>
            </div>

            <DashboardCountdown key={countdownTarget} target={countdownTarget} />
          </div>
        </motion.div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {statCards.map((card, i) => (
            <Tilt3DCard key={card.label} maxTilt={6} className="rounded-xl">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="stat-card h-full hover:border-orange/40 transition-colors"
              >
                <div className={`w-10 h-10 border rounded-lg flex items-center justify-center ${card.bg}`}>
                  <card.icon className={`w-5 h-5 ${card.color}`} />
                </div>
                <div className="text-xs text-gray-cool uppercase tracking-wider mt-1">{card.label}</div>
                <div className={`font-display font-bold text-xl tracking-wide ${card.color}`}>
                  {card.value}
                </div>
              </motion.div>
            </Tilt3DCard>
          ))}
        </div>

        <div className="grid lg:grid-cols-2 gap-6 mb-6">
          {/* Student Profile Card */}
          <Tilt3DCard maxTilt={3} scale={1.005} className="rounded-xl">
            <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className="card h-full">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-white font-display text-xl uppercase tracking-wide flex items-center gap-2">
                <span className="w-2 h-2 bg-orange rounded-full" />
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
                ...extraEntries.map(([k, v]) => ({ label: k.replace(/([A-Z])/g, ' $1').trim(), value: v })),
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex justify-between items-center text-sm py-2 border-b border-white/5 last:border-0 gap-4"
                >
                  <span className="text-gray-cool capitalize">{item.label}</span>
                  <span className="text-white font-medium text-right truncate max-w-[60%] flex items-center justify-end gap-2">
                    <span className="truncate">{item.value || '—'}</span>
                    {item.label === 'Selected Sport' && !studentProfile?.teamId && (
                      <button
                        type="button"
                        onClick={() => setChangeSportOpen(true)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange/15 hover:bg-orange/25 border border-orange/35 text-orange text-[11px] font-semibold flex-shrink-0"
                      >
                        <Edit2 className="w-3 h-3" /> Change
                      </button>
                    )}
                  </span>
                </div>
              ))}
            </div>
            {studentProfile?.teamId && (
              <p className="text-[11px] text-gray-cool mt-3 pt-2 border-t border-white/5">
                To change your registered sport, leave your current team with team leader permission first.
              </p>
            )}
            </motion.div>
          </Tilt3DCard>

          {/* Team Management Card */}
          <Tilt3DCard maxTilt={3} scale={1.005} glowColor="rgba(255, 176, 0, 0.16)" className="rounded-xl">
            <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} className="card h-full flex flex-col justify-between">
            <div>
              <h2 className="text-white font-display text-xl uppercase tracking-wide mb-4 flex items-center gap-2">
                <span className="w-2 h-2 bg-amber rounded-full" />
                Team Management
              </h2>

              {loadingTeam ? (
                <div className="flex items-center justify-center py-12">
                  <div className="w-7 h-7 border-2 border-orange/30 border-t-orange rounded-full animate-spin" />
                </div>
              ) : team ? (
                <div className="space-y-4">
                  <div className="p-4 bg-navy/80 border border-orange/25 rounded-xl">
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="font-display text-xl font-bold text-white uppercase">
                        {team.name}
                      </span>
                      <span
                        className={`badge ${
                          team.status === 'full'
                            ? 'badge-green'
                            : team.status === 'closed'
                            ? 'badge-amber'
                            : 'badge-orange'
                        }`}
                      >
                        {team.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-midnight/90 rounded-lg px-3 py-2 border border-white/10 mt-3">
                      <div>
                        <div className="text-[11px] text-gray-cool uppercase">Team Code</div>
                        <div className="text-orange font-mono font-bold text-base tracking-widest">
                          {team.code}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={copyCode}
                        className="p-2 rounded-lg bg-orange/15 hover:bg-orange/25 text-orange transition-colors"
                        title="Copy team code"
                      >
                        {copied ? <Check className="w-4 h-4 text-emerald" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="text-xs text-gray-cool mt-3 flex justify-between">
                      <span>
                        Your Role: <strong className="text-white capitalize">{studentProfile?.teamRole}</strong>
                      </span>
                      <span>
                        Slots Left:{' '}
                        <strong className="text-amber">{Math.max(0, team.capacity - team.memberCount)}</strong>
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="text-gray-cool uppercase tracking-wider">Completion Progress</span>
                      <span className="text-white font-semibold">
                        {team.memberCount}/{team.capacity} Members (
                        {Math.round((team.memberCount / team.capacity) * 100)}%)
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
                      <Link to="/team-qr" className="btn-secondary text-sm py-2.5 border-emerald/60 text-emerald hover:bg-emerald/10">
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
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-amber/15 border border-amber/40 text-amber text-xs font-semibold hover:bg-amber/20 transition-colors"
                    >
                      <span className="flex items-center gap-2">
                        <Bell className="w-4 h-4" />
                        {leaderRequests.length} pending team {leaderRequests.length === 1 ? 'request' : 'requests'} waiting for your approval
                      </span>
                      <ChevronRight className="w-4 h-4 flex-shrink-0" />
                    </Link>
                  )}

                  {pendingLeaveRequest && (
                    <div className="p-3 rounded-xl bg-amber/10 border border-amber/30 text-amber text-xs flex items-center justify-between gap-2">
                      <span>Leave request sent — waiting for team leader permission.</span>
                      <button
                        type="button"
                        onClick={() => cancelTeamRequest(pendingLeaveRequest.id, studentProfile!.uid)}
                        className="underline hover:text-white whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-6 bg-navy/70 border border-dashed border-white/15 rounded-xl text-center">
                    <Clock className="w-9 h-9 text-amber mx-auto mb-2.5" />
                    <div className="text-white font-semibold">Not Assigned to a Team Yet</div>
                    <p className="text-gray-cool text-xs mt-1">
                      {isSoloSport
                        ? `${sportData?.name} is a solo event (1 player valid). Click Create Team below to activate your entry and unlock your QR Pass.`
                        : `Create a new squad or request to join an existing ${sportData?.name || ''} team (requires team leader approval).`}
                    </p>
                  </div>

                  {pendingJoinRequests.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-amber/10 border border-amber/30 space-y-2">
                      <div className="text-xs font-semibold text-amber uppercase tracking-wider">
                        Pending Join Requests ({pendingJoinRequests.length})
                      </div>
                      {pendingJoinRequests.map((req) => (
                        <div key={req.id} className="flex items-center justify-between gap-2 text-xs text-white">
                          <span className="truncate">
                            <strong>{req.teamName}</strong> ({req.teamCode}) — awaiting leader
                          </span>
                          <button
                            type="button"
                            onClick={() => cancelTeamRequest(req.id, studentProfile!.uid)}
                            className="text-red-300 hover:text-red-200 underline flex-shrink-0"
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
          </Tilt3DCard>
        </div>

        {/* Official WhatsApp Group CTA */}
        <Tilt3DCard maxTilt={2.5} scale={1.005} glowColor="rgba(34, 197, 94, 0.18)" className="rounded-2xl">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          {whatsappLink ? (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-5 bg-gradient-to-r from-emerald/20 via-emerald/10 to-midnight border border-emerald/40 rounded-2xl hover:border-emerald/70 transition-all group shadow-lg"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-emerald/20 border border-emerald/40 rounded-xl flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-6 h-6 text-emerald" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-white uppercase tracking-wide">
                    JOIN OFFICIAL WHATSAPP GROUP
                  </div>
                  <div className="text-gray-cool text-sm">
                    Receive official schedules, reporting times, and match announcements directly from the UBA Club.
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-emerald group-hover:translate-x-1 transition-transform flex-shrink-0" />
            </a>
          ) : (
            <div className="flex items-center justify-between p-5 bg-midnight/70 border border-white/10 rounded-2xl opacity-80">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white/5 rounded-xl flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-6 h-6 text-gray-cool" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-white uppercase tracking-wide">
                    JOIN OFFICIAL WHATSAPP GROUP
                  </div>
                  <div className="text-gray-cool text-sm">
                    Official WhatsApp invite link will appear here once published by the administrator.
                  </div>
                </div>
              </div>
              <span className="badge badge-gray">Pending Link</span>
            </div>
          )}
          </motion.div>
        </Tilt3DCard>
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
