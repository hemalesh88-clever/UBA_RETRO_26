import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Barbell as Dumbbell,
  CheckCircle,
  Sparkle as Sparkles,
  ArrowRight,
  UserCheck,
  UsersThree as Users,
  SpinnerGap as Loader2,
  Lock,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import StudentLayout from '../../components/layout/StudentLayout';
import ChangeSportModal from '../../components/student/ChangeSportModal';
import SportIcon from '../../components/ui/SportIcon';
import StructuredSearchInput from '../../components/ui/StructuredSearchInput';
import { changeStudentSport } from '../../lib/firestore';
import { useAppStore, type SportData } from '../../store/appStore';
import {
  getPublicActiveSports,
  getSportCategoryLabel,
  getSportFallbackImage,
  getSportImage,
  getSportName,
} from '../../utils/helpers';

export default function StudentSports() {
  const { studentProfile, sports, setStudentProfile } = useAppStore();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'outdoor' | 'indoor'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSportId, setModalSportId] = useState<string | undefined>(undefined);
  const [savingSportId, setSavingSportId] = useState<string | null>(null);

  const activeSports = useMemo(() => getPublicActiveSports(sports), [sports]);
  const currentSportId = studentProfile?.selectedSport || '';
  const isQrLocked = Boolean(studentProfile?.studentQrCredentialId);

  const counts = useMemo(
    () => ({
      all: activeSports.length,
      outdoor: activeSports.filter((s) => s.category !== 'indoor').length,
      indoor: activeSports.filter((s) => s.category === 'indoor').length,
    }),
    [activeSports]
  );

  const filteredSports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeSports.filter((s) => {
      if (categoryFilter === 'outdoor' && s.category === 'indoor') return false;
      if (categoryFilter === 'indoor' && s.category !== 'indoor') return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        getSportCategoryLabel(s.category).toLowerCase().includes(q)
      );
    });
  }, [activeSports, categoryFilter, search]);

  const handleChooseSport = async (sport: SportData) => {
    if (!studentProfile || savingSportId) return;
    if (isQrLocked) {
      toast.error('Priority sport is locked with your active Virtual QR E-Pass.');
      return;
    }
    if (currentSportId === sport.id) return;

    const needsExtraInputs = Boolean(
      sport.disciplines?.some((d) => d.registrationOpen) ||
        sport.customFields?.some((f) => f.required)
    );
    if (needsExtraInputs) {
      setModalSportId(sport.id);
      setModalOpen(true);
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

  return (
    <StudentLayout>
      <div className="space-y-6 max-w-6xl mx-auto">
        {/* Top Banner */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-2xl p-5 sm:p-6 bg-shell text-[#FFF4E8] border border-brand-light/40 shadow-theme-lg flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-light mb-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Interactive Sports Catalog
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FFF4E8] uppercase">
              Discover &amp; Choose Your Sport
            </h1>
            <p className="text-[#FFF4E8]/80 text-xs sm:text-sm mt-1 max-w-2xl">
              Explore all {activeSports.length} official events, pick your priority sport, and customize your Meal &amp; Virtual QR E-Pass in My Profile.
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2.5 flex-shrink-0">
            {currentSportId ? (
              <div className="px-4 py-2 rounded-xl bg-white/10 border border-brand-light/45 text-xs font-semibold text-[#FFF4E8] flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-brand-light" />
                <span>Selected: <strong className="text-brand-light">{getSportName(currentSportId, sports)}</strong></span>
              </div>
            ) : (
              <div className="px-4 py-2 rounded-xl bg-brand/20 border border-brand-light/55 text-xs font-semibold text-brand-light flex items-center gap-2">
                <Dumbbell className="w-4 h-4" />
                <span>No Sport Selected Yet</span>
              </div>
            )}
            {currentSportId && (
              <Link
                to="/profile"
                className="inline-flex items-center gap-1.5 bg-brand hover:bg-brand-deep text-white font-bold text-xs py-2.5 px-4 rounded-xl shadow-theme-accent transition-colors"
              >
                Open E-Pass &amp; Meal <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        </motion.div>

        {/* Filter & Structured Search Toolbar */}
        <div className="card p-3 sm:p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `All (${counts.all})` },
                  { id: 'outdoor', label: `Outdoor (${counts.outdoor})` },
                  { id: 'indoor', label: `Indoor (${counts.indoor})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    categoryFilter === tab.id
                      ? 'bg-brand text-white shadow-theme-accent'
                      : 'bg-cream border border-stone text-charcoal-muted hover:text-brand-ink hover:border-brand/45'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-72">
              <StructuredSearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search sport or discipline..."
                ariaLabel="Search sports"
              />
            </div>
          </div>
        </div>

        {/* 2 cards/row on mobile & small screens, 4 cards/row on large screens */}
        {filteredSports.length === 0 ? (
          <div className="card text-center py-14 text-charcoal-muted text-sm">
            No active sports match &ldquo;{search}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredSports.map((sport, i) => {
              const isSelected = currentSportId === sport.id;
              const isSavingThis = savingSportId === sport.id;
              return (
                <motion.div
                  key={sport.id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  onClick={() => {
                    if (!isSelected) void handleChooseSport(sport);
                  }}
                  className={`card p-0 overflow-hidden flex flex-col justify-between transition-all duration-200 ${
                    isSelected
                      ? 'border-2 border-brand ring-2 ring-brand/30 shadow-theme-glow'
                      : 'border-stone hover:border-brand/65 hover:-translate-y-0.5 hover:shadow-theme-glow active:scale-[0.98] cursor-pointer shadow-theme-sm'
                  }`}
                >
                  <div>
                    <div className="relative h-28 sm:h-36 bg-shell-deep overflow-hidden">
                      <img
                        src={getSportImage(sport, 480)}
                        alt={sport.name}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = getSportFallbackImage(sport, 480);
                        }}
                        className="w-full h-full object-cover object-center opacity-85"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/25 to-transparent" />
                      <div className="absolute top-2 left-2">
                        <span className="px-2 py-0.5 rounded bg-shell/90 border border-brand-light/40 text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#FFF4E8]">
                          {getSportCategoryLabel(sport.category).replace(' Sports', '')}
                        </span>
                      </div>
                      <div className="absolute top-2 right-2">
                        {isSelected ? (
                          <span className="px-2 py-0.5 rounded-md bg-success text-white text-[9px] sm:text-[10px] font-bold inline-flex items-center gap-1">
                            <CheckCircle className="w-2.5 h-2.5" /> Selected
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-white/95 text-[#1F1F1F] text-[9px] sm:text-[10px] font-bold">
                            {sport.participationModel === 'team' ? `Team · ${sport.teamCapacity}` : 'Individual'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-3 sm:p-4">
                      <div className="flex items-start justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="w-6 h-6 rounded-lg bg-forest/10 text-forest flex items-center justify-center flex-shrink-0">
                            <SportIcon sportId={sport.id} className="w-3.5 h-3.5" />
                          </span>
                          <h3 className="font-display text-sm sm:text-lg font-bold text-forest uppercase truncate">
                            {sport.name}
                          </h3>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[10px] sm:text-xs font-semibold text-gold-ink flex-shrink-0">
                          {sport.participationModel === 'team' ? (
                            <>
                              <Users className="w-3 h-3" /> {sport.teamCapacity}
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-3 h-3" /> Individual
                            </>
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-charcoal-muted line-clamp-2 leading-relaxed">
                        {sport.description || 'Official RETRO festival event.'}
                      </p>
                      {sport.equipmentRequirements && (
                        <div className="mt-2 text-[10px] text-forest/85 bg-cream border border-stone rounded-lg px-2 py-1 line-clamp-1">
                          Kit: {sport.equipmentRequirements}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="px-3 sm:px-4 pb-3 sm:pb-4 pt-1 border-t border-stone/60">
                    {isSelected ? (
                      <Link
                        to="/profile"
                        onClick={(e) => e.stopPropagation()}
                        className="btn-secondary w-full text-[11px] sm:text-xs py-2 border-success/55 text-success hover:bg-success/10"
                      >
                        <CheckCircle className="w-3.5 h-3.5" /> Open E-Pass &amp; Meal
                      </Link>
                    ) : isQrLocked ? (
                      <div className="w-full text-[11px] sm:text-xs py-2 px-3 rounded-xl bg-stone/40 text-charcoal-muted font-semibold inline-flex items-center justify-center gap-1.5">
                        <Lock className="w-3.5 h-3.5" /> Locked with E-Pass
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(savingSportId)}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleChooseSport(sport);
                        }}
                        className="btn-primary w-full text-[11px] sm:text-xs py-2"
                      >
                        {isSavingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : null}
                        {isSavingThis
                          ? 'Saving...'
                          : currentSportId
                            ? 'Switch to Sport'
                            : 'Select Sport'}
                      </button>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {studentProfile && (
        <ChangeSportModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          student={studentProfile}
          sports={sports}
          initialSportId={modalSportId}
        />
      )}
    </StudentLayout>
  );
}
