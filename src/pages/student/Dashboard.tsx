import { useEffect, useMemo, useRef, useState } from 'react';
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
  CheckCircle2,
  ArrowRight,
  Lock,
} from 'lucide-react';
import {
  useAppStore,
  type SportData,
  type TeamData,
  type TeamRequestData,
} from '../../store/appStore';
import {
  cancelTeamRequest,
  subscribeTeam,
  subscribeTeamRequestsForLeader,
  subscribeTeamRequestsForStudent,
} from '../../lib/firestore';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import StudentEPassCard from '../../components/student/StudentEPassCard';
import ArenaBackdrop3D from '../../components/three/ArenaBackdrop3D';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import {
  formatDate,
  formatStudentAcademic,
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportById,
  getSportCategoryLabel,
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
    const id = setInterval(() => setCountdown(getTimeUntil(target)), 1000);
    return () => clearInterval(id);
  }, [target]);

  return (
    <div className="bg-forest-deep/75 backdrop-blur-md border border-gold/45 rounded-2xl p-3 sm:p-4 shadow-inner shadow-black/25 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-gold">
          <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
          Kickoff Countdown
        </span>
        <span className="text-[10px] font-semibold text-cream/70 uppercase tracking-wider">
          Dec 6
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {[
          { val: countdown.days, lbl: 'DAYS' },
          { val: countdown.hours, lbl: 'HRS' },
          { val: countdown.minutes, lbl: 'MIN' },
          { val: countdown.seconds, lbl: 'SEC' },
        ].map((u) => (
          <div
            key={u.lbl}
            className="text-center min-w-[48px] bg-gradient-to-b from-forest to-forest-deep rounded-xl px-2 py-2 border border-gold/35 shadow-sm"
          >
            <div className="font-display text-xl sm:text-2xl font-bold text-cream tabular-nums leading-none">
              {String(u.val).padStart(2, '0')}
            </div>
            <div className="text-[9px] text-gold font-bold tracking-widest mt-1">{u.lbl}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function StudentDashboard() {
  const { studentProfile, sports, eventSettings } = useAppStore();
  const [rawTeam, setRawTeam] = useState<TeamData | null>(null);
  const [rawLoadingTeam, setRawLoadingTeam] = useState(true);
  const [copied, setCopied] = useState(false);
  const [changeSportOpen, setChangeSportOpen] = useState(false);
  const [modalSportId, setModalSportId] = useState<string | undefined>(undefined);
  const [sportSearch, setSportSearch] = useState('');
  const [sportCategoryFilter, setSportCategoryFilter] = useState<'all' | 'outdoor' | 'indoor' | 'solo'>('all');
  const [myRequests, setMyRequests] = useState<TeamRequestData[]>([]);
  const [rawLeaderRequests, setRawLeaderRequests] = useState<TeamRequestData[]>([]);
  const [browserAlertPerm, setBrowserAlertPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const requestsInitRef = useRef(false);
  const prevReqStatusRef = useRef<Map<string, string>>(new Map());
  const prevTeamStatusRef = useRef<string | null>(null);
  const prevGoodsDeliveredRef = useRef<boolean | null>(null);

  const activeSports = useMemo(() => getPublicActiveSports(sports), [sports]);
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

  const filteredDiscoverySports = useMemo(() => {
    const q = sportSearch.trim().toLowerCase();
    return activeSports.filter((s) => {
      if (sportCategoryFilter === 'outdoor' && s.category === 'indoor') return false;
      if (sportCategoryFilter === 'indoor' && s.category !== 'indoor') return false;
      if (sportCategoryFilter === 'solo' && s.teamCapacity !== 1) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      );
    });
  }, [activeSports, sportCategoryFilter, sportSearch]);

  const openSportChooser = (preselectId?: string) => {
    setModalSportId(preselectId);
    setChangeSportOpen(true);
  };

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
      color: sportData ? 'text-forest' : 'text-gold-ink',
      bg: sportData ? 'bg-forest/10 border-forest/25' : 'bg-gold/18 border-gold/45',
      to: '/sports',
    },
    {
      icon: Users,
      label: 'Team Status',
      value: team
        ? team.status.toUpperCase()
        : isSoloSport
          ? 'INDIVIDUAL'
          : 'UNASSIGNED',
      color: team?.status === 'full' || isSoloSport ? 'text-success' : 'text-gold-ink',
      bg:
        team?.status === 'full' || isSoloSport
          ? 'bg-success/10 border-success/30'
          : 'bg-gold/18 border-gold/45',
      to: team ? '/my-team' : '/squads',
    },
    {
      icon: Trophy,
      label: 'Roster Slots',
      value: team ? `${team.memberCount} / ${team.capacity}` : sportData ? `0 / ${sportData.teamCapacity}` : 'Pick Sport',
      color: 'text-charcoal',
      bg: 'bg-stone/45 border-stone-dark',
      to: team ? '/my-team' : '/squads',
    },
    {
      icon: QrCode,
      label: 'My Profile & E-Pass',
      value: studentProfile?.studentQrCredentialId
        ? 'LOCKED ✓'
        : team?.status === 'full'
        ? 'TEAM READY'
        : 'OPEN PASS',
      color: studentProfile?.studentQrCredentialId || team?.status === 'full' ? 'text-success' : 'text-forest',
      bg:
        studentProfile?.studentQrCredentialId || team?.status === 'full'
          ? 'bg-success/10 border-success/30'
          : 'bg-forest/10 border-forest/25',
      to: '/profile',
    },
  ];

  // Registration journey milestones
  const journeySteps = [
    { label: 'Profile Created', done: true },
    { label: 'Sport Selected', done: Boolean(studentProfile?.selectedSport) },
    { label: 'Squad Joined', done: Boolean(studentProfile?.teamId) },
    { label: 'Team QR Ready', done: Boolean(team?.status === 'full') },
  ];
  const completedCount = journeySteps.filter((s) => s.done).length;
  const journeyPct = Math.round((completedCount / journeySteps.length) * 100);

  const extraEntries = Object.entries(studentProfile?.extraFields || {}).filter(([, val]) => val);

  const renderHeroPrimaryAction = () => {
    if (!studentProfile?.selectedSport) {
      return (
        <button
          type="button"
          onClick={() => openSportChooser()}
          className="inline-flex items-center gap-2 bg-gold hover:bg-[#d6ab56] active:scale-[0.98] text-forest-deep font-bold text-xs sm:text-sm py-2.5 px-5 rounded-xl border border-gold shadow-lg shadow-black/20 transition-all"
        >
          <Dumbbell className="w-4 h-4" /> Choose Priority Sport
        </button>
      );
    }
    if (!team) {
      return (
        <Link
          to="/squads"
          className="inline-flex items-center gap-2 bg-gold hover:bg-[#d6ab56] active:scale-[0.98] text-forest-deep font-bold text-xs sm:text-sm py-2.5 px-5 rounded-xl border border-gold shadow-lg shadow-black/20 transition-all"
        >
          <UserPlus className="w-4 h-4" /> {isSoloSport ? 'Activate Solo Squad' : 'Join / Create Squad'}
        </Link>
      );
    }
    if (team.status === 'full') {
      return (
        <Link
          to="/profile"
          className="inline-flex items-center gap-2 bg-cream hover:bg-cream-elevated active:scale-[0.98] text-forest font-bold text-xs sm:text-sm py-2.5 px-5 rounded-xl border border-gold/60 shadow-lg shadow-black/20 transition-all"
        >
          <QrCode className="w-4 h-4" /> Open Profile &amp; E-Pass
        </Link>
      );
    }
    return (
      <Link
        to="/my-team"
        className="inline-flex items-center gap-2 bg-cream hover:bg-cream-elevated active:scale-[0.98] text-forest font-bold text-xs sm:text-sm py-2.5 px-5 rounded-xl border border-gold/60 shadow-lg shadow-black/20 transition-all"
      >
        <Users className="w-4 h-4" /> Manage My Squad
      </Link>
    );
  };

  return (
    <StudentLayout>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Restructured Deep-Forest Hero Welcome & Countdown Card (Image 2 Revamp) */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="relative rounded-2xl overflow-hidden border border-gold/45 bg-gradient-to-br from-forest-deep via-forest to-forest-deep shadow-xl shadow-forest/20"
        >
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-gold to-transparent opacity-80" />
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
              className="absolute inset-0 w-full h-full object-cover object-center opacity-28"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-forest-deep/95 via-forest/85 to-forest-deep/80" />
          <ArenaBackdrop3D variant="panel" accent={team?.status === 'full' ? 'emerald' : 'orange'} />

          <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="min-w-0 flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 bg-white/10 border border-gold/45 rounded-full px-3 py-1 backdrop-blur-sm">
                  <Sparkles className="w-3.5 h-3.5 text-gold" />
                  <span className="text-gold text-[11px] font-bold uppercase tracking-wider">
                    {eventTitle} · Student Hub
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 bg-forest-deep/70 border border-white/15 rounded-full px-3 py-1 text-[11px] font-medium text-cream/90">
                  {formatStudentAcademic(studentProfile)}
                </span>
              </div>

              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-cream uppercase tracking-tight leading-none">
                  Welcome, <span className="text-gold">{studentProfile?.name}</span>
                </h1>
                <p className="text-cream/85 text-xs sm:text-sm mt-2 max-w-xl leading-relaxed">
                  {sportData
                    ? isSoloSport
                      ? `Active Priority Sport: ${sportData.name} (Individual Participation — no multi-player team required). Your profile and Goods QR pass remain active.`
                      : `Active Priority Sport: ${sportData.name} (${sportData.teamCapacity} players per squad). Manage your squad roster and QR gate pass below.`
                    : 'Discover the official sports below, lock your priority sport, and build or join your championship squad.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {renderHeroPrimaryAction()}
                <Link
                  to="/sports"
                  className="inline-flex items-center gap-2 border border-gold/55 bg-white/10 hover:bg-white/18 text-cream font-semibold text-xs sm:text-sm py-2.5 px-4 rounded-xl transition-colors"
                >
                  Explore Sports <ArrowRight className="w-4 h-4 text-gold" />
                </Link>
              </div>
            </div>

            <div className="flex-shrink-0 lg:self-center">
              <DashboardCountdown key={countdownTarget} target={countdownTarget} />
            </div>
          </div>
        </motion.div>

        {/* Dynamic Interactive KPI Grid (2 cards/row mobile, 4 cards/row desktop) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {statCards.map((card, i) => (
            <Link key={card.label} to={card.to} className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
                className="stat-card h-full hover:border-forest/50 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className={`w-9 h-9 border rounded-xl flex items-center justify-center ${card.bg}`}>
                    <card.icon className={`w-4 h-4 sm:w-5 sm:h-5 ${card.color}`} />
                  </div>
                  <ChevronRight className="w-4 h-4 text-charcoal-muted/60 group-hover:text-forest group-hover:translate-x-0.5 transition-all" />
                </div>
                <div className="text-[11px] text-charcoal-muted uppercase tracking-wider mt-1 font-medium">
                  {card.label}
                </div>
                <div className={`font-display font-bold text-lg sm:text-xl tracking-wide truncate ${card.color}`}>
                  {card.value}
                </div>
              </motion.div>
            </Link>
          ))}
        </div>

        {/* Interactive Registration Readiness Progress Strip */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="card border-stone p-4 sm:p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-gold-ink" />
              <h2 className="font-display text-base sm:text-lg font-bold text-forest uppercase">
                Championship Readiness
              </h2>
            </div>
            <span className="text-xs font-bold text-forest bg-forest/10 border border-forest/20 px-2.5 py-0.5 rounded-full">
              {completedCount} / {journeySteps.length} Complete ({journeyPct}%)
            </span>
          </div>
          <div className="h-2 bg-stone/60 rounded-full overflow-hidden mb-3.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-forest via-success to-gold"
              initial={{ width: 0 }}
              animate={{ width: `${journeyPct}%` }}
              transition={{ duration: 0.7 }}
            />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {journeySteps.map((stepItem, idx) => (
              <div
                key={stepItem.label}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold ${
                  stepItem.done
                    ? 'bg-success/10 border-success/30 text-success'
                    : 'bg-cream border-stone text-charcoal-muted'
                }`}
              >
                {stepItem.done ? (
                  <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-stone-dark flex items-center justify-center text-[10px] flex-shrink-0">
                    {idx + 1}
                  </span>
                )}
                <span className="truncate">{stepItem.label}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Interactive Sports Discovery & Instant Registration Section */}
        <div className="card border-stone p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-ink">
                Interactive Event Discovery
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-forest uppercase">
                Discover &amp; Select Your Sport
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!studentProfile?.teamId && (
                <button
                  type="button"
                  onClick={() => openSportChooser()}
                  className="btn-secondary text-xs py-2 px-3.5"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  {studentProfile?.selectedSport ? 'Switch Priority Sport' : 'Select Priority Sport'}
                </button>
              )}
              <Link to="/sports" className="btn-ghost text-xs py-2 px-3 text-forest font-semibold">
                Full Catalog <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${activeSports.length})` },
                  { id: 'outdoor', label: 'Outdoor' },
                  { id: 'indoor', label: 'Indoor' },
                  { id: 'solo', label: 'Solo' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSportCategoryFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    sportCategoryFilter === tab.id
                      ? 'bg-forest text-cream shadow-sm'
                      : 'bg-cream border border-stone text-charcoal-muted hover:text-forest'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="w-full md:w-64">
              <StructuredSearchInput
                value={sportSearch}
                onChange={setSportSearch}
                placeholder="Search sports..."
                ariaLabel="Filter sports on dashboard"
              />
            </div>
          </div>

          {studentProfile?.teamId && (
            <div className="p-3 rounded-xl bg-gold/12 border border-gold/40 text-gold-ink text-xs flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 flex-shrink-0" />
              Your sport ({sportData?.name || studentProfile.selectedSport}) is locked while assigned to a squad. Leave or disband your team to switch.
            </div>
          )}

          {/* 2 cards/row on mobile & small screens, 4 cards/row on large screens */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredDiscoverySports.slice(0, 8).map((sport: SportData) => {
              const isSelected = studentProfile?.selectedSport === sport.id;
              const isLocked = Boolean(studentProfile?.teamId);
              return (
                <div
                  key={sport.id}
                  className={`rounded-2xl bg-cream border overflow-hidden flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                    isSelected
                      ? 'border-2 border-forest ring-2 ring-gold/45 shadow-sm'
                      : 'border-stone hover:border-forest/45'
                  }`}
                >
                  <div>
                    <div className="relative h-24 sm:h-28 bg-forest-deep overflow-hidden">
                      <img
                        src={getSportImage(sport, 360)}
                        alt={sport.name}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getSportFallbackImage(sport, 360);
                        }}
                        className="w-full h-full object-cover object-center opacity-85"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-forest-deep via-forest-deep/25 to-transparent" />
                      <div className="absolute top-1.5 left-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-forest/90 text-[9px] font-semibold uppercase text-cream border border-gold/35">
                          {getSportCategoryLabel(sport.category).replace(' Sports', '')}
                        </span>
                      </div>
                      <div className="absolute top-1.5 right-1.5">
                        {isSelected ? (
                          <span className="badge badge-green text-[9px] bg-cream-surface">Selected</span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-full bg-cream-surface/95 text-forest text-[9px] font-bold">
                            {sport.teamCapacity === 1 ? 'Solo' : `${sport.teamCapacity}P`}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 sm:p-3">
                      <div className="font-display text-sm sm:text-base font-bold text-forest uppercase truncate">
                        {sport.name}
                      </div>
                      <div className="text-[11px] text-charcoal-muted line-clamp-1 mt-0.5">
                        {sport.description || 'Official event'}
                      </div>
                    </div>
                  </div>
                  <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3">
                    {isSelected ? (
                      <Link
                        to={isLocked ? '/my-team' : '/squads'}
                        className="btn-secondary w-full text-[11px] py-1.5 min-h-[34px] border-success/55 text-success"
                      >
                        {isLocked ? 'My Team' : 'Continue →'}
                      </Link>
                    ) : isLocked ? (
                      <span className="block text-center py-1.5 rounded-xl bg-stone/40 text-charcoal-muted text-[10px] font-medium">
                        Squad Active
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openSportChooser(sport.id)}
                        className="btn-primary w-full text-[11px] py-1.5 min-h-[34px]"
                      >
                        {studentProfile?.selectedSport ? 'Switch' : 'Select'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Virtual E-Pass Card (Concise Purchase & Identity Summary) */}
        <StudentEPassCard
          student={studentProfile}
          sports={sports}
          team={team}
          variant="dashboard"
        />

        {/* Squad Management & Participant Details Split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Participant Profile Summary Card */}
          <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="card h-full shadow-sm">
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
                { label: 'Academic', value: formatStudentAcademic(studentProfile) },
                { label: 'Roll Number', value: studentProfile?.rollNumber },
                { label: 'Selected Sport', value: sportData?.name || 'Not Selected' },
                {
                  label: 'Registered On',
                  value: studentProfile?.registrationDate ? formatDate(studentProfile.registrationDate) : '—',
                },
              ].map((row) => (
                <div key={row.label} className="flex justify-between items-center py-2 border-b border-stone/70 gap-4 text-sm">
                  <span className="text-charcoal-muted flex-shrink-0">{row.label}</span>
                  <span className="text-charcoal font-medium text-right truncate">{row.value || '—'}</span>
                </div>
              ))}
              {!studentProfile?.teamId && (
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => openSportChooser()}
                    className="btn-secondary text-xs py-1.5 px-3 min-h-[36px]"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> {studentProfile?.selectedSport ? 'Change Sport' : 'Select Sport'}
                  </button>
                </div>
              )}
              {studentProfile?.purchasedGoods && studentProfile.purchasedGoods.length > 0 && (
                <div className="flex justify-between items-center py-2 border-b border-stone/70 gap-4 text-sm">
                  <span className="text-charcoal-muted flex-shrink-0">Purchased Goods</span>
                  <span className="text-forest font-semibold text-right truncate">
                    {formatGoodsSummary(studentProfile.purchasedGoods)}
                  </span>
                </div>
              )}
              {extraEntries.map(([key, val]) => (
                <div key={key} className="flex justify-between items-center py-2 border-b border-stone/70 gap-4 text-sm">
                  <span className="text-charcoal-muted capitalize flex-shrink-0">{key.replace(/_/g, ' ')}</span>
                  <span className="text-charcoal font-medium text-right truncate">{val}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Team Command Card */}
          <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="card h-full shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-forest font-display text-xl uppercase tracking-wide flex items-center gap-2">
                <span className="w-2 h-2 bg-gold rounded-full" />
                Squad Management
              </h2>
              {team && (
                <Link to="/my-team" className="text-xs text-forest hover:text-gold-ink font-semibold">
                  Open Roster →
                </Link>
              )}
            </div>

            {loadingTeam ? (
              <div className="space-y-3 py-8">
                <div className="h-4 bg-stone/60 rounded animate-pulse w-3/4" />
                <div className="h-4 bg-stone/60 rounded animate-pulse w-1/2" />
              </div>
            ) : team ? (
              <div className="space-y-4">
                <div className="p-4 bg-cream rounded-xl border border-stone">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-display text-2xl font-bold text-forest uppercase truncate">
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
                    <Link to="/profile" className="btn-secondary text-sm py-2.5 border-success/65 text-success hover:bg-success/10">
                      <QrCode className="w-4 h-4" /> Profile &amp; QR Pass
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
                      : isSoloSport
                      ? 'Individual Participation Ready'
                      : 'Not Assigned to a Team Yet'}
                  </div>
                  <p className="text-charcoal-muted text-xs mt-1">
                    {!studentProfile?.selectedSport
                      ? 'Pick one event sport above to create a squad or request to join an existing team.'
                      : isSoloSport
                      ? `${sportData?.name} uses individual participation — no multi-player team is required. You can optionally activate a Solo Gate Pass below.`
                      : `Create a new squad or request to join an existing ${sportData?.name || ''} team (requires team leader approval).`}
                  </p>
                  {!studentProfile?.selectedSport && (
                    <button
                      type="button"
                      onClick={() => openSportChooser()}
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

                <div className="grid grid-cols-1 gap-3">
                  <Link to="/squads" className="btn-primary text-sm py-3">
                    {isSoloSport ? (
                      <>
                        <Plus className="w-4 h-4" /> Activate Solo Team
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" /> Join / Create Squad
                      </>
                    )}
                  </Link>
                </div>
              </div>
            )}
          </motion.div>
        </div>

        {/* Optional Browser Live Alerts Opt-In */}
        {browserAlertPerm === 'default' && (
          <div className="p-4 rounded-2xl bg-gold/12 border border-gold/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
        <div>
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
        </div>
      </div>

      {studentProfile && !studentProfile.teamId && (
        <ChangeSportModal
          open={changeSportOpen}
          onClose={() => setChangeSportOpen(false)}
          student={studentProfile}
          sports={sports}
          initialSportId={modalSportId}
        />
      )}
    </StudentLayout>
  );
}
