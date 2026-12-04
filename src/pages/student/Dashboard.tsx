import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  QrCode,
  MessageCircle,
  ChevronRight,
  Dumbbell,
  Clock,
  Sparkles,
  Edit2,
  CheckCircle2,
  ArrowRight,
  UserCheck,
  Utensils,
  Loader2,
  Lock,
  Phone,
  Save,
  UserCircle2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { changeStudentSport, updateOwnParticipantProfile } from '../../lib/firestore';
import { useAppStore, type SportData } from '../../store/appStore';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import StudentEPassCard from '../../components/student/StudentEPassCard';
import SportIcon from '../../components/ui/SportIcon';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import {
  formatDate,
  getDisplayEventTitle,
  getPublicActiveSports,
  getSportById,
  getSportCategoryLabel,
  getSportFallbackImage,
  getSportImage,
  getTimeUntil,
  normalizeMobile,
  sanitizeExternalUrl,
  validateIndianMobile,
} from '../../utils/helpers';
import { getOfficialSportAllocationSpec } from '../../data/officialSports';
import { RETRO_OFFICIAL_IDENTITY } from '../../data/officialProgramme';
import { formatGoodsSummary } from '../../data/officialGoods';

function DashboardCountdown({ target, dateLabel }: { target: string; dateLabel?: string }) {
  const [countdown, setCountdown] = useState(() => getTimeUntil(target));

  useEffect(() => {
    if (!target.trim()) return undefined;
    const id = setInterval(() => setCountdown(getTimeUntil(target)), 1000);
    return () => clearInterval(id);
  }, [target]);

  if (!target.trim() || !countdown.configured) {
    return (
      <div className="bg-shell-deep/80 backdrop-blur-md border border-brand-light/40 rounded-2xl p-3 sm:p-3.5 shadow-inner shadow-black/25 flex flex-col gap-1 max-w-[260px]">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light">
          <Clock className="w-3.5 h-3.5" /> Official Schedule · IST
        </div>
        <div className="font-display text-lg font-bold text-[#FFF4E8] uppercase tracking-wide leading-tight">
          Event Date To Be Announced
        </div>
        <div className="text-[11px] text-[#FFF4E8]/75">
          Check the Programme section for event-day timings.
        </div>
      </div>
    );
  }

  if (countdown.expired) {
    return (
      <div className="bg-shell-deep/80 backdrop-blur-md border border-brand-light/45 rounded-2xl p-3 sm:p-3.5 shadow-inner shadow-black/25 flex flex-col gap-1 max-w-[260px]">
        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-light" /> {dateLabel || 'Festival Schedule'}
        </div>
        <div className="font-display text-lg font-bold text-[#FFF4E8] uppercase tracking-wide leading-tight">
          Event Day · Asia/Kolkata
        </div>
      </div>
    );
  }

  return (
    <div className="bg-shell-deep/80 backdrop-blur-md border border-brand-light/40 rounded-2xl p-2.5 sm:p-3 shadow-inner shadow-black/25 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-light">
          <span className="w-1.5 h-1.5 rounded-full bg-success" />
          Countdown
        </span>
        <span className="text-[10px] font-semibold text-[#FFF4E8]/75 uppercase tracking-wider">
          {dateLabel || 'Asia/Kolkata'}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { val: countdown.days, lbl: 'DAYS' },
          { val: countdown.hours, lbl: 'HRS' },
          { val: countdown.minutes, lbl: 'MIN' },
          { val: countdown.seconds, lbl: 'SEC' },
        ].map((u) => (
          <div
            key={u.lbl}
            className="text-center min-w-0 bg-shell-surface/90 rounded-xl px-1.5 py-1.5 border border-brand-light/35"
          >
            <div className="font-display text-base sm:text-xl font-bold text-[#FFF4E8] tabular-nums leading-none">
              {String(u.val).padStart(2, '0')}
            </div>
            <div className="text-[9px] text-brand-light font-bold tracking-widest mt-0.5">{u.lbl}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function StudentDashboard() {
  const { studentProfile, sports, eventSettings, setStudentProfile } = useAppStore();
  const [changeSportOpen, setChangeSportOpen] = useState(false);
  const [modalSportId, setModalSportId] = useState<string | undefined>(undefined);
  const [savingSportId, setSavingSportId] = useState<string | null>(null);
  const [sportSearch, setSportSearch] = useState('');
  const [sportCategoryFilter, setSportCategoryFilter] = useState<'all' | 'outdoor' | 'indoor'>('all');
  const [editingDetails, setEditingDetails] = useState(false);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftMobile, setDraftMobile] = useState<string | null>(null);
  const [savingDetails, setSavingDetails] = useState(false);

  const editName = draftName ?? studentProfile?.name ?? '';
  const editMobile = draftMobile ?? studentProfile?.mobile ?? '';
  const needsPhoneSetup = Boolean(studentProfile && !validateIndianMobile(studentProfile.mobile || ''));

  const handleSaveParticipantDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentProfile) return;
    const cleanName = editName.trim();
    const cleanMobile = normalizeMobile(editMobile);
    if (cleanName.length < 2) {
      toast.error('Please enter your Full Name (at least 2 characters).');
      return;
    }
    if (!validateIndianMobile(cleanMobile)) {
      toast.error('Please enter a valid 10-digit Indian phone number (starts with 6–9).');
      return;
    }
    setSavingDetails(true);
    try {
      const updated = await updateOwnParticipantProfile(studentProfile.uid, {
        name: cleanName,
        mobile: cleanMobile,
      });
      setStudentProfile(updated);
      setDraftName(null);
      setDraftMobile(null);
      setEditingDetails(false);
      toast.success('Your name and phone number have been saved.');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to save participant details.');
    } finally {
      setSavingDetails(false);
    }
  };

  const activeSports = useMemo(() => getPublicActiveSports(sports), [sports]);
  const sportData = getSportById(studentProfile?.selectedSport, sports);
  const { title: eventTitle } = getDisplayEventTitle(eventSettings);
  const whatsappLink = sanitizeExternalUrl(eventSettings?.whatsappLink);
  const countdownTarget =
    eventSettings?.countdownTarget?.trim() || eventSettings?.eventDate?.trim() || '';

  const hasEPass = Boolean(
    studentProfile?.studentQrCredentialId &&
      studentProfile?.studentQrHash &&
      studentProfile?.purchasedGoods?.length
  );
  const selectedMeal = studentProfile?.purchasedGoods?.[0]?.variant || null;

  const filteredDiscoverySports = useMemo(() => {
    const q = sportSearch.trim().toLowerCase();
    return activeSports.filter((s) => {
      if (sportCategoryFilter === 'outdoor' && s.category === 'indoor') return false;
      if (sportCategoryFilter === 'indoor' && s.category !== 'indoor') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      );
    });
  }, [activeSports, sportCategoryFilter, sportSearch]);

  const openSportChooser = (preselectId?: string) => {
    if (studentProfile?.studentQrCredentialId) {
      toast.error('Priority sport is locked with your active Virtual QR E-Pass.');
      return;
    }
    setModalSportId(preselectId);
    setChangeSportOpen(true);
  };

  const handleQuickSelectSport = async (sport: SportData) => {
    if (!studentProfile || savingSportId) return;
    if (studentProfile.studentQrCredentialId) {
      toast.error('Priority sport is locked with your active Virtual QR E-Pass.');
      return;
    }
    if (studentProfile.selectedSport === sport.id) return;
    const needsExtraInputs = Boolean(
      sport.disciplines?.some((d) => d.registrationOpen) ||
        sport.customFields?.some((f) => f.required)
    );
    if (needsExtraInputs) {
      openSportChooser(sport.id);
      return;
    }
    setSavingSportId(sport.id);
    try {
      await changeStudentSport(studentProfile.uid, sport.id, {});
      setStudentProfile({
        ...studentProfile,
        selectedSport: sport.id,
        extraFields: {},
      });
      toast.success(`${sport.name} selected!`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to switch sport');
    } finally {
      setSavingSportId(null);
    }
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
      icon: UserCheck,
      label: 'Participation',
      value: !sportData
        ? 'PICK SPORT'
        : sportData.participationModel === 'team'
          ? `TEAM · ${sportData.teamCapacity}`
          : 'INDIVIDUAL',
      color: sportData ? 'text-success' : 'text-gold-ink',
      bg: sportData ? 'bg-success/10 border-success/30' : 'bg-gold/18 border-gold/45',
      to: sportData?.participationModel === 'team' ? '/squads' : '/sports',
    },
    {
      icon: Utensils,
      label: 'Meal Selection',
      value: selectedMeal ? `${selectedMeal.toUpperCase()} LOCKED` : 'ACTION NEEDED',
      color: selectedMeal ? 'text-forest' : 'text-gold-ink',
      bg: selectedMeal ? 'bg-forest/10 border-forest/25' : 'bg-gold/18 border-gold/45',
      to: '/profile',
    },
    {
      icon: QrCode,
      label: 'Unique QR Pass',
      value: hasEPass ? 'QR ACTIVE ✓' : 'LOCK IN PROFILE',
      color: hasEPass ? 'text-success' : 'text-forest',
      bg: hasEPass ? 'bg-success/10 border-success/30' : 'bg-forest/10 border-forest/25',
      to: '/profile',
    },
  ];

  // Registration readiness milestones
  const journeySteps = [
    { label: 'Name & Phone Added', done: Boolean(studentProfile?.name && validateIndianMobile(studentProfile?.mobile || '')) },
    { label: 'Sport Selected', done: Boolean(studentProfile?.selectedSport) },
    { label: 'Unique QR Pass', done: hasEPass },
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
          className="inline-flex items-center gap-2 bg-brand hover:bg-brand-deep active:scale-[0.98] text-white font-bold text-xs sm:text-sm py-2.5 px-5 rounded-xl shadow-theme-accent transition-all"
        >
          <Dumbbell className="w-4 h-4" /> Choose Priority Sport
        </button>
      );
    }
    return (
      <Link
        to="/profile"
        className="btn-primary text-xs sm:text-sm py-2.5 px-5 rounded-xl"
      >
        <QrCode className="w-4 h-4" /> {hasEPass ? 'Open Virtual E-Pass' : 'Generate QR E-Pass'}
      </Link>
    );
  };

  return (
    <StudentLayout>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Hero Welcome & Countdown Card */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="relative rounded-2xl overflow-hidden border border-brand-light/40 bg-shell-deep shadow-theme-lg text-[#FFF4E8]"
        >
          <div className="absolute top-0 inset-x-0 h-[3px] bg-gradient-to-r from-brand via-brand-light to-brand-amber opacity-95" />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse at 18% 25%, rgba(255,106,0,0.20), transparent 55%)',
            }}
          />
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
              className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#0B0F14]/85 via-[#151C26]/65 to-[#25160B]/75" />

          <div className="relative z-10 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                <span className="text-brand-light font-bold uppercase tracking-[0.16em]">
                  {eventTitle} · {RETRO_OFFICIAL_IDENTITY.officialEventTitle}
                </span>
              </div>

              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] uppercase tracking-tight leading-tight">
                  Welcome, <span className="text-brand-light">{studentProfile?.name}</span>
                </h1>
                <p className="text-[#FFF4E8]/85 text-xs sm:text-sm mt-1 max-w-xl leading-snug">
                  {sportData
                    ? `Active Sport: ${sportData.name} (${
                        sportData.participationModel === 'team'
                          ? `Team · ${sportData.teamCapacity}`
                          : 'Individual Track'
                      }). ${hasEPass ? 'Your non-shareable QR Pass is locked and ready.' : 'Select your Meal preference in My Profile to unlock your QR Pass.'}`
                    : 'Choose one sport below, then lock your Meal & Unique QR Pass in My Profile.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {renderHeroPrimaryAction()}
                <Link
                  to="/sports"
                  className="inline-flex items-center gap-1.5 border border-brand-light/50 bg-white/10 hover:bg-white/18 text-[#FFF4E8] font-semibold text-xs py-2 px-3.5 rounded-xl transition-colors"
                >
                  Explore Sports <ArrowRight className="w-3.5 h-3.5 text-brand-light" />
                </Link>
              </div>
            </div>

            <div className="flex-shrink-0 lg:self-center">
              <DashboardCountdown key={countdownTarget} target={countdownTarget} dateLabel={eventSettings?.eventDate ? formatDate(eventSettings.eventDate) : undefined} />
            </div>
          </div>
        </motion.div>

        {/* Post-Login Details Prompt / Inline Editor */}
        {(needsPhoneSetup || editingDetails) && (
          <motion.form
            onSubmit={handleSaveParticipantDetails}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="card border-brand/45 bg-gradient-to-br from-cream-surface to-brand-highlight/45 shadow-md space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-brand/12 border border-brand/30 flex items-center justify-center text-brand">
                  <UserCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-forest uppercase leading-tight">
                    {needsPhoneSetup ? 'Complete Your Participant Details' : 'Update Name & Phone Number'}
                  </h2>
                  <p className="text-xs text-charcoal-muted">
                    Confirm your display name and 10-digit phone number for your event pass and team coordination.
                  </p>
                </div>
              </div>
              {!needsPhoneSetup && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(null);
                    setDraftMobile(null);
                    setEditingDetails(false);
                  }}
                  className="btn-ghost text-xs py-1 px-2.5"
                >
                  Cancel
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-5">
                <label className="label">Full Name *</label>
                <input
                  value={editName}
                  onChange={(e) => setDraftName(e.target.value)}
                  className="input-field"
                  placeholder="Enter your full name"
                  required
                />
              </div>
              <div className="sm:col-span-4">
                <label className="label">Phone Number (10 digits) *</label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-charcoal-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={editMobile}
                    onChange={(e) => setDraftMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    className="input-field pl-9"
                    placeholder="e.g. 9876543210"
                    maxLength={10}
                    inputMode="numeric"
                    required
                  />
                </div>
              </div>
              <div className="sm:col-span-3">
                <button
                  type="submit"
                  disabled={savingDetails}
                  className="btn-primary w-full py-2.5 text-xs sm:text-sm"
                >
                  {savingDetails ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {savingDetails ? 'Saving...' : 'Save Details'}
                </button>
              </div>
            </div>
          </motion.form>
        )}

        {/* KPI Grid (2 cards/row mobile, 4 cards/row desktop) */}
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

        {/* Unified Registration Readiness & Active Sport Track Panel */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.12 }}
          className="card border-stone p-4 sm:p-5 shadow-theme-sm"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Left: Concise Milestones */}
            <div className={`${sportData ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-brand" />
                  <h2 className="font-display text-base sm:text-lg font-bold text-charcoal uppercase tracking-wide">
                    Registration Readiness
                  </h2>
                </div>
                <span className="text-xs font-mono font-bold text-brand-ink tabular-nums">
                  {completedCount}/{journeySteps.length} · {journeyPct}%
                </span>
              </div>

              <div className="h-1.5 bg-stone/60 rounded-full overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-brand via-brand-light to-success"
                  initial={{ width: 0 }}
                  animate={{ width: `${journeyPct}%` }}
                  transition={{ duration: 0.6 }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                      <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
                    ) : (
                      <span className="w-4 h-4 rounded-full border border-stone-dark flex items-center justify-center text-[10px] flex-shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                    )}
                    <span className="truncate">{stepItem.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Active Sport Track & Equipment Rule */}
            {sportData && (
              <div className="lg:col-span-5 lg:border-l lg:border-stone lg:pl-5 pt-4 lg:pt-0 border-t lg:border-t-0 border-stone flex flex-col justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-brand-ink">
                    {sportData.participationModel === 'team' ? 'Team Squad Track' : 'Individual Event Track'}
                  </div>
                  <div className="font-display text-lg sm:text-xl font-bold text-charcoal uppercase leading-snug">
                    {sportData.name} —{' '}
                    {sportData.participationModel === 'team'
                      ? studentProfile?.teamId
                        ? 'Squad Assigned'
                        : `${sportData.teamCapacity} Players / Team`
                      : 'Direct Entry'}
                  </div>
                  <p className="text-xs text-charcoal-muted leading-snug">
                    Equipment:{' '}
                    <strong className="text-charcoal font-medium">
                      {getOfficialSportAllocationSpec(sportData.id)?.summary ||
                        sportData.equipmentRequirements ||
                        'Standard official gear'}
                    </strong>
                  </p>
                </div>

                <div>
                  {sportData.participationModel === 'team' ? (
                    studentProfile?.teamId ? (
                      <Link to="/my-team" className="btn-primary text-xs py-2 px-4 w-full sm:w-auto">
                        Open My Team &amp; Pass
                      </Link>
                    ) : (
                      <Link to="/squads" className="btn-primary text-xs py-2 px-4 w-full sm:w-auto">
                        Create or Join Team
                      </Link>
                    )
                  ) : hasEPass ? (
                    <Link to="/profile" className="btn-secondary text-xs py-2 px-4 w-full sm:w-auto">
                      View Locked QR Pass
                    </Link>
                  ) : (
                    <Link to="/profile" className="btn-primary text-xs py-2 px-4 w-full sm:w-auto">
                      Unlock Meal &amp; QR Pass
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
        </motion.div>

        {/* Virtual E-Pass Card (Beige Card with Embedded QR) */}
        <StudentEPassCard
          student={studentProfile}
          sports={sports}
          variant="dashboard"
        />

        {/* Sports Discovery Quick Picker */}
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
              <button
                type="button"
                onClick={() => openSportChooser()}
                className="btn-secondary text-xs py-2 px-3.5"
              >
                <Edit2 className="w-3.5 h-3.5" />
                {studentProfile?.selectedSport ? 'Switch Priority Sport' : 'Select Priority Sport'}
              </button>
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
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSportCategoryFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-all ${
                    sportCategoryFilter === tab.id
                      ? 'bg-brand text-white shadow-theme-accent'
                      : 'bg-cream border border-stone text-charcoal-muted hover:text-brand-ink'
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

          {/* 2 cards/row mobile, 4 cards/row desktop */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredDiscoverySports.slice(0, 8).map((sport: SportData) => {
              const isSelected = studentProfile?.selectedSport === sport.id;
              const isSavingThis = savingSportId === sport.id;
              return (
                <div
                  key={sport.id}
                  onClick={() => {
                    if (!isSelected) void handleQuickSelectSport(sport);
                  }}
                  className={`rounded-2xl bg-cream-surface border overflow-hidden flex flex-col justify-between transition-all duration-150 ${
                    isSelected
                      ? 'border-2 border-brand ring-2 ring-brand/30 shadow-theme-md'
                      : 'border-stone hover:border-brand/60 hover:-translate-y-0.5 hover:shadow-theme-md active:scale-[0.98] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="relative h-24 sm:h-28 bg-shell-deep overflow-hidden">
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
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/25 to-transparent" />
                      <div className="absolute top-1.5 left-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-shell/90 text-[9px] font-semibold uppercase text-[#FFF4E8] border border-brand-light/40">
                          {getSportCategoryLabel(sport.category).replace(' Sports', '')}
                        </span>
                      </div>
                      <div className="absolute top-1.5 right-1.5">
                        {isSelected ? (
                          <span className="badge badge-green text-[9px] bg-white/95">Selected</span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-full bg-white/95 text-[#1F1F1F] text-[9px] font-bold">
                            Individual
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 sm:p-3">
                      <div className="font-display text-sm sm:text-base font-bold text-forest uppercase truncate flex items-center gap-1.5">
                        <SportIcon sportId={sport.id} className="w-3.5 h-3.5 text-gold-ink flex-shrink-0" />
                        <span className="truncate">{sport.name}</span>
                      </div>
                      <div className="text-[11px] text-charcoal-muted line-clamp-1 mt-0.5">
                        {sport.description || 'Official event'}
                      </div>
                    </div>
                  </div>
                  <div className="px-2.5 sm:px-3 pb-2.5 sm:pb-3">
                    {isSelected ? (
                      <Link
                        to="/profile"
                        onClick={(e) => e.stopPropagation()}
                        className="btn-secondary w-full text-[11px] py-1.5 min-h-[34px] border-success/55 text-success"
                      >
                        E-Pass &amp; Meal →
                      </Link>
                    ) : hasEPass ? (
                      <div className="w-full text-[11px] py-1.5 min-h-[34px] rounded-xl bg-stone/40 text-charcoal-muted font-semibold inline-flex items-center justify-center gap-1">
                        <Lock className="w-3 h-3" /> Locked
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(savingSportId)}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleQuickSelectSport(sport);
                        }}
                        className="btn-primary w-full text-[11px] py-1.5 min-h-[34px]"
                      >
                        {isSavingThis ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                        {isSavingThis
                          ? 'Saving...'
                          : studentProfile?.selectedSport
                            ? 'Switch'
                            : 'Select'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Participant Identity & Individual Order Split */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                { label: 'Email Address', value: studentProfile?.email },
                { label: 'Phone Number', value: studentProfile?.mobile || 'Not added yet' },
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
              <div className="pt-1 flex flex-wrap justify-end gap-2">
                {!editingDetails && !needsPhoneSetup && (
                  <button
                    type="button"
                    onClick={() => setEditingDetails(true)}
                    className="btn-ghost text-xs py-1.5 px-3 min-h-[36px] border border-stone"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Edit Name &amp; Phone
                  </button>
                )}
                {!hasEPass && (
                  <button
                    type="button"
                    onClick={() => openSportChooser()}
                    className="btn-secondary text-xs py-1.5 px-3 min-h-[36px]"
                  >
                    <Edit2 className="w-3.5 h-3.5" /> {studentProfile?.selectedSport ? 'Change Sport' : 'Select Sport'}
                  </button>
                )}
              </div>
              {studentProfile?.purchasedGoods && studentProfile.purchasedGoods.length > 0 && (
                <div className="flex justify-between items-center py-2 border-b border-stone/70 gap-4 text-sm">
                  <span className="text-charcoal-muted flex-shrink-0">Meal Order</span>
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

          {/* Individual Participation & Meal Card */}
          <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} className="card h-full shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-forest font-display text-xl uppercase tracking-wide flex items-center gap-2">
                  <span className="w-2 h-2 bg-gold rounded-full" />
                  Event &amp; Meal Status
                </h2>
                <Link to="/profile" className="text-xs text-forest hover:text-gold-ink font-semibold">
                  Open E-Pass →
                </Link>
              </div>

              {sportData ? (
                <div className="space-y-4">
                  <div className="p-4 bg-cream rounded-xl border border-stone space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-2xl font-bold text-forest uppercase truncate">
                        {sportData.name}
                      </span>
                      <span className="badge badge-green">Individual</span>
                    </div>
                    <p className="text-xs text-charcoal-muted leading-relaxed">
                      {sportData.description || 'Official RETRO individual participant entry.'}
                    </p>
                    {sportData.equipmentRequirements && (
                      <div className="text-xs bg-cream-surface border border-stone rounded-lg px-3 py-2 text-forest">
                        <strong>Kit Note:</strong> {sportData.equipmentRequirements}
                      </div>
                    )}
                  </div>

                  <div className="p-4 bg-cream rounded-xl border border-stone flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-charcoal-muted font-semibold">
                        Meal Preference
                      </div>
                      <div className="font-display text-lg font-bold text-forest mt-0.5">
                        {selectedMeal ? `${selectedMeal} Meal` : 'Not Selected Yet'}
                      </div>
                    </div>
                    <span className={`badge ${hasEPass ? 'badge-green' : 'badge-gold'}`}>
                      {hasEPass ? (studentProfile?.goodsDelivered ? 'Delivered' : 'QR Active') : 'Pending QR'}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="p-6 bg-cream border border-dashed border-stone-dark rounded-xl text-center">
                  <Clock className="w-9 h-9 text-gold-ink mx-auto mb-2.5" />
                  <div className="text-forest font-semibold">Choose Your Priority Sport</div>
                  <p className="text-charcoal-muted text-xs mt-1">
                    Select one event sport above, pick your Veg or Non-Veg Meal, and generate your Virtual QR E-Pass.
                  </p>
                  <button
                    type="button"
                    onClick={() => openSportChooser()}
                    className="btn-primary text-xs py-2.5 px-5 mt-4 inline-flex"
                  >
                    <Dumbbell className="w-4 h-4" /> Select Priority Sport
                  </button>
                </div>
              )}
            </div>

            <div className="pt-4">
              <Link to="/profile" className="btn-primary w-full text-sm py-3">
                <QrCode className="w-4 h-4" />
                {hasEPass ? 'View Full Virtual E-Pass' : 'Choose Meal & Generate QR'}
              </Link>
            </div>
          </motion.div>
        </div>

        {/* Official WhatsApp Group CTA */}
        <div>
          {whatsappLink ? (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-5 bg-shell text-[#FFF4E8] border border-brand-light/40 rounded-2xl hover:bg-shell-surface transition-all group shadow-theme-md"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white/10 border border-brand-light/40 rounded-xl flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-6 h-6 text-brand-light" />
                </div>
                <div>
                  <div className="font-display text-lg font-bold text-[#FFF4E8] uppercase tracking-wide">
                    JOIN OFFICIAL WHATSAPP GROUP
                  </div>
                  <div className="text-[#FFF4E8]/80 text-sm">
                    Receive official schedules, reporting times, and event announcements directly from RETRO coordinators.
                  </div>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-brand-light group-hover:translate-x-1 transition-transform flex-shrink-0" />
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

      {studentProfile && (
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
